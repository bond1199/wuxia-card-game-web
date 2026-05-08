import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { activityApi, chatApi, deckApi, heroApi, playerApi } from '../../net/api'
import { wsManager } from '../../net/websocket'
import { MAINLINE_CHAPTERS, inferMainlineProgressByLevel } from '../../config/dungeonConfig'
import { loadHeroConfigs, mergeHeroList } from '../../config/heroConfig'
import { loadSkinConfigs, resolveHeroImagePath, type SkinConfig } from '../../config/skinConfig'
import { HOME_BOTTOM_NAV, HOME_EDGE_ACTIONS, WUXIA_UI_TEXT } from '../../config/wuxiaUiText'
import { useGameStore, type ChatChannel, type ChatMessage, type Hero } from '../../store/gameStore'
import { getBattleRoutePathForType } from '../../utils/battle'
import ProfileEditor, { getAvatarVisual } from '../components/ProfileEditor'
import './MainPanel.css'

/* ── 星空粒子数据 ── */
const STAR_LAYOUT = Array.from({ length: 24 }, (_, index) => ({
  size: 1 + (index % 3),
  left: `${(index * 17) % 100}%`,
  top: `${(index * 19) % 42}%`,
  delay: `${(index % 6) * 0.45}s`,
}))

const SQUAD_ROLE_LABELS = ['前列主锋', '前列护势', '中阵领招', '后列策应', '后列收势']

/* ── 工具函数（原封保留）── */
function formatNumber(value?: number) {
  return Number(value || 0).toLocaleString()
}

/** 紧凑数字格式：≥1万用"X.X万"，否则原样 */
function formatCompact(value?: number): string {
  const v = Number(value || 0)
  if (v >= 10000) return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}万`
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`
  return String(v)
}

function formatRecoverText(timestamp?: number) {
  if (!timestamp || timestamp <= Date.now()) return '心力已满'
  return `下次回息 ${new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)}`
}

function clampRatio(value: number) {
  return Math.max(0, Math.min(1, value))
}

function pickDeckPayload(data: any) {
  return data?.default_deck || data?.pve_deck || data || { hero_ids: [], martial_assignment: {} }
}

function normalizeHeroIds(heroIds: unknown[]) {
  return (heroIds || []).map((heroId) => String(heroId || '').trim()).filter(Boolean)
}

function getSquadHeroes(heroes: Hero[], formationSlots: Array<string | number | null>) {
  const formationIds = formationSlots.map((slot) => String(slot || '').trim()).filter(Boolean)
  const formationHeroes = formationIds
    .map((heroId) => heroes.find((hero) => String(hero.id) === heroId))
    .filter((hero): hero is Hero => Boolean(hero))
  if (formationHeroes.length > 0) return formationHeroes.slice(0, 5)
  return heroes.slice(0, 5)
}

function getSquadRole(index: number) {
  return SQUAD_ROLE_LABELS[index] || '候命待发'
}

function getAverageHeroLevel(heroes: Hero[]) {
  if (heroes.length <= 0) return 0
  return Math.round(heroes.reduce((total, hero) => total + (hero.level || 0), 0) / heroes.length)
}

function getChapterClearedCount(chapter: (typeof MAINLINE_CHAPTERS)[number] | null, progressMap: Record<string, number>) {
  if (!chapter) return 0
  return chapter.stages.filter((stage) => (progressMap[stage.id] || 0) > 0).length
}

function getNextMainlineTarget(playerLevel: number, progressMap: Record<string, number>) {
  for (const chapter of MAINLINE_CHAPTERS) {
    if (playerLevel < chapter.unlockLevel) return { chapter, stage: null, lockedByLevel: true }
    for (const stage of chapter.stages) {
      const stars = progressMap[stage.id] || 0
      if (stars <= 0) return { chapter, stage, lockedByLevel: false }
    }
  }
  return { chapter: MAINLINE_CHAPTERS[MAINLINE_CHAPTERS.length - 1] || null, stage: null, lockedByLevel: false }
}

function createChatLines({ playerName, signSummary, taskSummary, hasGuildAlert }: { playerName: string; signSummary: string; taskSummary: string; hasGuildAlert: boolean }) {
  return [
    { channel: '世界', sender: '折剑山人', text: `${playerName} 若要再闯雁门关，先把前列护体补齐。`, tone: 'world' },
    { channel: '帮派', sender: hasGuildAlert ? '门中执事' : '山门通传', text: hasGuildAlert ? '今夜帮战将开，记得先整备阵容与武学。' : '尚未入门立派，也可先往江湖间行走历练。', tone: 'guild' },
    { channel: '告示', sender: '司礼童子', text: taskSummary || signSummary, tone: 'system' },
  ]
}

const CHAT_TABS: Array<{ channel: ChatChannel; label: string }> = [
  { channel: 'world', label: '世界' },
  { channel: 'guild', label: '帮派' },
  { channel: 'system', label: '系统' },
]

const CHAT_CHANNEL_LABELS: Record<ChatChannel, string> = {
  world: '世界',
  guild: '帮派',
  system: '告示',
}

function normalizeChatMessage(raw: any): ChatMessage | null {
  const channel = raw?.channel
  if (channel !== 'world' && channel !== 'guild' && channel !== 'system') return null
  const id = String(raw?.id || '')
  const content = String(raw?.content || '').trim()
  if (!id || !content) return null
  return {
    id,
    channel,
    target_id: raw?.target_id,
    sender_id: String(raw?.sender_id || ''),
    sender_name: String(raw?.sender_name || '江湖客'),
    content,
    create_time: String(raw?.create_time || new Date().toISOString()),
  }
}

/* ── 角色台词池 ── */
const HERO_QUOTES: Record<string, string> = {
  default: '我的剑，即是道。',
  '韦小宝': '老子混迹江湖，靠的是脑子！',
  '段天涯': '一剑光寒十九洲。',
  '柳随风': '风起之时，便是吾辈出手之日。',
  '萧峰': '虽千万人吾往矣。',
  '令狐冲': '天下风云出我辈，一入江湖岁月催。',
}

/* ══════════════════════════════════════
   MainPanel — 水墨主城 v3
   布局架构（从上到下）:
   1. 单行顶栏 (头像+资源+更多)
   2. 角色立绘展示区 (主角+台词)
   3. 功能入口网格 (2×3)
   4. 信息卡片区 (主线进度 + 队友行)
   5. 底部Tab导航
   6. 悬浮聊天气泡
   ══════════════════════════════════════ */

export default function MainPanel() {
  const navigate = useNavigate()
  const rosterLoadedRef = useRef(false)
  const [profileEditorOpen, setProfileEditorOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatSending, setChatSending] = useState(false)
  const [skinConfigs, setSkinConfigs] = useState<SkinConfig[]>([])

  /* ── 福利宝箱拖拽状态 ── */
  const [welfarePos, setWelfarePos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem('welfare-btn-pos')
      if (!raw) return null
      const parsed = JSON.parse(raw)
      // 安全校验：拒绝明显异常的位置（超出 ±800px 视为无效）
      if (
        typeof parsed.x === 'number' && typeof parsed.y === 'number'
        && !isNaN(parsed.x) && !isNaN(parsed.y)
        && Math.abs(parsed.x) < 800 && Math.abs(parsed.y) < 800
        && isFinite(parsed.x) && isFinite(parsed.y)
      ) {
        return { x: parsed.x, y: parsed.y }
      }
      // 清除无效数据
      localStorage.removeItem('welfare-btn-pos')
      return null
    } catch {
      return null
    }
  })
  const [isDragging, setIsDragging] = useState(false)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; elRect: DOMRect | null } | null>(null)
  const welfareBtnRef = useRef<HTMLDivElement>(null)

  const {
    player,
    heroes,
    formation,
    battle,
    dungeon,
    activity,
    guild,
    chat,
    setPlayer,
    setHeroes,
    setFormation,
    setSignIn,
    setDailyTasks,
    setChatActiveChannel,
    setChatMessages,
    appendChatMessage,
    clearChatUnread,
    setChatLoading,
    setChatError,
    logout,
    addToast,
  } = useGameStore()

  /* ── 数据计算（原逻辑完整保留）── */
  const activeBattlePath = getBattleRoutePathForType(battle, 'pve')
  const activeBattleLabel = battle.battleType === 'pvp' ? '论剑之局' : '关隘历练'
  const activeBattleRound = battle.turn || battle.round || 1
  const playerName = player?.displayName || player?.name || '江湖客'
  const playerTitle = player?.title || '初入江湖'
  const avatarVisual = getAvatarVisual(player?.avatar, player?.avatarType, playerName)
  const squadHeroes = getSquadHeroes(heroes, formation.slots)
  const completedTaskCount = activity.dailyTasks.filter((task) => task.claimed).length
  const nextTask = activity.dailyTasks.find((task) => !task.claimed)
  const inferredMainlineProgress = inferMainlineProgressByLevel(player?.level || 1)
  const mergedMainlineProgress = {
    ...inferredMainlineProgress,
    ...Object.fromEntries(
      Object.entries(dungeon.mainlineProgress || {}).map(([stageId, progress]) => [stageId, progress.stars]),
    ),
  }
  const nextMainlineTarget = getNextMainlineTarget(player?.level || 1, mergedMainlineProgress)
  const signSummary = activity.signedToday
    ? `今签到赏已收，第 ${activity.currentSignDay || 1} 日落账。`
    : '今签到赏尚未领取，可前往日程收取。'
  const taskSummary = nextTask
    ? `日程未毕：${nextTask.name} ${nextTask.progress}/${nextTask.target}`
    : activity.dailyTasks.length > 0 ? '今日日程已了，可安心继续行路。' : '今日日程尚未张贴。'

  const objectiveTitle = activeBattlePath
    ? `${activeBattleLabel} · 第 ${activeBattleRound} 回合`
    : nextMainlineTarget.stage
      ? `主线 · ${nextMainlineTarget.stage.stageLabel} ${nextMainlineTarget.stage.name}`
      : nextTask ? nextTask.name : '山门静候，随时可再启程'

  const objectiveDesc = activeBattlePath
    ? `旧局尚未收束，可直接续回第 ${activeBattleRound} 回合。`
    : nextMainlineTarget.stage
      ? `${nextMainlineTarget.chapter.chapterLabel} · ${nextMainlineTarget.chapter.name}，下一关为 ${nextMainlineTarget.stage.name}。${taskSummary}`
      : nextMainlineTarget.lockedByLevel && nextMainlineTarget.chapter
        ? `需至 Lv.${nextMainlineTarget.chapter.unlockLevel} 方可迈入 ${nextMainlineTarget.chapter.name}。`
        : activity.signedToday ? `${taskSummary} 整备停当后，便可再入关隘。` : `${signSummary} 收下今日赏赐后，再往江湖行走更稳妥。`

  const chatLines = createChatLines({ playerName, signSummary, taskSummary, hasGuildAlert: Boolean(guild) })
  const activeChatMessages = chat.messagesByChannel[chat.activeChannel] || []
  const activeFallbackLines = chatLines.filter((line) => line.tone === chat.activeChannel)
  const worldChatMessages = chat.messagesByChannel.world || []
  const chatPreviewMessage = worldChatMessages[worldChatMessages.length - 1]
  const chatPreviewText = chatPreviewMessage?.content || chatLines[0]?.text || '江湖风声正起...'
  const activeChapter = nextMainlineTarget.chapter || MAINLINE_CHAPTERS[0] || null
  const activeChapterStageCount = activeChapter?.stages.length || 0
  const activeChapterClearedCount = getChapterClearedCount(activeChapter, mergedMainlineProgress)
  const squadAverageLevel = getAverageHeroLevel(squadHeroes)
  const taskRatio = activity.dailyTasks.length > 0
    ? clampRatio(completedTaskCount / activity.dailyTasks.length)
    : activity.signedToday ? 1 : 0
  const staminaRatio = clampRatio((player?.stamina || 0) / Math.max(player?.maxStamina || 0, 1))
  const squadRatio = clampRatio(squadHeroes.length / 3)
  const journeyRatio = activeBattlePath
    ? clampRatio(activeBattleRound / Math.max(battle.maxRounds || 0, activeBattleRound, 1))
    : activeChapterStageCount > 0 ? clampRatio(activeChapterClearedCount / activeChapterStageCount) : 0

  /* ── 主角侠客：可切换的展示（默认展示品质最高的） ── */
  const [displayHeroIdx, setDisplayHeroIdx] = useState(() => {
    if (squadHeroes.length === 0) return -1
    const bestIdx = squadHeroes.reduce(
      (best, h, i) => (h.qualityNum || 0) > (squadHeroes[best].qualityNum || 0) ? i : best,
      0,
    )
    return bestIdx
  })

  // 当阵容数据变化后首次加载时，重新定位到最高品质侠客
  useEffect(() => {
    if (squadHeroes.length === 0) { setDisplayHeroIdx(-1); return }
    setDisplayHeroIdx((prev) => {
      if (prev < 0 || prev >= squadHeroes.length) {
        return squadHeroes.reduce(
          (best, h, i) => (h.qualityNum || 0) > (squadHeroes[best].qualityNum || 0) ? i : best,
          0,
        )
      }
      return prev
    })
  }, [squadHeroes])

  const leadHero = displayHeroIdx >= 0 && displayHeroIdx < squadHeroes.length
    ? squadHeroes[displayHeroIdx]
    : null
  const leadHeroImagePath = leadHero ? resolveHeroImagePath(leadHero, skinConfigs) : undefined
  const leadHeroQuote = leadHero ? (HERO_QUOTES[leadHero.name] || HERO_QUOTES.default) : HERO_QUOTES.default
  const leadHeroQualityColor = leadHero?.qualityColor || '#c9a227'

  /* ── 侠客切换处理 ── */
  const [heroSwitching, setHeroSwitching] = useState(false)

  const handleHeroSwitch = (direction: 'prev' | 'next') => {
    if (squadHeroes.length <= 1 || heroSwitching) return
    setHeroSwitching(true)
    setDisplayHeroIdx((prev) => {
      if (direction === 'next') return (prev + 1) % squadHeroes.length
      return (prev - 1 + squadHeroes.length) % squadHeroes.length
    })
    setTimeout(() => setHeroSwitching(false), 420) // 与CSS过渡时间匹配
  }

  /* ── 功能入口网格数据 ── */
  const actionGridItems = [
    { key: 'dungeon', icon: '⚔️', label: '前往历练', sub: activeBattlePath ? '续战' : nextMainlineTarget.stage ? nextMainlineTarget.stage.name : '主线', to: activeBattlePath || '/dungeon', tone: 'gold', featured: true },
    { key: 'pvp', icon: '🗡️', label: '论剑挑战', sub: 'PVP对战', to: '/pvp', tone: 'cinnabar' },
    { key: 'gacha', icon: '🎰', label: '招贤纳士', sub: '抽取侠客', to: '/gacha', tone: 'epic' },
    { key: 'hero', icon: '侠', label: '侠客阁', sub: '升级升星', to: '/hero', tone: 'jade' },
    { key: 'guild', icon: '👥', label: '帮派议事', sub: guild ? '已加入' : '未入门', to: '/guild', tone: 'jade' },
    { key: 'shop', icon: '🏪', label: '商铺采买', sub: '补给装备', to: '/shop', tone: 'indigo' },
    { key: 'activity', icon: '📋', label: '日程札记', sub: completedTaskCount >= (activity.dailyTasks.length || 0) ? '已完成' : `${completedTaskCount}/${activity.dailyTasks.length}`, to: '/activity', tone: 'warm', badge: (!activity.signedToday || Boolean(nextTask)) ? '!' : undefined, featured: true },
  ]

  /* ── 是否有未领取的福利（签到/任务）── */
  const hasUnclaimedWelfare = !activity.signedToday || Boolean(nextTask)

  /* ── 信息卡片数据 ── */
  const infoCards = [
    {
      key: 'journey',
      glyph: activeBattlePath ? '局' : '途',
      title: activeBattlePath ? '旧局未了' : '主线推进',
      value: activeBattlePath
        ? `第 ${activeBattleRound}/${Math.max(battle.maxRounds || activeBattleRound, activeBattleRound, 1)} 回`
        : activeChapter
          ? `${activeChapter.chapterLabel} ${activeChapterClearedCount}/${activeChapterStageCount || 0}`
          : '江湖待启',
      desc: activeBattlePath
        ? '上回对局尚未收束，可直接归局续战。'
        : nextMainlineTarget.stage
          ? `下一站 ${nextMainlineTarget.stage.stageLabel} ${nextMainlineTarget.stage.name}`
          : nextMainlineTarget.lockedByLevel && nextMainlineTarget.chapter
            ? `需达 Lv.${nextMainlineTarget.chapter.unlockLevel} 方可前往 ${nextMainlineTarget.chapter.name}`
            : '当前主线章节已尽，可转往其他历练。',
      progress: journeyRatio,
      tone: 'gold' as const,
      actionLabel: activeBattlePath ? '续战' : '前往',
      onClick: () => navigate(activeBattlePath || '/dungeon'),
    },
    {
      key: 'stamina',
      glyph: '气',
      title: '心力调息',
      value: `${player?.stamina || 0}/${player?.maxStamina || 150}`,
      desc: formatRecoverText(player?.staminaRecoverAt),
      progress: staminaRatio,
      tone: 'cinnabar' as const,
      actionLabel: '历练',
      onClick: () => navigate('/dungeon'),
    },
  ]

  const handleLogout = () => {
    if (confirm('确定要退出登录吗？')) {
      wsManager.disconnect()
      logout()
      navigate('/login')
      addToast({ message: '已离开江湖。', type: 'info' })
    }
  }

  /* ── 福利宝箱拖拽处理 ── */
  const handleWelfareDragStart = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault()
    const el = welfareBtnRef.current
    if (!el) return
    const touch = ('touches' in e) ? e.touches[0] : e
    dragRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      origX: welfarePos?.x ?? 0,
      origY: welfarePos?.y ?? 0,
      elRect: el.getBoundingClientRect(),
    }
    setIsDragging(true)
  }

  const handleWelfareDragMove = (e: TouchEvent | MouseEvent) => {
    if (!isDragging || !dragRef.current || !welfareBtnRef.current) return
    e.preventDefault()
    const touch = ('touches' in e)
      ? (e as TouchEvent).touches[0]
      : (e as MouseEvent)

    const dx = touch.clientX - dragRef.current.startX
    const dy = touch.clientY - dragRef.current.startY

    // 边界限制：不让按钮拖出屏幕
    const btnSize = (welfareBtnRef.current.offsetWidth || 50) / 2
    const maxW = window.innerWidth - btnSize - 8
    const maxH = window.innerHeight - btnSize - 80 // 底栏留空间

    let newX = dragRef.current.origX + dx
    let newY = dragRef.current.origY + dy
    newX = Math.max(-maxW / 2, Math.min(maxW, newX))
    newY = Math.max(-btnSize * 2, Math.min(maxH, newY))

    setWelfarePos({ x: newX, y: newY })
  }

  const handleWelfareDragEnd = () => {
    if (!isDragging) return
    setIsDragging(false)
    // 保存位置到 localStorage
    if (welfarePos && (Math.abs(welfarePos.x) > 5 || Math.abs(welfarePos.y) > 5)) {
      try { localStorage.setItem('welfare-btn-pos', JSON.stringify(welfarePos)) } catch {}
    }
    dragRef.current = null
  }

  // 绑定全局拖拽事件（touch/mouse）
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('touchmove', handleWelfareDragMove, { passive: false })
      document.addEventListener('touchend', handleWelfareDragEnd)
      document.addEventListener('mousemove', handleWelfareDragMove as any)
      document.addEventListener('mouseup', handleWelfareDragEnd)
    }
    return () => {
      document.removeEventListener('touchmove', handleWelfareDragMove as EventListener)
      document.removeEventListener('touchend', handleWelfareDragEnd)
      document.removeEventListener('mousemove', handleWelfareDragMove as EventListener)
      document.removeEventListener('mouseup', handleWelfareDragEnd)
    }
  }, [isDragging, welfarePos])

  /* ── 数据加载（原逻辑保留）── */
  useEffect(() => {
    const refreshPlayerData = async () => {
      try {
        const [playerRes, tasksRes] = await Promise.all([
          playerApi.getInfo().catch(() => null),
          activityApi.getDailyTasks().catch(() => null),
        ])
        if (playerRes?.data) setPlayer(playerRes.data)
        if (tasksRes?.data) {
          setSignIn(tasksRes.data.signed || false, tasksRes.data.sign_day || 0)
          setDailyTasks(tasksRes.data.tasks || [])
        }
      } catch (error) {
        console.error('刷新主城数据失败:', error)
      }
    }
    refreshPlayerData()
    const timer = setInterval(refreshPlayerData, 30000)
    return () => clearInterval(timer)
  }, [setDailyTasks, setPlayer, setSignIn])

  useEffect(() => {
    const loadRosterData = async () => {
      if (rosterLoadedRef.current) return
      rosterLoadedRef.current = true
      try {
        const [, loadedSkinConfigs] = await Promise.all([
          loadHeroConfigs(),
          loadSkinConfigs(),
        ])
        setSkinConfigs(loadedSkinConfigs)
        const [heroesRes, deckRes] = await Promise.all([
          heroApi.getList().catch(() => ({ data: [] })),
          deckApi.get().catch(() => ({ data: { hero_ids: [], martial_assignment: {} } })),
        ])
        const mergedHeroes = mergeHeroList((heroesRes as any).data || [])
        const deckPayload = pickDeckPayload((deckRes as any).data)
        setHeroes(mergedHeroes)
        setFormation({
          name: deckPayload?.name || '当前阵容',
          slots: normalizeHeroIds(deckPayload?.hero_ids || []).map((heroId) => heroId || null),
          martialAssignment: deckPayload?.martial_assignment || {},
        })
      } catch (error) {
        console.error('加载主城阵容失败:', error)
      }
    }
    loadRosterData()
  }, [setFormation, setHeroes])

  useEffect(() => {
    const unsubscribe = wsManager.on('chat_message', (raw) => {
      const message = normalizeChatMessage(raw)
      if (message) {
        appendChatMessage(message)
      }
    })
    return unsubscribe
  }, [appendChatMessage])

  useEffect(() => {
    if (!chatOpen) return

    let cancelled = false
    const loadChatMessages = async () => {
      setChatLoading(true)
      setChatError(null)
      try {
        const response = await chatApi.getMessages(chat.activeChannel, 50) as any
        if (response?.code !== 0) {
          throw new Error(response?.message || '聊天记录加载失败')
        }
        const messages = (response?.data?.messages || [])
          .map(normalizeChatMessage)
          .filter(Boolean) as ChatMessage[]
        if (!cancelled) {
          setChatMessages(chat.activeChannel, messages)
          clearChatUnread(chat.activeChannel)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '聊天记录加载失败'
        if (!cancelled) {
          setChatError(message)
        }
      } finally {
        if (!cancelled) {
          setChatLoading(false)
        }
      }
    }

    loadChatMessages()
    return () => { cancelled = true }
  }, [chat.activeChannel, chatOpen, clearChatUnread, setChatError, setChatLoading, setChatMessages])

  const handleChatSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const content = chatInput.trim()
    if (!content || chat.activeChannel === 'system') return

    setChatSending(true)
    setChatError(null)
    try {
      if (wsManager.isConnected) {
        await wsManager.sendChatMessage(chat.activeChannel, content)
      } else {
        const response = await chatApi.sendMessage(chat.activeChannel, content) as any
        if (response?.code !== 0) {
          throw new Error(response?.message || '发送失败')
        }
        const message = normalizeChatMessage(response?.data?.message)
        if (message) {
          appendChatMessage(message)
        }
      }
      setChatInput('')
    } catch (error) {
      const message = error instanceof Error ? error.message : '发送失败，请稍后再试'
      setChatError(message)
      addToast({ type: 'warning', message, duration: 2200 })
    } finally {
      setChatSending(false)
    }
  }

  /* ══════════════════════════════════════
     RENDER — 新布局
     ══════════════════════════════════════ */
  return (
    <div className="main-panel">
      {/* ── 场景背景层 ── */}
      <div className="scene-container">
        <div className="sky" />
        <div className="sun-glow" />
        <div className="stars">
          {STAR_LAYOUT.map((star, index) => (
            <div
              key={index}
              className="star"
              style={{
                width: `${star.size}px`,
                height: `${star.size}px`,
                left: star.left,
                top: star.top,
                animationDelay: star.delay,
              }}
            />
          ))}
        </div>
        <div className="moon" />
        <div className="cloud cloud-left" />
        <div className="cloud cloud-right" />
        <div className="mountains">
          <div className="mountain-layer mountain-far" />
          <div className="mountain-layer mountain-mid" />
          <div className="mountain-layer mountain-near" />
        </div>
        <div className="courtyard" />
        <div className="bridge" />
        <div className="mist" />
      </div>

      <div className="main-content">
        {/* ═══ Layer 1: 单行顶栏 ═══ */}
        <header className="home-hud">
          <button className="hud-profile" type="button" onClick={() => setProfileEditorOpen(true)}>
            <div
              className="hud-avatar"
              style={avatarVisual.kind === 'text' ? { background: avatarVisual.gradient } : undefined}
            >
              {avatarVisual.kind === 'image' ? (
                <img src={avatarVisual.value} alt={playerName} />
              ) : (
                <span>{avatarVisual.value}</span>
              )}
            </div>
            <div className="hud-profile-copy">
              <div className="hud-name-row">
                <span className="hud-name">{playerName}</span>
                <span className="hud-edit-tag">{WUXIA_UI_TEXT.home.profileAction}</span>
                {/* 等级角标：≤520px显示（替代被隐藏的title-row） */}
                <span className="hud-level-badge">Lv.{player?.level || 1}</span>
              </div>
              <div className="hud-title-row">
                <span>{playerTitle}</span>
                <span>Lv.{player?.level || 1}</span>
              </div>
            </div>
          </button>

          <div className="hud-resources">
            <HudResource glyph="玉" name={WUXIA_UI_TEXT.home.resourceNames.diamond} value={formatCompact(player?.diamond)} />
            <HudResource glyph="金" name={WUXIA_UI_TEXT.home.resourceNames.gold} value={formatCompact(player?.gold)} />
            <HudResource glyph="气" name={WUXIA_UI_TEXT.home.resourceNames.stamina} value={`${player?.stamina || 0}/${player?.maxStamina || 150}`} />

            {/* 只保留退出，福利入口改到功能网格醒目位置 */}
            <button className="hud-more-btn ghost" type="button" onClick={handleLogout}>
              <span>退</span>
            </button>
          </div>
        </header>

        {/* ═══ Layer 2: 主角立绘展示区 + 功能入口 ═══ */}
        <section className="hero-showcase">
          {/* 角色立绘 */}
          <div className={`hero-display${heroSwitching ? ' hero-switching' : ''}`} style={{ '--hero-accent': leadHeroQualityColor } as CSSProperties}>
            <div className="hero-art-frame">
              {/* ★ 水墨飞散粒子 */}
              <span className="ink-particle ip-1" style={{ '--ip-delay': '0s', '--ip-left': '15%', '--ip-top': '-3%', '--ip-size': '4px' } as React.CSSProperties} />
              <span className="ink-particle ip-2" style={{ '--ip-delay': '1.8s', '--ip-right': '12%', '--ip-bottom': '22%', '--ip-size': '3px' } as React.CSSProperties} />
              <span className="ink-particle ip-3" style={{ '--ip-delay': '3.2s', '--ip-left': '78%', '--ip-top': '6%', '--ip-size': '5px' } as React.CSSProperties} />
              <span className="ink-particle ip-4" style={{ '--ip-delay': '0.9s', '--ip-left': '5%', '--ip-bottom': '40%', '--ip-size': '3px' } as React.CSSProperties} />

              {leadHeroImagePath ? (
                <img
                  className="hero-art-img"
                  src={`/images/${leadHeroImagePath}`}
                  alt={leadHero?.name || '江湖客'}
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
              ) : null}
              {!leadHeroImagePath && (
                <div className="hero-art-placeholder">
                  <span className="hero-art-char">{leadHero?.name.charAt(0) || '侠'}</span>
                </div>
              )}
              {/* 品质光环 */}
              <div className="hero-glow-ring" />
            </div>

            <div className="hero-info">
              <h2 className="hero-name">{leadHero?.name || '江湖客'}</h2>
              <p className="hero-quote">「{leadHeroQuote}」</p>
              {leadHero && (
                <div className="hero-tags">
                  <span className="hero-tag quality">{leadHero.qualityName || '凡品'}</span>
                  <span className="hero-tag level">Lv.{leadHero.level}</span>
                  <span className="hero-tag element">{leadHero.title || '侠客'}</span>
                </div>
              )}
            </div>

            {/* 左右切换指示器（多人阵时显示） */}
            {squadHeroes.length > 1 && (
              <>
                <button
                  className={`hero-nav hero-nav-left${heroSwitching ? ' switching' : ''}`}
                  aria-label="上一个侠客"
                  onClick={(e) => { e.stopPropagation(); handleHeroSwitch('prev') }}
                >‹</button>
                <button
                  className={`hero-nav hero-nav-right${heroSwitching ? ' switching' : ''}`}
                  aria-label="下一个侠客"
                  onClick={(e) => { e.stopPropagation(); handleHeroSwitch('next') }}
                >›</button>
              </>
            )}

            {/* 切换指示点 */}
            {squadHeroes.length > 1 && (
              <div className="hero-indicators">
                {squadHeroes.map((hero, i) => (
                  <span
                    key={hero.id}
                    className={`hero-dot${i === displayHeroIdx ? ' active' : ''}`}
                    onClick={() => {
                      if (!heroSwitching && i !== displayHeroIdx) {
                        setHeroSwitching(true)
                        setDisplayHeroIdx(i)
                        setTimeout(() => setHeroSwitching(false), 420)
                      }
                    }}
                    title={`${hero.name} · ${getSquadRole(i)}`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* 功能入口网格 2×3 */}
          <div className="action-grid">
            {actionGridItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`action-cell tone-${item.tone} ${item.featured ? 'featured' : ''}`}
                onClick={() => navigate(item.to)}
              >
                {item.badge && <span className="action-badge">{item.badge}</span>}
                <span className="action-icon">{item.icon}</span>
                <span className="action-label">{item.label}</span>
                <span className="action-sub">{item.sub}</span>
              </button>
            ))}
          </div>
        </section>

        {/* ═══ Layer 3: 信息卡片区 ═══ */}
        <section className="info-cards">
          {/* 主线/任务进度卡 */}
          {infoCards.map((card) => (
            <button
              key={card.key}
              type="button"
              className={`info-card tone-${card.tone}`}
              onClick={card.onClick}
            >
              <div className="info-card-left">
                <span className="info-glyph">{card.glyph}</span>
                <div className="info-body">
                  <span className="info-title">{card.title}</span>
                  <strong className="info-value">{card.value}</strong>
                </div>
              </div>
              <div className="info-progress-wrap">
                <div className="info-progress-track">
                  <div className="info-progress-fill" style={{ width: `${card.progress * 100}%` }} />
                </div>
              </div>
              <span className="info-action">{card.actionLabel}</span>
            </button>
          ))}

          {/* 队友阵容行 — 只显示已上阵侠客，不显示空位 */}
          <div className="squad-row">
            <div className="squad-row-header">
              <span className="squad-row-kicker">上阵侠客</span>
              {squadHeroes.length > 0 && (
                <button className="squad-row-btn" type="button" onClick={() => navigate('/deck')}>
                  布阵调整
                </button>
              )}
            </div>
            {squadHeroes.length > 0 ? (
              <div className="squad-member-dots">
                {squadHeroes.map((hero, i) => {
                  const heroImagePath = resolveHeroImagePath(hero, skinConfigs)

                  return (
                    <div
                      key={hero.id}
                      className={`squad-dot ${i === 0 ? 'lead' : ''}`}
                      style={{ '--dot-accent': hero.qualityColor || '#c9a227' } as CSSProperties}
                      title={`${hero.name} · ${getSquadRole(i)}`}
                    >
                      {heroImagePath ? (
                        <img src={`/images/${heroImagePath}`} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                      ) : (
                        <span>{hero.name.charAt(0)}</span>
                      )}
                      <span className="dot-lv">L{hero.level}</span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="squad-empty-hint">
                尚未布阵，<button type="button" onClick={() => navigate('/deck')}>前往安置侠客</button>
              </div>
            )}
          </div>
        </section>

        {/* ═══ Layer 5: 底部Tab导航 ═══ */}
        <nav className="bottom-nav">
          {HOME_BOTTOM_NAV.map((item) => (
            <button
              key={item.key}
              className={`bottom-nav-item ${item.to === '/' ? 'active' : ''}`}
              type="button"
              onClick={() => navigate(item.to)}
            >
              <span className="bottom-nav-glyph">{item.glyph}</span>
              <span className="bottom-nav-text">{item.name}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* ═══ 悬浮福利宝箱（始终显示，红点根据是否有未领取内容动态显示） ═══ */}
      <div
        ref={welfareBtnRef}
        className={`welfare-float-wrap${isDragging ? ' dragging' : ''}`}
        onTouchStart={handleWelfareDragStart}
        onMouseDown={handleWelfareDragStart}
        style={
          welfarePos
            ? { transform: `translate(${welfarePos.x}px, ${welfarePos.y}px)` }
            : undefined
        }
      >
        <button
          className="welfare-float-btn"
          type="button"
          onClick={() => navigate('/activity')}
          title="每日福利"
        >
          <span className="welfare-icon">🎁</span>
          <span className="welfare-pulse-ring" />
          {/* 红点：有未领取的福利时才显示 */}
          {hasUnclaimedWelfare && <span className="welfare-dot">!</span>}
        </button>
      </div>

      {/* ═══ 悬浮聊天气泡 ═══ */}
      <div className={`chat-bubble ${chatOpen ? 'expanded' : ''}`} onClick={() => setChatOpen(!chatOpen)}>
        <div className="chat-bubble-inner">
          {!chatOpen ? (
            <>
              <span className="chat-bubble-channel">世界</span>
              <span className="chat-bubble-text">{chatPreviewText.slice(0, 18) || '...'}</span>
              <span className="chat-bubble-arrow">▸</span>
            </>
          ) : (
            <div className="chat-panel" onClick={(e) => e.stopPropagation()}>
              <div className="chat-panel-head">
                <span className="chat-panel-title">江湖传闻</span>
                <button className="chat-panel-close" type="button" onClick={() => setChatOpen(false)}>✕</button>
              </div>
              <div className="chat-panel-tabs">
                {CHAT_TABS.map((tab) => (
                  <button
                    key={tab.channel}
                    type="button"
                    className={`chat-tab ${chat.activeChannel === tab.channel ? 'active' : ''}`}
                    onClick={() => setChatActiveChannel(tab.channel)}
                  >
                    {tab.label}
                    {chat.unreadByChannel[tab.channel] > 0 && (
                      <span className="chat-tab-dot">{chat.unreadByChannel[tab.channel]}</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="chat-panel-lines">
                {chat.loading && <div className="chat-panel-empty">正在翻阅江湖传音...</div>}
                {!chat.loading && chat.error && <div className="chat-panel-empty warn">{chat.error}</div>}
                {!chat.loading && !chat.error && activeChatMessages.map((message) => (
                  <div key={message.id} className={`chat-msg ${message.channel}`}>
                    <span className="msg-channel">[{CHAT_CHANNEL_LABELS[message.channel]}]</span>
                    <span className="msg-sender">{message.sender_name}</span>
                    <span className="msg-text">：{message.content}</span>
                  </div>
                ))}
                {!chat.loading && !chat.error && activeChatMessages.length === 0 && activeFallbackLines.map((line) => (
                  <div key={`${line.channel}-${line.sender}`} className={`chat-msg ${line.tone}`}>
                    <span className="msg-channel">[{line.channel}]</span>
                    <span className="msg-sender">{line.sender}</span>
                    <span className="msg-text">：{line.text}</span>
                  </div>
                ))}
              </div>
              <form className="chat-input-row" onSubmit={handleChatSubmit}>
                <input
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  maxLength={120}
                  disabled={chat.activeChannel === 'system' || chatSending}
                  placeholder={chat.activeChannel === 'system' ? '系统告示不可发言' : `在${CHAT_CHANNEL_LABELS[chat.activeChannel]}频道发言...`}
                />
                <button type="submit" disabled={chat.activeChannel === 'system' || chatSending || !chatInput.trim()}>
                  {chatSending ? '传书中' : '发送'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      <ProfileEditor open={profileEditorOpen} player={player} onClose={() => setProfileEditorOpen(false)} />
    </div>
  )
}

/* ── 子组件 ── */

function HudResource({ glyph, name, value }: { glyph: string; name: string; value: string }) {
  return (
    <div className="resource-item">
      <span className="resource-glyph">{glyph}</span>
      <div className="resource-copy">
        <span className="resource-value">{value}</span>
      </div>
    </div>
  )
}
