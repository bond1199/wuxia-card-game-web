/**
 * 副本面板
 * 按产品设计补齐单人副本体系：
 * - 主线关隘
 * - 精英副本
 * - 每日历练
 * - 首领讨伐
 * - 挑战试炼
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { dungeonApi, playerApi } from '../../net/api'
import { useGameStore } from '../../store/gameStore'
import {
  getMainlineStageById,
  MAINLINE_CHAPTERS,
  MainlineChapterConfig,
  RewardItem,
  RewardTone,
  StageType,
} from '../../config/dungeonConfig'
import { getBattleRoutePathForType } from '../../utils/battle'
import { applyPlayerProgressionRewards } from '../../utils/progression'
import { resolveRewardName, resolveRewardText } from '../../utils/rewardDisplay'
import { getDungeonEntryDetailRequestKey } from './dungeonPanelState'
import './DungeonPanel.css'

type DungeonSection = 'mainline' | 'elite' | 'daily' | 'boss' | 'challenge'
type RemoteDungeonSection = Exclude<DungeonSection, 'mainline'>

interface DungeonRouteState {
  refreshDungeon?: boolean
  focusStageId?: string
  focusSection?: DungeonSection
}

interface BackendDungeonStageSummary {
  stage_id: string
  stage_name: string
  dungeon_type: RemoteDungeonSection | 'mainline'
  stage_type: string
  chapter_id: number
  stage_index: number
  required_level: number
  stamina_cost: number
  recommended_power: number
  prerequisite: string
  description: string
  unlocked: boolean
  cleared: boolean
  first_clear: boolean
  clear_count: number
  attempt_limit: number
  attempts_used: number
  attempts_remaining: number
  reset_scope: string
  can_enter: boolean
  current: boolean
  is_boss: boolean
}

interface BackendDungeonGroup {
  dungeon_type: RemoteDungeonSection
  name: string
  total_stages: number
  stages: BackendDungeonStageSummary[]
}

interface BackendDungeonListData {
  chapters: Array<{
    chapter_id: number
    name: string
    total_stages: number
    cleared_stages: number
    stages: BackendDungeonStageSummary[]
  }>
  elite_stages: BackendDungeonStageSummary[]
  special_groups: BackendDungeonGroup[]
  player?: {
    level: number
    mainline_progress: string
    elite_progress: string
  }
}

interface BackendStageRewards {
  firstClear?: {
    gold?: number
    exp?: number
    heroes?: Array<{ configId: string; quality: string }>
    items?: Array<{ itemId: string; count: number }>
    unlockFeatures?: string[]
  }
  normal?: {
    gold?: [number, number]
    exp?: [number, number]
    itemDrops?: Array<{ itemId: string; probability: number; count: [number, number] }>
  }
}

interface BackendDungeonEnemyDetail {
  config_id: string
  name: string
  description: string
  quality: string
  level: number
  position: number
  is_boss: boolean
}

interface BackendDungeonStageDetail {
  stage_id: string
  stage_name: string
  dungeon_type: RemoteDungeonSection | 'mainline'
  stage_type: string
  chapter_id: number
  stage_index: number
  required_level: number
  stamina_cost: number
  prerequisite: string
  recommended_power: number
  description: string
  is_boss: boolean
  rewards: BackendStageRewards
  enemies: BackendDungeonEnemyDetail[]
  player_status: {
    level: number
    unlocked: boolean
    level_enough: boolean
    prerequisite_cleared: boolean
    cleared: boolean
    first_clear: boolean
    clear_count: number
    attempt_limit: number
    attempts_used: number
    attempts_remaining: number
    reset_scope: string
    can_enter: boolean
    current: boolean
  }
}

interface DungeonEntry {
  id: string
  section: DungeonSection
  title: string
  subtitle: string
  desc: string
  stageLabel?: string
  sectionLabel?: string
  unlockLevel: number
  isUnlocked: boolean
  isCleared?: boolean
  stars?: number
  staminaCost: number
  recommendedLevel: number
  recommendedPower: number
  enemyPreview: string
  rewards: RewardItem[]
  firstClearRewards: RewardItem[]
  maxAttempts?: number
  attemptsUsed?: number
  attemptsRemaining?: number
  refreshLabel?: string
  battleStageId: string
  difficultyLabel?: string
  statusText?: string
  canSweep?: boolean
  isTemporarilyClosed?: boolean
  closedHint?: string
  canEnter?: boolean
  resetScope?: string
  prerequisite?: string
  isCurrent?: boolean
}

interface MainlineStageEntry extends DungeonEntry {
  chapterId: string
  stageType: StageType
  isNextTarget: boolean
}

type MainlineChapterEntry = Omit<MainlineChapterConfig, 'stages'> & {
  isUnlocked: boolean
  isCompleted: boolean
  chapterRewardClaimed: boolean
  clearedCount: number
  totalCount: number
  earnedStars: number
  totalStars: number
  nextStage: MainlineStageEntry | null
  stages: MainlineStageEntry[]
}

type RewardTotals = {
  gold: number
  exp: number
  diamond: number
}

const EMPTY_REWARD_TOTALS: RewardTotals = {
  gold: 0,
  exp: 0,
  diamond: 0,
}

const SECTION_TABS: Array<{
  key: DungeonSection
  glyph: string
  label: string
  desc: string
}> = [
  { key: 'mainline', glyph: '关', label: '主线关隘', desc: '推进章节，夺取首赏' },
  { key: 'elite', glyph: '精', label: '精英副本', desc: '承接主线，检验战力' },
  { key: 'daily', glyph: '日', label: '每日历练', desc: '次数固定，稳定产出' },
  { key: 'boss', glyph: '首', label: '首领讨伐', desc: '强敌坐镇，每日一战' },
  { key: 'challenge', glyph: '试', label: '挑战试炼', desc: '高阶关卡，限制更严' },
]

const SECTION_BLOCK_COPY: Record<RemoteDungeonSection, { kicker: string; title: string; desc: string }> = {
  elite: {
    kicker: '精英副本',
    title: '主线外传试炼',
    desc: '以主线通关进度为门槛，敌阵更稳，奖励更重，适合作为阶段检验。',
  },
  daily: {
    kicker: '每日历练',
    title: '日常养成关隘',
    desc: '围绕铜钱、阅历与材料构成稳定循环，次数每日重置。',
  },
  boss: {
    kicker: '首领讨伐',
    title: '强敌坐镇',
    desc: '每位首领只给一次当日机会，适合在阵容成型后集中攻坚。',
  },
  challenge: {
    kicker: '挑战试炼',
    title: '高阶压力测试',
    desc: '对等级与阵容都有更高要求，适合作为后期成长验收。',
  },
}

const DIFFICULTY_LABEL: Record<StageType, string> = {
  normal: '寻常关隘',
  elite: '险关试炼',
  boss: '章末首领',
}

function rewardToneClass(tone?: RewardTone) {
  return tone ? `tone-${tone}` : ''
}

function collectRewardTotals(rewards: RewardItem[]): RewardTotals {
  return rewards.reduce<RewardTotals>((acc, reward) => {
    if (!reward.resource || !reward.count) {
      return acc
    }

    acc[reward.resource] += reward.count
    return acc
  }, { ...EMPTY_REWARD_TOTALS })
}

function mergeRewardTotals(...totalsList: RewardTotals[]): RewardTotals {
  return totalsList.reduce<RewardTotals>((acc, totals) => ({
    gold: acc.gold + totals.gold,
    exp: acc.exp + totals.exp,
    diamond: acc.diamond + totals.diamond,
  }), { ...EMPTY_REWARD_TOTALS })
}

function formatRewardLine(rewards: RewardItem[]) {
  return rewards.map((reward) => `${resolveRewardText(reward.label)} ${resolveRewardText(reward.value)}`).join(' · ')
}

function formatRewardTotals(totals: RewardTotals) {
  return [
    totals.gold > 0 ? `铜钱 +${totals.gold}` : '',
    totals.exp > 0 ? `阅历 +${totals.exp}` : '',
    totals.diamond > 0 ? `玉珏 +${totals.diamond}` : '',
  ].filter(Boolean).join(' · ')
}

function getStarObjectives() {
  return [
    '一星：通关即可',
    '二星：至少两名侠客存活',
    '三星：我方全员存活',
  ]
}

function formatCountdown(targetTimestamp: number, nowTimestamp: number) {
  const diff = Math.max(0, targetTimestamp - nowTimestamp)
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (days > 0) {
    return `${days}天 ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getNextMidnightResetTimestamp(nowTimestamp: number) {
  const now = new Date(nowTimestamp)
  const reset = new Date(now)
  reset.setHours(24, 0, 0, 0)

  return reset.getTime()
}

function getResetScopeLabel(resetScope?: string, nowTimestamp?: number) {
  if (resetScope !== 'daily' || !nowTimestamp) {
    return ''
  }

  return `明日重置 · ${formatCountdown(getNextMidnightResetTimestamp(nowTimestamp), nowTimestamp)}`
}

function normalizeLabelToken(raw: string) {
  return resolveRewardName(raw)
}

function formatRewardRange(range?: [number, number]) {
  if (!range) {
    return ''
  }

  return range[0] === range[1] ? `x${range[0]}` : `${range[0]}~${range[1]}`
}

function buildBackendNormalRewards(rewards?: BackendStageRewards): RewardItem[] {
  const rewardItems: RewardItem[] = []
  const normalRewards = rewards?.normal

  if (normalRewards?.gold && (normalRewards.gold[0] > 0 || normalRewards.gold[1] > 0)) {
    rewardItems.push({
      label: '铜钱',
      value: formatRewardRange(normalRewards.gold),
      tone: 'gold',
      resource: 'gold',
      count: normalRewards.gold[1] || normalRewards.gold[0],
    })
  }

  if (normalRewards?.exp && (normalRewards.exp[0] > 0 || normalRewards.exp[1] > 0)) {
    rewardItems.push({
      label: '阅历',
      value: formatRewardRange(normalRewards.exp),
      tone: 'exp',
      resource: 'exp',
      count: normalRewards.exp[1] || normalRewards.exp[0],
    })
  }

  for (const drop of normalRewards?.itemDrops || []) {
    rewardItems.push({
      label: normalizeLabelToken(drop.itemId),
      value: formatRewardRange(drop.count),
      tone: 'material',
    })
  }

  return rewardItems
}

function buildBackendFirstClearRewards(rewards?: BackendStageRewards): RewardItem[] {
  const rewardItems: RewardItem[] = []
  const firstClear = rewards?.firstClear

  if (firstClear?.gold) {
    rewardItems.push({
      label: '首通铜钱',
      value: `x${firstClear.gold}`,
      tone: 'gold',
      resource: 'gold',
      count: firstClear.gold,
    })
  }

  if (firstClear?.exp) {
    rewardItems.push({
      label: '首通阅历',
      value: `x${firstClear.exp}`,
      tone: 'exp',
      resource: 'exp',
      count: firstClear.exp,
    })
  }

  for (const hero of firstClear?.heroes || []) {
    rewardItems.push({
      label: '侠客',
      value: normalizeLabelToken(hero.configId),
      tone: 'rare',
    })
  }

  for (const item of firstClear?.items || []) {
    rewardItems.push({
      label: normalizeLabelToken(item.itemId),
      value: `x${item.count}`,
      tone: 'material',
    })
  }

  for (const feature of firstClear?.unlockFeatures || []) {
    rewardItems.push({
      label: '解锁',
      value: resolveRewardName(feature, 'feature_unlock'),
      tone: 'rare',
    })
  }

  return rewardItems
}

function formatStageReference(stageId: string) {
  const mainlineMatch = stageId.match(/^stage_(\d+)_(\d+)$/)
  if (mainlineMatch) {
    return `${mainlineMatch[1]}-${mainlineMatch[2]}`
  }

  const withIndexMatch = stageId.match(/^stage_(?:elite|daily|boss|challenge)_(\d+)_(\d+)$/)
  if (withIndexMatch) {
    return `${withIndexMatch[1]}-${withIndexMatch[2]}`
  }

  const singleIndexMatch = stageId.match(/^stage_(?:elite|daily|boss|challenge)_(\d+)$/)
  if (singleIndexMatch) {
    return singleIndexMatch[1]
  }

  return stageId.replace(/^stage_/, '').replace(/_/g, '-')
}

function formatPrerequisiteHint(prerequisite: string, unlockLevel: number) {
  if (!prerequisite) {
    return `Lv.${unlockLevel} 开启`
  }

  return `需通关 ${formatStageReference(prerequisite)}`
}

function buildRemoteStageLabel(stage: BackendDungeonStageSummary) {
  if (stage.chapter_id > 0 && stage.stage_index > 0) {
    return `${stage.chapter_id}-${stage.stage_index}`
  }

  return formatStageReference(stage.stage_id)
}

function getRemoteDifficultyLabel(stage: BackendDungeonStageSummary) {
  if (stage.dungeon_type === 'elite') {
    return '精英试炼'
  }

  if (stage.dungeon_type === 'boss') {
    return '首领关'
  }

  if (stage.dungeon_type === 'challenge') {
    return '挑战关'
  }

  if (stage.stage_type === 'boss') {
    return '首领关'
  }

  return '历练关'
}

function buildRemotePreviewRewards(section: RemoteDungeonSection): RewardItem[] {
  switch (section) {
    case 'elite':
      return [{ label: '精英掉落', value: '材料与首通奖励', tone: 'material' }]
    case 'daily':
      return [{ label: '日常产出', value: '铜钱、阅历、养成材料', tone: 'gold' }]
    case 'boss':
      return [{ label: '首领奖励', value: '高价值战利品', tone: 'rare' }]
    case 'challenge':
      return [{ label: '挑战奖励', value: '高阶材料', tone: 'material' }]
    default:
      return []
  }
}

function buildRemoteStatusText(stage: BackendDungeonStageSummary) {
  if (!stage.unlocked) {
    return formatPrerequisiteHint(stage.prerequisite, stage.required_level)
  }

  if (stage.attempt_limit > 0 && stage.attempts_remaining <= 0) {
    return '次数已尽'
  }

  if (stage.current) {
    return '当前目标'
  }

  if (stage.cleared) {
    return '可再战'
  }

  return '可前往'
}

function buildRemoteEntry(stage: BackendDungeonStageSummary, nowTimestamp: number): DungeonEntry {
  const section = stage.dungeon_type as RemoteDungeonSection

  return {
    id: stage.stage_id,
    section,
    sectionLabel: SECTION_TABS.find((tab) => tab.key === section)?.label,
    title: stage.stage_name,
    subtitle: stage.current
      ? '当前推荐副本'
      : stage.cleared
        ? '已通关，可继续挑战'
        : stage.attempt_limit > 0
          ? `今日尚余 ${stage.attempts_remaining}/${stage.attempt_limit} 次`
          : '首次通关将解锁更多奖励',
    desc: stage.description || '副本详情待探明。',
    stageLabel: buildRemoteStageLabel(stage),
    unlockLevel: stage.required_level,
    isUnlocked: stage.unlocked,
    isCleared: stage.cleared,
    staminaCost: stage.stamina_cost,
    recommendedLevel: stage.required_level,
    recommendedPower: stage.recommended_power,
    enemyPreview: stage.is_boss ? '首领坐镇' : '敌阵待探',
    rewards: buildRemotePreviewRewards(section),
    firstClearRewards: [],
    maxAttempts: stage.attempt_limit > 0 ? stage.attempt_limit : undefined,
    attemptsUsed: stage.attempt_limit > 0 ? stage.attempts_used : undefined,
    attemptsRemaining: stage.attempt_limit > 0 ? stage.attempts_remaining : undefined,
    refreshLabel: getResetScopeLabel(stage.reset_scope, nowTimestamp),
    battleStageId: stage.stage_id,
    difficultyLabel: getRemoteDifficultyLabel(stage),
    statusText: buildRemoteStatusText(stage),
    canEnter: stage.can_enter,
    resetScope: stage.reset_scope,
    prerequisite: stage.prerequisite,
    isCurrent: stage.current,
  }
}

function toStageType(stageType: string): StageType {
  if (stageType === 'elite' || stageType === 'boss') {
    return stageType
  }

  return 'normal'
}

function buildMainlineEntries(
  remoteChapters: BackendDungeonListData['chapters'],
  progressMap: Record<string, number>,
  claimedChapterRewards: string[],
): MainlineChapterEntry[] {
  const claimedRewards = claimedChapterRewards || []
  const remoteByChapter = new Map(remoteChapters.map((chapter) => [chapter.chapter_id, chapter]))

  return MAINLINE_CHAPTERS.map((chapter) => {
    const chapterNumber = Number(chapter.id.replace('chapter_', '')) || 0
    const remoteChapter = remoteByChapter.get(chapterNumber)
    const stages: MainlineStageEntry[] = (remoteChapter?.stages || []).map((stageSummary) => {
      const localStageMeta = getMainlineStageById(stageSummary.stage_id)?.stage
      const stars = stageSummary.cleared ? Math.max(1, progressMap[stageSummary.stage_id] || 0) : 0
      const stageType = toStageType(stageSummary.stage_type)

      return {
        id: stageSummary.stage_id,
        chapterId: chapter.id,
        section: 'mainline',
        sectionLabel: chapter.name,
        title: localStageMeta?.name || stageSummary.stage_name,
        subtitle: localStageMeta?.desc || stageSummary.description || stageSummary.stage_name,
        desc: localStageMeta?.desc || stageSummary.description || '江湖路远，此关详情待探。',
        stageLabel: buildRemoteStageLabel(stageSummary),
        unlockLevel: stageSummary.required_level,
        isUnlocked: stageSummary.unlocked,
        isCleared: stageSummary.cleared,
        stars,
        staminaCost: stageSummary.stamina_cost,
        recommendedLevel: stageSummary.required_level,
        recommendedPower: stageSummary.recommended_power,
        enemyPreview: stageSummary.is_boss ? '首领坐镇' : '敌阵待探',
        rewards: localStageMeta?.clearRewards || [],
        firstClearRewards: localStageMeta?.firstClearRewards || [],
        battleStageId: stageSummary.stage_id,
        difficultyLabel: DIFFICULTY_LABEL[stageType],
        statusText: buildRemoteStatusText(stageSummary),
        canSweep: stageSummary.cleared,
        stageType,
        isNextTarget: stageSummary.current,
        canEnter: stageSummary.can_enter,
        prerequisite: stageSummary.prerequisite,
        isCurrent: stageSummary.current,
      }
    })

    const clearedCount = remoteChapter?.cleared_stages ?? stages.filter((stage) => stage.isCleared).length
    const totalCount = remoteChapter?.total_stages ?? stages.length
    const earnedStars = stages.reduce((sum, stage) => sum + (stage.stars || 0), 0)
    const totalStars = totalCount * 3
    const nextStage = stages.find((stage) => stage.isNextTarget) || null
    const isUnlocked =
      stages.some((stage) => stage.isUnlocked || stage.isCleared || stage.isCurrent) ||
      (chapterNumber === 1 && totalCount > 0)

    return {
      ...chapter,
      isUnlocked,
      isCompleted: totalCount > 0 && clearedCount === totalCount,
      chapterRewardClaimed: claimedRewards.includes(chapter.id),
      clearedCount,
      totalCount,
      earnedStars,
      totalStars,
      nextStage,
      stages,
    }
  })
}

function getApiErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) {
      return message
        .replace(/后端服务暂不可用/g, '山门传讯暂不可用')
        .replace(/后端/g, '战报')
        .replace(/服务器/g, '战报')
        .replace(/接口/g, '传讯')
    }
  }

  return fallback
}

function buildEnemyPreview(enemies: BackendDungeonEnemyDetail[]) {
  if (!enemies.length) {
    return '敌阵待探'
  }

  const namedEnemies = enemies
    .map((enemy) => enemy.name)
    .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)

  if (!namedEnemies.length) {
    return `${enemies.length} 名守关敌手`
  }

  return namedEnemies.slice(0, 3).join(' · ')
}

function sumAttemptsRemaining(entries: DungeonEntry[]) {
  return entries.reduce((sum, entry) => sum + Math.max(0, entry.attemptsRemaining || 0), 0)
}

function resolveDungeonSectionFromStageId(stageId: string): DungeonSection {
  if (/^stage_(elite|daily|boss|challenge)(?:_\d+)+$/.test(stageId)) {
    return stageId.split('_')[1] as DungeonSection
  }

  return 'mainline'
}

export default function DungeonPanel() {
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = (location.state as DungeonRouteState | null) || null
  const {
    player,
    battle,
    clearBattle,
    dungeon,
    setBattle,
    setPlayer,
    addToast,
    recordMainlineStageClear,
    claimMainlineChapterReward,
    consumeDungeonSweep,
  } = useGameStore()

  const activeBattlePath = getBattleRoutePathForType(battle, 'pve')
  const playerLevel = player?.level || 1
  const stamina = player?.stamina || 0
  const maxStamina = player?.maxStamina || 150
  const sweepUnlocked = playerLevel >= 31

  const [clock, setClock] = useState(() => Date.now())
  const [currentSection, setCurrentSection] = useState<DungeonSection>(routeState?.focusSection || 'mainline')
  const [selectedChapterId, setSelectedChapterId] = useState(MAINLINE_CHAPTERS[0]?.id || '')
  const [selectedEntry, setSelectedEntry] = useState<DungeonEntry | null>(null)
  const [pendingFocusStageId, setPendingFocusStageId] = useState(routeState?.focusStageId || '')
  const [dungeonListData, setDungeonListData] = useState<BackendDungeonListData | null>(null)
  const [isRemoteLoading, setIsRemoteLoading] = useState(true)
  const [remoteError, setRemoteError] = useState('')
  const [selectedEntryDetail, setSelectedEntryDetail] = useState<BackendDungeonStageDetail | null>(null)
  const [isEntryDetailLoading, setIsEntryDetailLoading] = useState(false)
  const [entryDetailError, setEntryDetailError] = useState('')

  useEffect(() => {
    if (battle.battleResult) {
      clearBattle()
    }
  }, [battle.battleResult, clearBattle])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(Date.now())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  const refreshDungeonData = useCallback(async () => {
    setIsRemoteLoading(true)
    setRemoteError('')

    try {
      const [dungeonResult, playerResult] = await Promise.allSettled([
        dungeonApi.getList(),
        playerApi.getInfo(),
      ])

      const dungeonRes: any = dungeonResult.status === 'fulfilled' ? dungeonResult.value : null
      const playerRes: any = playerResult.status === 'fulfilled' ? playerResult.value : null

      if (dungeonRes?.code !== 0 || !dungeonRes?.data) {
        throw new Error(
          dungeonResult.status === 'rejected'
            ? getApiErrorMessage(dungeonResult.reason, '副本情报暂未送达')
            : dungeonRes?.message || '副本情报暂未送达',
        )
      }

      setDungeonListData(dungeonRes.data)

      if (playerRes?.code === 0 && playerRes?.data) {
        setPlayer(playerRes.data)
      }
    } catch (error) {
      setRemoteError(getApiErrorMessage(error, '副本情报暂未送达'))
    } finally {
      setIsRemoteLoading(false)
    }
  }, [setPlayer])

  useEffect(() => {
    void refreshDungeonData()
  }, [refreshDungeonData])

  useEffect(() => {
    if (routeState?.focusSection) {
      setCurrentSection(routeState.focusSection)
    }

    if (routeState?.focusStageId) {
      setPendingFocusStageId(routeState.focusStageId)
    }

    if (routeState?.refreshDungeon) {
      void refreshDungeonData()
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, navigate, refreshDungeonData, routeState])

  const persistedMainlineProgress = useMemo(
    () => Object.fromEntries(
      Object.entries(dungeon.mainlineProgress).map(([stageId, progress]) => [stageId, progress.stars]),
    ),
    [dungeon.mainlineProgress],
  )

  const mainlineChapters = useMemo(
    () => buildMainlineEntries(dungeonListData?.chapters || [], persistedMainlineProgress, dungeon.claimedChapterRewards || []),
    [dungeon.claimedChapterRewards, dungeonListData?.chapters, persistedMainlineProgress],
  )
  const eliteEntries = useMemo(
    () => (dungeonListData?.elite_stages || []).map((stage) => buildRemoteEntry(stage, clock)),
    [clock, dungeonListData?.elite_stages],
  )
  const groupedSpecialEntries = useMemo(() => {
    const grouped: Record<RemoteDungeonSection, DungeonEntry[]> = {
      elite: [],
      daily: [],
      boss: [],
      challenge: [],
    }

    for (const group of dungeonListData?.special_groups || []) {
      grouped[group.dungeon_type] = group.stages.map((stage) => buildRemoteEntry(stage, clock))
    }

    return grouped
  }, [clock, dungeonListData?.special_groups])
  const dailyEntries = groupedSpecialEntries.daily
  const bossEntries = groupedSpecialEntries.boss
  const challengeEntries = groupedSpecialEntries.challenge

  const mainlineOverview = useMemo(() => {
    const stages = mainlineChapters.flatMap((chapter) => chapter.stages)
    const nextStage = stages.find((stage) => stage.isNextTarget) || null
    const currentChapter =
      (nextStage ? mainlineChapters.find((chapter) => chapter.id === nextStage.chapterId) : null) ||
      [...mainlineChapters].reverse().find((chapter) => chapter.isUnlocked) ||
      mainlineChapters[0] ||
      null
    const totalStars = mainlineChapters.reduce((sum, chapter) => sum + chapter.totalStars, 0)
    const earnedStars = mainlineChapters.reduce((sum, chapter) => sum + chapter.earnedStars, 0)
    const clearedStages = mainlineChapters.reduce((sum, chapter) => sum + chapter.clearedCount, 0)
    const totalStages = mainlineChapters.reduce((sum, chapter) => sum + chapter.totalCount, 0)
    const unlockedChapters = mainlineChapters.filter((chapter) => chapter.isUnlocked).length
    const completedChapters = mainlineChapters.filter((chapter) => chapter.isCompleted).length

    return {
      nextStage,
      currentChapter,
      totalStars,
      earnedStars,
      clearedStages,
      totalStages,
      unlockedChapters,
      completedChapters,
    }
  }, [mainlineChapters])

  const selectedChapter = useMemo(
    () => mainlineChapters.find((chapter) => chapter.id === selectedChapterId) || mainlineChapters[0] || null,
    [mainlineChapters, selectedChapterId],
  )
  const selectedEntryDetailRequestKey = getDungeonEntryDetailRequestKey(selectedEntry)
  const selectedEntryBattleStageId = selectedEntry?.battleStageId || ''

  useEffect(() => {
    if (!selectedChapter) {
      const fallbackChapter =
        mainlineOverview.currentChapter ||
        mainlineChapters.find((chapter) => chapter.isUnlocked) ||
        mainlineChapters[0]
      if (fallbackChapter) {
        setSelectedChapterId(fallbackChapter.id)
      }
      return
    }

    if (!selectedChapter.isUnlocked) {
      const fallbackChapter =
        mainlineOverview.currentChapter ||
        mainlineChapters.find((chapter) => chapter.isUnlocked) ||
        mainlineChapters[0]
      if (fallbackChapter) {
        setSelectedChapterId(fallbackChapter.id)
      }
    }
  }, [mainlineChapters, mainlineOverview.currentChapter, selectedChapter])

  useEffect(() => {
    if (!selectedEntry) {
      return
    }

    const liveEntries: DungeonEntry[] = [
      ...mainlineChapters.flatMap((chapter) => chapter.stages),
      ...eliteEntries,
      ...dailyEntries,
      ...bossEntries,
      ...challengeEntries,
    ]
    const liveEntry = liveEntries.find((entry) => entry.id === selectedEntry.id && entry.section === selectedEntry.section)

    if (liveEntry && liveEntry !== selectedEntry) {
      setSelectedEntry(liveEntry)
    }
  }, [bossEntries, challengeEntries, dailyEntries, eliteEntries, mainlineChapters, selectedEntry])

  useEffect(() => {
    if (!pendingFocusStageId) {
      return
    }

    const liveEntries: DungeonEntry[] = [
      ...mainlineChapters.flatMap((chapter) => chapter.stages),
      ...eliteEntries,
      ...dailyEntries,
      ...bossEntries,
      ...challengeEntries,
    ]
    const focusEntry = liveEntries.find((entry) => entry.battleStageId === pendingFocusStageId || entry.id === pendingFocusStageId)

    if (!focusEntry) {
      return
    }

    setCurrentSection(resolveDungeonSectionFromStageId(pendingFocusStageId))
    setSelectedEntry(focusEntry)
    if (focusEntry.section === 'mainline') {
      const resolvedMainline = getMainlineStageById(focusEntry.battleStageId)
      if (resolvedMainline) {
        setSelectedChapterId(resolvedMainline.chapter.id)
      }
    }
    setPendingFocusStageId('')
  }, [bossEntries, challengeEntries, dailyEntries, eliteEntries, mainlineChapters, pendingFocusStageId])

  useEffect(() => {
    if (!selectedEntryDetailRequestKey || !selectedEntryBattleStageId) {
      setSelectedEntryDetail(null)
      setIsEntryDetailLoading(false)
      setEntryDetailError('')
      return
    }

    let cancelled = false

    const loadSelectedEntryDetail = async () => {
      setIsEntryDetailLoading(true)
      setEntryDetailError('')
      setSelectedEntryDetail(null)

      try {
        const response: any = await dungeonApi.getInfo(selectedEntryBattleStageId)
        if (cancelled) {
          return
        }

        if (response?.code !== 0 || !response?.data) {
          throw new Error(response?.message || '副本详情暂未送达')
        }

        setSelectedEntryDetail(response.data)
      } catch (error) {
        if (!cancelled) {
          setEntryDetailError(getApiErrorMessage(error, '副本详情暂未送达'))
        }
      } finally {
        if (!cancelled) {
          setIsEntryDetailLoading(false)
        }
      }
    }

    void loadSelectedEntryDetail()

    return () => {
      cancelled = true
    }
  }, [selectedEntryBattleStageId, selectedEntryDetailRequestKey])

  const sectionStats = useMemo(() => ({
    mainline: isRemoteLoading ? '载入中' : `${mainlineOverview.earnedStars}/${mainlineOverview.totalStars} 星`,
    elite: isRemoteLoading ? '载入中' : `${eliteEntries.filter((entry) => entry.isCleared).length}/${eliteEntries.length || 0} 已清`,
    daily: isRemoteLoading ? '载入中' : `${sumAttemptsRemaining(dailyEntries)} 次可用`,
    boss: isRemoteLoading ? '载入中' : `${sumAttemptsRemaining(bossEntries)} 次可用`,
    challenge: isRemoteLoading ? '载入中' : `${sumAttemptsRemaining(challengeEntries)} 次可用`,
  }), [
    bossEntries,
    challengeEntries,
    dailyEntries,
    eliteEntries,
    isRemoteLoading,
    mainlineOverview.earnedStars,
    mainlineOverview.totalStars,
  ])

  const canEnterEntry = (entry: DungeonEntry) => {
    if (!entry.isUnlocked) return false
    if (entry.isTemporarilyClosed) return false
    if (entry.canEnter === false) return false
    if (stamina < entry.staminaCost) return false
    if (entry.maxAttempts !== undefined && (entry.attemptsRemaining ?? Math.max(0, entry.maxAttempts - (entry.attemptsUsed || 0))) <= 0) return false
    return true
  }

  const applyRewardTotalsToPlayer = (totals: RewardTotals, staminaDelta = 0) => {
    if (!player) return null

    const progression = applyPlayerProgressionRewards(player, {
      gold: totals.gold,
      exp: totals.exp,
      diamond: totals.diamond,
      stamina: staminaDelta,
    })

    setPlayer(progression.playerPatch)
    return progression
  }

  const openEntry = (entry: DungeonEntry) => {
    setEntryDetailError('')
    setSelectedEntry(entry)
  }

  const handleContinueBattle = () => {
    if (activeBattlePath) {
      navigate(activeBattlePath)
    }
  }

  const handleEnterEntry = (entry: DungeonEntry | null) => {
    if (!entry) return

    if (activeBattlePath) {
      navigate(activeBattlePath)
      return
    }

    if (!entry.isUnlocked) {
      addToast({ message: entry.statusText || `需达到 Lv.${entry.unlockLevel} 方可涉入此地。`, type: 'info' })
      return
    }

    if (entry.isTemporarilyClosed) {
      addToast({ message: entry.closedHint ? `${entry.closedHint}，当前尚未轮到此局。` : '当前尚未到开启时辰。', type: 'info' })
      return
    }

    if (stamina < entry.staminaCost) {
      addToast({ message: '体力不足，先回主城调息片刻。', type: 'warning' })
      return
    }

    if (entry.maxAttempts !== undefined && (entry.attemptsRemaining ?? Math.max(0, entry.maxAttempts - (entry.attemptsUsed || 0))) <= 0) {
      addToast({
        message: entry.resetScope === 'daily' ? '今日次数已尽，待明日再试。' : '当前次数已尽，稍后再来。',
        type: 'warning',
      })
      return
    }

    if (entry.canEnter === false) {
      addToast({ message: entry.statusText || '当前条件尚未满足，暂不可进入。', type: 'warning' })
      return
    }

    setBattle({
      battleType: 'pve',
      stageId: entry.battleStageId,
      battleResult: null,
    })
    navigate('/battle/pve')
  }

  const handleOpenNextStage = () => {
    if (!mainlineOverview.nextStage) {
      addToast({ message: '当前主线章节已暂时收束，可回看旧关或静候新章。', type: 'info' })
      return
    }

    setSelectedChapterId(mainlineOverview.nextStage.chapterId)
    setSelectedEntry(mainlineOverview.nextStage)
  }

  const handleClaimChapterReward = (chapter: MainlineChapterEntry | null) => {
    if (!chapter) return

    if (!chapter.isCompleted) {
      addToast({ message: '尚未扫清此章全部关隘，章节奖匣仍未开启。', type: 'info' })
      return
    }

    if (!claimMainlineChapterReward(chapter.id)) {
      addToast({ message: '此章节奖匣已领取过。', type: 'info' })
      return
    }

    const rewardTotals = collectRewardTotals(chapter.chapterRewards)
    const progression = applyRewardTotalsToPlayer(rewardTotals)
    addToast({
      message: `${chapter.chapterLabel} 章节奖匣已入账${formatRewardTotals(rewardTotals) ? `，${formatRewardTotals(rewardTotals)}` : ''}${progression?.leveledUp ? ` · 升至 Lv.${progression.newLevel}` : ''}`,
      type: 'success',
      duration: 3800,
    })
  }

  const handleSweep = (entry: DungeonEntry | null) => {
    if (!entry) return

    if (!entry.canSweep || !entry.isCleared) {
      addToast({ message: '须先首通此关，方可一扫而过。', type: 'info' })
      return
    }

    if (!sweepUnlocked) {
      addToast({ message: '扫荡需于 Lv.31 开启。', type: 'info' })
      return
    }

    if (stamina < entry.staminaCost) {
      addToast({ message: '体力不足，无法继续扫荡。', type: 'warning' })
      return
    }

    if (!consumeDungeonSweep()) {
      addToast({ message: '今日扫荡次数已尽。', type: 'warning' })
      return
    }

    const rewardTotals = collectRewardTotals(entry.rewards)
    recordMainlineStageClear(entry.id, entry.stars || 1)
    const progression = applyRewardTotalsToPlayer(rewardTotals, -entry.staminaCost)
    addToast({
      message: `一扫而过，得 ${formatRewardLine(entry.rewards.slice(0, 2))}${formatRewardTotals(rewardTotals) ? ` · ${formatRewardTotals(rewardTotals)}` : ''}${progression?.leveledUp ? ` · 升至 Lv.${progression.newLevel}` : ''}`,
      type: 'success',
      duration: 3600,
    })
  }

  const chapterRewardPreview = selectedChapter?.chapterRewards || []
  const selectedEntryAttemptsUsed = selectedEntryDetail?.player_status.attempts_used ?? selectedEntry?.attemptsUsed ?? 0
  const selectedEntryMaxAttempts =
    selectedEntryDetail?.player_status.attempt_limit && selectedEntryDetail.player_status.attempt_limit > 0
      ? selectedEntryDetail.player_status.attempt_limit
      : selectedEntry?.maxAttempts
  const selectedEntryAttemptsRemaining =
    selectedEntryDetail?.player_status.attempts_remaining ?? selectedEntry?.attemptsRemaining
  const selectedEntryEnemyPreview = selectedEntryDetail
    ? buildEnemyPreview(selectedEntryDetail.enemies)
    : selectedEntry?.enemyPreview || '敌阵待探'
  const selectedEntryRewards = selectedEntryDetail
    ? buildBackendNormalRewards(selectedEntryDetail.rewards)
    : selectedEntry?.rewards || []
  const selectedEntryFirstClearRewards = selectedEntryDetail
    ? buildBackendFirstClearRewards(selectedEntryDetail.rewards)
    : selectedEntry?.firstClearRewards || []
  const selectedEntryDescription = selectedEntryDetail?.description || selectedEntry?.desc || ''
  const selectedEntrySubtitle = selectedEntryDetail?.player_status.current
    ? '当前推荐副本'
    : selectedEntry?.subtitle || ''
  const selectedEntryCanEnter = selectedEntryDetail?.player_status.can_enter ?? selectedEntry?.canEnter
  const selectedEntryClearCount = selectedEntryDetail?.player_status.clear_count ?? 0
  const selectedEntryIsCurrent = selectedEntryDetail?.player_status.current ?? selectedEntry?.isCurrent ?? false
  const selectedEntryUnlocked = selectedEntryDetail?.player_status.unlocked ?? selectedEntry?.isUnlocked ?? false
  const selectedEntryPrerequisiteCleared = selectedEntryDetail?.player_status.prerequisite_cleared
  const selectedEntryLevelEnough = selectedEntryDetail?.player_status.level_enough
  const selectedEntryServerStatus = !selectedEntryUnlocked
    ? '未解锁'
    : selectedEntryCanEnter
      ? '可进入'
      : selectedEntry?.isCleared
        ? '可回看'
        : '暂不可入'
  const selectedEntryStatusNotes = [
    selectedEntryIsCurrent ? '此关为当前推荐目标。' : '',
    selectedEntry?.prerequisite && selectedEntryPrerequisiteCleared === false
      ? `尚需先通关 ${formatStageReference(selectedEntry.prerequisite)}。`
      : '',
    typeof selectedEntryLevelEnough === 'boolean' && !selectedEntryLevelEnough
      ? `当前等级不足，需达到 Lv.${selectedEntry?.unlockLevel || 0}。`
      : '',
    selectedEntryCanEnter === false && selectedEntryUnlocked && selectedEntryMaxAttempts !== undefined && (selectedEntryAttemptsRemaining ?? 0) <= 0
      ? '今日挑战次数已耗尽。'
      : '',
  ].filter(Boolean)
  const selectedEntryId = selectedEntry?.id || 'selected-entry'

  const renderRemoteSection = (section: RemoteDungeonSection, entries: DungeonEntry[]) => {
    const copy = SECTION_BLOCK_COPY[section]
    const featuredEntry = entries.find((entry) => entry.isCurrent) || entries.find((entry) => entry.isUnlocked) || entries[0] || null

    return (
      <section className="dungeon-block">
        <div className="block-hero compact">
          <div>
            <div className="block-kicker">{copy.kicker}</div>
            <div className="block-title">{copy.title}</div>
            <div className="block-desc">{copy.desc}</div>
          </div>
          {featuredEntry && (
            <div className="block-meta">
              <span>{featuredEntry.stageLabel ? `当前关卡 ${featuredEntry.stageLabel}` : featuredEntry.title}</span>
              <strong>{featuredEntry.title}</strong>
            </div>
          )}
        </div>

        {isRemoteLoading && (
          <div className="block-hero compact">
            <div>
              <div className="block-title">正在调取副本情报</div>
              <div className="block-desc">门派情报正在汇总，解锁、次数与目标会随战报刷新。</div>
            </div>
          </div>
        )}

        {!isRemoteLoading && remoteError && (
          <div className="block-hero compact">
            <div>
              <div className="block-title">副本情报暂未送达</div>
              <div className="block-desc">{remoteError}</div>
            </div>
            <button type="button" className="btn-secondary" onClick={() => void refreshDungeonData()}>
              重新探查
            </button>
          </div>
        )}

        {!isRemoteLoading && !remoteError && entries.length === 0 && (
          <div className="block-hero compact">
            <div>
              <div className="block-title">当前暂无可展示关隘</div>
              <div className="block-desc">这一脉关隘暂未开放，待江湖传闻更新后会在此出现。</div>
            </div>
          </div>
        )}

        {!isRemoteLoading && !remoteError && entries.length > 0 && (
          <div className="entry-list">
            {entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`entry-card ${entry.isUnlocked ? '' : 'locked'} ${entry.isCurrent ? 'current-target' : ''}`}
                onClick={() => openEntry(entry)}
              >
                <div className="entry-topline">
                  <span className="entry-title">{entry.title}</span>
                  <span className="entry-attempts">
                    {entry.maxAttempts !== undefined
                      ? `${entry.attemptsRemaining ?? Math.max(0, entry.maxAttempts - (entry.attemptsUsed || 0))}/${entry.maxAttempts} 次`
                      : entry.stageLabel || '常驻'}
                  </span>
                </div>
                <div className="entry-subtitle">
                  {entry.stageLabel ? `${entry.stageLabel} · ${entry.subtitle}` : entry.subtitle}
                </div>
                <div className="entry-desc">{entry.desc}</div>
                <div className="entry-meta">
                  <span>{`耗体 ${entry.staminaCost}`}</span>
                  <span>{entry.statusText}</span>
                </div>
                <div className="reward-preview">{formatRewardLine(entry.rewards)}</div>
                {entry.refreshLabel && <div className="entry-schedule">{entry.refreshLabel}</div>}
              </button>
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <div className="dungeon-panel">
      <div className="dungeon-header">
        <button className="dungeon-back-btn" type="button" onClick={() => navigate('/')}>
          <span className="dungeon-back-icon">←</span>
        </button>
        <div className="dungeon-header-meta">
          <div className="dungeon-header-kicker">单人副本</div>
          <div className="dungeon-header-title">关隘历练</div>
          <div className="dungeon-header-subline">
            <span>{`Lv.${playerLevel}`}</span>
            <span>{`体力 ${stamina}/${maxStamina}`}</span>
            <span>{sweepUnlocked ? `扫荡 ${dungeon.sweepRemaining}/3` : '扫荡未开'}</span>
          </div>
        </div>
        <div className="dungeon-stamina-pill">{`${stamina}/${maxStamina}`}</div>
      </div>

      <button className="coop-entry-banner" type="button" onClick={() => navigate('/coop')}>
        <span>组队副本</span>
        <span>群侠接力 · 攻坚大厅 · 共削首领气血</span>
      </button>

      {activeBattlePath && (
        <button className="resume-banner" type="button" onClick={handleContinueBattle}>
          <span>旧局未了</span>
          <span>前往续上次历练</span>
        </button>
      )}

      <div className="dungeon-section-tabs">
        {SECTION_TABS.map((tab) => {
          const isActive = currentSection === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              className={`section-tab ${isActive ? 'active' : ''}`}
              onClick={() => setCurrentSection(tab.key)}
            >
              <span className="section-tab-glyph">{tab.glyph}</span>
              <span className="section-tab-copy">
                <strong>{tab.label}</strong>
                <small>{tab.desc}</small>
              </span>
              <span className="section-tab-stat">{sectionStats[tab.key]}</span>
            </button>
          )
        })}
      </div>

      <div className="dungeon-scroll">
        {currentSection === 'mainline' && (
          <section className="dungeon-block mainline-block">
            {isRemoteLoading && (
              <div className="block-hero compact">
                <div>
                  <div className="block-kicker">主线情报</div>
                  <div className="block-title">正在同步章节进度</div>
                  <div className="block-desc">主线章节、当前关卡与解锁状态会随江湖战报刷新。</div>
                </div>
              </div>
            )}

            {!isRemoteLoading && remoteError && (
              <div className="block-hero compact">
                <div>
                  <div className="block-kicker">主线情报</div>
                  <div className="block-title">主线战报暂未送达</div>
                  <div className="block-desc">{remoteError}</div>
                </div>
                <button type="button" className="btn-secondary" onClick={() => void refreshDungeonData()}>
                  重新探查
                </button>
              </div>
            )}

            {!isRemoteLoading && !remoteError && (
              <>
                <div className="mainline-overview-card">
                  <div className="mainline-overview-copy">
                    <div>
                      <div className="block-kicker">主线总览</div>
                      <div className="block-title">
                        {mainlineOverview.currentChapter
                          ? `${mainlineOverview.currentChapter.chapterLabel} · ${mainlineOverview.currentChapter.name}`
                          : '江湖正待启程'}
                      </div>
                      <div className="block-desc">
                        {mainlineOverview.currentChapter?.storyGoal || '主线尚未展开，先整备阵容再启程。'}
                      </div>
                    </div>
                    <button type="button" className="btn-gold mainline-overview-btn" onClick={handleOpenNextStage}>
                      {mainlineOverview.nextStage ? '查看下一关' : '回看章节'}
                    </button>
                  </div>

                  <div className="mainline-overview-stats">
                    <div className="overview-stat-card">
                      <span>推进关卡</span>
                      <strong>{`${mainlineOverview.clearedStages}/${mainlineOverview.totalStages}`}</strong>
                    </div>
                    <div className="overview-stat-card">
                      <span>星数进度</span>
                      <strong>{`${mainlineOverview.earnedStars}/${mainlineOverview.totalStars}`}</strong>
                    </div>
                    <div className="overview-stat-card">
                      <span>已通章节</span>
                      <strong>{`${mainlineOverview.completedChapters}/${mainlineChapters.length}`}</strong>
                    </div>
                    <div className="overview-stat-card emphasis">
                      <span>下一目标</span>
                      <strong>
                        {mainlineOverview.nextStage?.stageLabel
                          ? `${mainlineOverview.nextStage.stageLabel} ${mainlineOverview.nextStage.title}`
                          : '静候新章'}
                      </strong>
                    </div>
                  </div>

                  <div className="mainline-overview-track">
                    {mainlineChapters.map((chapter) => (
                      <button
                        key={chapter.id}
                        type="button"
                        className={`overview-chapter-node ${selectedChapter?.id === chapter.id ? 'active' : ''} ${chapter.isCompleted ? 'completed' : ''} ${chapter.isUnlocked ? '' : 'locked'}`}
                        onClick={() => setSelectedChapterId(chapter.id)}
                      >
                        <span>{chapter.chapterLabel}</span>
                        <strong>{chapter.name}</strong>
                        <small>
                          {chapter.isUnlocked
                            ? `${chapter.clearedCount}/${chapter.totalCount} 关`
                            : `Lv.${chapter.unlockLevel} 开启`}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedChapter && (
              <>
                <div className="block-hero chapter-hero">
                  <div className="chapter-hero-top">
                    <div>
                      <div className="block-kicker">{selectedChapter.chapterLabel}</div>
                      <div className="block-title">{selectedChapter.name}</div>
                      <div className="block-desc">{selectedChapter.subtitle}</div>
                    </div>
                    <div className={`chapter-status-badge ${selectedChapter.isCompleted ? 'completed' : 'progress'}`}>
                      {selectedChapter.isCompleted ? '本章扫清' : '仍在推进'}
                    </div>
                  </div>

                  <div className="block-meta">
                    <span>{selectedChapter.desc}</span>
                    <strong>{selectedChapter.storyGoal}</strong>
                  </div>

                  <div className="chapter-progress-strip">
                    {selectedChapter.stages.map((stage) => (
                      <button
                        key={`${selectedChapter.id}-${stage.id}`}
                        type="button"
                        className={`chapter-progress-node ${stage.isCleared ? 'cleared' : ''} ${stage.isNextTarget ? 'next' : ''} ${stage.isUnlocked ? '' : 'locked'}`}
                        onClick={() => openEntry(stage)}
                      >
                        <span>{stage.stageLabel}</span>
                        <strong>{stage.stars ? `${stage.stars}★` : stage.isUnlocked ? '未通' : '未解'}</strong>
                      </button>
                    ))}
                  </div>

                  <div className="chapter-insight-grid">
                    <div className="chapter-insight-card">
                      <span>章节完成</span>
                      <strong>{`${selectedChapter.clearedCount}/${selectedChapter.totalCount}`}</strong>
                      <small>{selectedChapter.nextStage ? `下一关：${selectedChapter.nextStage.stageLabel}` : '全章已通'}</small>
                    </div>
                    <div className="chapter-insight-card">
                      <span>星数收集</span>
                      <strong>{`${selectedChapter.earnedStars}/${selectedChapter.totalStars}`}</strong>
                      <small>{selectedChapter.isCompleted ? '可回头补星' : '三星更利于收集'}</small>
                    </div>
                    <div className="chapter-insight-card">
                      <span>章末奖匣</span>
                      <strong>{selectedChapter.chapterRewardClaimed ? '已领取' : '待开启'}</strong>
                      <small>{selectedChapter.isCompleted ? '扫清全部关隘即可入账' : '需通关全章'}</small>
                    </div>
                  </div>

                  <div className="chapter-reward-strip">
                    {chapterRewardPreview.map((reward) => (
                      <span
                        key={`${selectedChapter.id}-chapter-reward-${reward.label}-${reward.value}`}
                        className={`reward-chip ${rewardToneClass(reward.tone)}`}
                      >
                        {`${resolveRewardText(reward.label)} ${resolveRewardText(reward.value)}`}
                      </span>
                    ))}
                  </div>

                  <div className="chapter-action-row">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleClaimChapterReward(selectedChapter)}
                      disabled={!selectedChapter.isCompleted || selectedChapter.chapterRewardClaimed}
                    >
                      {selectedChapter.chapterRewardClaimed ? '章节奖匣已领' : '领取章节奖匣'}
                    </button>
                    <button
                      type="button"
                      className="btn-gold"
                      onClick={() => openEntry(selectedChapter.nextStage || selectedChapter.stages[selectedChapter.stages.length - 1])}
                    >
                      {selectedChapter.nextStage ? `前往 ${selectedChapter.nextStage.stageLabel}` : '回看章末关'}
                    </button>
                  </div>
                </div>

                <div className="stage-grid">
                  {selectedChapter.stages.map((stage) => (
                    <button
                      key={stage.id}
                      type="button"
                      className={`stage-card ${stage.isCleared ? 'cleared' : ''} ${!stage.isUnlocked ? 'locked' : ''} ${stage.isNextTarget ? 'current-target' : ''} ${stage.stageType === 'boss' ? 'boss-stage' : ''}`}
                      onClick={() => openEntry(stage)}
                    >
                      <div className="stage-card-top">
                        <span className="stage-label">{stage.stageLabel}</span>
                        <span className={`difficulty-tag ${stage.stageType}`}>
                          {stage.difficultyLabel}
                        </span>
                      </div>
                      <div className="stage-name">{stage.title}</div>
                      <div className="stage-desc">{stage.subtitle}</div>
                      <div className="stage-meta-line">
                        <span>{`推举 Lv.${stage.recommendedLevel}`}</span>
                        <span>{`战力 ${stage.recommendedPower}`}</span>
                      </div>
                      <div className="reward-preview">{formatRewardLine(stage.rewards)}</div>
                      <div className="stage-bottom">
                        <span>{`耗体 ${stage.staminaCost}`}</span>
                        <span>
                          {stage.isCleared
                            ? `★`.repeat(stage.stars || 0)
                            : stage.isNextTarget
                              ? '下一战'
                              : stage.statusText}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
                )}
              </>
            )}
          </section>
        )}

        {currentSection === 'elite' && renderRemoteSection('elite', eliteEntries)}
        {currentSection === 'daily' && renderRemoteSection('daily', dailyEntries)}
        {currentSection === 'boss' && renderRemoteSection('boss', bossEntries)}
        {currentSection === 'challenge' && renderRemoteSection('challenge', challengeEntries)}
      </div>

      {selectedEntry && (
        <div className="entry-sheet-overlay" onClick={() => setSelectedEntry(null)}>
          <div className="entry-sheet" onClick={(event) => event.stopPropagation()}>
            <div className="entry-sheet-header">
              <div>
                <div className="sheet-kicker">{selectedEntry.sectionLabel || SECTION_TABS.find((tab) => tab.key === selectedEntry.section)?.label}</div>
                <div className="sheet-title">
                  {selectedEntry.stageLabel ? `${selectedEntry.stageLabel} · ${selectedEntry.title}` : selectedEntry.title}
                </div>
                <div className="sheet-subtitle">{selectedEntrySubtitle}</div>
              </div>
              <button type="button" className="sheet-close" onClick={() => setSelectedEntry(null)}>
                ×
              </button>
            </div>

            <div className="sheet-grid">
              <div className="sheet-stat">
                <span>耗体</span>
                <strong>{selectedEntry.staminaCost}</strong>
              </div>
              <div className="sheet-stat">
                <span>推举等级</span>
                <strong>{`Lv.${selectedEntry.recommendedLevel}`}</strong>
              </div>
              <div className="sheet-stat">
                <span>推举战力</span>
                <strong>{selectedEntry.recommendedPower}</strong>
              </div>
              <div className="sheet-stat">
                <span>敌阵</span>
                <strong>{selectedEntryEnemyPreview}</strong>
              </div>
            </div>

            {selectedEntryMaxAttempts !== undefined && (
              <div className="sheet-note">
                {`${selectedEntry.refreshLabel || getResetScopeLabel(selectedEntry.resetScope, clock) || '每日重置'} · 今日尚余 ${selectedEntryAttemptsRemaining ?? Math.max(0, selectedEntryMaxAttempts - selectedEntryAttemptsUsed)}/${selectedEntryMaxAttempts} 次`}
              </div>
            )}

            {selectedEntry.isTemporarilyClosed && selectedEntry.closedHint && (
              <div className="sheet-note">
                {`${selectedEntry.closedHint}，请待轮换开启后再来。`}
              </div>
            )}

            {selectedEntryStatusNotes.map((note) => (
              <div key={`${selectedEntryId}-${note}`} className="sheet-note emphasis">
                {note}
              </div>
            ))}

            {selectedEntry.section !== 'mainline' && isEntryDetailLoading && (
              <div className="sheet-note">正在探查此关敌阵与掉落情报。</div>
            )}

            {selectedEntry.section !== 'mainline' && entryDetailError && (
              <div className="sheet-note">{entryDetailError}</div>
            )}

            {selectedEntry.section === 'mainline' && (
              <div className="sheet-section">
                <div className="sheet-section-title">星级评定</div>
                <div className="sheet-copy">
                  {getStarObjectives().map((objective) => (
                    <div key={`${selectedEntry.id}-${objective}`}>{objective}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="sheet-section">
              <div className="sheet-section-title">当前战况</div>
              <div className="sheet-grid status-grid">
                <div className="sheet-stat">
                  <span>战局判定</span>
                  <strong>{selectedEntryServerStatus}</strong>
                </div>
                <div className="sheet-stat">
                  <span>通关记录</span>
                  <strong>{selectedEntryClearCount > 0 ? `${selectedEntryClearCount} 次` : '未通关'}</strong>
                </div>
                <div className="sheet-stat">
                  <span>当前目标</span>
                  <strong>{selectedEntryIsCurrent ? '是' : '否'}</strong>
                </div>
                <div className="sheet-stat">
                  <span>前置条件</span>
                  <strong>
                    {selectedEntry?.prerequisite
                      ? `${selectedEntryPrerequisiteCleared === false ? '未完成' : '已满足'}`
                      : '无要求'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="sheet-section">
              <div className="sheet-section-title">关隘说明</div>
              <div className="sheet-copy">{selectedEntryDescription}</div>
            </div>

            <div className="sheet-section">
              <div className="sheet-section-title">通关可得</div>
              <div className="reward-grid">
                {selectedEntryRewards.map((reward) => (
                  <div key={`${selectedEntry.id}-${reward.label}-${reward.value}`} className={`reward-card ${rewardToneClass(reward.tone)}`}>
                    <span>{resolveRewardText(reward.label)}</span>
                    <strong>{resolveRewardText(reward.value)}</strong>
                  </div>
                ))}
                {!selectedEntryRewards.length && (
                  <div className="reward-card">
                    <span>副本掉落</span>
                    <strong>以战斗结算为准</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="sheet-section">
              <div className="sheet-section-title">首通之赏</div>
              <div className="reward-grid">
                {selectedEntryFirstClearRewards.map((reward) => (
                  <div key={`${selectedEntry.id}-first-${reward.label}-${reward.value}`} className={`reward-card first ${rewardToneClass(reward.tone)}`}>
                    <span>{resolveRewardText(reward.label)}</span>
                    <strong>{resolveRewardText(reward.value)}</strong>
                  </div>
                ))}
                {!selectedEntryFirstClearRewards.length && (
                  <div className="reward-card first">
                    <span>首通奖励</span>
                    <strong>首次通关后结算</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="sheet-actions">
              {selectedEntry.section === 'mainline' && selectedEntry.isCleared && (
                <button type="button" className="btn-secondary" onClick={() => handleSweep(selectedEntry)}>
                  {sweepUnlocked ? `一扫而过 (${dungeon.sweepRemaining}/3)` : '扫荡未开'}
                </button>
              )}
              <button
                type="button"
                className="btn-gold"
                disabled={(!canEnterEntry({ ...selectedEntry, canEnter: selectedEntryCanEnter }) && !activeBattlePath) || isEntryDetailLoading}
                onClick={() => handleEnterEntry(selectedEntry)}
              >
                {activeBattlePath
                  ? '续上旧局'
                  : selectedEntry.isCleared
                    ? '再入此关'
                    : '前往历练'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
