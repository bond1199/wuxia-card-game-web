/**
 * 战斗面板 - 集成 Phaser 战斗场景 + 真实 API/WebSocket
 */
import { useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BattleGame } from '../../game/BattleGame'
import { useGameStore, BattleUnit, BattleHandCard } from '../../store/gameStore'
import { battleApi, deckApi } from '../../net/api'
import { wsManager } from '../../net/websocket'
import {
  loadMartialConfigs,
  getMartialConfig,
  MARTIAL_TYPE_NAMES,
  MARTIAL_QUALITY_KEYS,
} from '../../config/martialConfig'
import { isBattleInProgress } from '../../utils/battle'
import './BattlePanel.css'

type BattleResult = 'win' | 'lose' | 'draw'
type BattleType = 'pve' | 'pvp'

function getBattleResultCopy(result: BattleResult) {
  if (result === 'win') {
    return {
      title: '🎉 胜利',
      desc: '恭喜你获得了胜利！',
      toast: '战斗胜利！',
      toastType: 'success' as const,
    }
  }

  if (result === 'lose') {
    return {
      title: '💀 败北',
      desc: '此战失利，调息整备后再战。',
      toast: '战斗失败，再接再厉！',
      toastType: 'warning' as const,
    }
  }

  return {
    title: '🤝 平局',
    desc: '旗鼓相当，难分伯仲。',
    toast: '战斗平局，胜负未分。',
    toastType: 'info' as const,
  }
}

function invertBattleResult(result: BattleResult): BattleResult {
  if (result === 'win') return 'lose'
  if (result === 'lose') return 'win'
  return 'draw'
}

// 品质映射
function mapQuality(quality: string): 'legendary' | 'epic' | 'rare' | 'common' {
  const qualityMap: Record<string, 'legendary' | 'epic' | 'rare' | 'common'> = {
    'legendary': 'legendary',
    'epic': 'epic',
    'rare': 'rare',
    'common': 'common',
    'uncommon': 'rare',
    // 后端返回的品质映射
    'SSR': 'legendary',  // SSR - 传说（橙色）
    'SR': 'epic',        // SR - 史诗（紫色）
    'R': 'rare',         // R - 稀有（蓝色）
    'N': 'common',       // N - 普通（绿色）
  }
  return qualityMap[quality] || 'common'
}

function extractNumericId(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string') {
    const match = value.match(/(\d+)/)
    if (match) {
      return parseInt(match[1], 10)
    }
  }

  return 0
}

function toStableBattleUnitId(...values: unknown[]): number {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value
    }

    if (typeof value === 'string') {
      const source = value.trim()
      if (!source) continue

      if (/^\d+$/.test(source)) {
        const parsed = parseInt(source, 10)
        if (Number.isFinite(parsed) && parsed > 0) {
          return parsed
        }
      }

      let hash = 0
      for (let i = 0; i < source.length; i += 1) {
        hash = ((hash << 5) - hash + source.charCodeAt(i)) | 0
      }

      return Math.abs(hash) || 1
    }
  }

  return 0
}

function normalizeBattleUnit(hero: any, isPlayer: boolean): BattleUnit {
  const instanceId = String(hero?.instance_id ?? hero?.instanceId ?? hero?.id ?? '').trim()
  const configId = typeof (hero?.config_id ?? hero?.configId) === 'string'
    ? (hero?.config_id ?? hero?.configId)
    : undefined
  const heroId = extractNumericId(hero?.config_id ?? hero?.configId ?? hero?.hero_id ?? hero?.heroId ?? hero?.id)
  const numericId = toStableBattleUnitId(
    instanceId,
    configId,
    heroId,
  )

  return {
    id: numericId,
    instanceId: instanceId || undefined,
    configId,
    heroId,
    name: hero?.name || (isPlayer ? '侠客' : '敌人'),
    hp: Number(hero?.current_hp ?? hero?.currentHp ?? hero?.hp ?? hero?.max_hp ?? hero?.maxHp ?? 0),
    maxHp: Number(hero?.max_hp ?? hero?.maxHp ?? hero?.hp ?? hero?.current_hp ?? hero?.currentHp ?? 0),
    atk: Number(hero?.atk ?? 0),
    def: Number(hero?.def ?? 0),
    spd: Number(hero?.spd ?? 0),
    crit: Number(hero?.crit ?? 0),
    quality: mapQuality(hero?.quality || 'common'),
    isPlayer,
  } as BattleUnit
}

function applyHpChangesToUnits(units: BattleUnit[], hpChanges: BattleTurnHpChange[]) {
  if (hpChanges.length === 0) return units

  return units.map((unit) => {
    const change = hpChanges.find((item) => {
      const heroId = String(item.hero_id || item.heroId || '')
      return heroId ? matchesBattleHeroId(unit, heroId) : false
    })

    if (!change) {
      return unit
    }

    const currentHp = Number(change.current_hp ?? change.currentHp ?? unit.hp)
    const maxHp = Number(change.max_hp ?? change.maxHp ?? unit.maxHp)

    return {
      ...unit,
      hp: currentHp,
      maxHp,
    }
  })
}

function selectDeckByType(data: any, preferred: 'default' | 'pvp' | 'pve') {
  const preferredKey = `${preferred}_deck`
  return data?.[preferredKey] || data?.default_deck || data || {}
}

function sanitizeDeckHeroIds(heroIds: unknown[]): string[] {
  return (heroIds || [])
    .map((heroId) => String(heroId || '').trim())
    .filter((heroId) => heroId.length > 0)
}

function sanitizeMartialAssignment(martialAssignment: Record<string, unknown> | undefined) {
  const result: Record<string, string[]> = {}

  Object.entries(martialAssignment || {}).forEach(([heroId, martials]) => {
    const normalizedHeroId = String(heroId || '').trim()
    if (!normalizedHeroId || !Array.isArray(martials)) {
      return
    }

    const normalizedMartials = martials
      .map((martialId) => String(martialId || '').trim())
      .filter((martialId) => martialId.length > 0)

    if (normalizedMartials.length > 0) {
      result[normalizedHeroId] = normalizedMartials
    }
  })

  return result
}

function resolveCardTargetSide(martialType: string): 'ally' | 'enemy' {
  return martialType === 'heal' || martialType === 'buff' ? 'ally' : 'enemy'
}

async function loadPvpDeckSnapshot() {
  try {
    const deckRes: any = await deckApi.get()
    if (deckRes?.code === 0 && deckRes?.data) {
      const deck = selectDeckByType(deckRes.data, 'pvp')
      return {
        heroIds: sanitizeDeckHeroIds(deck?.hero_ids || []),
        martialAssignment: sanitizeMartialAssignment(deck?.martial_assignment),
      }
    }
  } catch (err) {
    console.warn('[Battle] 读取 PVP 阵容失败，回退到本地阵容', err)
  }

  return null
}

// 从武功数据生成手牌（使用配置系统）
async function generateHandCards(playerHeroes: any[]): Promise<BattleHandCard[]> {
  // 确保配置已加载
  await loadMartialConfigs()
  
  const cards: BattleHandCard[] = []
  let cardId = 1
  
  for (const hero of playerHeroes) {
    const martials = hero.martials || hero.martial_ids || []
    const ownerHeroId = String(hero.instance_id || hero.id || hero.config_id || '')
    for (const martialId of martials) {
      // 尝试多种 ID 格式
      let config = getMartialConfig(String(martialId))
      
      // 如果直接查询失败，尝试 martial_xxx 格式
      if (!config && typeof martialId === 'number') {
        const formattedId = `martial_${String(martialId).padStart(3, '0')}`
        config = getMartialConfig(formattedId)
      }
      
      if (config) {
        // 根据武功类型确定手牌类型
        const cardType = config.type === 'heal' ? 'support' : 
                        config.type === 'buff' || config.type === 'debuff' ? 'defense' : 'attack'
        
        // 保存武功的真实ID（优先使用格式化后的ID）
        const realMartialId = config.id || (typeof martialId === 'number' ? `martial_${String(martialId).padStart(3, '0')}` : String(martialId))
        
        cards.push({
          id: cardId++,
          martialId: realMartialId,  // 保存武功真实ID
          ownerHeroId,
          name: config.name,
          cost: Math.ceil(config.damageRate * 3), // 费用基于伤害倍率
          desc: `${MARTIAL_TYPE_NAMES[config.type]}，伤害倍率 ${config.damageRate}`,
          quality: MARTIAL_QUALITY_KEYS[config.quality] as any,
          type: cardType,
          targetSide: resolveCardTargetSide(config.type),
          value: config.damageRate,
        })
      } else {
        console.warn(`[Battle] 未找到武功配置: ${martialId}`)
      }
    }
  }
  
  // 如果没有武功，添加默认手牌
  if (cards.length === 0) {
    cards.push(
      { id: 1, martialId: 'martial_default', ownerHeroId: '', name: '普通攻击', cost: 1, desc: '对单体造成100%攻击伤害', quality: 'common', type: 'attack', value: 1.0 },
      { id: 2, martialId: 'martial_defense', ownerHeroId: '', name: '防御', cost: 1, desc: '提升20%防御1回合', quality: 'common', type: 'defense', targetSide: 'ally', value: 0.2 },
      { id: 3, martialId: 'martial_rest', ownerHeroId: '', name: '休息', cost: 0, desc: '恢复10%最大生命', quality: 'common', type: 'support', targetSide: 'ally', value: 0.1 },
    )
  }
  
  return cards
}

async function generateHandCardsFromManifest(
  manifest: any[],
  fallbackHeroes: any[] = [],
): Promise<BattleHandCard[]> {
  if (!Array.isArray(manifest) || manifest.length === 0) {
    return generateHandCards(fallbackHeroes)
  }

  await loadMartialConfigs()

  const cards: BattleHandCard[] = []

  manifest.forEach((entry, index) => {
    const configId = String(entry?.config_id ?? entry?.configId ?? entry?.id ?? '')
    const martialId = configId || String(entry?.instance_id ?? entry?.instanceId ?? `martial_${index + 1}`)
    let config = configId ? getMartialConfig(configId) : undefined

    if (!config && configId) {
      const numericId = extractNumericId(configId)
      if (numericId > 0) {
        config = getMartialConfig(`martial_${String(numericId).padStart(3, '0')}`)
      }
    }

    const type = String(entry?.type || config?.type || 'instant_damage')
    const cardType =
      type === 'heal'
        ? 'support'
        : type === 'buff' || type === 'debuff'
          ? 'defense'
          : 'attack'

    cards.push({
      id: index + 1,
      martialId: config?.id || configId || martialId,
      ownerHeroId: String(entry?.owner_hero_id ?? entry?.ownerHeroId ?? ''),
      name: entry?.name || config?.name || `武功${index + 1}`,
      cost: Math.max(0, Math.ceil((config?.damageRate ?? 1) * 3)),
      desc: config
        ? `${MARTIAL_TYPE_NAMES[config.type]}，伤害倍率 ${config.damageRate}`
        : `${type} 武功`,
      quality: (config ? MARTIAL_QUALITY_KEYS[config.quality] : mapQuality(String(entry?.quality || 'common'))) as any,
      type: cardType,
      targetSide: resolveCardTargetSide(type),
      value: config?.damageRate ?? 1,
    })
  })

  return cards.length > 0 ? cards : generateHandCards(fallbackHeroes)
}

function getCurrentPlayerHandManifest(startPayload: any): any[] {
  const snapshot = startPayload?.battle_snapshot || startPayload?.battleSnapshot || {}
  const snapshotPlayers = snapshot?.player_heroes || snapshot?.playerHeroes || []
  const aliveHero = snapshotPlayers.find((hero: any) => Number(hero?.current_hp ?? hero?.currentHp ?? 0) > 0)
  const currentHero = aliveHero || snapshotPlayers[0]

  if (Array.isArray(startPayload?.hand_cards) && startPayload.hand_cards.length > 0) {
    return startPayload.hand_cards
  }

  if (Array.isArray(startPayload?.handCards) && startPayload.handCards.length > 0) {
    return startPayload.handCards
  }

  if (Array.isArray(currentHero?.martials) && currentHero.martials.length > 0) {
    return currentHero.martials
  }

  return []
}

// WebSocket 消息类型
interface WsBattleMessage {
  type: string
  data: {
    battle_id?: string
    round?: number
    player_units?: BattleUnit[]
    enemy_units?: BattleUnit[]
    hand_cards?: BattleHandCard[]
    turn_result?: any
    battle_result?: BattleResult
    opponent_action?: any
  }
}

type BattleTurnAction = {
  player_id?: string
  playerId?: string
  actor_id?: string
  actorId?: string
  hero_id?: string
  heroId?: string
  action_type?: string
  actionType?: string
  martial_id?: string
  martialId?: string
  target_id?: string
  targetId?: string
}

type BattleTurnDamage = {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  damage?: number
  martial_id?: string
  martialId?: string
  is_crit?: boolean
  isCrit?: boolean
}

type BattleTurnHpChange = {
  hero_id?: string
  heroId?: string
  current_hp?: number
  currentHp?: number
  max_hp?: number
  maxHp?: number
  delta?: number
}

type BattleTurnBuffChange = {
  hero_id?: string
  heroId?: string
  buff_type?: string
  buffType?: string
  stacks?: number
  duration?: number
  added?: boolean
}

type BattleTurnComboHit = {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  chain_name?: string
  chainName?: string
  display_text?: string
  displayText?: string
}

type BattleTurnWeaknessHit = {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  weakness_type?: string
  weaknessType?: string
  display_text?: string
  displayText?: string
}

type BattleTurnPresentation = {
  buffChanges: BattleTurnBuffChange[]
  comboHits: BattleTurnComboHit[]
  weaknessHits: BattleTurnWeaknessHit[]
}

type NormalizedBattleTurnResult = {
  turn?: number
  actions: BattleTurnAction[]
  damages: BattleTurnDamage[]
  hpChanges: BattleTurnHpChange[]
  presentation: BattleTurnPresentation
  sourceKeys: string[]
}

const PVE_RUNTIME_STORAGE_KEY = 'pveBattleRuntime'

const TURN_RESULT_CANDIDATE_KEYS = [
  'turn_result',
  'turnResult',
  'result',
  'round_result',
  'roundResult',
  'presentation',
]

function getObjectPath(source: any, path: string) {
  return path.split('.').reduce((value, key) => {
    if (!value || typeof value !== 'object') return undefined
    return value[key]
  }, source)
}

function getTurnResultCandidates(payload: any) {
  const candidates = [payload]

  TURN_RESULT_CANDIDATE_KEYS.forEach((key) => {
    const value = payload?.[key]
    if (value && typeof value === 'object') {
      candidates.push(value)
    }
  })

  return candidates
}

function pickFirstValue<T>(sources: any[], paths: string[]): T | undefined {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue

    for (const path of paths) {
      const value = getObjectPath(source, path)
      if (value !== undefined && value !== null) {
        return value as T
      }
    }
  }

  return undefined
}

function pickFirstArray<T>(sources: any[], paths: string[]): T[] {
  const value = pickFirstValue<any>(sources, paths)
  return Array.isArray(value) ? value : []
}

function normalizeBattleTurnResult(payload: any): NormalizedBattleTurnResult {
  const sources = getTurnResultCandidates(payload)
  const sourceKeys = sources
    .filter((source) => source && typeof source === 'object')
    .flatMap((source) => Object.keys(source))

  return {
    turn: pickFirstValue<number>(sources, ['turn', 'round']),
    actions: pickFirstArray<BattleTurnAction>(sources, ['actions', 'playerActions', 'player_actions']),
    damages: pickFirstArray<BattleTurnDamage>(sources, ['damages']),
    hpChanges: pickFirstArray<BattleTurnHpChange>(sources, ['hp_changes', 'hpChanges']),
    presentation: {
      buffChanges: pickFirstArray<BattleTurnBuffChange>(sources, ['buff_changes', 'buffChanges']),
      comboHits: pickFirstArray<BattleTurnComboHit>(sources, ['combo_hits', 'comboHits']),
      weaknessHits: pickFirstArray<BattleTurnWeaknessHit>(sources, ['weakness_hits', 'weaknessHits']),
    },
    sourceKeys,
  }
}

function matchesBattleHeroId(unit: BattleUnit, heroId: string) {
  const normalizedHeroId = heroId.replace(/^hero_/, '')
  const normalizedInstanceId = String(unit.instanceId || '').replace(/^hero_/, '')
  const normalizedUnitHeroId = String(unit.heroId || '').replace(/^hero_/, '')
  const normalizedConfigId = String(unit.configId || '').replace(/^hero_/, '')

  return (
    normalizedInstanceId === normalizedHeroId ||
    String(unit.id) === normalizedHeroId ||
    normalizedUnitHeroId === normalizedHeroId ||
    normalizedConfigId === normalizedHeroId
  )
}

export default function BattlePanel() {
  const navigate = useNavigate()
  const params = useParams<{ battleType?: string }>()
  const containerRef = useRef<HTMLDivElement>(null)
  const battleGameRef = useRef<BattleGame | null>(null)
  const [battleResult, setBattleResult] = useState<BattleResult | null>(null)
  const [isMatching, setIsMatching] = useState(false)
  const [battleId, setBattleId] = useState<string | null>(null)
  // 使用 ref 存储 battleId，避免闭包陷阱
  const battleIdRef = useRef<string | null>(null)
  const battleResultRef = useRef<BattleResult | null>(null)
  const pvpRoomInfoRef = useRef<any | null>(null)
  const battleTurnRef = useRef<number>(1)
  const currentPlayerIdRef = useRef<string>('')
  const opponentPlayerIdRef = useRef<string>('')
  const currentPlayerSideRef = useRef<'player_a' | 'player_b' | ''>('')
  const pveSeedRef = useRef<number>(0)
  const pveStartedAtRef = useRef<number>(0)
  const pveTurnActionsRef = useRef<any[]>([])
  const pveRoundResultsRef = useRef<any[]>([])
  const pveSubmitInFlightRef = useRef(false)
  // PVP 双方操作状态
  const [playerSubmitted, setPlayerSubmitted] = useState(false)
  const [enemySubmitted, setEnemySubmitted] = useState(false)
  const [hasRecoveredBattle, setHasRecoveredBattle] = useState(false)
  const [isReconnectPending, setIsReconnectPending] = useState(false)

  // 消息处理状态（用于去重）
  const lastProcessedTurnRef = useRef<number>(0)
  const lastProcessedActionRef = useRef<string>('')
  const hasTurnStartedRef = useRef(false)
  
  const { 
    player, 
    setPlayer, 
    battle, 
    startBattle, 
    endBattle, 
    clearBattle,
    setBattle, 
    setBattleCards,
    formation,
    addToast 
  } = useGameStore()

  // 获取战斗类型
  const battleType: BattleType =
    (params.battleType as BattleType) ||
    (battle.battleId ? battle.battleType : 'pve')

  useEffect(() => {
    setBattleId(battle.battleId)
    battleIdRef.current = battle.battleId
    setBattleResult(battle.battleResult)
    battleResultRef.current = battle.battleResult
  }, [battle.battleId, battle.battleResult])

  useEffect(() => {
    battleTurnRef.current = battle.turn || battle.round || 1
  }, [battle.turn, battle.round])

  const getCurrentPlayerId = useCallback(() => {
    return String(player?.id || localStorage.getItem('playerId') || '')
  }, [player?.id])

  const decodeWsPayload = useCallback((payload: any) => {
    if (payload && typeof payload === 'object') return payload
    if (typeof payload !== 'string') return payload

    try {
      const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
      const decoded = window.atob(normalized)
      return JSON.parse(decoded)
    } catch {
      return payload
    }
  }, [])

  const applyRoomPlayerIds = useCallback((roomInfo: any) => {
    const fallbackPlayerId = getCurrentPlayerId()
    const playerAId = String(roomInfo?.player_a?.player_id || '')
    const playerBId = String(roomInfo?.player_b?.player_id || '')

    if (fallbackPlayerId && playerAId === fallbackPlayerId) {
      currentPlayerIdRef.current = playerAId
      opponentPlayerIdRef.current = playerBId
      currentPlayerSideRef.current = 'player_a'
      return
    }

    if (fallbackPlayerId && playerBId === fallbackPlayerId) {
      currentPlayerIdRef.current = playerBId
      opponentPlayerIdRef.current = playerAId
      currentPlayerSideRef.current = 'player_b'
      return
    }

    if (!currentPlayerIdRef.current && fallbackPlayerId) {
      currentPlayerIdRef.current = fallbackPlayerId
    }
  }, [getCurrentPlayerId])

  const resetTransientPvpState = useCallback((options?: { clearRoomInfo?: boolean; clearResult?: boolean }) => {
    lastProcessedTurnRef.current = 0
    lastProcessedActionRef.current = ''
    battleTurnRef.current = 1
    hasTurnStartedRef.current = false

    setPlayerSubmitted(false)
    setEnemySubmitted(false)
    setIsReconnectPending(false)
    setHasRecoveredBattle(false)

    if (options?.clearRoomInfo) {
      pvpRoomInfoRef.current = null
      localStorage.removeItem('pvpRoomInfo')
      currentPlayerSideRef.current = ''
    }

    if (options?.clearResult) {
      setBattleResult(null)
      battleResultRef.current = null
    }

    const scene = battleGameRef.current?.getBattleScene()
    scene?.resetTurnStatus()
  }, [])

  const resetPveBattleTracking = useCallback(() => {
    pveSeedRef.current = 0
    pveStartedAtRef.current = 0
    pveTurnActionsRef.current = []
    pveRoundResultsRef.current = []
    pveSubmitInFlightRef.current = false
    localStorage.removeItem(PVE_RUNTIME_STORAGE_KEY)
  }, [])

  const persistPveBattleTracking = useCallback((battleId?: string | null) => {
    const currentBattleId = battleId ?? battleIdRef.current
    if (!currentBattleId) return

    localStorage.setItem(PVE_RUNTIME_STORAGE_KEY, JSON.stringify({
      battleId: currentBattleId,
      seed: pveSeedRef.current,
      startedAt: pveStartedAtRef.current,
      turnActions: pveTurnActionsRef.current,
      roundResults: pveRoundResultsRef.current,
    }))
  }, [])

  const restorePveBattleTracking = useCallback((battleId: string | null) => {
    if (!battleId) return

    try {
      const raw = localStorage.getItem(PVE_RUNTIME_STORAGE_KEY)
      if (!raw) return

      const data = JSON.parse(raw)
      if (data?.battleId !== battleId) return

      pveSeedRef.current = Number(data.seed || 0)
      pveStartedAtRef.current = Number(data.startedAt || 0)
      pveTurnActionsRef.current = Array.isArray(data.turnActions) ? data.turnActions : []
      pveRoundResultsRef.current = Array.isArray(data.roundResults) ? data.roundResults : []
    } catch (error) {
      console.warn('[Battle] 恢复 PVE 联调记录失败，已忽略:', error)
    }
  }, [])

  const isEventForCurrentRoom = useCallback((payload: any, eventName: string) => {
    const eventRoomId = String(payload?.room_id || payload?.roomId || '')
    const currentRoomId = String(battleIdRef.current || '')

    if (!eventRoomId) {
      return true
    }

    if (!currentRoomId) {
      console.warn(`[Battle] ${eventName} 收到 room_id=${eventRoomId}，但当前没有活动房间，忽略`)
      return false
    }

    if (eventRoomId !== currentRoomId) {
      console.warn(`[Battle] ${eventName} 的 room_id 不匹配，忽略:`, {
        eventRoomId,
        currentRoomId,
      })
      return false
    }

    return true
  }, [])

  const normalizeBattleEndResult = useCallback((payload: any): BattleResult => {
    const rawResult = payload?.result as BattleResult | undefined
    if (rawResult === 'draw') {
      return 'draw'
    }

    const currentPlayerId = String(currentPlayerIdRef.current || getCurrentPlayerId() || '')
    const opponentPlayerId = String(opponentPlayerIdRef.current || '')
    const currentPlayerSide = currentPlayerSideRef.current
    const winnerId = String(payload?.winner_id || payload?.winnerId || '').trim()
    const winnerSide = String(payload?.winner || '').trim().toLowerCase()
    const scoreChange = Number(payload?.score_change ?? payload?.scoreChange)

    if (winnerId && currentPlayerId) {
      if (winnerId === currentPlayerId) return 'win'
      if (opponentPlayerId && winnerId === opponentPlayerId) return 'lose'
    }

    if (winnerSide) {
      const normalizedWinner = winnerSide === 'a' ? 'player_a' : winnerSide === 'b' ? 'player_b' : winnerSide

      if (normalizedWinner === 'draw') return 'draw'
      if (currentPlayerSide && (normalizedWinner === 'player_a' || normalizedWinner === 'player_b')) {
        return normalizedWinner === currentPlayerSide ? 'win' : 'lose'
      }

      if (winnerSide === currentPlayerId) return 'win'
      if (opponentPlayerId && winnerSide === opponentPlayerId) return 'lose'
    }

    if (Number.isFinite(scoreChange) && scoreChange !== 0) {
      return scoreChange > 0 ? 'win' : 'lose'
    }

    if (rawResult === 'win' || rawResult === 'lose') {
      console.warn('[Battle] battle_end 缺少可区分视角的字段，回退原始 result:', payload)
      return rawResult
    }

    return 'draw'
  }, [getCurrentPlayerId])

  const submitPveBattleResult = useCallback(async (result: BattleResult, currentBattleId: string) => {
    if (pveSubmitInFlightRef.current) {
      return
    }

    pveSubmitInFlightRef.current = true

    try {
      await battleApi.submitPve(currentBattleId, result, {
        seed: pveSeedRef.current,
        actions: pveTurnActionsRef.current,
        round_results: pveRoundResultsRef.current,
        duration: Math.max(1, Math.floor((Date.now() - pveStartedAtRef.current) / 1000)),
      })
      localStorage.removeItem(PVE_RUNTIME_STORAGE_KEY)
    } catch (err) {
      console.error('PVE 战斗结算失败:', err)
      addToast({ message: '战斗结算失败，请稍后重试', type: 'warning' })
      pveSubmitInFlightRef.current = false
    }
  }, [addToast])

  const resolvePveBattleResult = useCallback((payload: any): BattleResult | null => {
    const rawResult = String(
      payload?.battle_result ??
      payload?.battleResult ??
      payload?.round_result ??
      payload?.roundResult ??
      payload?.result ??
      '',
    ).toLowerCase()

    if (rawResult === 'win' || rawResult === 'lose' || rawResult === 'draw') {
      return rawResult
    }

    if (rawResult === 'continue' || rawResult === '') {
      return null
    }

    return null
  }, [])

  const applyPveTurnResponse = useCallback(async (payload: any) => {
    const currentBattle = useGameStore.getState().battle
    const normalizedTurnResult = normalizeBattleTurnResult(payload)
    const scene = battleGameRef.current?.getBattleScene()

    const nextPlayerUnits = Array.isArray(payload?.player_units)
      ? payload.player_units.map((unit: any) => normalizeBattleUnit(unit, true))
      : applyHpChangesToUnits(currentBattle.playerUnits, normalizedTurnResult.hpChanges)

    const nextEnemyUnits = Array.isArray(payload?.enemy_units)
      ? payload.enemy_units.map((unit: any) => normalizeBattleUnit(unit, false))
      : applyHpChangesToUnits(currentBattle.enemyUnits, normalizedTurnResult.hpChanges)

    const nextHandCards = Array.isArray(payload?.hand_cards)
      ? await generateHandCardsFromManifest(payload.hand_cards, payload?.player_units || currentBattle.playerUnits)
      : currentBattle.handCards

    const resolvedRound = Number(
      payload?.turn ??
      payload?.round ??
      normalizedTurnResult.turn ??
      currentBattle.round
    )
    const turnTimeLeft = Number(payload?.time_limit ?? payload?.turn_time_left ?? 10)
    const battleResult = resolvePveBattleResult(payload)
    const nextRound = Number(
      payload?.next_round ??
      payload?.nextRound ??
      (battleResult ? resolvedRound : resolvedRound + 1)
    )
    const hasPresentationData =
      normalizedTurnResult.actions.length > 0 ||
      normalizedTurnResult.damages.length > 0 ||
      normalizedTurnResult.hpChanges.length > 0 ||
      normalizedTurnResult.presentation.buffChanges.length > 0 ||
      normalizedTurnResult.presentation.comboHits.length > 0 ||
      normalizedTurnResult.presentation.weaknessHits.length > 0

    setBattle({
      playerUnits: nextPlayerUnits,
      enemyUnits: nextEnemyUnits,
      round: nextRound,
      turn: nextRound,
      isPlayerTurn: !battleResult,
      turnTimeLeft,
      battleResult,
    })
    setBattleCards(nextHandCards)

    if (scene) {
      scene.syncBattleState(nextPlayerUnits as any, nextEnemyUnits as any, nextHandCards as any)

      if (hasPresentationData) {
        await scene.playOpponentActions(
          normalizedTurnResult.actions as any,
          normalizedTurnResult.damages as any,
          normalizedTurnResult.presentation,
        )
      }

      if (normalizedTurnResult.hpChanges.length > 0) {
        scene.applyHpChanges(normalizedTurnResult.hpChanges as any)
      }
    }

    if (battleResult) {
      const resultCopy = getBattleResultCopy(battleResult)
      setBattleResult(battleResult)
      battleResultRef.current = battleResult
      endBattle(battleResult)
      scene?.syncBattleEnded()
      addToast({ message: resultCopy.toast, type: resultCopy.toastType })

      const currentBattleId = battleIdRef.current
      if (currentBattleId) {
        await submitPveBattleResult(battleResult, currentBattleId)
      }
      return
    }

    scene?.startAuthoritativePlayerTurn(nextRound, turnTimeLeft)
  }, [addToast, endBattle, resolvePveBattleResult, setBattle, setBattleCards, submitPveBattleResult])

  const sendPvpTurnAction = useCallback(async (action: any) => {
    if (battleResultRef.current) {
      return
    }

    const currentBattleId = battleIdRef.current

    if (!currentBattleId) {
      console.error('[Battle] battleId 为 null，无法发送操作')
      addToast({ message: '战斗房间信息丢失，请重新进入', type: 'error' })
      return
    }

    let actionType: 'use_martial' | 'skip' | 'auto' = 'use_martial'
    if (action.actionType === 'auto') {
      actionType = 'auto'
    } else if (action.actionType === 'skip') {
      actionType = 'skip'
    }

    try {
      await wsManager.sendBattleAction(currentBattleId, battleTurnRef.current, {
        action_type: actionType,
        martial_id: actionType === 'use_martial' ? action.martialId : undefined,
        target_id: actionType === 'use_martial' ? String(action.targetId) : undefined
      })
      console.log('[Battle] 操作已同步, battleId:', currentBattleId, 'turn:', battleTurnRef.current, 'type:', actionType)

      setPlayerSubmitted(true)
      setBattle({ isPlayerTurn: false })
      const scene = battleGameRef.current?.getBattleScene()
      scene?.setPlayerSubmitted(true)
    } catch (err) {
      console.error('[Battle] 操作同步失败:', err)
      addToast({ message: '操作同步失败，请重试', type: 'error' })
    }
  }, [addToast])

  // 获取 PVP 段位标题
  const getPvpTitle = () => {
    const playerScore = parseInt(localStorage.getItem('pvpScore') || '0', 10)
    const rank = Math.floor(playerScore / 100)

    // 根据段位返回不同标题
    if (rank >= 18) return '宗师之战'
    if (rank >= 15) return '王者对决'
    if (rank >= 12) return '大师争霸'
    if (rank >= 9) return '钻石交锋'
    if (rank >= 6) return '铂金较量'
    if (rank >= 3) return '黄金对决'
    if (rank >= 1) return '青铜试炼'
    return '新手战场'
  }

  const createBattleFromSnapshot = useCallback((battleGame: BattleGame, callbacks: any) => {
    const snapshot = useGameStore.getState().battle

    if (!isBattleInProgress(snapshot) || snapshot.battleType !== battleType) {
      return false
    }

    battleGame.create({
      ...callbacks,
      playerUnits: snapshot.playerUnits as any,
      enemyUnits: snapshot.enemyUnits as any,
      handCards: snapshot.handCards as any,
      maxRounds: snapshot.maxRounds || 30,
      round: snapshot.turn || snapshot.round || 1,
      turnTimeLeft: snapshot.turnTimeLeft,
    })

    setBattleId(snapshot.battleId)
    battleIdRef.current = snapshot.battleId
    if (snapshot.battleType === 'pve') {
      restorePveBattleTracking(snapshot.battleId)
    }
    setPlayerSubmitted(battleType === 'pvp' ? !snapshot.isPlayerTurn : false)
    setEnemySubmitted(false)
    setHasRecoveredBattle(true)
    addToast({ message: `已恢复未完成战斗，第 ${snapshot.turn || snapshot.round || 1} 回合继续`, type: 'info' })
    return true
  }, [addToast, battleType, restorePveBattleTracking])

  // 开始 PVE 战斗
  const startPveBattle = useCallback(async (stageId: string | number = 1) => {
    try {
      let pveDeckPayload: {
        deckId?: string
        deckType: 'pve'
        heroIds?: string[]
        martialAssignment?: Record<string, string[]>
      } = {
        deckType: 'pve',
      }

      try {
        const deckRes: any = await deckApi.get()
        if (deckRes?.code === 0 && deckRes?.data) {
          const deck = selectDeckByType(deckRes.data, 'pve')
          const heroIds = sanitizeDeckHeroIds(deck?.hero_ids || [])
          const martialAssignment = sanitizeMartialAssignment(deck?.martial_assignment)

          pveDeckPayload = {
            deckId: typeof deck?.id === 'string' ? deck.id : undefined,
            deckType: 'pve',
            heroIds,
            martialAssignment,
          }
        }
      } catch (deckErr) {
        console.warn('[Battle] 读取 PVE 阵容失败，回退到本地阵容', deckErr)
      }

      if (!pveDeckPayload.heroIds || pveDeckPayload.heroIds.length === 0) {
        const fallbackHeroIds = (formation?.slots || [])
          .filter((id): id is number => id !== null && id !== 0)
          .map((id) => String(id))
        const fallbackMartialAssignment = sanitizeMartialAssignment(formation?.martialAssignment)

        pveDeckPayload = {
          deckType: 'pve',
          heroIds: fallbackHeroIds,
          martialAssignment: fallbackMartialAssignment,
        }
      }

      const res: any = await battleApi.startPve(stageId, pveDeckPayload)
      if (res.code === 0 && res.data) {
        const battleId = res.data?.battle_id || res.data?.battleId
        const snapshot = res.data?.battle_snapshot || res.data?.battleSnapshot || {}
        const playerHeroes = res.data?.player_heroes || res.data?.playerHeroes || snapshot?.player_heroes || snapshot?.playerHeroes || []
        const enemyHeroes = res.data?.enemy_heroes || res.data?.enemyHeroes || snapshot?.enemy_heroes || snapshot?.enemyHeroes || []
        const martialManifest = getCurrentPlayerHandManifest(res.data)
        const seed = res.data?.seed || snapshot?.seed || 0
        const maxTurns = res.data?.max_turns || res.data?.maxTurns || 20
        const stageKey = res.data?.stage_id || res.data?.stageId || stageId
        
        if (!battleId) {
          throw new Error('后端未返回 battle_id')
        }

        setBattleId(battleId)
        battleIdRef.current = battleId
        startBattle(battleId, 'pve', stageKey)
        resetPveBattleTracking()
        pveSeedRef.current = Number(seed || 0)
        pveStartedAtRef.current = Date.now()
        persistPveBattleTracking(battleId)
        
        // 转换后端数据格式为前端格式
        const playerUnits: BattleUnit[] = (playerHeroes || []).map((h: any) => normalizeBattleUnit(h, true))
        
        const enemyUnits: BattleUnit[] = (enemyHeroes || []).map((h: any) => normalizeBattleUnit(h, false))
        
        const handCards: BattleHandCard[] =
          Array.isArray(martialManifest) && martialManifest.length > 0
            ? await generateHandCardsFromManifest(martialManifest, playerHeroes || [])
            : await generateHandCards(playerHeroes || [])
        
        // 设置战斗数据
        setBattle({
          playerUnits,
          enemyUnits,
          maxRounds: maxTurns || 20,
          round: 1,
          turn: 1,
          turnTimeLeft: 10,
        })
        setBattleCards(handCards)
        
        console.log('PVE 战斗初始化:', { battleId, playerUnits, enemyUnits, handCards, seed, stageKey })
        
        return { battle_id: battleId, playerUnits, enemyUnits, handCards, seed, maxRounds: maxTurns || 20 }
      }
      return null
    } catch (err) {
      console.error('开始PVE战斗失败:', err)
      addToast({ message: '开始战斗失败', type: 'error' })
      return null
    }
  }, [startBattle, setBattle, setBattleCards, addToast, persistPveBattleTracking, resetPveBattleTracking])

  // 开始 PVP 匹配 - 通过 WebSocket 发送 match_request
  const startPvpMatch = useCallback(async () => {
    resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
    setBattleId(null)
    battleIdRef.current = null
    setIsMatching(true)
    try {
      // 从 localStorage 获取段位分（登录时从后端获取并存储）
      const playerScore = parseInt(localStorage.getItem('pvpScore') || '0', 10)
      
      // 计算段位：0分=无段位(0), 1-99=青铜III(1), 100-199=青铜II(2), ..., 1800+=宗师(19)
      const rank = Math.floor(playerScore / 100)
      
      let heroIDs: string[] = []
      let martialMap: Record<string, string[]> = {}

      const deckSnapshot = await loadPvpDeckSnapshot()
      if (deckSnapshot?.heroIds?.length) {
        heroIDs = deckSnapshot.heroIds
        martialMap = deckSnapshot.martialAssignment
      }

      if (heroIDs.length === 0) {
        const validSlots = (formation?.slots || []).filter((id): id is number => id !== null && id !== 0)
        heroIDs = validSlots.map((heroId) => String(heroId))

        validSlots.forEach((heroId) => {
          const heroIdStr = String(heroId)
          if (formation?.martialAssignment?.[heroIdStr]) {
            martialMap[heroIdStr] = formation.martialAssignment[heroIdStr]
          }
        })
      }

      if (heroIDs.length === 0) {
        addToast({ message: '请先设置阵容！', type: 'error' })
        setIsMatching(false)
        return null
      }
      
      // 通过 WebSocket 发送匹配请求
      wsManager.sendPvpMatch(rank, playerScore, heroIDs, martialMap)
      
      // 不需要调用 startBattle，等待 match_found 事件后再设置 battleId
      console.log('[PVP] 匹配请求已发送，等待对手...')
      return { waiting: true }
    } catch (err) {
      console.error('PVP匹配失败:', err)
      addToast({ message: '匹配失败，请重试', type: 'error' })
      return null
    } finally {
      // 不要在这里 setIsMatching(false)，等待 match_found 或 match_timeout
    }
  }, [formation, addToast, resetTransientPvpState])

  // 提交回合操作
  const submitTurnActions = useCallback(async (actions: any[]) => {
    const currentBattleId = battleIdRef.current
    if (!currentBattleId) return
    
    try {
      const currentState = useGameStore.getState().battle
      const currentRound = currentState.round || 1
      const firstAlivePlayer = currentState.playerUnits.find((unit) => unit.hp > 0)
      const apiActions = actions.map((action, index) => {
        const actionType = action.actionType || (action.martialId ? 'use_martial' : 'skip')
        const selectedCard = action.cardId != null
          ? currentState.handCards.find((card) => card.id === action.cardId)
          : undefined
        const actorInstanceId = selectedCard?.ownerHeroId || firstAlivePlayer?.instanceId
        const targetUnits = selectedCard?.targetSide === 'ally'
          ? currentState.playerUnits
          : currentState.enemyUnits
        const targetUnit = targetUnits.find((unit) => unit.id === action.targetId)

        return {
          round: currentRound,
          actorIndex: index,
          actorHeroInstanceId: actorInstanceId,
          type: actionType,
          martialInstanceId: actionType === 'use_martial'
            ? (action.martialId || selectedCard?.martialId)
            : undefined,
          targetHeroInstanceId: actionType === 'use_martial'
            ? (targetUnit?.instanceId || (action.targetId != null ? String(action.targetId) : undefined))
            : undefined,
          timestamp: Date.now(),
        }
      })

      pveTurnActionsRef.current.push({
        round: currentRound,
        actions: apiActions,
      })
      persistPveBattleTracking(currentBattleId)

      const res: any = await battleApi.submitTurn(currentBattleId, apiActions, currentRound)
      if (res.code === 0 && res.data) {
        const roundRecord =
          res.data.turn_result ||
          res.data.turnResult ||
          res.data.round_result ||
          res.data.roundResult ||
          normalizeBattleTurnResult(res.data)

        pveRoundResultsRef.current.push(roundRecord)
        persistPveBattleTracking(currentBattleId)
        await applyPveTurnResponse(res.data)
        return res.data
      }
    } catch (err) {
      console.error('提交回合操作失败:', err)
      addToast({ message: '回合结算失败，请重试', type: 'error' })
    }
    return null
  }, [addToast, applyPveTurnResponse, persistPveBattleTracking])

  // WebSocket 事件处理（与后端 protocol.go 一致）
  useEffect(() => {
    if (battleType !== 'pvp') return

    // 匹配成功 - 后端发送 match_found
    const unsubMatch = wsManager.on('match_found', (data: any) => {
      console.log('PVP matched:', data)
      setIsMatching(false)
      resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
      
      // 设置房间 ID（这是真正的 room_id）
      if (data.room_id) {
        setBattleId(data.room_id)
        battleIdRef.current = data.room_id  // 同步更新 ref
        startBattle(data.room_id, 'pvp')
      }
      
      // 解析对手信息
      if (data.opponent) {
        setBattle({
          enemyUnits: data.opponent.heroes?.map((h: any) => ({
            id: parseInt(h.instance_id),
            heroId: parseInt(h.config_id),
            name: h.name || '对手',
            hp: h.current_hp,
            maxHp: h.max_hp,
            atk: h.atk,
            def: h.def,
            spd: h.spd,
            crit: 0,
            quality: 'epic' as const,
            isPlayer: false
          })) || []
        })
      }
    })
    
    // 匹配超时
    const unsubMatchTimeout = wsManager.on('match_timeout', () => {
      console.log('[PVP] 匹配超时')
      setIsMatching(false)
      addToast({ message: '匹配超时，请重试', type: 'warning' })
    })

    // 对手操作已同步 - 后端发送 battle_action（对手操作后广播）
    const unsubOpponentAction = wsManager.on('battle_action', (data: any) => {
      const actionData = decodeWsPayload(data)
      console.log('[Battle] 对手操作已同步:', actionData)

      if (!isEventForCurrentRoom(actionData, 'battle_action')) {
        return
      }

      const actionPlayerId = String(actionData?.player_id || '')
      const currentPlayerId = currentPlayerIdRef.current || getCurrentPlayerId()
      const opponentPlayerId = opponentPlayerIdRef.current

      if (!actionPlayerId) {
        console.warn('[Battle] battle_action 缺少 player_id，忽略状态同步:', actionData)
        return
      }

      if (actionPlayerId === currentPlayerId) {
        return
      }

      if (opponentPlayerId && actionPlayerId !== opponentPlayerId) {
        console.warn('[Battle] battle_action 的 player_id 与当前对手不匹配，忽略:', actionData)
        return
      }

      // 消息去重：根据操作ID避免重复处理
      const actionKey = `${actionData.player_id}_${actionData.turn}_${actionData.action_type}_${actionData.martial_id || ''}_${actionData.target_id || ''}`
      if (actionKey === lastProcessedActionRef.current) {
        console.log('[Battle] 跳过重复的操作:', actionKey)
        return
      }
      lastProcessedActionRef.current = actionKey

      // 根据操作类型显示不同提示
      let actionText = '对手已操作'
      if (actionData.action_type === 'use_martial') {
        actionText = '对手已使用武功'
      } else if (actionData.action_type === 'skip') {
        actionText = '对手选择跳过'
      } else if (actionData.action_type === 'auto') {
        actionText = '对手超时自动操作'
      }

      // 显示提示
      addToast({ message: `${actionText}，等待结算...`, type: 'info' })

      // 标记对手已提交
      setEnemySubmitted(true)

      // 更新 BattleScene 中的对手状态
      const scene = battleGameRef.current?.getBattleScene()
      if (scene) {
        scene.setEnemySubmitted(true)
        // 如果是对手超时，设置超时标志
        if (actionData.action_type === 'auto') {
          scene.setEnemyTimedOut(true)
        }
      }
    })

    // 房间信息 - 后端发送 room_info（收到 room_ready 后）
    const unsubRoomInfo = wsManager.on('room_info', (data: any) => {
      console.log('[Battle] Room info received:', data)
      if (!isEventForCurrentRoom(data, 'room_info')) {
        return
      }

      pvpRoomInfoRef.current = data
      applyRoomPlayerIds(data)
      // 设置战斗 ID
      if (data.room_id) {
        setBattleId(data.room_id)
        battleIdRef.current = data.room_id  // 同步更新 ref
      }
      // 解析双方侠客数据
      if (data.player_a && data.player_b) {
        // 确定自己是 A 还是 B
        const myId = currentPlayerIdRef.current || getCurrentPlayerId()
        const isPlayerA = String(data.player_a.player_id) === myId

        // 设置玩家侠客
        const myHeroes = (isPlayerA ? data.player_a.heroes : data.player_b.heroes) || []
        const enemyHeroes = (isPlayerA ? data.player_b.heroes : data.player_a.heroes) || []

        console.log('[Battle] My heroes:', myHeroes)
        console.log('[Battle] Enemy heroes:', enemyHeroes)

        setBattle({
          playerUnits: myHeroes.map((h: any) => normalizeBattleUnit(h, true)),
          enemyUnits: enemyHeroes.map((h: any) => normalizeBattleUnit(h, false))
        })

        console.log('[Battle] Heroes set:', myHeroes.length, 'vs', enemyHeroes.length)
      }
    })

    // 回合开始 - 后端发送 battle_turn_start
    const unsubTurnStart = wsManager.on('battle_turn_start', (data: any) => {
      if (!isEventForCurrentRoom(data, 'battle_turn_start')) {
        return
      }

      console.log('Turn start:', data)
      const currentTurn = data.turn || 1
      hasTurnStartedRef.current = true
      battleTurnRef.current = currentTurn
      setBattle({
        turn: currentTurn,
        round: currentTurn,
        isPlayerTurn: true,
        turnTimeLeft: Math.floor((data.turn_time || 10000) / 1000)
      })

      // 重置双方操作状态（新回合开始）
      setPlayerSubmitted(false)
      setEnemySubmitted(false)

      // 重置操作状态（新回合开始）
      const scene = battleGameRef.current?.getBattleScene()
      if (scene) {
        scene.resetTurnStatus()
      }
    })

    // 战斗回合结果 - 后端发送 battle_turn_result
    const unsubTurnResult = wsManager.on('battle_turn_result', async (data: any) => {
      const turnResultData = decodeWsPayload(data)

      if (!isEventForCurrentRoom(turnResultData, 'battle_turn_result')) {
        return
      }

      if (!hasTurnStartedRef.current) {
        console.warn('[Battle] battle_turn_result 在当前房间回合开始前到达，忽略:', turnResultData)
        return
      }

      const normalizedTurnResult = normalizeBattleTurnResult(turnResultData)

      console.log('[Battle] Turn result:', turnResultData)
      console.log('[Battle] Turn result normalized:', {
        turn: normalizedTurnResult.turn,
        actions: normalizedTurnResult.actions.length,
        damages: normalizedTurnResult.damages.length,
        hpChanges: normalizedTurnResult.hpChanges.length,
        buffChanges: normalizedTurnResult.presentation.buffChanges.length,
        comboHits: normalizedTurnResult.presentation.comboHits.length,
        weaknessHits: normalizedTurnResult.presentation.weaknessHits.length,
        sourceKeys: normalizedTurnResult.sourceKeys,
      })

      // 消息去重：避免重复处理同一回合的结果
      if (normalizedTurnResult.turn && normalizedTurnResult.turn <= lastProcessedTurnRef.current) {
        console.log('[Battle] 跳过重复的回合结果:', normalizedTurnResult.turn)
        return
      }

      // 更新已处理的回合号
      if (normalizedTurnResult.turn) {
        lastProcessedTurnRef.current = normalizedTurnResult.turn
      }

      // 处理操作动画（播放双方的攻击/治疗特效）
      if (battleType === 'pvp') {
        const scene = battleGameRef.current?.getBattleScene()
        const hasPresentationData =
          normalizedTurnResult.damages.length > 0 ||
          normalizedTurnResult.presentation.buffChanges.length > 0 ||
          normalizedTurnResult.presentation.comboHits.length > 0 ||
          normalizedTurnResult.presentation.weaknessHits.length > 0

        if (scene && hasPresentationData) {
          // 播放双方的操作动画
          await scene.playOpponentActions(
            normalizedTurnResult.actions as any,
            normalizedTurnResult.damages as any,
            normalizedTurnResult.presentation,
          )
        }
      }

      // 处理血量变化
      const scene = battleGameRef.current?.getBattleScene()
      if (normalizedTurnResult.hpChanges.length > 0) {
        scene?.applyHpChanges(normalizedTurnResult.hpChanges as any)
        normalizedTurnResult.hpChanges.forEach((change: any) => {
          const heroId = String(change.hero_id || change.heroId || '')
          const currentHp = Number(change.current_hp ?? change.currentHp ?? 0)
          if (!heroId) return

          const playerUnit = battle.playerUnits.find(u => matchesBattleHeroId(u, heroId))
          const enemyUnit = battle.enemyUnits.find(u => matchesBattleHeroId(u, heroId))
          const isPlayer = Boolean(playerUnit)
          const unit = playerUnit || enemyUnit
          if (unit) {
            setBattle({
              playerUnits: isPlayer ? 
                battle.playerUnits.map(u => u.id === unit.id ? { ...u, hp: currentHp } : u) :
                battle.playerUnits,
              enemyUnits: !isPlayer ?
                battle.enemyUnits.map(u => u.id === unit.id ? { ...u, hp: currentHp } : u) :
                battle.enemyUnits
            })
          }
        })
      }
      
      // PVP 模式：收到回合结果后，切换到玩家回合
      if (battleType === 'pvp') {
        // 显示回合结算提示
        addToast({ message: '回合结算完成，准备下一回合', type: 'success' })
        setBattle({ isPlayerTurn: true })

        // 通知 BattleScene 切换回合
        if (scene) {
          scene.switchToPlayerTurn()
        }
      }
    })

    // 战斗结束 - 后端发送 battle_end
    const unsubBattleEnd = wsManager.on('battle_end', (data: any) => {
      if (!isEventForCurrentRoom(data, 'battle_end')) {
        return
      }

      const result = normalizeBattleEndResult(data)
      const resultCopy = getBattleResultCopy(result)
      console.log('[Battle] battle_end normalized:', {
        rawResult: data.result,
        normalizedResult: result,
        winnerId: data.winner_id || data.winnerId,
        winner: data.winner,
        scoreChange: data.score_change ?? data.scoreChange,
      })
      resetTransientPvpState({ clearRoomInfo: true })
      setBattleResult(result)
      battleResultRef.current = result
      endBattle(result)
      setBattleId(null)
      battleIdRef.current = null

      const scene = battleGameRef.current?.getBattleScene()
      scene?.syncBattleEnded()
      
      // 更新玩家数据和段位
      if (data.rewards) {
        addToast({ message: resultCopy.toast, type: resultCopy.toastType })
      }
    })

    // 断线
    const unsubDisconnect = wsManager.on('battle_disconnect', () => {
      setIsReconnectPending(true)
      addToast({ message: '连接中断，正在重连...', type: 'warning' })
    })

    // 断线重连 - 恢复战斗状态
    const unsubReconnect = wsManager.on('battle_reconnect', (data: any) => {
      console.log('战斗重连收到数据:', data)

      if (!isEventForCurrentRoom(data, 'battle_reconnect')) {
        return
      }

      if (data.room_id) {
        // 恢复房间信息
        pvpRoomInfoRef.current = data
        setIsReconnectPending(false)
        setHasRecoveredBattle(true)
        addToast({ message: '已重连到战斗！', type: 'success' })
        
        // 恢复玩家状态
        if (data.room_state) {
          const state = data.room_state
          
          // 恢复玩家侠客血量
          if (state.player_a) {
            setBattle({
              playerUnits: battle.playerUnits.map((u, idx) => {
                const heroState = state.player_a.heroes?.[idx]
                return heroState ? { ...u, hp: heroState.current_hp || u.hp } : u
              })
            })
          }
          
          if (state.player_b) {
            setBattle({
              enemyUnits: battle.enemyUnits.map((u, idx) => {
                const heroState = state.player_b.heroes?.[idx]
                return heroState ? { ...u, hp: heroState.current_hp || u.hp } : u
              })
            })
          }
          
          // 恢复回合信息
          if (data.turn) {
            setBattle({ turn: data.turn })
          }
          
          // 通知 BattleScene 恢复状态
          const scene = battleGameRef.current?.getBattleScene()
          if (scene) {
            scene.restoreBattleState(data)
          }
        }
      }
    })

    return () => {
      unsubMatch()
      unsubRoomInfo()
      unsubMatchTimeout()
      unsubOpponentAction()
      unsubTurnStart()
      unsubTurnResult()
      unsubBattleEnd()
      unsubDisconnect()
      unsubReconnect()
    }
  }, [battleType, battle.playerUnits, battle.enemyUnits, setBattle, setBattleCards, endBattle, addToast, getCurrentPlayerId, startBattle, applyRoomPlayerIds, decodeWsPayload, isEventForCurrentRoom, resetTransientPvpState, normalizeBattleEndResult])

  // PVP 倒计时递减逻辑
  useEffect(() => {
    if (battleType !== 'pvp' || battle.turnTimeLeft <= 0) return

    const timer = setInterval(() => {
      const currentTime = useGameStore.getState().battle.turnTimeLeft
      const newTime = currentTime - 1
      if (newTime <= 0) {
        // 倒计时结束，清零
        setBattle({ turnTimeLeft: 0 })
      } else {
        setBattle({ turnTimeLeft: newTime })
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [battleType, battle.turnTimeLeft > 0, setBattle])

  // 初始化 Phaser 战斗
  useEffect(() => {
    if (!containerRef.current) return

    let disposed = false
    let pendingRafId: number | null = null

    const waitForContainerAndInit = () => {
      if (disposed || !containerRef.current) return

      // 检查容器尺寸
      const container = document.getElementById('battle-container')
      if (!container) return
      
      const rect = container.getBoundingClientRect()
      console.log('Battle container size:', rect.width, 'x', rect.height)
      
      // 如果容器尺寸还是 0，再等一帧
      if (rect.width === 0 || rect.height === 0) {
        pendingRafId = requestAnimationFrame(waitForContainerAndInit)
      } else {
        initPhaser()
      }
    }

    // 使用 requestAnimationFrame 确保容器渲染完成
    pendingRafId = requestAnimationFrame(waitForContainerAndInit)

    function initPhaser() {
      if (disposed || !containerRef.current || !document.getElementById('battle-container')) {
        return
      }

      if (battleGameRef.current) {
        battleGameRef.current.destroy()
        battleGameRef.current = null
      }

      // 先初始化 Phaser 实例（不带数据）
      const battleGame = new BattleGame('battle-container')
      battleGameRef.current = battleGame

      // 定义回调函数
      const callbacks = {
        battleType,
        onBattleEnd: async (result: BattleResult) => {
          const resultCopy = getBattleResultCopy(result)
          setBattleResult(result)
          battleResultRef.current = result
          endBattle(result)
          const currentBattleId = battleIdRef.current
          
          // 战斗结束，通知后端
          if (currentBattleId && battleType === 'pve') {
            try {
              await submitPveBattleResult(result, currentBattleId)
            } catch (err) {
              console.error('战斗结算失败:', err)
            }
          }
          
          // 更新玩家资源
          if (result === 'win' && player) {
            // 胜利奖励由后端下发，这里只需要刷新玩家数据
            addToast({ message: resultCopy.toast, type: resultCopy.toastType })
          } else if (result !== 'win') {
            addToast({ message: resultCopy.toast, type: resultCopy.toastType })
          }
        },
        onTurnSubmit: async (actions: any[]) => {
          if (battleType === 'pvp') {
            // PVP 模式通过 WebSocket 发送
              const action = actions[0]
              await sendPvpTurnAction(action)
            } else {
              // PVE 模式调用 API
              await submitTurnActions(actions)
          }
        }
      }

      // 根据战斗类型初始化
      const initBattle = async () => {
        if (battleType === 'pve') {
          if (createBattleFromSnapshot(battleGame, callbacks)) {
            console.log('[Battle] 已恢复未完成的 PVE 战斗:', useGameStore.getState().battle.battleId)
            return
          }

          // PVE: 先获取数据，再创建场景
          const result = await startPveBattle(useGameStore.getState().battle.stageId || 1)
          if (result) {
            if (disposed || !document.getElementById('battle-container')) return
            // 创建场景并传入真实数据
            battleGame.create({
              ...callbacks,
              playerUnits: result.playerUnits as any,
              enemyUnits: result.enemyUnits as any,
              handCards: result.handCards as any,
              maxRounds: result.maxRounds || 30,
              round: 1,
              turnTimeLeft: 10,
            })
          } else {
            addToast({ message: 'PVE 开战失败，未进入测试战斗', type: 'error' })
            navigate('/dungeon')
          }
        } else {
          resetTransientPvpState({ clearResult: true })

          // PVP: 从 localStorage 读取房间信息（由 PvpPanel 存入）
          let roomInfo = null
          const roomInfoStr = localStorage.getItem('pvpRoomInfo')
          if (roomInfoStr) {
            try {
              roomInfo = JSON.parse(roomInfoStr)
              pvpRoomInfoRef.current = roomInfo
            } catch (err) {
              console.error('[Battle] 解析 localStorage 房间信息失败:', err)
              localStorage.removeItem('pvpRoomInfo')
              pvpRoomInfoRef.current = null
            }
          } else {
            roomInfo = pvpRoomInfoRef.current
          }

          if (roomInfo) {
            try {
              console.log('[Battle] 从 localStorage 读取房间信息:', roomInfo)
              applyRoomPlayerIds(roomInfo)

              // 设置 battleId
              if (roomInfo.room_id) {
                setBattleId(roomInfo.room_id)
                battleIdRef.current = roomInfo.room_id  // 同步更新 ref
              }
              
              // 确定当前玩家是 player_a 还是 player_b
              const currentUserId = currentPlayerIdRef.current || getCurrentPlayerId()
              const isPlayerA = String(roomInfo.player_a?.player_id) === currentUserId
              const myData = isPlayerA ? roomInfo.player_a : roomInfo.player_b
              const opponentData = isPlayerA ? roomInfo.player_b : roomInfo.player_a
              
              console.log('[Battle] 当前玩家:', isPlayerA ? 'player_a' : 'player_b')
              
              // 转换侠客数据格式
              let playerUnits: BattleUnit[] = (myData?.heroes || []).map((h: any) => normalizeBattleUnit(h, true))
              
              let enemyUnits: BattleUnit[] = (opponentData?.heroes || []).map((h: any) => normalizeBattleUnit(h, false))
              
              // 如果英雄数组为空，使用测试数据（避免战斗立即结束）
              if (playerUnits.length === 0 || enemyUnits.length === 0) {
                console.warn('[Battle] 英雄数组为空，使用测试数据')
                playerUnits = [
                  { id: 1, heroId: 1, name: '令狐冲', hp: 3200, maxHp: 3200, atk: 450, def: 180, spd: 120, crit: 0, quality: 'legendary', isPlayer: true },
                  { id: 2, heroId: 2, name: '任盈盈', hp: 2800, maxHp: 2800, atk: 380, def: 220, spd: 135, crit: 0, quality: 'epic', isPlayer: true },
                  { id: 3, heroId: 3, name: '东方不败', hp: 3500, maxHp: 3500, atk: 520, def: 150, spd: 145, crit: 0, quality: 'legendary', isPlayer: true },
                ]
                enemyUnits = [
                  { id: 101, heroId: 101, name: '金轮法王', hp: 3800, maxHp: 3800, atk: 480, def: 200, spd: 110, crit: 0, quality: 'legendary', isPlayer: false },
                  { id: 102, heroId: 102, name: '欧阳锋', hp: 3000, maxHp: 3000, atk: 420, def: 170, spd: 125, crit: 0, quality: 'epic', isPlayer: false },
                  { id: 103, heroId: 103, name: '梅超风', hp: 2500, maxHp: 2500, atk: 350, def: 160, spd: 140, crit: 0, quality: 'rare', isPlayer: false },
                ]
              }
              
              // 生成手牌
              const handCards: BattleHandCard[] = await generateHandCards(myData?.heroes || [])
              
              // 设置战斗数据
              const maxRounds = roomInfo.max_turns || 30
              setBattle({
                playerUnits,
                enemyUnits,
                maxRounds: maxRounds,
              })
              setBattleCards(handCards)
              
              // 创建场景
              if (disposed || !document.getElementById('battle-container')) return
              battleGame.create({
                ...callbacks,
                playerUnits: playerUnits as any,
                enemyUnits: enemyUnits as any,
                handCards: handCards as any,
                maxRounds: maxRounds,
                round: 1,
                turnTimeLeft: 10,
              })
              
              console.log('[Battle] PVP 战斗已初始化，房间ID:', roomInfo.room_id)
            } catch (err) {
              console.error('[Battle] 解析房间信息失败:', err)
              // 解析失败，使用测试数据
              battleGame.create(callbacks)
            }
          } else if (createBattleFromSnapshot(battleGame, callbacks)) {
            console.log('[Battle] 已恢复未完成的 PVP 战斗:', useGameStore.getState().battle.battleId)
          } else {
            // 没有房间信息，可能是直接访问或刷新页面
            console.warn('[Battle] 未找到 PVP 房间信息，返回匹配页面')
            navigate('/pvp')
          }
        }
      }

      initBattle()
    }

    return () => {
      disposed = true
      if (pendingRafId !== null) {
        cancelAnimationFrame(pendingRafId)
      }
      if (battleGameRef.current) {
        battleGameRef.current.destroy()
        battleGameRef.current = null
      }
    }
  }, [addToast, battleType, createBattleFromSnapshot, endBattle, navigate, sendPvpTurnAction, setBattle, setBattleCards, startPveBattle, submitPveBattleResult, submitTurnActions])

  const handleBack = () => {
    resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
    setBattleId(null)
    battleIdRef.current = null
    if (battleGameRef.current) {
      battleGameRef.current.destroy()
      battleGameRef.current = null
    }
    // 离开页面时离开 PVP 匹配
    if (battleType === 'pvp' && battleId) {
      wsManager.sendPvpAction({ action: 'cancel' })
    }
    // 清除房间信息
    if (battle.battleResult) {
      resetPveBattleTracking()
      clearBattle()
    }
    // 返回对应页面（避免 -1 无历史记录）
    navigate(battleType === 'pvp' ? '/pvp' : '/main')
  }

  const handleRestart = async () => {
    resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
    resetPveBattleTracking()
    setBattleId(null)
    battleIdRef.current = null
    clearBattle()
    if (battleGameRef.current) {
      battleGameRef.current.destroy()
      battleGameRef.current = null
    }

    // 重新开始战斗
    if (battleType === 'pve') {
      if (!containerRef.current) return

      const battleGame = new BattleGame('battle-container')
      battleGameRef.current = battleGame
      const result = await startPveBattle(1)

      if (result) {
        battleGame.create({
          battleType,
          onBattleEnd: async (resultValue: BattleResult) => {
            setBattleResult(resultValue)
            battleResultRef.current = resultValue
            endBattle(resultValue)
            const currentBattleId = battleIdRef.current
            if (currentBattleId) {
              await submitPveBattleResult(resultValue, currentBattleId)
            }
          },
          onTurnSubmit: async (actions: any[]) => {
            await submitTurnActions(actions)
          },
          playerUnits: result.playerUnits as any,
          enemyUnits: result.enemyUnits as any,
          handCards: result.handCards as any,
          maxRounds: result.maxRounds || 30,
          round: 1,
          turnTimeLeft: 10,
        })
      } else {
        battleGame.create({
          battleType,
          onBattleEnd: (resultValue: BattleResult) => {
            setBattleResult(resultValue)
            battleResultRef.current = resultValue
            endBattle(resultValue)
          },
        })
      }
    } else {
      // PVP 模式返回匹配页面
      navigate('/pvp')
    }
  }

  return (
    <div className="battle-panel">
      {/* 顶部导航 */}
      <div className="battle-header">
        <button className="back-btn" onClick={handleBack}>
          <span className="back-btn__icon">←</span>
          <span>返回</span>
        </button>
        <div className="header-meta">
          <div className="header-kicker">{battleType === 'pve' ? '单人试炼' : '实时对决'}</div>
          <div className="header-title">
            ⚔ {battleType === 'pve' ? '副本战斗' : getPvpTitle()}
          </div>
        </div>
        <div className="battle-mode-pill">
          {battleType === 'pve' ? 'PVE' : 'PVP'}
        </div>
      </div>

      {(hasRecoveredBattle || isReconnectPending) && (
        <div className="battle-status-stack">
          {isReconnectPending && (
            <div className="battle-status-banner reconnecting">
              连接中断，正在尝试恢复当前战斗...
            </div>
          )}
          {hasRecoveredBattle && (
            <div className="battle-status-banner resumed">
              已恢复未完成战斗，从第 {battle.turn || battle.round || 1} 回合继续
              <button
                className="battle-status-close"
                onClick={() => setHasRecoveredBattle(false)}
              >
                知道了
              </button>
            </div>
          )}
        </div>
      )}

      {/* 匹配中状态 */}
      {isMatching && battleType === 'pvp' && (
        <div className="matching-overlay">
          <div className="matching-content">
            <div className="matching-spinner">⚔</div>
            <div className="matching-text">匹配对手中...</div>
            <button className="btn btn-dark" onClick={handleBack}>取消</button>
          </div>
        </div>
      )}

      {/* Phaser 战斗容器 */}
      <div
        id="battle-container"
        ref={containerRef}
        className="battle-container"
      />

      {/* 战斗结果弹窗 */}
      {battleResult && (
        <div className="result-overlay">
          <div className="result-card">
            <div className={`result-title ${battleResult}`}>
              {getBattleResultCopy(battleResult).title}
            </div>
            <div className="result-desc">
              {getBattleResultCopy(battleResult).desc}
            </div>
            <div className="result-actions">
              <button className="btn btn-gold" onClick={handleRestart}>再来一局</button>
              <button className="btn btn-dark" onClick={handleBack}>返回</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
