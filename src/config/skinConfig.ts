import type { Hero } from '../store/gameStore'

export type SkinQuality = 'NORMAL' | 'FINE' | 'LUXURY' | 'LEGEND'
export type SkinSource = 'DEFAULT' | 'EVENT' | 'SHOP' | 'ACHIEVEMENT' | 'SEASON'

export interface SkinConfig {
  id: string
  name: string
  heroConfigId: string
  quality: SkinQuality
  source: SkinSource
  portraitPath: string
  battlePortraitPath: string
  hasEntryAnimation: boolean
  entryAnimationPath: string
  description: string
}

export interface HeroSkinOption extends SkinConfig {
  owned: boolean
  equipped: boolean
  isDefault: boolean
}

export const SKIN_QUALITY_META: Record<SkinQuality, { name: string; color: string }> = {
  NORMAL: { name: '普通', color: '#D4D4D4' },
  FINE: { name: '精致', color: '#60A5FA' },
  LUXURY: { name: '华贵', color: '#A78BFA' },
  LEGEND: { name: '传说', color: '#D4A843' },
}

const LOCAL_EQUIPPED_SKINS_KEY = 'wuxia-local-equipped-skins'

let skinConfigs: SkinConfig[] | null = null

export async function loadSkinConfigs(): Promise<SkinConfig[]> {
  if (skinConfigs) {
    return skinConfigs
  }

  try {
    const response = await fetch('/configs/skins.json')
    if (!response.ok) {
      throw new Error(`加载皮肤配置失败: ${response.status}`)
    }
    skinConfigs = await response.json()
    return skinConfigs!
  } catch (error) {
    console.error('加载皮肤配置失败:', error)
    skinConfigs = []
    return []
  }
}

export function getLoadedSkinConfigs(): SkinConfig[] {
  return skinConfigs || []
}

export function getSkinConfig(skinId?: string, configs: SkinConfig[] = getLoadedSkinConfigs()) {
  if (!skinId || isDefaultSkinId(skinId)) {
    return undefined
  }

  return configs.find((skin) => skin.id === skinId)
}

export function getHeroSkinConfigs(heroConfigId?: string, configs: SkinConfig[] = getLoadedSkinConfigs()) {
  if (!heroConfigId) {
    return []
  }

  return configs.filter((skin) => skin.heroConfigId === heroConfigId)
}

export function getDefaultSkinId(hero: Pick<Hero, 'configId' | 'id'>) {
  return `${hero.configId || hero.id}_default`
}

export function isDefaultSkinId(skinId?: string) {
  return !skinId || skinId.endsWith('_default')
}

export function getQualityColor(quality: SkinQuality) {
  return SKIN_QUALITY_META[quality]?.color || SKIN_QUALITY_META.NORMAL.color
}

export function getQualityName(quality: SkinQuality) {
  return SKIN_QUALITY_META[quality]?.name || SKIN_QUALITY_META.NORMAL.name
}

function readLocalEquippedSkinMap(): Record<string, string> {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_EQUIPPED_SKINS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeLocalEquippedSkinMap(value: Record<string, string>) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(LOCAL_EQUIPPED_SKINS_KEY, JSON.stringify(value))
}

export function getLocalEquippedSkinId(heroInstanceId?: string | number, heroConfigId?: string) {
  const map = readLocalEquippedSkinMap()
  return (
    (heroInstanceId !== undefined ? map[`hero:${heroInstanceId}`] : undefined) ||
    (heroConfigId ? map[`config:${heroConfigId}`] : undefined) ||
    ''
  )
}

export function saveLocalEquippedSkinId(hero: Pick<Hero, 'id' | 'configId'>, skinId?: string) {
  const map = readLocalEquippedSkinMap()
  const nextSkinId = isDefaultSkinId(skinId) ? '' : String(skinId || '')
  const keys = [`hero:${hero.id}`]

  if (hero.configId) {
    keys.push(`config:${hero.configId}`)
  }

  keys.forEach((key) => {
    if (nextSkinId) {
      map[key] = nextSkinId
    } else {
      delete map[key]
    }
  })

  writeLocalEquippedSkinMap(map)
}

function extractSkinId(raw: unknown): string {
  if (typeof raw === 'string' || typeof raw === 'number') {
    return String(raw)
  }

  if (!raw || typeof raw !== 'object') {
    return ''
  }

  const record = raw as Record<string, any>
  const value =
    record.configId ||
    record.config_id ||
    record.skinId ||
    record.skin_id ||
    record.skinConfigId ||
    record.skin_config_id ||
    record.id ||
    ''

  const skinId = String(value || '').trim()
  return skinId.includes(':') ? skinId.split(':').pop() || skinId : skinId
}

function collectSkinListCandidates(payload: any): unknown[] {
  if (Array.isArray(payload)) {
    return payload
  }

  if (!payload || typeof payload !== 'object') {
    return []
  }

  const candidates = [
    payload.skins,
    payload.skinRecords,
    payload.skin_records,
    payload.ownedSkins,
    payload.owned_skins,
    payload.items,
    payload.list,
  ]

  return candidates.find(Array.isArray) || []
}

export function extractOwnedSkinIds(response: any, configs: SkinConfig[] = getLoadedSkinConfigs()) {
  const payload = response?.data ?? response
  const knownSkinIds = new Set(configs.map((skin) => skin.id))
  const ownedIds = new Set<string>()

  collectSkinListCandidates(payload).forEach((item) => {
    const skinId = extractSkinId(item)
    if (skinId && (knownSkinIds.size === 0 || knownSkinIds.has(skinId))) {
      ownedIds.add(skinId)
    }
  })

  return ownedIds
}

export function getHeroSkinOptions(
  hero: Hero,
  configs: SkinConfig[] = getLoadedSkinConfigs(),
  ownedSkinIds: Set<string> = new Set(),
): HeroSkinOption[] {
  const defaultSkinId = getDefaultSkinId(hero)
  const equippedSkinId = hero.equippedSkinId || defaultSkinId
  const defaultOption: HeroSkinOption = {
    id: defaultSkinId,
    name: '初始立绘',
    heroConfigId: hero.configId || String(hero.id),
    quality: 'NORMAL',
    source: 'DEFAULT',
    portraitPath: hero.imagePath || '',
    battlePortraitPath: hero.imagePath || '',
    hasEntryAnimation: false,
    entryAnimationPath: '',
    description: '侠客默认外观。',
    owned: true,
    equipped: isDefaultSkinId(equippedSkinId),
    isDefault: true,
  }

  return [
    defaultOption,
    ...getHeroSkinConfigs(hero.configId, configs).map((skin) => ({
      ...skin,
      owned: ownedSkinIds.has(skin.id) || equippedSkinId === skin.id,
      equipped: equippedSkinId === skin.id,
      isDefault: false,
    })),
  ]
}

export function resolveHeroImagePath(
  hero: Pick<Hero, 'configId' | 'equippedSkinId' | 'imagePath'>,
  configs: SkinConfig[] = getLoadedSkinConfigs(),
  variant: 'portrait' | 'battle' = 'portrait',
) {
  const skin = getSkinConfig(hero.equippedSkinId, configs)

  if (skin && skin.heroConfigId === hero.configId) {
    return variant === 'battle'
      ? skin.battlePortraitPath || skin.portraitPath || hero.imagePath
      : skin.portraitPath || hero.imagePath
  }

  return hero.imagePath
}
