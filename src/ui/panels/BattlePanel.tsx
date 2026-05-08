/**
 * 战斗面板 - 集成 Phaser 战斗场景 + 真实 API/WebSocket
 */
import { useEffect, useRef, useState, useCallback } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BattleGame } from '../../game/BattleGame'
import { useGameStore, BattleUnit, BattleHandCard, Hero } from '../../store/gameStore'
import { battleApi, coopApi, deckApi, playerApi } from '../../net/api'
import { wsManager } from '../../net/websocket'
import {
  loadMartialConfigs,
  getMartialConfig,
  MARTIAL_TYPE_NAMES,
  MARTIAL_QUALITY_KEYS,
} from '../../config/martialConfig'
import {
  TOWER_ENTRY_BASE,
  getMainlineStageById,
  getDailyDungeonByBattleStageId,
  getLimitedDungeonByBattleStageId,
  getTowerFloorFromStageId,
} from '../../config/dungeonConfig'
import { findHeroConfigByName, getHeroConfig, loadHeroConfigs } from '../../config/heroConfig'
import { getLocalEquippedSkinId, getLoadedSkinConfigs, loadSkinConfigs, resolveHeroImagePath } from '../../config/skinConfig'
import { WUXIA_UI_TEXT, getBattleModeCopy, getBattleResultCopy } from '../../config/wuxiaUiText'
import { isBattleInProgress } from '../../utils/battle'
import { applyPlayerProgressionRewards } from '../../utils/progression'
import { normalizeRewardDisplay } from '../../utils/rewardDisplay'
import {
  buildCoopFallbackTurnPlayback,
  estimateCoopActionImpact,
  getCoopBattleHeroes,
  getCoopBossHp,
  getCoopBossMartials,
  getCoopBossMartialIds,
  getCoopBossMaxHp,
  isMatchingCoopBattleRoom,
} from './battleCoopState'
import { resolveEnemyBattleImagePath } from './battleUnitImage'
import { buildPveReplayRoundResult, normalizePveSettlementDetail, type PveSettlementDetail } from './pveSettlement'
import './BattlePanel.css'

type BattleResult = 'win' | 'lose' | 'draw'
type BattleType = 'pve' | 'pvp' | 'coop'
type RemoteDungeonKind = 'elite' | 'daily' | 'boss' | 'challenge'
type DungeonReturnSection = 'mainline' | RemoteDungeonKind

type BattleRouteState = {
  roomId?: string | number
  stageId?: string | number
}

type CoopResultReward = {
  label: string
  count?: number
}

type CoopResultRank = {
  id: string | number
  name: string
  damage: number
  contribution?: number
  rank: number
  isSelf: boolean
}

type CoopResultDetail = {
  title: string
  summary: string
  myRank?: number
  myDamage?: number
  myContribution?: number
  damageMvp?: string
  healMvp?: string
  rewards: CoopResultReward[]
  ranks: CoopResultRank[]
}

function invertBattleResult(result: BattleResult): BattleResult {
  if (result === 'win') return 'lose'
  if (result === 'lose') return 'win'
  return 'draw'
}

function parseRemoteDungeonStage(stageId: string): RemoteDungeonKind | null {
  const match = stageId.match(/^stage_(elite|daily|boss|challenge)(?:_\d+)+$/)
  return match ? (match[1] as RemoteDungeonKind) : null
}

function getRemoteDungeonStageCopy(stageId: string) {
  const kind = parseRemoteDungeonStage(stageId)

  switch (kind) {
    case 'elite':
      return { kind, label: '精英副本', success: '精英关隘已结算', failure: '精英关隘此番失利' }
    case 'daily':
      return { kind, label: '每日历练', success: '每日历练已结算', failure: '每日历练未竟全功' }
    case 'boss':
      return { kind, label: '首领讨伐', success: '首领讨伐已结算', failure: '首领讨伐暂未告捷' }
    case 'challenge':
      return { kind, label: '挑战试炼', success: '挑战试炼已结算', failure: '挑战试炼暂未通过' }
    default:
      return null
  }
}

function getDungeonReturnSection(stageId: string | number | null | undefined): DungeonReturnSection {
  const resolvedStageId = String(stageId || '')
  const remoteKind = parseRemoteDungeonStage(resolvedStageId)

  if (remoteKind) {
    return remoteKind
  }

  return resolvedStageId.startsWith('stage_') ? 'mainline' : 'mainline'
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

function resolveBattleHeroConfigId(hero: any): string | undefined {
  const rawConfigId = hero?.config_id ?? hero?.configId
  if (rawConfigId != null) {
    const normalized = String(rawConfigId).trim()
    if (normalized) {
      if (normalized.startsWith('hero_')) return normalized

      const numericId = extractNumericId(normalized)
      if (numericId > 0) {
        return `hero_${String(numericId).padStart(3, '0')}`
      }
    }
  }

  const rawHeroId = hero?.hero_id ?? hero?.heroId
  const numericHeroId = extractNumericId(rawHeroId)
  if (numericHeroId > 0) {
    return `hero_${String(numericHeroId).padStart(3, '0')}`
  }

  const matchedHeroConfig = findHeroConfigByName(String(hero?.name || ''))
  return matchedHeroConfig?.id
}

function normalizeBattleUnit(hero: any, isPlayer: boolean): BattleUnit {
  const instanceId = String(hero?.instance_id ?? hero?.instanceId ?? hero?.id ?? '').trim()
  const configId = resolveBattleHeroConfigId(hero)
  const heroConfig = configId ? getHeroConfig(configId) : findHeroConfigByName(String(hero?.name || ''))
  const equippedSkinId =
    hero?.equippedSkinId ||
    hero?.equipped_skin_id ||
    getLocalEquippedSkinId(instanceId || hero?.id, configId)
  const explicitEnemyImagePath = !isPlayer ? resolveEnemyBattleImagePath(hero) : ''
  const imagePath = explicitEnemyImagePath || resolveHeroImagePath(
    {
      configId,
      equippedSkinId,
      imagePath: heroConfig?.imagePath,
    },
    getLoadedSkinConfigs(),
    'battle',
  )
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
    imagePath,
    martials: Array.isArray(hero?.martial_manifest)
      ? hero.martial_manifest
      : Array.isArray(hero?.martialManifest)
        ? hero.martialManifest
        : Array.isArray(hero?.martials)
          ? hero.martials
          : undefined,
    martialManifest: Array.isArray(hero?.martial_manifest)
      ? hero.martial_manifest
      : Array.isArray(hero?.martialManifest)
        ? hero.martialManifest
        : undefined,
    isBoss: Boolean(hero?.is_boss ?? hero?.isBoss ?? String(hero?.config_id ?? hero?.configId ?? '').includes('boss')),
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

function deriveNeiliCost(config: any): number {
  const explicitCost = Number(config?.neiliCost ?? config?.neili_cost)
  if (Number.isFinite(explicitCost) && explicitCost > 0) {
    return explicitCost
  }

  const quality = Math.min(Math.max(Number(config?.quality) || 1, 1), 5)
  return quality + 1
}

function buildBattleCardDesc(config: any, fallbackDesc: string) {
  if (!config) {
    return fallbackDesc
  }

  const parts = [MARTIAL_TYPE_NAMES[config.type] || config.type]

  if (config.neiliRecover) {
    parts.push(`施放后回复 ${config.neiliRecover} 点内力`)
  }

  if (fallbackDesc) {
    parts.push(fallbackDesc)
  }

  return parts.join('，')
}

function buildNeiliSegments(current: number, max: number) {
  const safeMax = Math.max(1, Math.min(Math.round(max || 0), 12))
  const safeCurrent = Math.max(0, Math.min(Math.round(current || 0), safeMax))
  return Array.from({ length: safeMax }, (_, index) => index < safeCurrent)
}

function calculateMainlineStars(playerUnits: BattleUnit[]) {
  const aliveCount = playerUnits.filter((unit) => unit.hp > 0).length
  if (aliveCount >= playerUnits.length && aliveCount > 0) return 3
  if (aliveCount >= 2) return 2
  return 1
}

function extractSideNeili(payload: any, preferredSide: 'player_a' | 'player_b' | 'player' | 'enemy') {
  if (preferredSide === 'player_a') {
    return {
      current: Number(payload?.player_a_current_neili ?? payload?.playerACurrentNeili ?? 0),
      start: Number(payload?.player_a_start_neili ?? payload?.playerAStartNeili ?? payload?.player_a?.battle_start_neili ?? payload?.player_a?.battleStartNeili ?? 0),
      max: Number(payload?.player_a_max_neili ?? payload?.playerAMaxNeili ?? payload?.player_a?.max_neili ?? payload?.player_a?.maxNeili ?? 0),
    }
  }

  if (preferredSide === 'player_b') {
    return {
      current: Number(payload?.player_b_current_neili ?? payload?.playerBCurrentNeili ?? 0),
      start: Number(payload?.player_b_start_neili ?? payload?.playerBStartNeili ?? payload?.player_b?.battle_start_neili ?? payload?.player_b?.battleStartNeili ?? 0),
      max: Number(payload?.player_b_max_neili ?? payload?.playerBMaxNeili ?? payload?.player_b?.max_neili ?? payload?.player_b?.maxNeili ?? 0),
    }
  }

  if (preferredSide === 'enemy') {
    return {
      current: Number(payload?.enemy_current_neili ?? payload?.enemyCurrentNeili ?? 0),
      start: Number(payload?.enemy_start_neili ?? payload?.enemyStartNeili ?? 0),
      max: Number(payload?.enemy_max_neili ?? payload?.enemyMaxNeili ?? 0),
    }
  }

  return {
    current: Number(payload?.player_current_neili ?? payload?.playerCurrentNeili ?? payload?.current_neili ?? payload?.currentNeili ?? 0),
    start: Number(payload?.player_start_neili ?? payload?.playerStartNeili ?? payload?.battle_start_neili ?? payload?.battleStartNeili ?? 0),
    max: Number(payload?.player_max_neili ?? payload?.playerMaxNeili ?? payload?.max_neili ?? payload?.maxNeili ?? 0),
  }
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
  await Promise.all([loadHeroConfigs(), loadSkinConfigs()])
  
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
          imagePath: config.imagePath,
          name: config.name,
          cost: deriveNeiliCost(config),
          desc: buildBattleCardDesc(config, `伤害倍率 ${config.damageRate}`),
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
  
  return cards.slice(0, 6)
}

async function generateHandCardsFromManifest(
  manifest: any[],
  fallbackHeroes: any[] = [],
): Promise<BattleHandCard[]> {
  if (!Array.isArray(manifest) || manifest.length === 0) {
    return generateHandCards(fallbackHeroes)
  }

  await loadMartialConfigs()
  await Promise.all([loadHeroConfigs(), loadSkinConfigs()])

  const cards: BattleHandCard[] = []

  manifest.forEach((entry, index) => {
    const primitiveMartialId =
      typeof entry === 'string' || typeof entry === 'number'
        ? String(entry)
        : ''
    const configId = String(entry?.config_id ?? entry?.configId ?? entry?.id ?? primitiveMartialId ?? '')
    const martialId = configId || String(entry?.instance_id ?? entry?.instanceId ?? primitiveMartialId ?? `martial_${index + 1}`)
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
      imagePath: entry?.image_path || entry?.imagePath || config?.imagePath,
      name: entry?.name || config?.name || `武功${index + 1}`,
      cost: deriveNeiliCost(config),
      desc: config
        ? buildBattleCardDesc(config, `伤害倍率 ${config.damageRate}`)
        : `${type} 武功`,
      quality: (config ? MARTIAL_QUALITY_KEYS[config.quality] : mapQuality(String(entry?.quality || 'common'))) as any,
      type: cardType,
      targetSide: resolveCardTargetSide(type),
      value: config?.damageRate ?? 1,
    })
  })

  return cards.length > 0 ? cards.slice(0, 6) : generateHandCards(fallbackHeroes)
}

function collectHeroMartialManifest(heroes: any[]): any[] {
  return (heroes || []).flatMap((hero) => {
    const ownerHeroId = String(hero?.instance_id ?? hero?.instanceId ?? hero?.id ?? hero?.config_id ?? hero?.configId ?? '').trim()
    const martials = Array.isArray(hero?.martial_manifest)
      ? hero.martial_manifest
      : Array.isArray(hero?.martialManifest)
        ? hero.martialManifest
        : Array.isArray(hero?.martials)
          ? hero.martials
          : Array.isArray(hero?.martial_ids)
            ? hero.martial_ids
            : []

    return martials
      .map((martial: any) => {
        if (typeof martial === 'string' || typeof martial === 'number') {
          return {
            config_id: String(martial),
            owner_hero_id: ownerHeroId,
          }
        }

        if (martial && typeof martial === 'object') {
          return {
            ...martial,
            owner_hero_id: martial.owner_hero_id ?? martial.ownerHeroId ?? ownerHeroId,
          }
        }

        return null
      })
      .filter(Boolean)
  }).slice(0, 6)
}

function resolveHeroRuntimeId(hero: any) {
  return String(hero?.instance_id ?? hero?.instanceId ?? hero?.id ?? hero?.config_id ?? hero?.configId ?? '').trim()
}

function buildAssignedHandManifest(
  heroes: any[],
  martialAssignment: Record<string, string[]> | undefined,
) {
  if (!martialAssignment || Object.keys(martialAssignment).length === 0) {
    return []
  }

  const manifest = (heroes || []).flatMap((hero) => {
    const ownerHeroId = resolveHeroRuntimeId(hero)
    const candidateKeys = [
      ownerHeroId,
      String(hero?.id ?? '').trim(),
      String(hero?.config_id ?? hero?.configId ?? '').trim(),
    ].filter(Boolean)

    const assignedMartials = candidateKeys
      .map((key) => martialAssignment[key])
      .find((martials) => Array.isArray(martials) && martials.length > 0)

    if (!assignedMartials || assignedMartials.length === 0) {
      return []
    }

    return assignedMartials.map((martialId) => ({
      config_id: String(martialId),
      owner_hero_id: ownerHeroId,
    }))
  })

  return manifest.slice(0, 6)
}

function getCurrentPlayerHandManifest(startPayload: any): any[] {
  const allPlayerHeroes = getCoopBattleHeroes(startPayload, 'player')
  const fullTeamManifest = collectHeroMartialManifest(allPlayerHeroes)
  if (fullTeamManifest.length > 0) {
    return fullTeamManifest
  }

  if (Array.isArray(startPayload?.martial_manifest) && startPayload.martial_manifest.length > 0) {
    return startPayload.martial_manifest
  }

  if (Array.isArray(startPayload?.martialManifest) && startPayload.martialManifest.length > 0) {
    return startPayload.martialManifest
  }

  if (Array.isArray(startPayload?.hand_cards) && startPayload.hand_cards.length > 0) {
    return startPayload.hand_cards
  }

  if (Array.isArray(startPayload?.handCards) && startPayload.handCards.length > 0) {
    return startPayload.handCards
  }

  return []
}

function mergeBattleHandCards(existingCards: BattleHandCard[], incomingCards: BattleHandCard[]) {
  if (existingCards.length === 0) {
    return incomingCards.slice(0, 6).map((card, index) => ({ ...card, id: index + 1 }))
  }
  if (incomingCards.length === 0) {
    return existingCards.map((card, index) => ({ ...card, id: index + 1 }))
  }

  const remainingIncoming = [...incomingCards]
  const merged = existingCards.map((card, index) => {
    const matchIndex = remainingIncoming.findIndex((incomingCard) => {
      const ownerMatches =
        incomingCard.ownerHeroId &&
        card.ownerHeroId &&
        incomingCard.ownerHeroId === card.ownerHeroId &&
        incomingCard.martialId === card.martialId

      const fuzzyMartialMatch =
        !incomingCard.ownerHeroId &&
        incomingCard.martialId === card.martialId

      return ownerMatches || fuzzyMartialMatch
    })

    if (matchIndex < 0) {
      return { ...card, id: index + 1 }
    }

    const matched = remainingIncoming.splice(matchIndex, 1)[0]
    return {
      ...card,
      ...matched,
      ownerHeroId: matched.ownerHeroId || card.ownerHeroId,
      id: index + 1,
    }
  })

  return merged.slice(0, 6)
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

function countAliveUnits(units: BattleUnit[]) {
  return units.filter((unit) => unit.hp > 0).length
}

function getFocusUnit(units: BattleUnit[]) {
  return units.find((unit) => unit.hp > 0) || units[0] || null
}

function formatUnitVital(unit: BattleUnit | null) {
  if (!unit) {
    return '暂无可用侠客'
  }

  return `${WUXIA_UI_TEXT.glossary.hp} ${Math.max(0, unit.hp)}/${Math.max(0, unit.maxHp)}`
}

function formatUnitFocusMeta(unit: BattleUnit | null) {
  if (!unit) {
    return ''
  }

  return `${WUXIA_UI_TEXT.glossary.speed} ${unit.spd} · 攻 ${unit.atk} · 守 ${unit.def}`
}

function isCoopRoomCleared(status: unknown) {
  const normalized = String(status || '').toLowerCase()
  return normalized === 'cleared' || normalized === 'completed' || normalized === 'success'
}

function isCoopRoomFailed(status: unknown) {
  const normalized = String(status || '').toLowerCase()
  return normalized === 'expired' || normalized === 'failed' || normalized === 'closed'
}

function normalizeCoopBossUnit(roomData: any, bossStateData: any): BattleUnit {
  const bossData = {
    ...roomData,
    ...bossStateData,
  }
  const currentHp = getCoopBossHp({ room: roomData, boss_state: bossStateData, ...bossData })
  const maxHp = getCoopBossMaxHp({ room: roomData, boss_state: bossStateData, ...bossData })

  const bossId = String(
    bossData?.boss_id ??
    bossData?.bossId ??
    bossData?.boss_config_id ??
    bossData?.stage_id ??
    roomData?.id ??
    'coop-boss',
  )

  return {
    id: toStableBattleUnitId(bossId, 'coop-boss'),
    instanceId: bossId,
    configId: String(bossData?.boss_config_id ?? bossData?.config_id ?? bossData?.stage_id ?? '').trim() || undefined,
    heroId: extractNumericId(bossId) || 999001,
    name: bossData?.boss_name || bossData?.name || '组队首领',
    hp: currentHp ?? 0,
    maxHp: maxHp ?? 0,
    atk: Number(bossData?.atk ?? bossData?.boss_atk ?? bossData?.attack ?? 520),
    def: Number(bossData?.def ?? bossData?.boss_def ?? bossData?.defense ?? 220),
    spd: Number(bossData?.spd ?? bossData?.boss_spd ?? bossData?.speed ?? 110),
    crit: Number(bossData?.crit ?? bossData?.boss_crit ?? 0),
    quality: 'legendary',
    imagePath: resolveEnemyBattleImagePath(bossData),
    isPlayer: false,
  }
}

function heroMatchesDeckId(hero: Hero, deckId: string) {
  const normalizedDeckId = String(deckId || '').trim()
  if (!normalizedDeckId) return false

  const candidates = [
    String(hero.id ?? '').trim(),
    String(hero.configId ?? '').trim(),
    String(hero.name ?? '').trim(),
  ]

  if (/^\d+$/.test(normalizedDeckId)) {
    const numericDeckId = String(parseInt(normalizedDeckId, 10))
    return candidates.some((candidate) => {
      if (!candidate) return false
      if (candidate === normalizedDeckId || candidate === numericDeckId) return true

      const extracted = candidate.match(/(\d+)/)
      return extracted ? extracted[1] === numericDeckId : false
    })
  }

  return candidates.includes(normalizedDeckId)
}

function formatCoopRewardLabel(data: any): CoopResultReward | null {
  const reward = normalizeRewardDisplay(data)
  return reward ? { label: reward.label, count: reward.count } : null
}

function extractCoopRewards(...sources: any[]): CoopResultReward[] {
  const rawRewards = sources.flatMap((source) => {
    if (!source || typeof source !== 'object') return []

    const candidates = [
      source.rewards,
      source.reward,
      source.my_rewards,
      source.myRewards,
      source.clear_rewards,
      source.clearRewards,
      source.my_reward?.rewards,
      source.myReward?.rewards,
      source.battle_result_data?.rewards,
      source.battle_result_data?.my_reward?.rewards,
    ]

    return candidates.flatMap((candidate) => Array.isArray(candidate) ? candidate : candidate ? [candidate] : [])
  })

  return rawRewards
    .map(formatCoopRewardLabel)
    .filter((reward): reward is CoopResultReward => Boolean(reward))
}

function normalizeCoopRankEntry(data: any, index: number, currentPlayerId: string): CoopResultRank {
  const id = data?.player_id ?? data?.playerId ?? data?.id ?? `rank-${index + 1}`
  const damage = Number(data?.damage ?? data?.damage_dealt ?? data?.damageDealt ?? 0)
  const contribution = Number(data?.contribution ?? data?.contribution_score ?? data?.contributionScore ?? NaN)

  return {
    id,
    name: data?.name || data?.player_name || data?.playerName || '江湖侠客',
    damage,
    contribution: Number.isFinite(contribution) ? contribution : undefined,
    rank: Number(data?.rank ?? index + 1),
    isSelf: Boolean(
      data?.is_self ??
      data?.isSelf ??
      (currentPlayerId && String(id) === currentPlayerId),
    ),
  }
}

function extractCoopRanks(currentPlayerId: string, ...sources: any[]): CoopResultRank[] {
  const rankList = sources
    .flatMap((source) => {
      if (!source || typeof source !== 'object') return []

      const candidates = [
        source.rankings,
        source.ranks,
        source.list,
        source.damage_rank,
        source.damageRank,
        source.damage_rankings,
        source.damageRankings,
        source.battle_result_data?.rankings,
        source.battle_result_data?.damage_rank,
        source.battle_result_data?.damageRank,
      ]

      return candidates.find(Array.isArray) || []
    })
    .map((entry, index) => normalizeCoopRankEntry(entry, index, currentPlayerId))

  const seen = new Set<string>()
  return rankList
    .filter((entry) => {
      const key = String(entry.id)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.rank - b.rank)
}

function normalizeCoopResultDetail(
  result: BattleResult,
  currentPlayerId: string,
  ...sources: any[]
): CoopResultDetail {
  const primary = sources.find((source) => source && typeof source === 'object') || {}
  const resultData = primary?.battle_result_data || primary
  const myReward = resultData?.my_reward || resultData?.myReward || primary?.my_reward || primary?.myReward || {}
  const ranks = extractCoopRanks(currentPlayerId, ...sources)
  const selfRank = ranks.find((entry) => entry.isSelf)
  const rewards = extractCoopRewards(...sources)
  const damageMvp =
    resultData?.damage_mvp?.name ||
    resultData?.damageMvp?.name ||
    resultData?.mvp?.damage?.name ||
    resultData?.mvp_name ||
    resultData?.mvpName ||
    ranks[0]?.name
  const healMvp =
    resultData?.heal_mvp?.name ||
    resultData?.healMvp?.name ||
    resultData?.mvp?.heal?.name

  return {
    title: result === 'win' ? '首领已破' : result === 'lose' ? '攻坚结束' : '攻坚结算',
    summary: String(
      resultData?.summary ||
      resultData?.result_hint ||
      resultData?.resultHint ||
      primary?.summary ||
      primary?.result_hint ||
      '本次攻坚战果已按贡献结算。',
    ),
    myRank: Number(myReward?.rank ?? selfRank?.rank ?? NaN) || undefined,
    myDamage: Number(myReward?.damage ?? myReward?.damage_dealt ?? myReward?.damageDealt ?? selfRank?.damage ?? NaN) || undefined,
    myContribution: Number(myReward?.contribution ?? myReward?.contribution_score ?? myReward?.contributionScore ?? selfRank?.contribution ?? NaN) || undefined,
    damageMvp,
    healMvp,
    rewards,
    ranks,
  }
}

type PveRoundSyncIssue = {
  message: string
  currentRound?: number
  requestedRound?: number
}

function parsePveRoundSyncIssue(payload: any, fallbackRequestedRound?: number): PveRoundSyncIssue | null {
  const code = Number(payload?.code)
  const message = String(payload?.message || payload?.error || '').trim()

  if (code !== 10010 && !message.includes('回合号不连续')) {
    return null
  }

  const matched = message.match(/当前\s*(\d+)\s*,\s*请求\s*(\d+)/)
  const currentRound = matched ? Number(matched[1]) : undefined
  const requestedRound = matched ? Number(matched[2]) : fallbackRequestedRound

  return {
    message: message || '战斗状态已与最新战报脱节',
    currentRound,
    requestedRound,
  }
}

export default function BattlePanel() {
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams<{ battleType?: string }>()
  const routeState = (location.state as BattleRouteState | null) || null
  const containerRef = useRef<HTMLDivElement>(null)
  const battleGameRef = useRef<BattleGame | null>(null)
  const [battleResult, setBattleResult] = useState<BattleResult | null>(null)
  const [coopResultDetail, setCoopResultDetail] = useState<CoopResultDetail | null>(null)
  const [pveSettlementDetail, setPveSettlementDetail] = useState<PveSettlementDetail | null>(null)
  const [isPveSettlementPending, setIsPveSettlementPending] = useState(false)
  const [isMatching, setIsMatching] = useState(false)
  const [showBattleLegend, setShowBattleLegend] = useState(false)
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
  const pveSettlementAppliedRef = useRef(false)
  const pvePendingTurnKeyRef = useRef<string | null>(null)
  // PVP 双方操作状态
  const [playerSubmitted, setPlayerSubmitted] = useState(false)
  const [enemySubmitted, setEnemySubmitted] = useState(false)
  const [hasRecoveredBattle, setHasRecoveredBattle] = useState(false)
  const [isReconnectPending, setIsReconnectPending] = useState(false)
  const [pveSyncIssue, setPveSyncIssue] = useState<PveRoundSyncIssue | null>(null)

  // 消息处理状态（用于去重）
  const lastProcessedTurnRef = useRef<number>(0)
  const lastProcessedActionRef = useRef<string>('')
  const hasTurnStartedRef = useRef(false)
  
  const { 
    player, 
    setPlayer, 
    battle, 
    heroes,
    recordMainlineStageClear,
    recordSideDungeonClear,
    recordTowerProgress,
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
    (routeState?.roomId ? 'coop' : undefined) ||
    (battle.battleId ? battle.battleType : 'pve')
  const battleModeCopy = getBattleModeCopy(battleType)
  const currentRound = battle.turn || battle.round || 1
  const focusUnit = battle.isPlayerTurn ? getFocusUnit(battle.playerUnits) : getFocusUnit(battle.enemyUnits)
  const focusHint = battle.isPlayerTurn
    ? WUXIA_UI_TEXT.battle.focusHints.player
    : WUXIA_UI_TEXT.battle.focusHints.enemy
  const alivePlayerCount = countAliveUnits(battle.playerUnits)
  const aliveEnemyCount = countAliveUnits(battle.enemyUnits)

	  useEffect(() => {
	    Promise.all([loadHeroConfigs(), loadSkinConfigs()]).catch((error) => {
	      console.error('加载战斗侠客/皮肤配置失败:', error)
	    })
	  }, [])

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
      setPveSettlementDetail(null)
      setIsPveSettlementPending(false)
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
    pveSettlementAppliedRef.current = false
    pvePendingTurnKeyRef.current = null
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

  const handlePveSyncIssue = useCallback((issue: PveRoundSyncIssue) => {
    pvePendingTurnKeyRef.current = null
    setPveSyncIssue(issue)
    setBattle({
      isPlayerTurn: false,
      turnTimeLeft: 0,
    })

    const scene = battleGameRef.current?.getBattleScene()
    scene?.waitForServerTurnResolution('战局已变，请重新踏入此局。')

    addToast({
      message: issue.currentRound
        ? `本局战况已失步，战报已推进到第 ${issue.currentRound} 回合`
        : '本局战况已失步，请重新进入',
      type: 'warning',
      duration: 4200,
    })
  }, [addToast, setBattle])

  const collectRewardTotals = useCallback((rewards: Array<{ resource?: 'gold' | 'exp' | 'diamond'; count?: number }>) => {
    return rewards.reduce(
      (acc, reward) => {
        if (!reward.resource || !reward.count) {
          return acc
        }

        acc[reward.resource] += reward.count
        return acc
      },
      { gold: 0, exp: 0, diamond: 0 },
    )
  }, [])

  const syncPlayerStateFromServer = useCallback(async () => {
    try {
      const response: any = await playerApi.getInfo()
      if (response?.code === 0 && response?.data) {
        setPlayer(response.data)
      }
    } catch (error) {
      console.warn('[Battle] 同步玩家信息失败', error)
    }
  }, [setPlayer])

  const applyPveDungeonSettlement = useCallback((result: BattleResult, stageId: string | number | null | undefined) => {
    if (!stageId || pveSettlementAppliedRef.current) {
      return
    }

    const resolvedStageId = String(stageId)
    const stars = calculateMainlineStars(useGameStore.getState().battle.playerUnits)
    const rewardPieces: string[] = []

    if (result === 'win' && player) {
      const resolvedMainline = getMainlineStageById(resolvedStageId)
      if (resolvedMainline) {
        pveSettlementAppliedRef.current = true
        const progress = recordMainlineStageClear(resolvedMainline.stage.id, stars)
        const allRewards = [
          ...resolvedMainline.stage.clearRewards,
          ...(progress.firstClear ? resolvedMainline.stage.firstClearRewards : []),
        ]
        const delta = collectRewardTotals(allRewards)
        const progression = applyPlayerProgressionRewards(player, {
          gold: delta.gold,
          exp: delta.exp,
          diamond: delta.diamond,
        })

        setPlayer(progression.playerPatch)

        rewardPieces.push(
          delta.gold > 0 ? `铜钱 +${delta.gold}` : '',
          delta.exp > 0 ? `阅历 +${delta.exp}` : '',
          delta.diamond > 0 ? `玉珏 +${delta.diamond}` : '',
          progress.firstClear ? '首通之赏已记入' : '',
          progression.leveledUp ? `升至 Lv.${progression.newLevel}` : '',
          `评定 ${stars} 星`,
        )

        addToast({
          message: `${resolvedMainline.stage.stageLabel} 通关，${rewardPieces.filter(Boolean).join(' · ')}`,
          type: 'success',
          duration: 4200,
        })
        void syncPlayerStateFromServer()
        return
      }

      const resolvedRemoteStage = getRemoteDungeonStageCopy(resolvedStageId)
      if (resolvedRemoteStage) {
        pveSettlementAppliedRef.current = true
        addToast({
          message: `${resolvedRemoteStage.success}，副本次数与赏格已更新`,
          type: 'success',
          duration: 4200,
        })
        void syncPlayerStateFromServer()
        return
      }

      const resolvedDaily = getDailyDungeonByBattleStageId(resolvedStageId)
      if (resolvedDaily) {
        pveSettlementAppliedRef.current = true
        const progress = recordSideDungeonClear('daily', resolvedDaily.id, true)
        const allRewards = [
          ...resolvedDaily.rewards,
          ...(progress.firstClear ? resolvedDaily.firstClearRewards : []),
        ]
        const delta = collectRewardTotals(allRewards)
        const progression = applyPlayerProgressionRewards(player, {
          gold: delta.gold,
          exp: delta.exp,
          diamond: delta.diamond,
        })

        setPlayer(progression.playerPatch)
        addToast({
          message: `${resolvedDaily.title} 历练完成，今日已用 ${progress.attemptsUsed}/${resolvedDaily.maxAttempts}${delta.gold || delta.exp || delta.diamond ? ` · ${[
            delta.gold > 0 ? `铜钱 +${delta.gold}` : '',
            delta.exp > 0 ? `阅历 +${delta.exp}` : '',
            delta.diamond > 0 ? `玉珏 +${delta.diamond}` : '',
            progression.leveledUp ? `升至 Lv.${progression.newLevel}` : '',
          ].filter(Boolean).join(' · ')}` : ''}`,
          type: 'success',
          duration: 4200,
        })
        void syncPlayerStateFromServer()
        return
      }

      const resolvedLimited = getLimitedDungeonByBattleStageId(resolvedStageId)
      if (resolvedLimited) {
        pveSettlementAppliedRef.current = true
        const progress = recordSideDungeonClear('limited', resolvedLimited.id, true)
        const allRewards = [
          ...resolvedLimited.rewards,
          ...(progress.firstClear ? resolvedLimited.firstClearRewards : []),
        ]
        const delta = collectRewardTotals(allRewards)
        const progression = applyPlayerProgressionRewards(player, {
          gold: delta.gold,
          exp: delta.exp,
          diamond: delta.diamond,
        })

        setPlayer(progression.playerPatch)
        addToast({
          message: `${resolvedLimited.title} 已通关，本期已用 ${progress.attemptsUsed}/${resolvedLimited.maxAttempts}${delta.gold || delta.exp || delta.diamond ? ` · ${[
            delta.gold > 0 ? `铜钱 +${delta.gold}` : '',
            delta.exp > 0 ? `阅历 +${delta.exp}` : '',
            delta.diamond > 0 ? `玉珏 +${delta.diamond}` : '',
            progression.leveledUp ? `升至 Lv.${progression.newLevel}` : '',
          ].filter(Boolean).join(' · ')}` : ''}`,
          type: 'success',
          duration: 4200,
        })
        void syncPlayerStateFromServer()
        return
      }

      const towerFloor = getTowerFloorFromStageId(resolvedStageId)
      if (towerFloor) {
        pveSettlementAppliedRef.current = true
        const previousHighest = useGameStore.getState().dungeon.tower.highestFloor
        const progress = recordTowerProgress(towerFloor, stars)
        const milestoneRewards = []
        if (previousHighest < 10 && progress.highestFloor >= 10) {
          milestoneRewards.push(TOWER_ENTRY_BASE.firstClearRewards[0])
        }
        if (previousHighest < 20 && progress.highestFloor >= 20) {
          milestoneRewards.push(TOWER_ENTRY_BASE.firstClearRewards[1])
        }
        const allRewards = [...TOWER_ENTRY_BASE.rewards, ...milestoneRewards]
        const delta = collectRewardTotals(allRewards)
        const progression = applyPlayerProgressionRewards(player, {
          gold: delta.gold,
          exp: delta.exp,
          diamond: delta.diamond,
        })

        setPlayer(progression.playerPatch)
        addToast({
          message: `试炼高塔第 ${towerFloor} 层告破 · 评定 ${stars} 星 · 已登至 ${progress.currentFloor} 层${delta.diamond > 0 ? ` · 玉珏 +${delta.diamond}` : ''}${progression.leveledUp ? ` · 升至 Lv.${progression.newLevel}` : ''}`,
          type: 'success',
          duration: 4200,
        })
        void syncPlayerStateFromServer()
        return
      }
    }

    if (result !== 'win') {
      const resolvedRemoteStage = getRemoteDungeonStageCopy(resolvedStageId)
      if (resolvedRemoteStage) {
        pveSettlementAppliedRef.current = true
        addToast({
          message: `${resolvedRemoteStage.failure}，副本次数以战报结算为准`,
          type: 'warning',
          duration: 3600,
        })
        void syncPlayerStateFromServer()
        return
      }

      const resolvedDaily = getDailyDungeonByBattleStageId(resolvedStageId)
      if (resolvedDaily) {
        pveSettlementAppliedRef.current = true
        const progress = recordSideDungeonClear('daily', resolvedDaily.id, false)
        addToast({
          message: `${resolvedDaily.title} 未竟全功，今日次数记为 ${progress.attemptsUsed}/${resolvedDaily.maxAttempts}`,
          type: 'warning',
          duration: 3600,
        })
        void syncPlayerStateFromServer()
        return
      }

      const resolvedLimited = getLimitedDungeonByBattleStageId(resolvedStageId)
      if (resolvedLimited) {
        pveSettlementAppliedRef.current = true
        const progress = recordSideDungeonClear('limited', resolvedLimited.id, false)
        addToast({
          message: `${resolvedLimited.title} 此番失利，本期次数记为 ${progress.attemptsUsed}/${resolvedLimited.maxAttempts}`,
          type: 'warning',
          duration: 3600,
        })
        void syncPlayerStateFromServer()
      }
    }
  }, [
    addToast,
    collectRewardTotals,
    player,
    recordMainlineStageClear,
    recordSideDungeonClear,
    recordTowerProgress,
    setPlayer,
    syncPlayerStateFromServer,
  ])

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
    setIsPveSettlementPending(true)

    try {
      const currentStageId = useGameStore.getState().battle.stageId || routeState?.stageId
      const response: any = await battleApi.submitPve(currentBattleId, result, {
        stageId: currentStageId ? String(currentStageId) : undefined,
        seed: pveSeedRef.current,
        actions: pveTurnActionsRef.current,
        round_results: pveRoundResultsRef.current,
        duration: Math.max(1, Math.floor((Date.now() - pveStartedAtRef.current) / 1000)),
      })
      if (response?.code !== 0) {
        throw new Error(response?.message || '战斗结算失败')
      }
      const detail = normalizePveSettlementDetail(response?.data, result)
      if (detail) {
        setPveSettlementDetail(detail)
      }
      void syncPlayerStateFromServer()
      localStorage.removeItem(PVE_RUNTIME_STORAGE_KEY)
    } catch (err) {
      console.error('PVE 战斗结算失败:', err)
      addToast({ message: '战斗结算失败，请稍后重试', type: 'warning' })
    } finally {
      setIsPveSettlementPending(false)
      pveSubmitInFlightRef.current = false
    }
  }, [addToast, routeState?.stageId, syncPlayerStateFromServer])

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
    const playerNeili = extractSideNeili(payload, 'player')
    const enemyNeili = extractSideNeili(payload, 'enemy')
    const scene = battleGameRef.current?.getBattleScene()
    const payloadHandCards = Array.isArray(payload?.hand_cards)
      ? payload.hand_cards
      : Array.isArray(payload?.handCards)
        ? payload.handCards
        : null

    const nextPlayerUnits = Array.isArray(payload?.player_units)
      ? payload.player_units.map((unit: any) => normalizeBattleUnit(unit, true))
      : applyHpChangesToUnits(currentBattle.playerUnits, normalizedTurnResult.hpChanges)

    const nextEnemyUnits = Array.isArray(payload?.enemy_units)
      ? payload.enemy_units.map((unit: any) => normalizeBattleUnit(unit, false))
      : applyHpChangesToUnits(currentBattle.enemyUnits, normalizedTurnResult.hpChanges)

    const nextHandCards = Array.isArray(payloadHandCards)
      ? mergeBattleHandCards(
          currentBattle.handCards,
          await generateHandCardsFromManifest(payloadHandCards, payload?.player_units || currentBattle.playerUnits),
        )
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

    pvePendingTurnKeyRef.current = null

    setBattle({
      playerUnits: nextPlayerUnits,
      enemyUnits: nextEnemyUnits,
      round: nextRound,
      turn: nextRound,
      isPlayerTurn: !battleResult,
      turnTimeLeft,
      playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
      playerStartNeili: playerNeili.start || currentBattle.playerStartNeili,
      playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
      enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
      enemyStartNeili: enemyNeili.start || currentBattle.enemyStartNeili,
      enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
      battleResult,
    })
    setBattleCards(nextHandCards)

    if (scene) {
      scene.syncBattleState(
        undefined,
        undefined,
        nextHandCards as any,
        {
          playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
          playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
          enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
          enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
        },
      )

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

      scene.syncBattleState(
        nextPlayerUnits as any,
        nextEnemyUnits as any,
        undefined,
        {
          playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
          playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
          enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
          enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
        },
      )
    }

    if (battleResult) {
      const resultCopy = getBattleResultCopy(battleResult)
      setBattleResult(battleResult)
      battleResultRef.current = battleResult
      endBattle(battleResult)
      applyPveDungeonSettlement(battleResult, currentBattle.stageId)
      scene?.syncBattleEnded()
      addToast({ message: resultCopy.toast, type: resultCopy.toastType })

      const currentBattleId = battleIdRef.current
      if (currentBattleId) {
        await submitPveBattleResult(battleResult, currentBattleId)
      }
      return
    }

    scene?.startAuthoritativePlayerTurn(nextRound, turnTimeLeft)
  }, [addToast, applyPveDungeonSettlement, endBattle, resolvePveBattleResult, setBattle, setBattleCards, submitPveBattleResult])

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

    let actionType: 'use_martial' | 'meditate' | 'skip' | 'auto' = 'use_martial'
    if (action.actionType === 'auto') {
      actionType = 'auto'
    } else if (action.actionType === 'meditate') {
      actionType = 'meditate'
    } else if (action.actionType === 'skip') {
      actionType = 'meditate'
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

    if (
      battleType === 'coop' &&
      routeState?.roomId &&
      !isMatchingCoopBattleRoom(snapshot.battleId, routeState.roomId)
    ) {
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
      playerCurrentNeili: snapshot.playerCurrentNeili,
      playerMaxNeili: snapshot.playerMaxNeili,
      enemyCurrentNeili: snapshot.enemyCurrentNeili,
      enemyMaxNeili: snapshot.enemyMaxNeili,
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
  }, [addToast, battleType, restorePveBattleTracking, routeState?.roomId])

  // 开始 PVE 战斗
  const startPveBattle = useCallback(async (stageId: string | number = 1) => {
    try {
      setPveSyncIssue(null)
      setPveSettlementDetail(null)
      setIsPveSettlementPending(false)
      await Promise.all([loadHeroConfigs(), loadSkinConfigs()])
      await loadMartialConfigs()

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
          .filter((id): id is string | number => id !== null && id !== 0 && id !== '')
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
        const deckAssignedManifest = buildAssignedHandManifest(playerHeroes || [], pveDeckPayload.martialAssignment)
        const martialManifest = deckAssignedManifest.length > 0
          ? deckAssignedManifest
          : getCurrentPlayerHandManifest(res.data)
        const seed = res.data?.seed || snapshot?.seed || 0
        const maxTurns = res.data?.max_turns || res.data?.maxTurns || 20
        const stageKey = res.data?.stage_id || res.data?.stageId || stageId
        const playerNeili = extractSideNeili(res.data, 'player')
        const enemyNeili = extractSideNeili(res.data, 'enemy')
        
        if (!battleId) {
          throw new Error('战局凭证缺失')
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
          playerCurrentNeili: playerNeili.current || 5,
          playerStartNeili: playerNeili.start || 5,
          playerMaxNeili: playerNeili.max || 10,
          enemyCurrentNeili: enemyNeili.current || 5,
          enemyStartNeili: enemyNeili.start || 5,
          enemyMaxNeili: enemyNeili.max || 10,
        })
        setBattleCards(handCards)
        void syncPlayerStateFromServer()
        
        console.log('PVE 战斗初始化:', { battleId, playerUnits, enemyUnits, handCards, seed, stageKey })
        
        return {
          battle_id: battleId,
          playerUnits,
          enemyUnits,
          handCards,
          seed,
          maxRounds: maxTurns || 20,
          playerCurrentNeili: playerNeili.current || 5,
          playerMaxNeili: playerNeili.max || 10,
          enemyCurrentNeili: enemyNeili.current || 5,
          enemyMaxNeili: enemyNeili.max || 10,
        }
      }
      return null
    } catch (err) {
      console.error('开始PVE战斗失败:', err)
      addToast({ message: '开始战斗失败', type: 'error' })
      return null
    }
  }, [addToast, persistPveBattleTracking, resetPveBattleTracking, setBattle, setBattleCards, startBattle, syncPlayerStateFromServer])

  const loadLocalCoopHeroes = useCallback(async () => {
    let heroIds: string[] = []
    let martialAssignment: Record<string, string[]> = {}

    try {
      const deckRes: any = await deckApi.get()
      if (deckRes?.code === 0 && deckRes?.data) {
        const deck = selectDeckByType(deckRes.data, 'pve')
        heroIds = sanitizeDeckHeroIds(deck?.hero_ids || [])
        martialAssignment = sanitizeMartialAssignment(deck?.martial_assignment)
      }
    } catch (error) {
      console.warn('[Battle] 读取协作阵容失败，回退到本地阵容', error)
    }

    if (heroIds.length === 0) {
      heroIds = (formation?.slots || [])
        .filter((id): id is number => id !== null && id !== 0)
        .map((id) => String(id))
      martialAssignment = sanitizeMartialAssignment(formation?.martialAssignment)
    }

    const playerHeroes = heroIds
      .map((heroId) => heroes.find((hero) => heroMatchesDeckId(hero, heroId)))
      .filter((hero): hero is Hero => Boolean(hero))
      .map((hero) => {
        const assignedMartials =
          martialAssignment[String(hero.id)] ||
          martialAssignment[String(hero.configId || '')] ||
          hero.equippedMartials ||
          hero.martials.map((martialId) => String(martialId))

        return {
          id: hero.id,
          instance_id: String(hero.id),
          config_id: hero.configId ?? hero.id,
          hero_id: hero.id,
          name: hero.name,
          current_hp: hero.stats?.hp ?? hero.hp ?? 0,
          max_hp: hero.stats?.hp ?? hero.hp ?? 0,
          atk: hero.stats?.atk ?? hero.atk ?? 0,
          def: hero.stats?.def ?? hero.def ?? 0,
          spd: hero.stats?.spd ?? hero.spd ?? 0,
          crit: hero.stats?.crit ?? 0,
          quality: hero.quality,
          martials: assignedMartials,
        }
      })

    return {
      playerHeroes,
      handManifest: buildAssignedHandManifest(playerHeroes, martialAssignment),
    }
  }, [formation?.martialAssignment, formation?.slots, heroes])

  const startCoopBattle = useCallback(async (
    roomIdInput?: string | number | null,
    fallbackStageId?: string | number | null,
  ) => {
    const roomId = String(
      roomIdInput ??
      routeState?.roomId ??
      useGameStore.getState().battle.battleId ??
      '',
    ).trim()

    if (!roomId) {
      addToast({ message: '攻坚房间信息缺失，请先回大厅重新进入', type: 'error' })
      return null
    }

    try {
      setPveSyncIssue(null)
      setCoopResultDetail(null)
      setPveSettlementDetail(null)
      setIsPveSettlementPending(false)
      await Promise.all([loadHeroConfigs(), loadSkinConfigs()])
      await loadMartialConfigs()

      const [enterRes, roomRes, bossRes]: any[] = await Promise.all([
        coopApi.enterBattle(roomId),
        coopApi.getRoomInfo(roomId).catch(() => null),
        coopApi.getBossState(roomId).catch(() => null),
      ])

      if (enterRes?.code !== 0 && roomRes?.code !== 0) {
        throw new Error(enterRes?.msg || roomRes?.msg || '攻坚战场暂未开放')
      }

      const enterData = enterRes?.code === 0 ? (enterRes.data || {}) : {}
      const snapshot = enterData?.battle_snapshot || enterData?.battleSnapshot || {}
      const roomData = roomRes?.code === 0 ? roomRes.data : (enterData?.room || snapshot?.room || {})
      const bossStateData =
        bossRes?.code === 0
          ? bossRes.data
          : (enterData?.boss_state || enterData?.bossState || snapshot?.boss_state || snapshot?.bossState || {})

      let playerHeroes = getCoopBattleHeroes(enterData, 'player')
      const enemyHeroes = getCoopBattleHeroes(enterData, 'enemy')

      let martialManifest = getCurrentPlayerHandManifest(enterData)

      if (!Array.isArray(playerHeroes) || playerHeroes.length === 0) {
        const localSnapshot = await loadLocalCoopHeroes()
        playerHeroes = localSnapshot.playerHeroes
        if (martialManifest.length === 0) {
          martialManifest = localSnapshot.handManifest
        }
      }

      if (!Array.isArray(playerHeroes) || playerHeroes.length === 0) {
        throw new Error('未找到可用阵容，请先前往布阵')
      }

      const playerUnits: BattleUnit[] = playerHeroes.map((hero: any) => normalizeBattleUnit(hero, true))
      const enemyUnitsFromHeroes: BattleUnit[] = enemyHeroes.map((hero: any) => normalizeBattleUnit(hero, false))
      const bossHp = getCoopBossHp({ room: roomData, boss_state: bossStateData })
      const bossMaxHp = getCoopBossMaxHp({ room: roomData, boss_state: bossStateData })
      const bossIndex = bossHp !== null || bossMaxHp !== null
        ? enemyHeroes.findIndex((hero: any) =>
            Boolean(hero?.is_boss ?? hero?.isBoss) ||
            String(hero?.config_id ?? hero?.configId ?? '').includes('boss') ||
            Number(hero?.max_hp ?? hero?.maxHp ?? 0) === bossMaxHp,
          )
        : -1
      const enemyUnits: BattleUnit[] = enemyUnitsFromHeroes.length > 0
        ? enemyUnitsFromHeroes.map((unit, index) => index === bossIndex
          ? {
              ...unit,
              hp: bossHp ?? unit.hp,
              maxHp: bossMaxHp ?? unit.maxHp,
            }
          : unit)
        : [normalizeCoopBossUnit(roomData, bossStateData)]
      const handCards: BattleHandCard[] =
        Array.isArray(martialManifest) && martialManifest.length > 0
          ? await generateHandCardsFromManifest(martialManifest, playerHeroes)
          : await generateHandCards(playerHeroes)
      const maxRounds = Number(enterData?.max_turns ?? enterData?.maxTurns ?? roomData?.max_turns ?? 20)
      const stageKey =
        enterData?.stage_id ??
        enterData?.stageId ??
        roomData?.stage_id ??
        roomData?.boss_config_id ??
        fallbackStageId ??
        routeState?.stageId ??
        roomId
      const playerNeili = extractSideNeili(enterData, 'player')
      const enemyNeili = extractSideNeili(enterData, 'enemy')

      setBattleId(roomId)
      battleIdRef.current = roomId
      startBattle(roomId, 'coop', stageKey)
      setBattle({
        playerUnits,
        enemyUnits,
        maxRounds,
        round: 1,
        turn: 1,
        turnTimeLeft: 10,
        playerCurrentNeili: playerNeili.current || 5,
        playerStartNeili: playerNeili.start || 5,
        playerMaxNeili: playerNeili.max || 10,
        enemyCurrentNeili: enemyNeili.current || 5,
        enemyStartNeili: enemyNeili.start || 5,
        enemyMaxNeili: enemyNeili.max || 10,
      })
      setBattleCards(handCards)

      return {
        battle_id: roomId,
        playerUnits,
        enemyUnits,
        handCards,
        maxRounds,
        playerCurrentNeili: playerNeili.current || 5,
        playerMaxNeili: playerNeili.max || 10,
        enemyCurrentNeili: enemyNeili.current || 5,
        enemyMaxNeili: enemyNeili.max || 10,
      }
    } catch (error) {
      console.error('开始协作战斗失败:', error)
      addToast({ message: (error as any)?.message || '踏入攻坚战场失败', type: 'error' })
      return null
    }
  }, [addToast, loadLocalCoopHeroes, routeState?.roomId, routeState?.stageId, setBattle, setBattleCards, startBattle])

  const resolveCoopBattleResult = useCallback((payload: any): BattleResult | null => {
    const directResult = resolvePveBattleResult(payload)
    if (directResult) {
      return directResult
    }

    const roomStatus =
      payload?.status ??
      payload?.room_status ??
      payload?.room?.status ??
      payload?.room_state?.status ??
      payload?.roomState?.status ??
      payload?.battle_result_data?.status

    if (isCoopRoomCleared(roomStatus)) {
      return 'win'
    }

    if (isCoopRoomFailed(roomStatus)) {
      return 'lose'
    }

    const bossHp = getCoopBossHp(payload)
    if (bossHp !== null && bossHp <= 0) {
      return 'win'
    }

    const memberStatus = String(
      payload?.member_status ??
      payload?.player_status ??
      payload?.room_member_status ??
      '',
    ).toLowerCase()

    if (memberStatus === 'dead' || memberStatus === 'left') {
      return 'lose'
    }

    return null
  }, [resolvePveBattleResult])

  const applyCoopTurnResponse = useCallback(async (payload: any) => {
    const currentBattle = useGameStore.getState().battle
    const normalizedTurnResult = normalizeBattleTurnResult(payload)
    const scene = battleGameRef.current?.getBattleScene()
    const payloadHandCards = Array.isArray(payload?.hand_cards)
      ? payload.hand_cards
      : Array.isArray(payload?.handCards)
        ? payload.handCards
        : null

    const playerNeili = extractSideNeili(payload, 'player')
    const enemyNeili = extractSideNeili(payload, 'enemy')
    const bossHp = getCoopBossHp(payload)
    const bossMaxHp = getCoopBossMaxHp(payload)

    const nextPlayerUnits = Array.isArray(payload?.player_units)
      ? payload.player_units.map((unit: any) => normalizeBattleUnit(unit, true))
      : applyHpChangesToUnits(currentBattle.playerUnits, normalizedTurnResult.hpChanges)

    let nextEnemyUnits = currentBattle.enemyUnits
    if (Array.isArray(payload?.enemy_units) && payload.enemy_units.length > 0) {
      nextEnemyUnits = payload.enemy_units.map((unit: any) => normalizeBattleUnit(unit, false))
    } else if (nextEnemyUnits.length > 0 && (bossHp !== null || bossMaxHp !== null)) {
      nextEnemyUnits = [{
        ...nextEnemyUnits[0],
        hp: bossHp ?? nextEnemyUnits[0].hp,
        maxHp: bossMaxHp ?? nextEnemyUnits[0].maxHp,
      }]
    } else if (normalizedTurnResult.hpChanges.length > 0) {
      nextEnemyUnits = applyHpChangesToUnits(currentBattle.enemyUnits, normalizedTurnResult.hpChanges)
    }

    const nextHandCards = Array.isArray(payloadHandCards)
      ? mergeBattleHandCards(
          currentBattle.handCards,
          await generateHandCardsFromManifest(payloadHandCards, payload?.player_units || currentBattle.playerUnits),
        )
      : currentBattle.handCards

    const resolvedRound = Number(
      payload?.turn ??
      payload?.round ??
      normalizedTurnResult.turn ??
      currentBattle.round,
    )
    const turnTimeLeft = Number(payload?.time_limit ?? payload?.turn_time_left ?? 10)
    const coopBattleResult = resolveCoopBattleResult(payload)
    const nextRound = Number(
      payload?.next_round ??
      payload?.nextRound ??
      (coopBattleResult ? resolvedRound : resolvedRound + 1),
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
      isPlayerTurn: !coopBattleResult,
      turnTimeLeft,
      playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
      playerStartNeili: playerNeili.start || currentBattle.playerStartNeili,
      playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
      enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
      enemyStartNeili: enemyNeili.start || currentBattle.enemyStartNeili,
      enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
      battleResult: coopBattleResult,
    })
    setBattleCards(nextHandCards)

    if (scene) {
      scene.syncBattleState(
        undefined,
        undefined,
        nextHandCards as any,
        {
          playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
          playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
          enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
          enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
        },
      )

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

      scene.syncBattleState(
        nextPlayerUnits as any,
        nextEnemyUnits as any,
        undefined,
        {
          playerCurrentNeili: playerNeili.current || currentBattle.playerCurrentNeili,
          playerMaxNeili: playerNeili.max || currentBattle.playerMaxNeili,
          enemyCurrentNeili: enemyNeili.current || currentBattle.enemyCurrentNeili,
          enemyMaxNeili: enemyNeili.max || currentBattle.enemyMaxNeili,
        },
      )
    }

    if (coopBattleResult) {
      const resultCopy = getBattleResultCopy(coopBattleResult)
      const coopDetail = normalizeCoopResultDetail(
        coopBattleResult,
        getCurrentPlayerId(),
        payload,
        payload?.battle_result_data,
      )

      setBattleResult(coopBattleResult)
      battleResultRef.current = coopBattleResult
      setCoopResultDetail(coopDetail)
      endBattle(coopBattleResult)
      scene?.syncBattleEnded()
      addToast({
        message: coopDetail.summary || resultCopy.toast,
        type: resultCopy.toastType,
      })
      void syncPlayerStateFromServer()
      return
    }

    scene?.startAuthoritativePlayerTurn(nextRound, turnTimeLeft)
  }, [addToast, endBattle, getCurrentPlayerId, resolveCoopBattleResult, setBattle, setBattleCards, syncPlayerStateFromServer])

  const submitCoopTurnActions = useCallback(async (actions: any[]) => {
    const currentRoomId = battleIdRef.current
    if (!currentRoomId) {
      addToast({ message: '攻坚房间信息缺失，请重新进入', type: 'error' })
      return null
    }

    try {
      const currentState = useGameStore.getState().battle
      const currentRound = currentState.round || 1
      setBattle({ isPlayerTurn: false })

      const firstAlivePlayer = currentState.playerUnits.find((unit) => unit.hp > 0)
      const apiActions = actions.map((action, index) => {
        const rawActionType = action.actionType || (action.martialId ? 'use_martial' : 'meditate')
        const actionType = rawActionType === 'skip' ? 'meditate' : rawActionType
        const selectedCard = action.cardId != null
          ? currentState.handCards.find((card) => card.id === action.cardId)
          : undefined
        const actorInstanceId = selectedCard?.ownerHeroId || firstAlivePlayer?.instanceId
        const targetUnits = selectedCard?.targetSide === 'ally'
          ? currentState.playerUnits
          : currentState.enemyUnits
        const targetUnit = targetUnits.find((unit) => unit.id === action.targetId)
        const actorUnit = currentState.playerUnits.find((unit) => unit.instanceId === actorInstanceId) || firstAlivePlayer
        const impact = estimateCoopActionImpact(action, selectedCard, actorUnit, targetUnit)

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
          damage: impact.damage,
          healing: impact.healing,
          timestamp: Date.now(),
        }
      })

      const submitRes: any = await coopApi.submitAction(currentRoomId, apiActions)
      if (submitRes?.code !== 0) {
        throw new Error(submitRes?.msg || '攻坚回合结算失败')
      }

      const [roomRes, bossRes, resultRes, rankRes]: any[] = await Promise.all([
        coopApi.getRoomInfo(currentRoomId).catch(() => null),
        coopApi.getBossState(currentRoomId).catch(() => null),
        coopApi.getBattleResult(currentRoomId).catch(() => null),
        coopApi.getDamageRank(currentRoomId).catch(() => null),
      ])

      const responsePayload = {
        ...(submitRes?.data || {}),
        room: roomRes?.code === 0 ? roomRes.data : undefined,
        room_state: roomRes?.code === 0 ? roomRes.data : undefined,
        boss_state: bossRes?.code === 0 ? bossRes.data : undefined,
        battle_result_data: resultRes?.code === 0 ? resultRes.data : undefined,
        damage_rank: rankRes?.code === 0 ? rankRes.data : undefined,
      }
      const responseTurnResult = normalizeBattleTurnResult(responsePayload)
      const hasServerPlayback =
        responseTurnResult.actions.length > 0 ||
        responseTurnResult.damages.length > 0 ||
        responseTurnResult.hpChanges.length > 0
      const fallbackPlayback = hasServerPlayback
        ? {}
        : buildCoopFallbackTurnPlayback({
            round: currentRound,
            actions: apiActions,
            playerUnits: currentState.playerUnits,
            enemyUnits: currentState.enemyUnits,
            bossMartialIds: getCoopBossMartialIds(responsePayload, responsePayload.room, responsePayload.boss_state, currentState.enemyUnits[0]),
            bossMartials: getCoopBossMartials(responsePayload, responsePayload.room, responsePayload.boss_state, currentState.enemyUnits.find((unit: any) => unit.isBoss) || currentState.enemyUnits[0]),
          })

      await applyCoopTurnResponse({
        ...responsePayload,
        ...fallbackPlayback,
      })

      return submitRes?.data || null
    } catch (error) {
      console.error('协作回合提交失败:', error)
      setBattle({ isPlayerTurn: true })
      addToast({ message: (error as any)?.message || '攻坚回合结算失败', type: 'error' })
      return null
    }
  }, [addToast, applyCoopTurnResponse, setBattle])

  const syncCoopBossState = useCallback(async (roomIdInput?: string | number | null) => {
    const roomId = String(roomIdInput ?? battleIdRef.current ?? routeState?.roomId ?? '').trim()

    if (battleType !== 'coop' || !roomId || battleResultRef.current) {
      return
    }

    try {
      const [roomRes, bossRes, resultRes, rankRes]: any[] = await Promise.all([
        coopApi.getRoomInfo(roomId).catch(() => null),
        coopApi.getBossState(roomId).catch(() => null),
        coopApi.getBattleResult(roomId).catch(() => null),
        coopApi.getDamageRank(roomId).catch(() => null),
      ])

      const roomData = roomRes?.code === 0 ? roomRes.data : null
      const bossData = bossRes?.code === 0 ? bossRes.data : null
      const resultData = resultRes?.code === 0 ? resultRes.data : null
      const rankData = rankRes?.code === 0 ? rankRes.data : null
      const currentBattle = useGameStore.getState().battle
      const nextEnemyUnits = currentBattle.enemyUnits.length > 0
        ? [{
            ...currentBattle.enemyUnits[0],
            hp: getCoopBossHp({ room: roomData, boss_state: bossData }) ?? currentBattle.enemyUnits[0].hp,
            maxHp: getCoopBossMaxHp({ room: roomData, boss_state: bossData }) ?? currentBattle.enemyUnits[0].maxHp,
          }]
        : roomData || bossData
          ? [normalizeCoopBossUnit(roomData, bossData)]
          : currentBattle.enemyUnits

      setBattle({
        enemyUnits: nextEnemyUnits,
        battleResult: resolveCoopBattleResult({
          room: roomData,
          room_state: roomData,
          boss_state: bossData,
          battle_result_data: resultData,
        }),
      })

      battleGameRef.current?.getBattleScene()?.syncBattleState(
        undefined,
        nextEnemyUnits as any,
      )

      const resultValue = resolveCoopBattleResult({
        room: roomData,
        room_state: roomData,
        boss_state: bossData,
        battle_result_data: resultData,
      })

      if (resultValue && !battleResultRef.current) {
        const resultCopy = getBattleResultCopy(resultValue)
        const coopDetail = normalizeCoopResultDetail(
          resultValue,
          getCurrentPlayerId(),
          {
            room: roomData,
            room_state: roomData,
            boss_state: bossData,
            battle_result_data: resultData,
            damage_rank: rankData,
          },
          resultData,
          rankData,
        )
        setBattleResult(resultValue)
        battleResultRef.current = resultValue
        setCoopResultDetail(coopDetail)
        endBattle(resultValue)
        battleGameRef.current?.getBattleScene()?.syncBattleEnded()
        addToast({ message: coopDetail.summary || resultCopy.toast, type: resultCopy.toastType })
        void syncPlayerStateFromServer()
      }
    } catch (error) {
      console.warn('[Battle] 协作 Boss 状态同步失败:', error)
    }
  }, [addToast, battleType, endBattle, getCurrentPlayerId, resolveCoopBattleResult, routeState?.roomId, setBattle, syncPlayerStateFromServer])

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
      const pendingTurnKey = `${currentBattleId}:${currentRound}`

      if (pvePendingTurnKeyRef.current === pendingTurnKey) {
        console.warn('[Battle] 忽略重复的 PVE 回合提交:', pendingTurnKey, actions)
        return null
      }

      pvePendingTurnKeyRef.current = pendingTurnKey
      setBattle({
        isPlayerTurn: false,
      })

      const firstAlivePlayer = currentState.playerUnits.find((unit) => unit.hp > 0)
      const apiActions = actions.map((action, index) => {
        const rawActionType = action.actionType || (action.martialId ? 'use_martial' : 'meditate')
        const actionType = rawActionType === 'skip' ? 'meditate' : rawActionType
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

      pveTurnActionsRef.current.push(...apiActions)
      persistPveBattleTracking(currentBattleId)

      const res: any = await battleApi.submitTurn(currentBattleId, apiActions, currentRound)
      if (res.code === 0 && res.data) {
        const roundPayload =
          [res.data.turn_result, res.data.turnResult, res.data]
            .find((candidate) => candidate && typeof candidate === 'object') || res.data
        const roundRecord = buildPveReplayRoundResult(roundPayload)

        pveRoundResultsRef.current.push(roundRecord)
        persistPveBattleTracking(currentBattleId)
        await applyPveTurnResponse(res.data)
        return res.data
      }

      const syncIssue = parsePveRoundSyncIssue(res, currentRound)
      if (syncIssue) {
        handlePveSyncIssue(syncIssue)
        return null
      }

      console.error('[Battle] PVE 回合提交返回了非预期响应，未包含可用 data:', res)
      pvePendingTurnKeyRef.current = null
      setBattle({ isPlayerTurn: true })
      addToast({ message: '回合结果未正常返回，请稍后重试', type: 'warning' })
    } catch (err) {
      const syncIssue = parsePveRoundSyncIssue(err, currentRound)
      if (syncIssue) {
        handlePveSyncIssue(syncIssue)
        return null
      }

      pvePendingTurnKeyRef.current = null
      setBattle({ isPlayerTurn: true })
      console.error('提交回合操作失败:', err)
      addToast({ message: '回合结算失败，请重试', type: 'error' })
    }
    return null
  }, [addToast, applyPveTurnResponse, handlePveSyncIssue, persistPveBattleTracking, setBattle])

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
	          enemyUnits: data.opponent.heroes?.map((h: any) => normalizeBattleUnit(h, false)) || []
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
      } else if (actionData.action_type === 'meditate') {
        actionText = '对手选择调息'
      } else if (actionData.action_type === 'skip') {
        actionText = '对手选择调息'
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
        const myNeili = extractSideNeili(data, isPlayerA ? 'player_a' : 'player_b')
        const enemyNeili = extractSideNeili(data, isPlayerA ? 'player_b' : 'player_a')

        console.log('[Battle] My heroes:', myHeroes)
        console.log('[Battle] Enemy heroes:', enemyHeroes)

        setBattle({
          playerUnits: myHeroes.map((h: any) => normalizeBattleUnit(h, true)),
          enemyUnits: enemyHeroes.map((h: any) => normalizeBattleUnit(h, false)),
          playerCurrentNeili: myNeili.current || battle.playerCurrentNeili,
          playerStartNeili: myNeili.start || battle.playerStartNeili,
          playerMaxNeili: myNeili.max || battle.playerMaxNeili,
          enemyCurrentNeili: enemyNeili.current || battle.enemyCurrentNeili,
          enemyStartNeili: enemyNeili.start || battle.enemyStartNeili,
          enemyMaxNeili: enemyNeili.max || battle.enemyMaxNeili,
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
      const currentSide = currentPlayerSideRef.current === 'player_b' ? 'player_b' : 'player_a'
      const enemySide = currentSide === 'player_a' ? 'player_b' : 'player_a'
      const myNeili = extractSideNeili(data, currentSide)
      const enemyNeili = extractSideNeili(data, enemySide)
      setBattle({
        turn: currentTurn,
        round: currentTurn,
        isPlayerTurn: true,
        turnTimeLeft: Math.floor((data.turn_time || 10000) / 1000),
        playerCurrentNeili: myNeili.current || battle.playerCurrentNeili,
        playerMaxNeili: myNeili.max || battle.playerMaxNeili,
        enemyCurrentNeili: enemyNeili.current || battle.enemyCurrentNeili,
        enemyMaxNeili: enemyNeili.max || battle.enemyMaxNeili,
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
      const currentSide = currentPlayerSideRef.current === 'player_b' ? 'player_b' : 'player_a'
      const enemySide = currentSide === 'player_a' ? 'player_b' : 'player_a'
      const myNeili = extractSideNeili(turnResultData, currentSide)
      const enemyNeili = extractSideNeili(turnResultData, enemySide)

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
        myNeili,
        enemyNeili,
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

      setBattle({
        playerCurrentNeili: myNeili.current || battle.playerCurrentNeili,
        playerMaxNeili: myNeili.max || battle.playerMaxNeili,
        enemyCurrentNeili: enemyNeili.current || battle.enemyCurrentNeili,
        enemyMaxNeili: enemyNeili.max || battle.enemyMaxNeili,
      })
      scene?.syncNeiliState({
        playerCurrentNeili: myNeili.current || battle.playerCurrentNeili,
        playerMaxNeili: myNeili.max || battle.playerMaxNeili,
        enemyCurrentNeili: enemyNeili.current || battle.enemyCurrentNeili,
        enemyMaxNeili: enemyNeili.max || battle.enemyMaxNeili,
      })
      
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

  // 回合倒计时递减逻辑
  useEffect(() => {
    if (battle.turnTimeLeft <= 0 || !battle.isPlayerTurn || battle.battleResult) return

    const timer = setInterval(() => {
      const currentBattle = useGameStore.getState().battle
      if (currentBattle.battleResult || !currentBattle.isPlayerTurn) {
        return
      }

      const currentTime = currentBattle.turnTimeLeft
      const newTime = currentTime - 1
      if (newTime <= 0) {
        setBattle({ turnTimeLeft: 0 })
      } else {
        setBattle({ turnTimeLeft: newTime })
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [battle.battleResult, battle.isPlayerTurn, battle.turnTimeLeft, setBattle])

  useEffect(() => {
    if (battleType !== 'coop' || !battleIdRef.current || battleResultRef.current) {
      return
    }

    const timer = window.setInterval(() => {
      void syncCoopBossState(battleIdRef.current)
    }, 8000)

    return () => window.clearInterval(timer)
  }, [battleType, syncCoopBossState])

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
          if (battleType === 'pve') {
            return
          }

          const resultCopy = getBattleResultCopy(result)
          setBattleResult(result)
          battleResultRef.current = result
          endBattle(result)

          if (battleType === 'coop') {
            setCoopResultDetail((current) => current || normalizeCoopResultDetail(result, getCurrentPlayerId(), {
              summary: resultCopy.toast,
            }))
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
          } else if (battleType === 'coop') {
            await submitCoopTurnActions(actions)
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
              playerCurrentNeili: result.playerCurrentNeili,
              playerMaxNeili: result.playerMaxNeili,
              enemyCurrentNeili: result.enemyCurrentNeili,
              enemyMaxNeili: result.enemyMaxNeili,
            })
          } else {
            addToast({ message: 'PVE 开战失败，未进入测试战斗', type: 'error' })
            navigate('/dungeon')
          }
        } else if (battleType === 'coop') {
          if (createBattleFromSnapshot(battleGame, callbacks)) {
            console.log('[Battle] 已恢复未完成的协作战斗:', useGameStore.getState().battle.battleId)
            void syncCoopBossState(useGameStore.getState().battle.battleId)
            return
          }

          const roomId = routeState?.roomId || useGameStore.getState().battle.battleId
          const stageId = routeState?.stageId || useGameStore.getState().battle.stageId
          const result = await startCoopBattle(roomId, stageId)
          if (result) {
            if (disposed || !document.getElementById('battle-container')) return

            battleGame.create({
              ...callbacks,
              playerUnits: result.playerUnits as any,
              enemyUnits: result.enemyUnits as any,
              handCards: result.handCards as any,
              maxRounds: result.maxRounds || 30,
              round: 1,
              turnTimeLeft: 10,
              playerCurrentNeili: result.playerCurrentNeili,
              playerMaxNeili: result.playerMaxNeili,
              enemyCurrentNeili: result.enemyCurrentNeili,
              enemyMaxNeili: result.enemyMaxNeili,
            })
          } else {
            navigate('/coop', {
              state: {
                roomId: roomId || undefined,
                stageId: stageId || undefined,
              },
            })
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
              const myNeili = extractSideNeili(roomInfo, isPlayerA ? 'player_a' : 'player_b')
              const enemyNeili = extractSideNeili(roomInfo, isPlayerA ? 'player_b' : 'player_a')
              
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
                playerCurrentNeili: myNeili.current || 5,
                playerStartNeili: myNeili.start || 5,
                playerMaxNeili: myNeili.max || 10,
                enemyCurrentNeili: enemyNeili.current || 5,
                enemyStartNeili: enemyNeili.start || 5,
                enemyMaxNeili: enemyNeili.max || 10,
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
                playerCurrentNeili: myNeili.current || 5,
                playerMaxNeili: myNeili.max || 10,
                enemyCurrentNeili: enemyNeili.current || 5,
                enemyMaxNeili: enemyNeili.max || 10,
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
  }, [battleType, routeState?.roomId, routeState?.stageId, startCoopBattle, startPveBattle, syncCoopBossState])

  const handleBack = () => {
    if (battleType === 'pve' && isPveSettlementPending) {
      addToast({ message: '战果仍在结算中，请稍候片刻。', type: 'info' })
      return
    }

    const currentStageId = useGameStore.getState().battle.stageId
    const pveReturnSection = getDungeonReturnSection(currentStageId)
    const coopRoomId = String(
      battleIdRef.current ||
      routeState?.roomId ||
      useGameStore.getState().battle.battleId ||
      '',
    ).trim()
    resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
    setPveSyncIssue(null)
    setCoopResultDetail(null)
    setPveSettlementDetail(null)
    setShowBattleLegend(false)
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
      if (battleType === 'pve') {
        resetPveBattleTracking()
      }
      clearBattle()
    }

    if (battleType === 'coop') {
      navigate('/coop', {
        state: {
          roomId: coopRoomId || undefined,
          stageId: currentStageId ? String(currentStageId) : routeState?.stageId,
        },
      })
      return
    }

    // 返回对应页面（避免 -1 无历史记录）
    navigate(
      battleType === 'pvp'
        ? '/pvp'
        : '/dungeon',
      battleType === 'pvp'
        ? undefined
        : {
            state: {
              refreshDungeon: true,
              focusStageId: currentStageId ? String(currentStageId) : '',
              focusSection: pveReturnSection,
            },
          },
    )
  }

  const handleRestart = async () => {
    if (battleType === 'pve' && isPveSettlementPending) {
      addToast({ message: '战果仍在结算中，请稍候片刻。', type: 'info' })
      return
    }

    resetTransientPvpState({ clearRoomInfo: true, clearResult: true })
    setPveSyncIssue(null)
    setCoopResultDetail(null)
    setPveSettlementDetail(null)
    setShowBattleLegend(false)
    if (battleType === 'pve') {
      resetPveBattleTracking()
    }
    const restartRoomId = String(
      routeState?.roomId ||
      battleIdRef.current ||
      useGameStore.getState().battle.battleId ||
      '',
    ).trim()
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
            applyPveDungeonSettlement(resultValue, useGameStore.getState().battle.stageId)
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
          playerCurrentNeili: result.playerCurrentNeili,
          playerMaxNeili: result.playerMaxNeili,
          enemyCurrentNeili: result.enemyCurrentNeili,
          enemyMaxNeili: result.enemyMaxNeili,
        })
      } else {
        battleGame.create({
          battleType,
          onBattleEnd: (resultValue: BattleResult) => {
            setBattleResult(resultValue)
            battleResultRef.current = resultValue
            endBattle(resultValue)
            applyPveDungeonSettlement(resultValue, useGameStore.getState().battle.stageId)
          },
        })
      }
    } else if (battleType === 'coop') {
      navigate('/coop', {
        state: {
          roomId: restartRoomId || undefined,
          stageId: routeState?.stageId || undefined,
        },
      })
    } else {
      // PVP 模式返回匹配页面
      navigate('/pvp')
    }
  }

  const handleQuickAuto = () => {
    const scene = battleGameRef.current?.getBattleScene()
    if (!scene) return

    scene.triggerAutoBattle()
    addToast({
      message: battleType === 'pvp' ? '已交由托管代为应对。' : '已令阵中自行应招。',
      type: 'info',
    })
  }

  const handleQuickSkip = () => {
    const scene = battleGameRef.current?.getBattleScene()
    if (!scene) return

    scene.triggerSkipTurn()
    addToast({ message: '此回调息。', type: 'info' })
  }

  return (
    <div className="battle-panel">
      <div className="battle-header">
        <button className="battle-back-btn" onClick={handleBack}>
          <span className="battle-back-btn__icon">←</span>
          <span>{WUXIA_UI_TEXT.battle.buttons.back}</span>
        </button>
        <div className="battle-header-meta">
          <div className="battle-header-kicker">{battleModeCopy.kicker}</div>
          <div className="battle-header-title">{battleType === 'pvp' ? getPvpTitle() : battleModeCopy.title}</div>
          <div className="battle-header-subline">
            <span>{`第 ${currentRound} ${WUXIA_UI_TEXT.battle.labels.round}`}</span>
            <span>{battle.isPlayerTurn ? WUXIA_UI_TEXT.battle.labels.playerTurn : WUXIA_UI_TEXT.battle.labels.enemyTurn}</span>
            <span>{`倒数 ${battle.turnTimeLeft || 0} 息`}</span>
          </div>
        </div>
        <div className="battle-mode-pill">{battleModeCopy.pill}</div>
      </div>

      {(hasRecoveredBattle || isReconnectPending) && (
        <div className="battle-status-stack">
          {isReconnectPending && (
            <div className="battle-status-banner reconnecting">
              {WUXIA_UI_TEXT.battle.status.reconnecting}
            </div>
          )}
          {hasRecoveredBattle && (
            <div className="battle-status-banner resumed">
              {WUXIA_UI_TEXT.battle.status.resumed(currentRound)}
              <button
                className="battle-status-close"
                onClick={() => setHasRecoveredBattle(false)}
              >
                {WUXIA_UI_TEXT.battle.buttons.close}
              </button>
            </div>
          )}
        </div>
      )}

      {isMatching && battleType === 'pvp' && (
        <div className="matching-overlay">
          <div className="battle-matching-card">
            <div className="matching-spinner">⚔</div>
            <div className="matching-text">正于江湖中寻觅对手...</div>
            <button className="battle-btn battle-btn-dark" onClick={handleBack}>收回邀战</button>
          </div>
        </div>
      )}

      <div className="battle-stage">
        <div
          id="battle-container"
          ref={containerRef}
          className="battle-container"
        />

        <div className="battle-floating-hud">
          <div className="battle-round-chip">
            <div className="battle-round-main">{`第 ${currentRound} ${WUXIA_UI_TEXT.battle.labels.round}`}</div>
            <div className="battle-round-sub">
              {battle.isPlayerTurn ? WUXIA_UI_TEXT.battle.labels.playerTurn : WUXIA_UI_TEXT.battle.labels.enemyTurn}
            </div>
          </div>

          <div className="battle-summary-strip">
            <span>{`${WUXIA_UI_TEXT.battle.labels.playerAlive} ${alivePlayerCount}`}</span>
            <span>{`${WUXIA_UI_TEXT.battle.labels.enemyAlive} ${aliveEnemyCount}`}</span>
            <span>{`${WUXIA_UI_TEXT.battle.labels.handCount} ${battle.handCards.length}`}</span>
            <span>{`倒数 ${battle.turnTimeLeft || 0} 息`}</span>
          </div>

          <div className="battle-neili-strip">
            <div className="battle-neili-card player">
              <div className="battle-neili-head">
                <span>我方内劲</span>
                <strong>{`${battle.playerCurrentNeili}/${battle.playerMaxNeili}`}</strong>
              </div>
              <div className="battle-neili-gauge">
                {buildNeiliSegments(battle.playerCurrentNeili, battle.playerMaxNeili).map((filled, index) => (
                  <span
                    key={`player-neili-${index}`}
                    className={`battle-neili-seg ${filled ? 'filled' : ''}`}
                  />
                ))}
              </div>
            </div>

            <div className="battle-neili-card enemy">
              <div className="battle-neili-head">
                <span>敌阵内劲</span>
                <strong>{`${battle.enemyCurrentNeili}/${battle.enemyMaxNeili}`}</strong>
              </div>
              <div className="battle-neili-gauge">
                {buildNeiliSegments(battle.enemyCurrentNeili, battle.enemyMaxNeili).map((filled, index) => (
                  <span
                    key={`enemy-neili-${index}`}
                    className={`battle-neili-seg ${filled ? 'filled' : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="battle-side-rail">
            <button
              className={`battle-control ${showBattleLegend ? 'active' : ''}`}
              type="button"
              onClick={() => setShowBattleLegend((value) => !value)}
            >
              {WUXIA_UI_TEXT.battle.buttons.status}
            </button>
            <button className="battle-control accent" type="button" onClick={handleQuickAuto}>
              {battleType === 'pvp' ? WUXIA_UI_TEXT.battle.buttons.custody : WUXIA_UI_TEXT.battle.buttons.auto}
            </button>
            <button className="battle-control" type="button" onClick={handleQuickSkip}>
              {WUXIA_UI_TEXT.battle.buttons.skip}
            </button>
          </div>

          {showBattleLegend && (
            <div className="battle-legend-panel">
              <div className="legend-title">当前态势</div>
              <div className="legend-row">
                <span>我方</span>
                <span>{alivePlayerCount} 人仍在场</span>
              </div>
              <div className="legend-row">
                <span>敌阵</span>
                <span>{aliveEnemyCount} 人尚可应战</span>
              </div>
              <div className="legend-row">
                <span>回合</span>
                <span>{`第 ${currentRound} 回合`}</span>
              </div>
              <div className="legend-row">
                <span>提示</span>
                <span>{focusHint}</span>
              </div>
            </div>
          )}

          <div className="battle-focus-card">
            <div className="focus-card-kicker">{WUXIA_UI_TEXT.battle.labels.focus}</div>
            <div className="focus-card-title">{focusUnit?.name || '静候下一手'}</div>
            <div className="focus-card-vital">{formatUnitVital(focusUnit)}</div>
            <div className="focus-card-meta">{formatUnitFocusMeta(focusUnit)}</div>
            <div className="focus-card-hint">{battleResult ? WUXIA_UI_TEXT.battle.status.resultWaiting : focusHint}</div>
          </div>
        </div>
      </div>

      {pveSyncIssue && battleType === 'pve' && !battleResult && (
        <div className="result-overlay">
          <div className="result-card battle-sync-card">
            <div className="battle-sync-kicker">战斗失步</div>
            <div className="result-title draw">本局需要重新进入</div>
            <div className="result-desc">
              最新战报已领先当前画面，继续出手不会生效。
            </div>
            <div className="battle-sync-meta">
              <span>{pveSyncIssue.message}</span>
              {pveSyncIssue.currentRound ? <span>{`最新战报回合：第 ${pveSyncIssue.currentRound} 回合`}</span> : null}
              {pveSyncIssue.requestedRound ? <span>{`本次提交回合：第 ${pveSyncIssue.requestedRound} 回合`}</span> : null}
            </div>
            <div className="result-actions">
              <button className="battle-btn battle-btn-gold" onClick={handleRestart}>重新开始</button>
              <button className="battle-btn battle-btn-dark" onClick={handleBack}>返回历练</button>
            </div>
          </div>
        </div>
      )}

      {battleResult && (
        <div className="result-overlay">
          {battleType === 'coop' && coopResultDetail ? (
            <div className="result-card coop-result-card">
              <div className="battle-sync-kicker">攻坚结算</div>
              <div className={`result-title ${battleResult}`}>{coopResultDetail.title}</div>
              <div className="result-desc">{coopResultDetail.summary}</div>

              <div className="coop-result-stats">
                <div className="coop-result-stat">
                  <span>我的名次</span>
                  <strong>{coopResultDetail.myRank ? `第 ${coopResultDetail.myRank}` : '--'}</strong>
                </div>
                <div className="coop-result-stat">
                  <span>造成伤害</span>
                  <strong>{coopResultDetail.myDamage !== undefined ? coopResultDetail.myDamage.toLocaleString() : '--'}</strong>
                </div>
                <div className="coop-result-stat">
                  <span>贡献度</span>
                  <strong>{coopResultDetail.myContribution !== undefined ? coopResultDetail.myContribution.toLocaleString() : '--'}</strong>
                </div>
              </div>

              {(coopResultDetail.damageMvp || coopResultDetail.healMvp) && (
                <div className="coop-result-mvp">
                  {coopResultDetail.damageMvp ? <span>{`伤害 MVP · ${coopResultDetail.damageMvp}`}</span> : null}
                  {coopResultDetail.healMvp ? <span>{`医术 MVP · ${coopResultDetail.healMvp}`}</span> : null}
                </div>
              )}

              {coopResultDetail.rewards.length > 0 && (
                <div className="coop-result-rewards">
                  {coopResultDetail.rewards.map((reward, index) => (
                    <span key={`${reward.label}-${index}`}>
                      {reward.count ? `${reward.label} +${reward.count}` : reward.label}
                    </span>
                  ))}
                </div>
              )}

              {coopResultDetail.ranks.length > 0 && (
                <div className="coop-result-ranks">
                  {coopResultDetail.ranks.slice(0, 5).map((rank) => (
                    <div key={String(rank.id)} className={`coop-result-rank ${rank.isSelf ? 'self' : ''}`}>
                      <span>{rank.rank}</span>
                      <strong>{rank.name}</strong>
                      <em>{rank.damage.toLocaleString()}</em>
                    </div>
                  ))}
                </div>
              )}

              <div className="result-actions">
                <button className="battle-btn battle-btn-gold" onClick={handleRestart}>返回房间</button>
                <button className="battle-btn battle-btn-dark" onClick={handleBack}>{WUXIA_UI_TEXT.battle.buttons.back}</button>
              </div>
            </div>
          ) : battleType === 'pve' && pveSettlementDetail ? (
            <div className="result-card pve-result-card">
              <div className="battle-sync-kicker">战斗结算</div>
              <div className={`result-title ${battleResult}`}>{pveSettlementDetail.title}</div>
              <div className="result-desc">{pveSettlementDetail.summary}</div>

              <div className="coop-result-stats pve-result-stats">
                <div className="coop-result-stat">
                  <span>铜钱</span>
                  <strong>{pveSettlementDetail.goldGained ?? 0}</strong>
                </div>
                <div className="coop-result-stat">
                  <span>阅历</span>
                  <strong>{pveSettlementDetail.expGained ?? 0}</strong>
                </div>
                <div className="coop-result-stat">
                  <span>首通</span>
                  <strong>{pveSettlementDetail.firstClear ? '是' : '否'}</strong>
                </div>
              </div>

              {pveSettlementDetail.rewards.length > 0 && (
                <div className="coop-result-rewards">
                  {pveSettlementDetail.rewards.map((reward, index) => (
                    <span key={`${reward.label}-${index}`}>
                      {reward.count ? `${reward.label} +${reward.count}` : reward.label}
                    </span>
                  ))}
                </div>
              )}

              <div className="result-actions">
                <button className="battle-btn battle-btn-gold" onClick={handleRestart}>再试一局</button>
                <button className="battle-btn battle-btn-dark" onClick={handleBack}>{WUXIA_UI_TEXT.battle.buttons.back}</button>
              </div>
            </div>
          ) : battleType === 'pve' && isPveSettlementPending ? (
            <div className="result-card pve-result-card">
              <div className="battle-sync-kicker">战斗结算</div>
              <div className={`result-title ${battleResult}`}>{getBattleResultCopy(battleResult).title}</div>
              <div className="result-desc">正在核验战报并发放赏格，请稍候片刻。</div>
            </div>
          ) : (
            <div className="result-card">
              <div className={`result-title ${battleResult}`}>
                {getBattleResultCopy(battleResult).title}
              </div>
              <div className="result-desc">
                {getBattleResultCopy(battleResult).desc}
              </div>
              <div className="result-actions">
                <button className="battle-btn battle-btn-gold" onClick={handleRestart}>再试一局</button>
                <button className="battle-btn battle-btn-dark" onClick={handleBack}>{WUXIA_UI_TEXT.battle.buttons.back}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
