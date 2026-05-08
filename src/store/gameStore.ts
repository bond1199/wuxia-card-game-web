import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// 连接状态（与 websocket.ts 保持一致）
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

// ============ 类型定义 ============

// 侠客品质
export type Quality = 'legendary' | 'epic' | 'rare' | 'common' | 'uncommon'

// 侠客
export interface Hero {
  id: string | number
  configId?: string
  name: string
  title?: string
  quality: Quality
  qualityNum?: number
  qualityName?: string
  qualityColor?: string
  stars: number
  level: number
  exp: number
  expToNext?: number
  fragments?: number
  levelUpCost?: unknown
  level_up_cost?: unknown
  upgradeCost?: unknown
  upgrade_cost?: unknown
  starUpCost?: unknown
  star_up_cost?: unknown
  nextUpgrade?: unknown
  next_upgrade?: unknown
  nextStar?: unknown
  next_star?: unknown
  // 属性（支持两种格式）
  hp?: number
  atk?: number
  def?: number
  spd?: number
  stats?: {
    hp: number
    atk: number
    def: number
    spd: number
    crit: number
  }
  martials: number[]
  equippedMartials?: string[]
  story?: string
  imagePath?: string
  equippedSkinId?: string
  exclusiveMartialId?: string
  acupointOpened?: Record<string, number>
}

// 武功
export interface Martial {
  id: string | number
  configId?: string
  name: string
  type: 'internal' | 'external' | 'instant_damage' | 'delayed_damage' | 'heal' | 'buff' | 'debuff'
  quality: Quality
  qualityNum?: number
  qualityName?: string
  qualityColor?: string
  level?: number
  rank?: number
  exp?: number
  expToNext?: number
  stars: number
  owned: number
  effects: Record<string, number>
  skill: string
  desc: string
  neiliCost?: number
  neiliRecover?: number
  imagePath?: string
  acupoints?: Array<{ id: string; name: string; attrType?: string; value?: number; valueUnit?: string }>
  acupointOpened?: Record<string, boolean | number>
  enlightened?: boolean
}

// 玩家（兼容后端返回的字段）
export interface Player {
  id: string | number
  name: string
  displayName?: string
  nickName?: string  // 后端返回 nick_name
  avatar?: string
  avatarType?: 'preset' | 'url'
  title?: string
  level: number
  exp: number
  expToNext?: number  // 升级所需经验
  vip: number
  diamond: number
  gold: number
  stamina: number
  maxStamina: number
  staminaRecoverAt?: number
  lastNicknameChangeAt?: number
  lastAvatarChangeAt?: number
  nextProfileEditableAt?: number
  currentDeckId?: string
}

// 阵容
export interface Formation {
  slots: (string | number | null)[]
  name: string
  martialAssignment?: Record<string, string[]> // 侠客ID -> 武功ID列表
}

// 抽卡相关
export interface GachaPool {
  id: string
  name: string
  type: 'limited' | 'standard'
  cost: number
  currency: 'diamond' | 'gold'
}

export interface GachaResult {
  hero?: Hero
  martial?: Martial
  duplicate?: boolean
  compensation?: number
}

export interface GachaState {
  pityCount: number
  pityLimit: number
  lastPullTime: number
  pullHistory: GachaResult[]
}

// PVP
export type RankTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'grandmaster'

export interface PvpState {
  tier: RankTier
  rank: number
  stars: number
  winCount: number
  loseCount: number
  isMatching: boolean
  opponent: {
    id: number
    name: string
    tier: RankTier
    rank: number
    heroes: Hero[]
  } | null
  battleId: string | null
}

// 帮派
export interface GuildMember {
  id: number
  name: string
  role: 'leader' | 'elder' | 'member'
  contribution: number
  lastActive: number
}

export interface Guild {
  id: number
  name: string
  level: number
  memberCount: number
  maxMembers: number
  leaderId: number
  leaderName: string
  members: GuildMember[]
  notice: string
  contribution: number
  rank: number
}

// 活动与任务
export interface DailyTask {
  id: string | number
  type: 'battle' | 'collect' | 'social' | 'growth'
  name: string
  desc: string
  target: number
  progress: number
  reward: { type: 'diamond' | 'gold' | 'item'; count: number }
  claimed: boolean
}

export interface SignInReward {
  day: number
  rewards: { type: 'diamond' | 'gold' | 'item'; count: number }[]
  claimed: boolean
}

export interface ActivityState {
  signedToday: boolean
  signInRewards: SignInReward[]
  currentSignDay: number
  dailyTasks: DailyTask[]
  refreshTime: number
}

export interface MainlineStageProgress {
  stageId: string
  stars: number
  cleared: boolean
  clearCount: number
  firstClearedAt?: number
  lastClearedAt?: number
}

export interface DungeonState {
  mainlineProgress: Record<string, MainlineStageProgress>
  claimedChapterRewards: string[]
  dailyProgress: Record<string, { clearCount: number; attemptsUsed: number; firstClearedAt?: number; lastClearedAt?: number }>
  limitedProgress: Record<string, { clearCount: number; attemptsUsed: number; firstClearedAt?: number; lastClearedAt?: number }>
  tower: {
    currentFloor: number
    highestFloor: number
    totalStars: number
  }
  sweepRemaining: number
}

// 商店
export interface ShopProduct {
  id: number
  name: string
  desc: string
  price: number
  currency: 'diamond' | 'gold'
  limitType: 'none' | 'daily' | 'weekly'
  limitCount: number
  purchasedCount: number
  category: 'hero' | 'martial' | 'item' | 'currency'
}

// 战斗
export interface BattleUnit {
  id: number
  instanceId?: string
  configId?: string
  imagePath?: string
  martials?: any[]
  martialManifest?: any[]
  isBoss?: boolean
  heroId: number
  name: string
  hp: number
  maxHp: number
  atk: number
  def: number
  spd: number
  crit: number
  quality: Quality
  isPlayer: boolean
}

export interface BattleHandCard {
  id: number
  martialId: string  // 武功配置ID
  ownerHeroId?: string
  imagePath?: string
  name: string
  cost: number
  desc: string
  quality: Quality
  type: 'attack' | 'defense' | 'support'
  targetSide?: 'ally' | 'enemy'
  value: number
}

export interface BattleState {
  battleId: string | null
  battleType: 'pve' | 'pvp' | 'coop' | 'boss'
  stageId: string | number | null
  round: number
  maxRounds: number
  isPlayerTurn: boolean
  turnTimeLeft: number
  turn?: number  // PVP 当前回合数
  playerCurrentNeili: number
  playerStartNeili: number
  playerMaxNeili: number
  enemyCurrentNeili: number
  enemyStartNeili: number
  enemyMaxNeili: number
  playerUnits: BattleUnit[]
  enemyUnits: BattleUnit[]
  handCards: BattleHandCard[]
  battleResult: 'win' | 'lose' | 'draw' | null
  isAutoBattle: boolean
}

// UI状态
export interface Toast {
  id: string
  message: string
  type: 'success' | 'error' | 'info' | 'warning'
  duration?: number
}

export interface BackendServiceState {
  apiReachable: boolean
  lastApiError: string | null
  lastApiFailureAt?: number
}

export type ChatChannel = 'world' | 'guild' | 'system'

export interface ChatMessage {
  id: string
  channel: ChatChannel
  target_id?: string
  sender_id: string
  sender_name: string
  content: string
  create_time: string
}

export interface ChatState {
  activeChannel: ChatChannel
  messagesByChannel: Record<ChatChannel, ChatMessage[]>
  unreadByChannel: Record<ChatChannel, number>
  loading: boolean
  error: string | null
}

// ============ 游戏状态定义 ============
interface GameState {
  // 登录状态
  isLoggedIn: boolean
  _hydrated: boolean
  token: string | null
  refreshToken: string | null // 刷新 Token

  // 网络连接状态
  connectionState: ConnectionState

  // 玩家数据
  player: Player | null

  // 侠客数据
  heroes: Hero[]
  selectedHeroId: number | string | null

  // 武功数据
  martials: Martial[]

  // 阵容
  formation: Formation

  // 抽卡数据
  gacha: GachaState

  // PVP数据
  pvp: PvpState

  // 帮派数据
  guild: Guild | null

  // 活动数据
  activity: ActivityState

  // 副本数据
  dungeon: DungeonState

  // 商店数据
  shopProducts: ShopProduct[]

  // 战斗数据
  battle: BattleState

  // 聊天数据
  chat: ChatState

  // UI状态
  currentPanel: string
  isLoading: boolean
  error: string | null
  toasts: Toast[]
  backendService: BackendServiceState

  // ============ Actions ============
  // 登录相关 - player 参数可以是后端返回的原始数据
  login: (token: string, player: Partial<Player>, refreshToken?: string) => void
  logout: () => void

  // 玩家
  setPlayer: (player: Partial<Player>) => void

  // 侠客
  setHeroes: (heroes: Hero[]) => void
  selectHero: (id: number | string | null) => void
  updateHero: (id: number | string, data: Partial<Hero>) => void

  // 武功
  setMartials: (martials: Martial[]) => void

  // 阵容
  setFormation: (formation: Formation) => void

  // 抽卡
  setGachaPity: (count: number) => void
  addGachaResult: (result: GachaResult) => void
  resetGacha: () => void

  // PVP
  setPvpMatching: (matching: boolean) => void
  setPvpOpponent: (opponent: PvpState['opponent']) => void
  setPvpBattleId: (battleId: string | null) => void
  updatePvpRank: (tier: RankTier, rank: number, stars: number) => void

  // 帮派
  setGuild: (guild: Guild | null) => void
  updateGuild: (data: Partial<Guild>) => void

  // 活动
  setSignIn: (signed: boolean, day: number) => void
  setDailyTasks: (tasks: DailyTask[]) => void
  claimTaskReward: (taskId: string | number) => void

  // 副本
  recordMainlineStageClear: (stageId: string, stars: number) => { firstClear: boolean }
  claimMainlineChapterReward: (chapterId: string) => boolean
  recordSideDungeonClear: (category: 'daily' | 'limited', dungeonId: string, won?: boolean) => { firstClear: boolean; attemptsUsed: number; clearCount: number }
  recordTowerProgress: (floor: number, stars: number) => { newHighest: boolean; highestFloor: number; currentFloor: number }
  consumeDungeonSweep: () => boolean
  restoreDungeonSweeps: (count?: number) => void

  // 商店
  setShopProducts: (products: ShopProduct[]) => void
  updateProductPurchase: (productId: number, count: number) => void

  // 战斗
  setBattle: (battle: Partial<BattleState>) => void
  startBattle: (battleId: string, battleType: BattleState['battleType'], stageId?: string | number) => void
  endBattle: (result: BattleState['battleResult']) => void
  clearBattle: () => void
  updateBattleUnit: (unitId: number, hp: number) => void
  setBattleCards: (cards: BattleHandCard[]) => void

  // 聊天
  setChatActiveChannel: (channel: ChatChannel) => void
  setChatMessages: (channel: ChatChannel, messages: ChatMessage[]) => void
  appendChatMessage: (message: ChatMessage) => void
  clearChatUnread: (channel: ChatChannel) => void
  setChatLoading: (loading: boolean) => void
  setChatError: (error: string | null) => void

  // UI
  setCurrentPanel: (panel: string) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void

  // 网络
  setConnectionState: (state: ConnectionState) => void
  setRefreshToken: (token: string | null) => void
  setApiReachable: (reachable: boolean, message?: string | null) => void
}

// 初始抽卡状态
const initialGachaState: GachaState = {
  pityCount: 0,
  pityLimit: 70,
  lastPullTime: 0,
  pullHistory: []
}

// 初始PVP状态
const initialPvpState: PvpState = {
  tier: 'bronze',
  rank: 1,
  stars: 0,
  winCount: 0,
  loseCount: 0,
  isMatching: false,
  opponent: null,
  battleId: null
}

// 初始活动状态
const initialActivityState: ActivityState = {
  signedToday: false,
  signInRewards: Array.from({ length: 7 }, (_, i) => ({
    day: i + 1,
    rewards: [
      { type: 'gold', count: 100 * (i + 1) },
      { type: 'diamond', count: i < 3 ? 0 : 10 }
    ],
    claimed: false
  })),
  currentSignDay: 0,
  dailyTasks: [],
  refreshTime: 0
}

const initialDungeonState: DungeonState = {
  mainlineProgress: {},
  claimedChapterRewards: [],
  dailyProgress: {},
  limitedProgress: {},
  tower: {
    currentFloor: 1,
    highestFloor: 0,
    totalStars: 0,
  },
  sweepRemaining: 3,
}

// 初始战斗状态
const initialBattleState: BattleState = {
  battleId: null,
  battleType: 'pve',
  stageId: null,
  round: 1,
  maxRounds: 10,
  isPlayerTurn: true,
  turnTimeLeft: 10,
  playerCurrentNeili: 5,
  playerStartNeili: 5,
  playerMaxNeili: 10,
  enemyCurrentNeili: 5,
  enemyStartNeili: 5,
  enemyMaxNeili: 10,
  playerUnits: [],
  enemyUnits: [],
  handCards: [],
  battleResult: null,
  isAutoBattle: false
}

const initialBackendServiceState: BackendServiceState = {
  apiReachable: true,
  lastApiError: null,
  lastApiFailureAt: undefined,
}

const initialChatMessages: Record<ChatChannel, ChatMessage[]> = {
  world: [],
  guild: [],
  system: [],
}

const initialChatUnread: Record<ChatChannel, number> = {
  world: 0,
  guild: 0,
  system: 0,
}

const initialChatState: ChatState = {
  activeChannel: 'world',
  messagesByChannel: initialChatMessages,
  unreadByChannel: initialChatUnread,
  loading: false,
  error: null,
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

const pickDefined = <T>(...values: Array<T | null | undefined>): T | undefined =>
  values.find((value) => value !== undefined && value !== null)

function mergePersistedState(currentState: GameState, persistedState: unknown): GameState {
  const persisted = (persistedState || {}) as Partial<GameState>

  return {
    ...currentState,
    ...persisted,
    formation: {
      ...currentState.formation,
      ...(persisted.formation || {}),
    },
    gacha: {
      ...initialGachaState,
      ...(persisted.gacha || {}),
    },
    pvp: {
      ...initialPvpState,
      ...(persisted.pvp || {}),
    },
    dungeon: {
      ...initialDungeonState,
      ...(persisted.dungeon || {}),
      claimedChapterRewards: persisted.dungeon?.claimedChapterRewards || initialDungeonState.claimedChapterRewards,
    },
    battle: {
      ...initialBattleState,
      ...(persisted.battle || {}),
    },
    chat: {
      ...initialChatState,
      ...(persisted.chat || {}),
      messagesByChannel: {
        ...initialChatMessages,
        ...(persisted.chat?.messagesByChannel || {}),
      },
      unreadByChannel: {
        ...initialChatUnread,
        ...(persisted.chat?.unreadByChannel || {}),
      },
    },
  }
}

const normalizeTimestamp = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === '') {
    return undefined
  }

  if (typeof value === 'number') {
    return value > 1e12 ? value : value * 1000
  }

  if (typeof value === 'string') {
    const asNumber = Number(value)
    if (!Number.isNaN(asNumber) && value.trim() !== '') {
      return asNumber > 1e12 ? asNumber : asNumber * 1000
    }

    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? undefined : parsed
  }

  return undefined
}

const inferPlayerTitle = (level: number, vip: number, fallback?: string) => {
  if (fallback) {
    return fallback
  }

  if (vip > 0) {
    return `VIP ${vip} 江湖贵客`
  }

  if (level >= 40) {
    return '名震一方'
  }

  if (level >= 20) {
    return '初露锋芒'
  }

  return '初入江湖'
}

const normalizePlayerData = (
  player: Partial<Player> & Record<string, any>,
  fallback?: Player | null
): Player => {
  const displayName = String(
    pickDefined(
      player.displayName,
      player.display_name,
      player.nickName,
      player.nick_name,
      player.name,
      fallback?.displayName,
      fallback?.nickName,
      fallback?.name,
      '侠客'
    )
  )
  const avatar = pickDefined(
    player.avatar,
    player.avatarUrl,
    player.avatar_url,
    fallback?.avatar,
    ''
  )
  const avatarType = pickDefined<'preset' | 'url'>(
    player.avatarType,
    player.avatar_type,
    avatar && /^https?:\/\//.test(String(avatar)) ? 'url' : undefined,
    avatar && String(avatar).startsWith('/') ? 'url' : undefined,
    fallback?.avatarType,
    'preset'
  )
  const lastNicknameChangeAt = normalizeTimestamp(
    pickDefined(player.lastNicknameChangeAt, player.last_nickname_change_at, fallback?.lastNicknameChangeAt)
  )
  const lastAvatarChangeAt = normalizeTimestamp(
    pickDefined(player.lastAvatarChangeAt, player.last_avatar_change_at, fallback?.lastAvatarChangeAt)
  )
  const inferredNextEditableAt = [lastNicknameChangeAt, lastAvatarChangeAt]
    .filter((value): value is number => typeof value === 'number')
    .reduce<number | undefined>((latest, current) => {
      if (latest === undefined) {
        return current
      }
      return current > latest ? current : latest
    }, undefined)

  const level = Number(pickDefined(player.level, fallback?.level, 1))
  const vip = Number(pickDefined(player.vip, fallback?.vip, 0))

  return {
    id: pickDefined(player.id, player.playerId, player.player_id, fallback?.id, '') as string | number,
    name: displayName,
    displayName,
    nickName: displayName,
    avatar: avatar ? String(avatar) : '',
    avatarType,
    title: inferPlayerTitle(
      level,
      vip,
      pickDefined(player.title, player.player_title, fallback?.title)
    ),
    level,
    exp: Number(pickDefined(player.exp, fallback?.exp, 0)),
    expToNext: Number(pickDefined(player.expToNext, player.exp_to_next, fallback?.expToNext, 100)),
    vip,
    diamond: Number(pickDefined(player.diamond, fallback?.diamond, 0)),
    gold: Number(pickDefined(player.gold, fallback?.gold, 0)),
    stamina: Number(pickDefined(player.stamina, fallback?.stamina, 0)),
    maxStamina: Number(pickDefined(player.maxStamina, player.max_stamina, fallback?.maxStamina, 150)),
    staminaRecoverAt: normalizeTimestamp(
      pickDefined(player.staminaRecoverAt, player.stamina_recover_at, fallback?.staminaRecoverAt)
    ),
    lastNicknameChangeAt,
    lastAvatarChangeAt,
    nextProfileEditableAt: normalizeTimestamp(
      pickDefined(
        player.nextProfileEditableAt,
        player.next_profile_editable_at,
        fallback?.nextProfileEditableAt,
        inferredNextEditableAt ? inferredNextEditableAt + THIRTY_DAYS_MS : undefined
      )
    ),
    currentDeckId: pickDefined(player.currentDeckId, player.current_deck_id, fallback?.currentDeckId)
  }
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      // ============ 初始状态 ============
      isLoggedIn: false,
      _hydrated: false,
      token: null,
      refreshToken: null,
      connectionState: 'disconnected',
      player: null,
      heroes: [],
      selectedHeroId: null,
      martials: [],
      formation: {
        slots: [null, null, null],
        name: '默认阵容'
      },
      gacha: initialGachaState,
      pvp: initialPvpState,
      guild: null,
      activity: initialActivityState,
      dungeon: initialDungeonState,
      shopProducts: [],
      battle: initialBattleState,
      chat: initialChatState,
      currentPanel: 'main',
      isLoading: false,
      error: null,
      toasts: [],
      backendService: initialBackendServiceState,

      // ============ Actions ============
      // 登录 - 兼容后端返回的字段
      login: (token, player, refreshToken?: string) => {
        const mappedPlayer = normalizePlayerData(player)
        
        set({
          isLoggedIn: true,
          token,
          refreshToken: refreshToken || null,
          player: mappedPlayer
        })
      },

      logout: () => {
        localStorage.removeItem('playerId')
        set({
          isLoggedIn: false,
          token: null,
          refreshToken: null,
          player: null,
          heroes: [],
          martials: [],
          gacha: initialGachaState,
          pvp: initialPvpState,
          guild: null,
          activity: initialActivityState,
          dungeon: initialDungeonState,
          battle: initialBattleState,
          chat: initialChatState,
          connectionState: 'disconnected',
          backendService: initialBackendServiceState,
        })
      },

      // 玩家
      setPlayer: (playerData) => set((state) => ({
        player: state.player ? normalizePlayerData(playerData, state.player) : normalizePlayerData(playerData)
      })),

      // 侠客
      setHeroes: (heroes) => set({ heroes }),

      selectHero: (id) => set({ selectedHeroId: id }),

      updateHero: (id, data) => set((state) => ({
        heroes: state.heroes.map(h => h.id === id ? { ...h, ...data } : h)
      })),

      // 武功
      setMartials: (martials) => set({ martials }),

      // 阵容
      setFormation: (formation) => set({ formation }),

      // 抽卡
      setGachaPity: (count) => set((state) => ({
        gacha: { ...state.gacha, pityCount: count }
      })),

      addGachaResult: (result) => set((state) => ({
        gacha: {
          ...state.gacha,
          pityCount: result.duplicate ? 0 : state.gacha.pityCount + 1,
          lastPullTime: Date.now(),
          pullHistory: [result, ...state.gacha.pullHistory].slice(0, 100)
        }
      })),

      resetGacha: () => set({ gacha: initialGachaState }),

      // PVP
      setPvpMatching: (matching) => set((state) => ({
        pvp: { ...state.pvp, isMatching: matching }
      })),

      setPvpOpponent: (opponent) => set((state) => ({
        pvp: { ...state.pvp, opponent }
      })),

      setPvpBattleId: (battleId) => set((state) => ({
        pvp: { ...state.pvp, battleId }
      })),

      updatePvpRank: (tier, rank, stars) => set((state) => ({
        pvp: { ...state.pvp, tier, rank, stars }
      })),

      // 帮派
      setGuild: (guild) => set({ guild }),

      updateGuild: (data) => set((state) => ({
        guild: state.guild ? { ...state.guild, ...data } : null
      })),

      // 活动
      setSignIn: (signed, day) => set((state) => ({
        activity: {
          ...state.activity,
          signedToday: signed,
          currentSignDay: day,
          signInRewards: state.activity.signInRewards.map((r, i) => ({
            ...r,
            claimed: i < day
          }))
        }
      })),

      setDailyTasks: (tasks) => set((state) => ({
        activity: {
          ...state.activity,
          dailyTasks: tasks,
          refreshTime: Date.now()
        }
      })),

      claimTaskReward: (taskId) => set((state) => ({
        activity: {
          ...state.activity,
          dailyTasks: state.activity.dailyTasks.map(t =>
            String(t.id) === String(taskId) ? { ...t, claimed: true } : t
          )
        }
      })),

      // 副本
      recordMainlineStageClear: (stageId, stars) => {
        const current = get().dungeon.mainlineProgress[stageId]
        const firstClear = !current?.cleared

        set((state) => ({
          dungeon: {
            ...state.dungeon,
            mainlineProgress: {
              ...state.dungeon.mainlineProgress,
              [stageId]: {
                stageId,
                stars: Math.max(current?.stars || 0, stars),
                cleared: true,
                clearCount: (current?.clearCount || 0) + 1,
                firstClearedAt: current?.firstClearedAt || Date.now(),
                lastClearedAt: Date.now(),
              },
            },
          },
        }))

        return { firstClear }
      },

      claimMainlineChapterReward: (chapterId) => {
        const claimed = get().dungeon.claimedChapterRewards
        if (claimed.includes(chapterId)) {
          return false
        }

        set((state) => ({
          dungeon: {
            ...state.dungeon,
            claimedChapterRewards: [...state.dungeon.claimedChapterRewards, chapterId],
          },
        }))

        return true
      },

      recordSideDungeonClear: (category, dungeonId, won = true) => {
        const source =
          category === 'daily'
            ? get().dungeon.dailyProgress[dungeonId]
            : get().dungeon.limitedProgress[dungeonId]
        const firstClear = won && !source?.firstClearedAt
        const attemptsUsed = (source?.attemptsUsed || 0) + 1
        const clearCount = (source?.clearCount || 0) + (won ? 1 : 0)
        const record = {
          clearCount,
          attemptsUsed,
          firstClearedAt: firstClear ? Date.now() : source?.firstClearedAt,
          lastClearedAt: won ? Date.now() : source?.lastClearedAt,
        }

        set((state) => ({
          dungeon: {
            ...state.dungeon,
            dailyProgress:
              category === 'daily'
                ? {
                    ...state.dungeon.dailyProgress,
                    [dungeonId]: record,
                  }
                : state.dungeon.dailyProgress,
            limitedProgress:
              category === 'limited'
                ? {
                    ...state.dungeon.limitedProgress,
                    [dungeonId]: record,
                  }
                : state.dungeon.limitedProgress,
          },
        }))

        return { firstClear, attemptsUsed, clearCount }
      },

      recordTowerProgress: (floor, stars) => {
        const safeFloor = Math.max(1, floor)
        const currentTower = get().dungeon.tower
        const newHighest = safeFloor > currentTower.highestFloor
        const highestFloor = Math.max(currentTower.highestFloor, safeFloor)
        const currentFloor = Math.max(currentTower.currentFloor, safeFloor + 1)
        const totalStars = currentTower.totalStars + Math.max(1, stars)

        set((state) => ({
          dungeon: {
            ...state.dungeon,
            tower: {
              currentFloor,
              highestFloor,
              totalStars,
            },
          },
        }))

        return { newHighest, highestFloor, currentFloor }
      },

      consumeDungeonSweep: () => {
        const remaining = get().dungeon.sweepRemaining
        if (remaining <= 0) {
          return false
        }

        set((state) => ({
          dungeon: {
            ...state.dungeon,
            sweepRemaining: Math.max(0, state.dungeon.sweepRemaining - 1),
          },
        }))

        return true
      },

      restoreDungeonSweeps: (count = 3) => set((state) => ({
        dungeon: {
          ...state.dungeon,
          sweepRemaining: Math.max(0, count),
        },
      })),

      // 商店
      setShopProducts: (products) => set({ shopProducts: products }),

      updateProductPurchase: (productId, count) => set((state) => ({
        shopProducts: state.shopProducts.map(p =>
          p.id === productId ? { ...p, purchasedCount: count } : p
        )
      })),

      // 战斗
      setBattle: (battle) => set((state) => ({
        battle: { ...state.battle, ...battle }
      })),

      startBattle: (battleId, battleType, stageId) => set((state) => ({
        battle: {
          ...initialBattleState,
          battleId,
          battleType,
          stageId: stageId ?? null,
          round: 1,
          isPlayerTurn: true,
          turnTimeLeft: 10
        }
      })),

      endBattle: (result) => set((state) => ({
        battle: {
          ...state.battle,
          battleId: null,
          battleResult: result,
          isPlayerTurn: false,
          turnTimeLeft: 0,
        }
      })),

      clearBattle: () => set({
        battle: initialBattleState
      }),

      updateBattleUnit: (unitId, hp) => set((state) => ({
        battle: {
          ...state.battle,
          playerUnits: state.battle.playerUnits.map(u =>
            u.id === unitId ? { ...u, hp } : u
          ),
          enemyUnits: state.battle.enemyUnits.map(u =>
            u.id === unitId ? { ...u, hp } : u
          )
        }
      })),

      setBattleCards: (cards) => set((state) => ({
        battle: { ...state.battle, handCards: cards }
      })),

      // 聊天
      setChatActiveChannel: (channel) => set((state) => ({
        chat: {
          ...state.chat,
          activeChannel: channel,
          unreadByChannel: {
            ...state.chat.unreadByChannel,
            [channel]: 0,
          },
        },
      })),

      setChatMessages: (channel, messages) => set((state) => ({
        chat: {
          ...state.chat,
          messagesByChannel: {
            ...state.chat.messagesByChannel,
            [channel]: messages.slice(-100),
          },
        },
      })),

      appendChatMessage: (message) => set((state) => {
        const channel = message.channel
        const current = state.chat.messagesByChannel[channel] || []
        if (current.some((item) => item.id === message.id)) {
          return state
        }

        return {
          chat: {
            ...state.chat,
            messagesByChannel: {
              ...state.chat.messagesByChannel,
              [channel]: [...current, message].slice(-100),
            },
            unreadByChannel: {
              ...state.chat.unreadByChannel,
              [channel]: state.chat.activeChannel === channel
                ? 0
                : (state.chat.unreadByChannel[channel] || 0) + 1,
            },
          },
        }
      }),

      clearChatUnread: (channel) => set((state) => ({
        chat: {
          ...state.chat,
          unreadByChannel: {
            ...state.chat.unreadByChannel,
            [channel]: 0,
          },
        },
      })),

      setChatLoading: (loading) => set((state) => ({
        chat: { ...state.chat, loading },
      })),

      setChatError: (error) => set((state) => ({
        chat: { ...state.chat, error },
      })),

      // UI
      setCurrentPanel: (panel) => set({ currentPanel: panel }),

      setLoading: (isLoading) => set({ isLoading }),

      setError: (error) => set({ error }),

      addToast: (toast) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
        set((state) => ({
          toasts: [...state.toasts, { ...toast, id }]
        }))
        // 自动移除
        setTimeout(() => {
          get().removeToast(id)
        }, toast.duration || 3000)
      },

      removeToast: (id) => set((state) => ({
        toasts: state.toasts.filter(t => t.id !== id)
      })),

      // 网络
      setConnectionState: (state) => set({ connectionState: state }),

      setRefreshToken: (token) => set({ refreshToken: token }),

      setApiReachable: (reachable, message = null) => set((state) => ({
        backendService: {
          apiReachable: reachable,
          lastApiError: reachable ? null : message || state.backendService.lastApiError || '后端服务暂不可用',
          lastApiFailureAt: reachable ? undefined : Date.now(),
        },
      })),
    }),
    {
      name: 'wuxia-game-storage',
      merge: (persistedState, currentState) => mergePersistedState(currentState as GameState, persistedState),
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        player: state.player,
        formation: state.formation,
        gacha: {
          pityCount: state.gacha.pityCount,
          pityLimit: state.gacha.pityLimit
        },
        pvp: {
          tier: state.pvp.tier,
          rank: state.pvp.rank,
          stars: state.pvp.stars
        },
        dungeon: state.dungeon,
        battle: state.battle
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.dungeon = {
            ...initialDungeonState,
            ...state.dungeon,
            claimedChapterRewards: state.dungeon?.claimedChapterRewards || [],
          }
        }

        if (state && state.token && state.player) {
          state.isLoggedIn = true
          state._hydrated = true
        } else {
          state && (state._hydrated = true)
        }
      }
    }
  )
)
