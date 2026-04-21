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
  exclusiveMartialId?: string
  acupointOpened?: Record<string, number>
}

// 武功
export interface Martial {
  id: number
  name: string
  type: 'internal' | 'external'
  quality: Quality
  stars: number
  owned: number
  effects: Record<string, number>
  skill: string
  desc: string
}

// 玩家（兼容后端返回的字段）
export interface Player {
  id: string | number
  name: string
  nickName?: string  // 后端返回 nick_name
  level: number
  exp: number
  expToNext?: number  // 升级所需经验
  vip: number
  diamond: number
  gold: number
  stamina: number
  maxStamina: number
  currentDeckId?: string
}

// 阵容
export interface Formation {
  slots: (number | null)[]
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
  id: number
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

  // 商店数据
  shopProducts: ShopProduct[]

  // 战斗数据
  battle: BattleState

  // UI状态
  currentPanel: string
  isLoading: boolean
  error: string | null
  toasts: Toast[]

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
  claimTaskReward: (taskId: number) => void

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

  // UI
  setCurrentPanel: (panel: string) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void

  // 网络
  setConnectionState: (state: ConnectionState) => void
  setRefreshToken: (token: string | null) => void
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

// 初始战斗状态
const initialBattleState: BattleState = {
  battleId: null,
  battleType: 'pve',
  stageId: null,
  round: 1,
  maxRounds: 10,
  isPlayerTurn: true,
  turnTimeLeft: 10,
  playerUnits: [],
  enemyUnits: [],
  handCards: [],
  battleResult: null,
  isAutoBattle: false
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
      shopProducts: [],
      battle: initialBattleState,
      currentPanel: 'main',
      isLoading: false,
      error: null,
      toasts: [],

      // ============ Actions ============
      // 登录 - 兼容后端返回的字段
      login: (token, player, refreshToken?: string) => {
        // 字段映射：后端 nick_name -> 前端 name
        const mappedPlayer: Player = {
          id: player?.id || '',
          name: player?.nickName || player?.name || '侠客',
          nickName: player?.nickName,
          level: player?.level || 1,
          exp: player?.exp || 0,
          expToNext: player?.expToNext || 100,
          vip: player?.vip || 0,
          diamond: player?.diamond || 0,
          gold: player?.gold || 0,
          stamina: player?.stamina || 0,
          maxStamina: player?.maxStamina || 150,
          currentDeckId: player?.currentDeckId
        }
        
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
          battle: initialBattleState,
          connectionState: 'disconnected'
        })
      },

      // 玩家
      setPlayer: (playerData) => set((state) => ({
        player: state.player ? { ...state.player, ...playerData } : null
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
            t.id === taskId ? { ...t, claimed: true } : t
          )
        }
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
        battle: { ...state.battle, battleResult: result }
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

      setRefreshToken: (token) => set({ refreshToken: token })
    }),
    {
      name: 'wuxia-game-storage',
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
        battle: state.battle
      }),
      onRehydrateStorage: () => (state) => {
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
