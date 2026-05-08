/**
 * 帮派面板
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { guildApi } from '../../net/api'
import { resolveRewardText } from '../../utils/rewardDisplay'
import {
  hasJoinedGuild,
  normalizeGuildInfoForPanel,
  normalizeGuildListForRecruitment,
  normalizeGuildWarSignupState,
  type RecruitableGuildForPanel,
} from './guildPanelState'
import './GuildPanel.css'

interface GuildInfo {
  id: string | number
  name: string
  level: number
  members: number
  maxMembers: number
  president: string
  notice: string
  funds: number
  rank: number
  todayContribution: number
  contributionBalance: number
  myPosition?: string
  exp?: number
  nextLevelExp?: number
}

interface GuildMember {
  id: string | number
  name: string
  avatar: string
  position: 'leader' | 'elder' | 'member'
  contribution: number
  level: number
}

interface GuildActivity {
  id: number
  name: string
  desc: string
  reward: string
  status: 'ongoing' | 'upcoming' | 'finished'
  time: string
  preview?: boolean
}

type GuildListItem = RecruitableGuildForPanel

interface GuildApplyItem {
  id: string | number
  playerId: string | number
  playerName: string
  level: number
  power: number
  message: string
}

interface GuildWarSummary {
  seasonLabel: string
  statusText: string
  modeText: string
  enemyGuildName: string
  myScore: number
  enemyScore: number
  remainingText: string
  canSignUp: boolean
  signedUp: boolean
  rewardHint: string
}

interface GuildShopItem {
  id: string | number
  name: string
  desc: string
  price: number
  currency: 'contribution' | 'gold' | 'diamond'
  stockText: string
  purchasedCount: number
  limitCount?: number
  unlockLevel: number
}

type GuildFeature = 'war' | 'shop' | 'donate'

const MOCK_MEMBERS: GuildMember[] = [
  { id: 1, name: '江湖盟主', avatar: '👑', position: 'leader', contribution: 15800, level: 52 },
  { id: 2, name: '华山剑圣', avatar: '⚔️', position: 'elder', contribution: 9800, level: 48 },
  { id: 3, name: '少林武僧', avatar: '🙏', position: 'elder', contribution: 8500, level: 45 },
  { id: 4, name: '明教护法', avatar: '🔥', position: 'member', contribution: 6200, level: 42 },
  { id: 5, name: '逍遥散人', avatar: '🌸', position: 'member', contribution: 4500, level: 38 },
  { id: 6, name: '峨眉仙子', avatar: '🗡️', position: 'member', contribution: 3200, level: 35 },
]

const MOCK_ACTIVITIES: GuildActivity[] = [
  { id: 1, name: '帮派战', desc: '与其他帮派争夺领地', reward: '帮派贡献+500', status: 'ongoing', time: '筹备中', preview: true },
  { id: 2, name: '帮派副本', desc: '挑战帮派专属Boss', reward: '稀有武功', status: 'upcoming', time: '待开放', preview: true },
  { id: 3, name: '资源争夺', desc: '争夺帮派领地资源', reward: '铜钱+10000', status: 'finished', time: '方案预留', preview: true },
]

const DONATION_OPTIONS = [
  { amount: 1000, label: '小捐', hint: '铜钱 1000' },
  { amount: 5000, label: '常捐', hint: '铜钱 5000' },
  { amount: 10000, label: '豪捐', hint: '铜钱 10000' },
]

function normalizeGuildRole(value: unknown): GuildMember['position'] {
  const role = String(value || '').toLowerCase()

  if (role === 'leader' || role === 'master' || role === 'president' || role === 'chief' || role === '3') {
    return 'leader'
  }

  if (role === 'elder' || role === 'vice' || role === 'deputy' || role === 'officer' || role === '2' || role === '1') {
    return 'elder'
  }

  return 'member'
}

function normalizeGuildInfo(data: any): GuildInfo | null {
  return normalizeGuildInfoForPanel(data)
}

function normalizeGuildMember(data: any): GuildMember {
  return {
    id: data?.id ?? data?.playerId ?? data?.player_id ?? '',
    name: data?.name || data?.playerName || data?.player_name || '匿名成员',
    avatar: data?.avatar || '🥷',
    position: normalizeGuildRole(data?.position ?? data?.role),
    contribution: Number(data?.contribution ?? data?.weeklyContribution ?? 0),
    level: Number(data?.level ?? 1),
  }
}

function normalizeGuildApplyItem(data: any): GuildApplyItem {
  return {
    id: data?.id ?? '',
    playerId: data?.playerId ?? data?.player_id ?? '',
    playerName: data?.playerName || data?.player_name || '匿名侠客',
    level: Number(data?.level ?? 1),
    power: Number(data?.power ?? 0),
    message: data?.message || '',
  }
}

function normalizeGuildShopCurrency(value: unknown): GuildShopItem['currency'] {
  const currency = String(value || '').toLowerCase()

  if (currency === 'gold') {
    return 'gold'
  }

  if (currency === 'diamond' || currency === 'jade' || currency === 'gem') {
    return 'diamond'
  }

  return 'contribution'
}

function normalizeGuildShopItem(data: any): GuildShopItem | null {
  const id = data?.id ?? data?.itemId ?? data?.item_id ?? data?.goods_id ?? ''

  if (!id) {
    return null
  }

  const limitCount = Number(data?.limit ?? data?.limit_count ?? data?.daily_limit ?? 0)
  const purchasedCount = Number(data?.bought ?? data?.purchased ?? data?.purchased_count ?? 0)

  return {
    id,
    name: data?.name || data?.title || '未命名商品',
    desc: data?.desc || data?.description || '暂无商品说明',
    price: Number(data?.price ?? data?.cost ?? data?.contribution_cost ?? 0),
    currency: normalizeGuildShopCurrency(data?.currency ?? data?.cost_type ?? data?.currency_type),
    stockText: limitCount > 0 ? `已购 ${purchasedCount}/${limitCount}` : '不限购',
    purchasedCount,
    limitCount: limitCount > 0 ? limitCount : undefined,
    unlockLevel: Number(data?.unlock_level ?? data?.unlockLevel ?? data?.required_guild_level ?? data?.requiredGuildLevel ?? data?.guild_level ?? 0),
  }
}

function extractGuildShopItems(data: any): GuildShopItem[] {
  const rawLists = [
    data,
    data?.list,
    data?.items,
    data?.goods,
  ]

  for (const rawList of rawLists) {
    if (Array.isArray(rawList)) {
      return rawList
        .map(normalizeGuildShopItem)
        .filter((item): item is GuildShopItem => Boolean(item))
    }
  }

  return []
}

function normalizeWarStatus(value: unknown) {
  const status = String(value || '').toLowerCase()

  if (status.includes('signup') || status.includes('sign_up') || status.includes('register')) {
    return '报名中'
  }

  if (status.includes('match')) {
    return '匹配中'
  }

  if (status.includes('battle') || status.includes('fight') || status.includes('ongoing') || status.includes('active')) {
    return '交锋中'
  }

  if (status.includes('settle') || status.includes('result') || status.includes('finished') || status.includes('ended')) {
    return '已结算'
  }

  return '筹备中'
}

function normalizeWarMode(value: unknown) {
  const mode = String(value || '').toLowerCase()

  if (mode === '3v3' || mode === 'team') {
    return '3v3 团队战'
  }

  return '1v1 阵地战'
}

function formatTimeText(value: unknown) {
  if (typeof value === 'string' && value.trim()) {
    return value
  }

  const numeric = Number(value ?? NaN)
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return '时辰未定'
  }

  const targetMs = numeric > 1e12 ? numeric : numeric * 1000
  const diff = Math.max(0, targetMs - Date.now())

  if (diff === 0) {
    return '即将开启'
  }

  const days = Math.floor(diff / (24 * 60 * 60 * 1000))
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))

  if (days > 0) {
    return `${days} 天 ${hours} 时`
  }

  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000))
  return `${hours} 时 ${minutes} 分`
}

function normalizeGuildWarSummary(
  seasonData: any,
  matchData: any,
  scoreboardData: any,
  resultData: any,
  guildName: string,
): GuildWarSummary {
  const season = seasonData?.season || seasonData
  const match = matchData?.match || matchData
  const scoreboard = scoreboardData?.scoreboard || scoreboardData
  const result = resultData?.result || resultData
  const guildAName = match?.guildAName || match?.guild_a_name || match?.guildA || match?.guild_a
  const guildBName = match?.guildBName || match?.guild_b_name || match?.guildB || match?.guild_b
  const isGuildA = guildName && guildName === guildAName
  const myScore = Number(
    scoreboard?.my_score ??
    scoreboard?.scoreA ??
    scoreboard?.score_a ??
    match?.scoreA ??
    match?.score_a ??
    0,
  )
  const enemyScore = Number(
    scoreboard?.enemy_score ??
    scoreboard?.scoreB ??
    scoreboard?.score_b ??
    match?.scoreB ??
    match?.score_b ??
    0,
  )
  const rewardInfo = result?.reward_hint ||
    result?.reward ||
    result?.summary ||
    (result?.myReward?.contribution || result?.my_reward?.contribution
      ? `个人赏 ${result.myReward?.contribution ?? result.my_reward?.contribution} 贡献`
      : season?.reward_hint)

  const signupState = normalizeGuildWarSignupState(season, match)

  return {
    seasonLabel: `第 ${Number(season?.seasonNumber ?? season?.season_number ?? season?.id ?? 1)} 届帮派战`,
    statusText: normalizeWarStatus(season?.status),
    modeText: normalizeWarMode(match?.mode ?? season?.mode),
    enemyGuildName: isGuildA ? guildBName || '对手未定' : guildAName || guildBName || '对手未定',
    myScore: Number.isFinite(myScore) ? myScore : 0,
    enemyScore: Number.isFinite(enemyScore) ? enemyScore : 0,
    remainingText: formatTimeText(season?.endTime ?? season?.end_time ?? season?.battleStartTime ?? season?.battle_start_time),
    canSignUp: signupState.canSignUp,
    signedUp: signupState.signedUp,
    rewardHint: resolveRewardText(String(rewardInfo || '本周战绩将计入结算奖赏')),
  }
}

function extractGuildWarMatchId(seasonData: any, matchData: any) {
  const season = seasonData?.season || seasonData
  const match = matchData?.match || matchData
  return match?.id || match?.matchId || match?.match_id || season?.myMatchId || season?.my_match_id || ''
}

export default function GuildPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, isLoggedIn, _hydrated, addToast } = useGameStore()
  const [activeTab, setActiveTab] = useState<'info' | 'members' | 'activity'>('info')
  const [guildInfo, setGuildInfo] = useState<GuildInfo | null>(null)
  const [members, setMembers] = useState<GuildMember[]>(MOCK_MEMBERS)
  const [guildInfoStatus, setGuildInfoStatus] = useState<'idle' | 'ready' | 'error'>('idle')
  const [membersStatus, setMembersStatus] = useState<'idle' | 'ready' | 'error'>('idle')
  const [guildList, setGuildList] = useState<GuildListItem[]>([])
  const [guildListStatus, setGuildListStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [pendingGuildId, setPendingGuildId] = useState<string | number | null>(null)
  const [isLeavingGuild, setIsLeavingGuild] = useState(false)
  const [activeFeature, setActiveFeature] = useState<GuildFeature | null>(null)
  const [warSummary, setWarSummary] = useState<GuildWarSummary | null>(null)
  const [warStatus, setWarStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [shopItems, setShopItems] = useState<GuildShopItem[]>([])
  const [shopStatus, setShopStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [featureError, setFeatureError] = useState<string | null>(null)
  const [isSigningUpWar, setIsSigningUpWar] = useState(false)
  const [buyingShopItemId, setBuyingShopItemId] = useState<string | number | null>(null)
  const [donatingAmount, setDonatingAmount] = useState<number | null>(null)
  const [createForm, setCreateForm] = useState({ name: '', icon: '🏯', announcement: '' })
  const [isCreatingGuild, setIsCreatingGuild] = useState(false)
  const [applies, setApplies] = useState<GuildApplyItem[]>([])
  const [appliesStatus, setAppliesStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [managementBusyId, setManagementBusyId] = useState<string | number | null>(null)
  const [announcementDraft, setAnnouncementDraft] = useState('')
  const [warMatchId, setWarMatchId] = useState<string | number | null>(null)
  const [warEnemyZones, setWarEnemyZones] = useState<any[]>([])
  const [warDefenseZones, setWarDefenseZones] = useState<any[]>([])
  const [attackingTarget, setAttackingTarget] = useState<string | number | null>(null)
  const [lastAttackResult, setLastAttackResult] = useState<any>(null)
  const [warOperationBusy, setWarOperationBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return

    guildApi.getInfo().then((res: any) => {
      if (res.code === 0 && res.data) {
        const normalized = normalizeGuildInfo(res.data)
        setGuildInfo(normalized)
        setAnnouncementDraft(normalized?.notice || '')
        setGuildInfoStatus('ready')
        return
      }

      setGuildInfo(null)
      setAnnouncementDraft('')
      setGuildInfoStatus('ready')
    }).catch(() => {
      setGuildInfoStatus('error')
    })
  }, [_hydrated, isLoggedIn])

  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return

    if (activeTab === 'members') {
      guildApi.getMembers().then((res: any) => {
        if (res.code === 0 && res.data) {
          const memberList: GuildMember[] = (res.data.members || res.data.list || []).map(normalizeGuildMember)
          setMembers(memberList)
          setMembersStatus('ready')
        }
      }).catch(() => {
        setMembersStatus('error')
      })
    }
  }, [activeTab, _hydrated, isLoggedIn])

  const defaultGuildInfo: GuildInfo = {
    id: 0,
    name: '未加入帮派',
    level: 0,
    members: 0,
    maxMembers: 0,
    president: '-',
    notice: '点击下方按钮加入帮派',
    funds: 0,
    rank: 0,
    todayContribution: 0,
    contributionBalance: 0,
  }

  const info = guildInfo || defaultGuildInfo
  const hasGuild = hasJoinedGuild(guildInfo)
  const myPosition = String(info.myPosition || '').toLowerCase()
  const canManageGuild = ['master', 'vice_master', 'elder', 'leader'].includes(myPosition)
  const isGuildMaster = ['master', 'leader'].includes(myPosition)
  const guildNextLevelExp = Number(info.nextLevelExp || Math.max(1000, (info.level + 1) * 1000))
  const guildGrowthPercent = guildNextLevelExp > 0
    ? Math.max(0, Math.min(100, ((info.exp || 0) / guildNextLevelExp) * 100))
    : 0

  useEffect(() => {
    if (!hasGuild && activeTab !== 'info') {
      setActiveTab('info')
    }
  }, [activeTab, hasGuild])

  useEffect(() => {
    if (activeTab === 'members' && hasGuild && canManageGuild) {
      void loadApplies()
    }
  }, [activeTab, hasGuild, canManageGuild])

  useEffect(() => {
    if (!_hydrated || !isLoggedIn || hasGuild) {
      return
    }

    setGuildListStatus('loading')
    guildApi.getList(1, 50).then((res: any) => {
      if (res.code === 0 && res.data) {
        const list = normalizeGuildListForRecruitment(res.data, Number(player?.level ?? 0))
        setGuildList(list)
        setGuildListStatus('ready')
      } else {
        setGuildList([])
        setGuildListStatus('error')
      }
    }).catch(() => {
      setGuildList([])
      setGuildListStatus('error')
    })
  }, [_hydrated, isLoggedIn, hasGuild, player?.level])

  const positionColors: Record<string, string> = {
    leader: '#FFD700',
    elder: '#9932CC',
    member: '#4169E1',
  }

  const loadGuildWar = async () => {
    setWarStatus('loading')
    setFeatureError(null)

    try {
      const [seasonRes, matchRes]: any[] = await Promise.all([
        guildApi.getWarSeason().catch(() => null),
        guildApi.getWarMatch().catch(() => null),
      ])

      const seasonData = seasonRes?.code === 0 ? seasonRes.data : null
      const matchData = matchRes?.code === 0 ? matchRes.data : null
      const matchId = extractGuildWarMatchId(seasonData, matchData)
      setWarMatchId(matchId || null)
      const [scoreboardRes, resultRes]: any[] = await Promise.all([
        matchId ? guildApi.getWarScoreboard(matchId).catch(() => null) : Promise.resolve(null),
        matchId ? guildApi.getWarResult(matchId).catch(() => null) : Promise.resolve(null),
      ])
      const scoreboardData = scoreboardRes?.code === 0 ? scoreboardRes.data : null
      const resultData = resultRes?.code === 0 ? resultRes.data : null

      if (matchId) {
        const [defenseRes, enemyRes]: any[] = await Promise.all([
          guildApi.getWarDefense(matchId).catch(() => null),
          guildApi.getWarEnemy(matchId).catch(() => null),
        ])
        setWarDefenseZones(defenseRes?.code === 0 ? defenseRes.data?.zones || [] : [])
        setWarEnemyZones(enemyRes?.code === 0 ? enemyRes.data?.zones || [] : [])
      } else {
        setWarDefenseZones([])
        setWarEnemyZones([])
      }

      if (!seasonData && !matchData && !scoreboardData && !resultData) {
        throw new Error('帮派战军报暂未开放')
      }

      setWarSummary(normalizeGuildWarSummary(seasonData, matchData, scoreboardData, resultData, info.name))
      setWarStatus('ready')
    } catch (error: any) {
      setWarSummary(null)
      setWarStatus('error')
      setFeatureError(error?.msg || error?.message || '帮派战军报暂未送达')
    }
  }

  const loadGuildShop = async () => {
    setShopStatus('loading')
    setFeatureError(null)

    try {
      const res: any = await guildApi.getShopItems()
      if (res?.code === 0) {
        setShopItems(extractGuildShopItems(res.data))
        setShopStatus('ready')
        return
      }

      throw new Error(res?.msg || '帮派商店暂未开市')
    } catch (error: any) {
      setShopItems([])
      setShopStatus('error')
      setFeatureError(error?.msg || error?.message || '帮派商店暂未开市')
    }
  }

  const refreshGuildInfo = async () => {
    const res: any = await guildApi.getInfo()
    if (res?.code === 0) {
      const normalized = normalizeGuildInfo(res.data)
      setGuildInfo(normalized)
      setAnnouncementDraft(normalized?.notice || '')
      setGuildInfoStatus('ready')
    }
  }

  const loadMembers = async () => {
    const res: any = await guildApi.getMembers()
    if (res?.code === 0 && res.data) {
      setMembers((res.data.members || res.data.list || []).map(normalizeGuildMember))
      setMembersStatus('ready')
    }
  }

  const loadApplies = async () => {
    if (!canManageGuild) return
    setAppliesStatus('loading')
    try {
      const res: any = await guildApi.getApplies()
      if (res?.code === 0) {
        setApplies((res.data?.applies || []).map(normalizeGuildApplyItem))
        setAppliesStatus('ready')
      } else {
        setApplies([])
        setAppliesStatus('error')
      }
    } catch {
      setApplies([])
      setAppliesStatus('error')
    }
  }

  const handleCreateGuild = async () => {
    if (isCreatingGuild) return
    const name = createForm.name.trim()
    if (name.length < 2 || name.length > 12) {
      addToast({ message: '帮派名需为 2-12 个字', type: 'warning' })
      return
    }
    if ((player?.gold || 0) < 50000) {
      addToast({ message: '铜钱不足，创建帮派需 50000', type: 'warning' })
      return
    }

    setIsCreatingGuild(true)
    try {
      const res: any = await guildApi.create(name, createForm.icon, createForm.announcement)
      if (res?.code === 0) {
        addToast({ message: '帮派创建成功', type: 'success' })
        setCreateForm({ name: '', icon: '🏯', announcement: '' })
        await refreshGuildInfo()
        await loadMembers().catch(() => null)
      } else {
        addToast({ message: res?.msg || '创建失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '创建失败', type: 'error' })
    } finally {
      setIsCreatingGuild(false)
    }
  }

  const handleApproveApply = async (applyId: string | number, approve: boolean) => {
    setManagementBusyId(applyId)
    try {
      const res: any = await guildApi.approveApply(applyId, approve)
      if (res?.code === 0) {
        addToast({ message: approve ? '已准入帮' : '已拒绝申请', type: 'success' })
        await loadApplies()
        await loadMembers().catch(() => null)
        await refreshGuildInfo().catch(() => null)
      } else {
        addToast({ message: res?.msg || '处理失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '处理失败', type: 'error' })
    } finally {
      setManagementBusyId(null)
    }
  }

  const handleKickMember = async (member: GuildMember) => {
    setManagementBusyId(member.id)
    try {
      const res: any = await guildApi.kickMember(member.id)
      if (res?.code === 0) {
        addToast({ message: '已移出成员', type: 'info' })
        await loadMembers()
        await refreshGuildInfo()
      } else {
        addToast({ message: res?.msg || '操作失败', type: 'error' })
      }
    } finally {
      setManagementBusyId(null)
    }
  }

  const handleSetAnnouncement = async () => {
    const announcement = announcementDraft.trim()
    if (!announcement) {
      addToast({ message: '公告不能为空', type: 'warning' })
      return
    }
    setManagementBusyId('announcement')
    try {
      const res: any = await guildApi.setAnnouncement(announcement)
      if (res?.code === 0) {
        addToast({ message: '公告已更新', type: 'success' })
        await refreshGuildInfo()
      } else {
        addToast({ message: res?.msg || '公告更新失败', type: 'error' })
      }
    } finally {
      setManagementBusyId(null)
    }
  }

  const handleDisbandGuild = async () => {
    if (!isGuildMaster) return
    if (!window.confirm('确认解散帮派？此操作会移除全部成员与申请。')) {
      return
    }
    setManagementBusyId('disband')
    try {
      const res: any = await guildApi.disband()
      if (res?.code === 0) {
        addToast({ message: '帮派已解散', type: 'info' })
        setGuildInfo(null)
        setMembers([])
        setApplies([])
        setActiveTab('info')
        setActiveFeature(null)
      } else {
        addToast({ message: res?.msg || '解散失败', type: 'error' })
      }
    } finally {
      setManagementBusyId(null)
    }
  }

  const handleApplyGuild = async (guildId: string | number) => {
    if (pendingGuildId === guildId) {
      return
    }

    setPendingGuildId(guildId)
    try {
      const res: any = await guildApi.apply(guildId)
      if (res.code === 0) {
        setGuildList((prev) => prev.filter((guild) => guild.id !== guildId))
        addToast({ message: '申请已送达，静候帮主回音', type: 'success' })
      } else {
        addToast({ message: res?.msg || '申请失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '申请失败', type: 'error' })
    } finally {
      setPendingGuildId(null)
    }
  }

  const handleLeaveGuild = async () => {
    if (isLeavingGuild) {
      return
    }

    setIsLeavingGuild(true)
    try {
      const res: any = await guildApi.leave()
      if (res.code === 0) {
        setGuildInfo(null)
        setGuildInfoStatus('idle')
        setMembers([])
        setMembersStatus('idle')
        setActiveFeature(null)
        setWarSummary(null)
        setShopItems([])
        addToast({ message: '已退出帮派', type: 'info' })
      } else {
        addToast({ message: res?.msg || '退出失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '退出失败', type: 'error' })
    } finally {
      setIsLeavingGuild(false)
    }
  }

  const handleOpenFeature = async (feature: GuildFeature) => {
    if (!hasGuild) {
      addToast({ message: '需先加入帮派，方可参与此项事务', type: 'info' })
      return
    }

    if (activeFeature === feature) {
      setActiveFeature(null)
      return
    }

    setActiveFeature(feature)

    if (feature === 'war') {
      await loadGuildWar()
      return
    }

    if (feature === 'shop') {
      await loadGuildShop()
      return
    }

    setFeatureError(null)
  }

  const handleWarSignUp = async () => {
    if (isSigningUpWar) {
      return
    }

    if (warSummary?.signedUp) {
      addToast({ message: '本届帮派战已报名', type: 'info' })
      return
    }

    setIsSigningUpWar(true)
    try {
      const res: any = await guildApi.signUpWar(info.id)
      if (res?.code === 0) {
        setWarSummary((prev) => prev ? { ...prev, signedUp: true, canSignUp: false, statusText: '已报名' } : prev)
        addToast({ message: '帮派战报名成功', type: 'success' })
      } else {
        addToast({ message: res?.msg || '报名失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '报名失败', type: 'error' })
    } finally {
      setIsSigningUpWar(false)
    }
  }

  const handleQuickSetDefense = async () => {
    if (!warMatchId || members.length === 0) {
      addToast({ message: '暂无可布防成员', type: 'info' })
      return
    }

    setWarOperationBusy('defense')
    try {
      const defenses = members.slice(0, 5).map((member, index) => ({
        zoneId: index + 1,
        order: 1,
        memberId: member.id,
        deckData: { source: 'guild-panel', memberId: member.id },
      }))
      const res: any = await guildApi.setWarDefense(warMatchId, defenses)
      if (res?.code === 0) {
        addToast({ message: '布防已保存', type: 'success' })
        await loadGuildWar()
      } else {
        addToast({ message: res?.msg || '布防失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '布防失败', type: 'error' })
    } finally {
      setWarOperationBusy(null)
    }
  }

  const handleAttackWarTarget = async (zoneId: number, defenderId?: string | number) => {
    if (!warMatchId) return
    const busyId = defenderId || zoneId
    setAttackingTarget(busyId)
    try {
      const res: any = await guildApi.attackWar(warMatchId, zoneId, defenderId)
      if (res?.code === 0) {
        setLastAttackResult(res.data)
        addToast({ message: res.data?.result === 'win' ? '破阵成功' : '进攻结束', type: 'success' })
        await loadGuildWar()
      } else {
        addToast({ message: res?.msg || '进攻失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '进攻失败', type: 'error' })
    } finally {
      setAttackingTarget(null)
    }
  }

  const handleBuyGuildShopItem = async (item: GuildShopItem) => {
    if (buyingShopItemId === item.id) {
      return
    }

    if (item.limitCount && item.purchasedCount >= item.limitCount) {
      addToast({ message: '该商品已达限购上限', type: 'info' })
      return
    }

    if (item.unlockLevel > 0 && info.level < item.unlockLevel) {
      addToast({ message: `帮派需达到 Lv.${item.unlockLevel} 后方可兑换`, type: 'info' })
      return
    }

    if (item.currency === 'contribution' && info.contributionBalance < item.price) {
      addToast({ message: '个人贡献不足', type: 'warning' })
      return
    }

    if (item.currency === 'gold' && (player?.gold || 0) < item.price) {
      addToast({ message: '铜钱不足', type: 'warning' })
      return
    }

    if (item.currency === 'diamond' && (player?.diamond || 0) < item.price) {
      addToast({ message: '玉珏不足', type: 'warning' })
      return
    }

    setBuyingShopItemId(item.id)
    try {
      const res: any = await guildApi.buyShopItem(item.id)
      if (res?.code === 0) {
        if (res.data?.player) {
          setPlayer(res.data.player)
        }

        const updatedGuild = normalizeGuildInfo(res.data) || normalizeGuildInfo(res.data?.guild || res.data?.guild_info)
        if (updatedGuild) {
          setGuildInfo(updatedGuild)
        }

        addToast({ message: '兑换成功，货物已入库', type: 'success' })
        await loadGuildShop()
      } else {
        addToast({ message: res?.msg || '兑换失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '兑换失败', type: 'error' })
    } finally {
      setBuyingShopItemId(null)
    }
  }

  const handleDonate = async (amount: number) => {
    if (donatingAmount === amount) {
      return
    }

    if ((player?.gold || 0) < amount) {
      addToast({ message: '铜钱不足，无法捐献', type: 'warning' })
      return
    }

    setDonatingAmount(amount)
    try {
      const res: any = await guildApi.donate(amount, 'gold')
      if (res?.code === 0) {
        if (res.data?.player) {
          setPlayer(res.data.player)
        } else {
          setPlayer({ gold: Math.max(0, (player?.gold || 0) - amount) })
        }

        const updatedGuild = normalizeGuildInfo(res.data) || normalizeGuildInfo(res.data?.guild || res.data?.guild_info)
        if (updatedGuild) {
          setGuildInfo(updatedGuild)
        } else {
          const contributionGain = Number(res.data?.contribution ?? res.data?.contribution_gain ?? amount)
          setGuildInfo((prev) => prev ? {
            ...prev,
            funds: prev.funds + amount,
            todayContribution: prev.todayContribution + contributionGain,
            contributionBalance: prev.contributionBalance + contributionGain,
          } : prev)
        }

        addToast({ message: `已捐献 ${amount} 铜钱`, type: 'success' })
      } else {
        addToast({ message: res?.msg || '捐献失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '捐献失败', type: 'error' })
    } finally {
      setDonatingAmount(null)
    }
  }

  return (
    <div className="guild-panel">
      <button className="guild-back-btn guild-page-back-btn" type="button" onClick={() => navigate('/')}>
        <span>←</span>
        <strong>返回</strong>
      </button>
      <div className="guild-header">
        <div className="header-title">🏯 帮派</div>
        <div className="guild-rank">{hasGuild ? `第${info.rank}名` : '待入门'}</div>
      </div>

      <div className="guild-info">
        <div className="guild-icon">🏯</div>
        <div className="guild-details">
          <div className="guild-name">{info.name}</div>
          <div className="guild-level">等级 {info.level}</div>
        </div>
        <div className="guild-members">
          <span className="member-count">{info.members}</span>/{info.maxMembers}
        </div>
      </div>

      <div className="guild-tabs">
        <div className={`guild-tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
          {hasGuild ? '帮派信息' : '寻访帮派'}
        </div>
        {hasGuild ? (
          <>
            <div className={`guild-tab ${activeTab === 'members' ? 'active' : ''}`} onClick={() => setActiveTab('members')}>
              成员列表
            </div>
            <div className={`guild-tab ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
              帮派活动
            </div>
          </>
        ) : null}
      </div>

      {activeTab === 'info' && (
        <div className="info-section">
          {guildInfoStatus === 'error' ? (
            <div className="guild-state-card">帮派情报暂未送达，请稍后再试。</div>
          ) : null}

          <div className="info-card">
            <div className="info-label">帮主</div>
            <div className="info-value">{info.president || '暂无'}</div>
          </div>
          <div className="info-card">
            <div className="info-label">帮派资金</div>
            <div className="info-value">💰 {(info.funds || 0).toLocaleString()}</div>
          </div>
          <div className="info-card">
            <div className="info-label">今日贡献</div>
            <div className="info-value">{hasGuild ? `${(info.todayContribution || 0).toLocaleString()}` : '--'}</div>
          </div>
          {hasGuild ? (
            <>
              <div className="info-card">
                <div className="info-label">个人贡献</div>
                <div className="info-value">{info.contributionBalance.toLocaleString()}</div>
              </div>
              <div className="guild-growth-card">
                <div className="growth-head">
                  <div>
                    <div className="growth-title">帮派成长</div>
                    <div className="growth-desc">捐献与帮派事务会累积资金和声望，等级提升后可扩充成员上限并解锁更多商货。</div>
                  </div>
                  <strong>Lv.{info.level}</strong>
                </div>
                <div className="growth-bar">
                  <span style={{ width: `${guildGrowthPercent}%` }} />
                </div>
                <div className="growth-meta">
                  <span>{`声望 ${(info.exp || 0).toLocaleString()} / ${guildNextLevelExp.toLocaleString()}`}</span>
                  <span>{`下级预计解锁 Lv.${info.level + 1} 商货`}</span>
                </div>
              </div>
            </>
          ) : null}

          <div className="notice-section">
            <div className="notice-title">帮派公告</div>
            <div className="notice-content">{info.notice || '暂无公告'}</div>
          </div>

          {hasGuild ? (
            <div className="quick-actions">
              <button
                className={`action-btn ${activeFeature === 'war' ? 'active' : ''}`}
                type="button"
                onClick={() => void handleOpenFeature('war')}
              >
                ⚔️ 帮派战
              </button>
              <button
                className={`action-btn ${activeFeature === 'shop' ? 'active' : ''}`}
                type="button"
                onClick={() => void handleOpenFeature('shop')}
              >
                📜 帮派商店
              </button>
              <button
                className={`action-btn ${activeFeature === 'donate' ? 'active' : ''}`}
                type="button"
                onClick={() => void handleOpenFeature('donate')}
              >
                💝 捐赠
              </button>
            </div>
          ) : null}

          {activeFeature === 'war' ? (
            <div className="guild-feature-card">
              <div className="feature-head">
                <div>
                  <div className="feature-title">帮派战军报</div>
                  <div className="feature-subtitle">赛季情报、比分与报名入口都在这里</div>
                </div>
                <button className="feature-refresh-btn" type="button" onClick={() => void loadGuildWar()}>
                  刷新
                </button>
              </div>

              {warStatus === 'loading' ? <div className="guild-state-card">正在调阅帮派战战报...</div> : null}
              {warStatus === 'error' ? <div className="guild-state-card">{featureError || '帮派战军报暂未送达'}</div> : null}

              {warStatus === 'ready' && warSummary ? (
                <>
                  <div className="feature-grid">
                    <div className="feature-stat">
                      <span>赛季</span>
                      <strong>{warSummary.seasonLabel}</strong>
                    </div>
                    <div className="feature-stat">
                      <span>状态</span>
                      <strong>{warSummary.statusText}</strong>
                    </div>
                    <div className="feature-stat">
                      <span>模式</span>
                      <strong>{warSummary.modeText}</strong>
                    </div>
                    <div className="feature-stat">
                      <span>剩余</span>
                      <strong>{warSummary.remainingText}</strong>
                    </div>
                  </div>

                  <div className="war-versus-card">
                    <div className="war-versus-name">{info.name}</div>
                    <div className="war-versus-score">{warSummary.myScore} : {warSummary.enemyScore}</div>
                    <div className="war-versus-name enemy">{warSummary.enemyGuildName}</div>
                  </div>

                  <div className="feature-note">{warSummary.rewardHint}</div>

                  <div className="feature-actions">
                    <button
                      className="feature-primary-btn"
                      type="button"
                      onClick={warSummary.signedUp ? () => addToast({ message: '本届已报名', type: 'info' }) : warSummary.canSignUp ? handleWarSignUp : () => addToast({ message: '当前阶段无需重复报名', type: 'info' })}
                      disabled={isSigningUpWar || warSummary.signedUp}
                    >
                      {isSigningUpWar ? '报名中...' : warSummary.signedUp ? '已报名' : warSummary.canSignUp ? '报名参战' : '查看军情'}
                    </button>
                  </div>

                  {canManageGuild ? (
                    <div className="feature-actions wrap">
                      <button className="feature-secondary-btn" type="button" onClick={() => void handleQuickSetDefense()} disabled={Boolean(warOperationBusy) || !warMatchId}>
                        {warOperationBusy === 'defense' ? '布防中...' : '快速布防'}
                      </button>
                    </div>
                  ) : null}

                  {warDefenseZones.length > 0 ? (
                    <div className="feature-note">己方已布防 {warDefenseZones.reduce((sum, zone) => sum + (zone.defenders?.length || 0), 0)} 人。</div>
                  ) : null}

                  {lastAttackResult ? (
                    <div className="feature-note">
                      上次进攻：{lastAttackResult.result === 'win' ? '胜' : lastAttackResult.result === 'draw' ? '平' : '负'}，积分 +{lastAttackResult.score || 0}
                      {lastAttackResult.reward?.contribution ? `，贡献 +${lastAttackResult.reward.contribution}` : ''}
                    </div>
                  ) : null}

                  {warEnemyZones.length > 0 ? (
                    <div className="feature-list">
                      {warEnemyZones.map((zone: any) => (
                        <div key={zone.zoneId} className="feature-list-item vertical">
                          <div className="feature-list-copy">
                            <div className="feature-list-title">阵地 {zone.zoneId}</div>
                            <div className="feature-list-desc">
                              {(zone.defenders || []).length > 0 ? '选择尚存防守者发起进攻' : '暂无防守者'}
                            </div>
                          </div>
                          {(zone.defenders || []).map((defender: any) => (
                            <div key={defender.memberId || defender.member_id} className="guild-target-row">
                              <span>{defender.memberName || defender.member_name}</span>
                              <em>战力 {(defender.memberPower ?? defender.member_power ?? 0).toLocaleString()}</em>
                              <button
                                className="feature-secondary-btn"
                                type="button"
                                disabled={attackingTarget === (defender.memberId || defender.member_id)}
                                onClick={() => void handleAttackWarTarget(Number(zone.zoneId), defender.memberId || defender.member_id)}
                              >
                                {attackingTarget === (defender.memberId || defender.member_id) ? '进攻中...' : '进攻'}
                              </button>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          {activeFeature === 'shop' ? (
            <div className="guild-feature-card">
              <div className="feature-head">
                <div>
                  <div className="feature-title">帮派商店</div>
                  <div className="feature-subtitle">默认消耗个人贡献兑换；商货可随帮派等级逐步解锁</div>
                </div>
                <div className="feature-balance">贡献 {info.contributionBalance.toLocaleString()}</div>
              </div>

              {shopStatus === 'loading' ? <div className="guild-state-card">正在整理帮派商货...</div> : null}
              {shopStatus === 'error' ? <div className="guild-state-card">{featureError || '帮派商店暂未开市'}</div> : null}
              {shopStatus === 'ready' && shopItems.length === 0 ? <div className="guild-state-card">当前暂无可兑换物资。</div> : null}

              {shopStatus === 'ready' ? (
                <div className="feature-list">
                  {shopItems.map((item) => (
                    <div key={item.id} className="feature-list-item">
                      <div className="feature-list-copy">
                        <div className="feature-list-title">{item.name}</div>
                        <div className="feature-list-desc">{item.desc}</div>
                        <div className="feature-list-meta">
                          <span>{item.stockText}</span>
                          <span>{item.currency === 'gold' ? '铜钱' : item.currency === 'diamond' ? '玉珏' : '个人贡献'} x {item.price}</span>
                          {item.unlockLevel > 0 ? <span>{`Lv.${item.unlockLevel} 解锁`}</span> : null}
                        </div>
                      </div>
                      <button
                        className="feature-secondary-btn"
                        type="button"
                        onClick={() => void handleBuyGuildShopItem(item)}
                        disabled={buyingShopItemId === item.id || (item.unlockLevel > 0 && info.level < item.unlockLevel)}
                      >
                        {item.unlockLevel > 0 && info.level < item.unlockLevel ? '未解锁' : buyingShopItemId === item.id ? '兑换中...' : '兑换'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {activeFeature === 'donate' ? (
            <div className="guild-feature-card">
              <div className="feature-head">
                <div>
                  <div className="feature-title">帮派捐赠</div>
                  <div className="feature-subtitle">捐献铜钱补充帮派资金，并累积个人贡献</div>
                </div>
                <div className="feature-balance">铜钱 {player?.gold?.toLocaleString?.() ?? 0}</div>
              </div>

              <div className="feature-grid">
                <div className="feature-stat">
                  <span>当前资金</span>
                  <strong>{info.funds.toLocaleString()}</strong>
                </div>
                <div className="feature-stat">
                  <span>今日贡献</span>
                  <strong>{info.todayContribution.toLocaleString()}</strong>
                </div>
                <div className="feature-stat">
                  <span>个人贡献</span>
                  <strong>{info.contributionBalance.toLocaleString()}</strong>
                </div>
              </div>

              <div className="donation-grid">
                {DONATION_OPTIONS.map((option) => (
                  <button
                    key={option.amount}
                    className="donation-btn"
                    type="button"
                    onClick={() => void handleDonate(option.amount)}
                    disabled={donatingAmount === option.amount}
                  >
                    <span>{option.label}</span>
                    <strong>{option.hint}</strong>
                    <em>{donatingAmount === option.amount ? '提交中...' : '立即捐献'}</em>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {hasGuild ? (
            <button className="guild-leave-btn" type="button" onClick={handleLeaveGuild} disabled={isLeavingGuild}>
              {isLeavingGuild ? '退出中...' : '退出帮派'}
            </button>
          ) : (
            <div className="guild-recruit-section">
              <div className="guild-feature-card">
                <div className="feature-head">
                  <div>
                    <div className="feature-title">创建帮派</div>
                    <div className="feature-subtitle">消耗 50000 铜钱立起山门，创建后自动成为帮主</div>
                  </div>
                  <div className="feature-balance">铜钱 {player?.gold?.toLocaleString?.() ?? 0}</div>
                </div>
                <div className="guild-form-grid">
                  <input
                    className="guild-form-input"
                    value={createForm.name}
                    maxLength={12}
                    placeholder="帮派名称"
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
                  />
                  <select
                    className="guild-form-input"
                    value={createForm.icon}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, icon: event.target.value }))}
                  >
                    {['🏯', '⚔️', '🛡️', '🔥', '🌙'].map((icon) => (
                      <option key={icon} value={icon}>{icon}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  className="guild-form-textarea"
                  value={createForm.announcement}
                  maxLength={120}
                  placeholder="帮派公告"
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, announcement: event.target.value }))}
                />
                <button className="feature-primary-btn" type="button" onClick={() => void handleCreateGuild()} disabled={isCreatingGuild}>
                  {isCreatingGuild ? '创建中...' : '创建帮派'}
                </button>
              </div>
              <div className="recruit-title">可申请帮派</div>
              {guildListStatus === 'loading' ? <div className="guild-state-card">正在查访江湖门派...</div> : null}
              {guildListStatus === 'error' ? <div className="guild-state-card">帮派名录暂未送达。</div> : null}
              {guildListStatus === 'ready' && guildList.length === 0 ? <div className="guild-state-card">当前暂无可申请帮派。</div> : null}

              {guildList.map((guild) => (
                <div key={guild.id} className="guild-recruit-card">
                  <div className="recruit-copy">
                    <div className="recruit-name">{guild.name}</div>
                    <div className="recruit-meta">
                      Lv.{guild.level} · {guild.maxMembers > 0 ? `${guild.memberCount}/${guild.maxMembers} 人` : `${guild.memberCount} 人`}
                      {guild.minLevel > 0 ? ` · 收人 Lv.${guild.minLevel}+` : ''}
                    </div>
                    <div className="recruit-notice">{guild.notice}</div>
                  </div>
                  <button
                    className="guild-apply-btn"
                    type="button"
                    disabled={pendingGuildId === guild.id}
                    onClick={() => void handleApplyGuild(guild.id)}
                  >
                    {pendingGuildId === guild.id ? '申请中...' : '申请加入'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'members' && (
        <div className="members-section">
          {membersStatus === 'error' ? <div className="guild-state-card">成员名册暂未送达，当前显示本地名册。</div> : null}
          {canManageGuild ? (
            <div className="guild-feature-card">
              <div className="feature-head">
                <div>
                  <div className="feature-title">帮派管理</div>
                  <div className="feature-subtitle">审批申请、整理成员与维护公告</div>
                </div>
                <button className="feature-refresh-btn" type="button" onClick={() => void loadApplies()}>
                  刷新申请
                </button>
              </div>

              <textarea
                className="guild-form-textarea"
                value={announcementDraft}
                maxLength={160}
                onChange={(event) => setAnnouncementDraft(event.target.value)}
              />
              <button
                className="feature-secondary-btn"
                type="button"
                onClick={() => void handleSetAnnouncement()}
                disabled={managementBusyId === 'announcement'}
              >
                {managementBusyId === 'announcement' ? '更新中...' : '更新公告'}
              </button>
              {isGuildMaster ? (
                <button
                  className="feature-secondary-btn danger"
                  type="button"
                  onClick={() => void handleDisbandGuild()}
                  disabled={managementBusyId === 'disband'}
                >
                  {managementBusyId === 'disband' ? '解散中...' : '解散帮派'}
                </button>
              ) : null}

              <div className="feature-list">
                {appliesStatus === 'loading' ? <div className="guild-state-card">正在翻阅入帮名帖...</div> : null}
                {appliesStatus === 'error' ? <div className="guild-state-card">申请列表暂未送达。</div> : null}
                {appliesStatus === 'ready' && applies.length === 0 ? <div className="guild-state-card">当前没有待审批申请。</div> : null}
                {applies.map((apply) => (
                  <div key={apply.id} className="feature-list-item">
                    <div className="feature-list-copy">
                      <div className="feature-list-title">{apply.playerName}</div>
                      <div className="feature-list-meta">
                        <span>等级 {apply.level}</span>
                        <span>战力 {apply.power.toLocaleString()}</span>
                        {apply.message ? <span>{apply.message}</span> : null}
                      </div>
                    </div>
                    <button className="feature-secondary-btn" type="button" disabled={managementBusyId === apply.id} onClick={() => void handleApproveApply(apply.id, true)}>
                      准入
                    </button>
                    <button className="feature-secondary-btn danger" type="button" disabled={managementBusyId === apply.id} onClick={() => void handleApproveApply(apply.id, false)}>
                      拒绝
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="members-list">
            {(membersStatus === 'ready' ? members : MOCK_MEMBERS).map((member, index) => (
              <div key={member.id} className="member-item">
                <div className="member-rank">{index + 1}</div>
                <div className="member-avatar">{member.avatar}</div>
                <div className="member-info">
                  <div className="member-name">
                    {member.name}
                    <span className="member-position" style={{ color: positionColors[member.position] }}>
                      {member.position === 'leader' ? '帮主' : member.position === 'elder' ? '长老' : '成员'}
                    </span>
                  </div>
                  <div className="member-level">等级 {member.level}</div>
                </div>
                <div className="member-contribution">
                  <div className="contribution-value">{member.contribution.toLocaleString()}</div>
                  <div className="contribution-label">贡献</div>
                </div>
                {canManageGuild && member.position !== 'leader' ? (
                  <button
                    className="feature-secondary-btn danger compact"
                    type="button"
                    disabled={managementBusyId === member.id}
                    onClick={() => void handleKickMember(member)}
                  >
                    {managementBusyId === member.id ? '处理中...' : '移出'}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'activity' && (
        <div className="activity-section">
          <div className="guild-state-card">帮派活动区仍以预告为主，实际可参与入口已迁至上方“帮派战 / 帮派商店 / 捐赠”。</div>
          <div className="activity-list">
            {MOCK_ACTIVITIES.map(activity => (
              <div key={activity.id} className={`activity-item status-${activity.status} ${activity.preview ? 'is-preview' : ''}`}>
                <div className="activity-info">
                  <div className="activity-name">
                    {activity.name}
                    {activity.preview ? <span className="activity-preview-tag">预告</span> : null}
                  </div>
                  <div className="activity-desc">{activity.desc}</div>
                </div>
                <div className="activity-meta">
                  <div className="activity-reward">{activity.reward}</div>
                  <div className="activity-time">{activity.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
