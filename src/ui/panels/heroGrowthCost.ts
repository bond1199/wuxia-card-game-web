import type { Hero, Player } from '../../store/gameStore'

export type HeroGrowthCostStatus = 'ready' | 'insufficient' | 'unknown' | 'maxed'

export interface HeroGrowthCostItem {
  id: string
  name: string
  amount: number
  owned?: number
}

export interface HeroGrowthActionPreview {
  status: HeroGrowthCostStatus
  hint: string
  items: HeroGrowthCostItem[]
}

export interface HeroGrowthPreview {
  levelUp: HeroGrowthActionPreview
  starUp: HeroGrowthActionPreview
}

const STAR_UP_FRAGMENT_COSTS: Record<number, number> = {
  1: 30,
  2: 60,
  3: 120,
  4: 240,
  5: 480,
}

const RESOURCE_NAMES: Record<string, string> = {
  gold: '铜钱',
  diamond: '玉珏',
  hero_exp: '经验卷轴',
  exp: '侠客阅历',
  hero_fragment: '侠客碎片',
  fragment: '侠客碎片',
  fragments: '侠客碎片',
  qi_dan: '真气丹',
}

const COST_CONTAINER_KEYS = new Set(['cost', 'costs', 'items', 'materials', 'resources'])

const getNumber = (...values: unknown[]) => {
  for (const value of values) {
    const numeric = Number(value)
    if (Number.isFinite(numeric)) {
      return numeric
    }
  }

  return undefined
}

const normalizeResourceId = (id: unknown) => {
  const raw = String(id || '').trim()
  if (!raw) return ''
  return raw
    .replace(/^currency:/, '')
    .replace(/^material:/, '')
    .replace(/-/g, '_')
}

const getResourceName = (id: string, fallback?: unknown) => {
  if (typeof fallback === 'string' && fallback.trim()) {
    return fallback.trim()
  }

  return RESOURCE_NAMES[id] || id
}

const getOwnedAmount = (id: string, owned: unknown, hero: Hero, player?: Player | null) => {
  const explicitOwned = getNumber(owned)
  if (explicitOwned !== undefined) return explicitOwned

  if (id === 'gold') return Number(player?.gold || 0)
  if (id === 'diamond') return Number(player?.diamond || 0)
  if (id === 'hero_fragment' || id === 'fragment' || id === 'fragments') {
    return Number(hero.fragments || 0)
  }

  return undefined
}

const normalizeCostEntry = (
  entry: any,
  hero: Hero,
  player?: Player | null,
  fallbackId?: string,
): HeroGrowthCostItem | null => {
  if (entry === null || entry === undefined) return null

  if (typeof entry === 'number' && fallbackId) {
    const id = normalizeResourceId(fallbackId)
    return {
      id,
      name: getResourceName(id),
      amount: entry,
      owned: getOwnedAmount(id, undefined, hero, player),
    }
  }

  if (typeof entry !== 'object') return null

  const id = normalizeResourceId(
    entry.item_id ??
      entry.itemId ??
      entry.material_id ??
      entry.materialId ??
      entry.resource_id ??
      entry.resourceId ??
      entry.currency ??
      entry.type ??
      entry.id ??
      fallbackId,
  )
  const amount = getNumber(entry.count, entry.amount, entry.num, entry.value, entry.required, entry.cost)

  if (!id || amount === undefined || amount <= 0) {
    return null
  }

  return {
    id,
    name: getResourceName(id, entry.name || entry.label),
    amount,
    owned: getOwnedAmount(
      id,
      entry.owned ?? entry.have ?? entry.current ?? entry.current_count ?? entry.currentCount ?? entry.balance,
      hero,
      player,
    ),
  }
}

const normalizeCostItems = (
  source: any,
  hero: Hero,
  player?: Player | null,
  fallbackId?: string,
): HeroGrowthCostItem[] => {
  if (!source) return []

  if (Array.isArray(source)) {
    return source
      .map((entry) => normalizeCostEntry(entry, hero, player, fallbackId))
      .filter((item): item is HeroGrowthCostItem => Boolean(item))
  }

  if (typeof source === 'number') {
    const item = normalizeCostEntry(source, hero, player, fallbackId)
    return item ? [item] : []
  }

  if (typeof source !== 'object') return []

  for (const key of COST_CONTAINER_KEYS) {
    if (source[key]) {
      const nested = normalizeCostItems(source[key], hero, player, fallbackId)
      if (nested.length > 0) return nested
    }
  }

  return Object.entries(source)
    .map(([key, value]) => normalizeCostEntry(value, hero, player, key))
    .filter((item): item is HeroGrowthCostItem => Boolean(item))
}

const getFirstCostSource = (source: any, keys: string[]) => {
  for (const key of keys) {
    if (source?.[key] !== undefined && source[key] !== null) {
      return source[key]
    }
  }

  return undefined
}

const getLevelUpCostSource = (hero: Hero) => {
  const source = hero as any

  return (
    getFirstCostSource(source, [
      'levelUpCost',
      'level_up_cost',
      'upgradeCost',
      'upgrade_cost',
      'nextLevelCost',
      'next_level_cost',
    ]) ??
    getFirstCostSource(source.nextUpgrade || source.next_upgrade || {}, ['costs', 'cost', 'items']) ??
    getFirstCostSource(source.levelUp || source.level_up || source.upgrade || {}, ['costs', 'cost', 'items'])
  )
}

const getStarUpCostSource = (hero: Hero) => {
  const source = hero as any

  return (
    getFirstCostSource(source, [
      'starUpCost',
      'star_up_cost',
      'rankUpCost',
      'rank_up_cost',
      'nextStarCost',
      'next_star_cost',
    ]) ??
    getFirstCostSource(source.nextStar || source.next_star || {}, ['costs', 'cost', 'items']) ??
    getFirstCostSource(source.starUp || source.star_up || {}, ['costs', 'cost', 'items'])
  )
}

const buildPreview = (items: HeroGrowthCostItem[], unknownHint: string): HeroGrowthActionPreview => {
  if (items.length === 0) {
    return {
      status: 'unknown',
      hint: unknownHint,
      items: [],
    }
  }

  const insufficient = items.some((item) => item.owned !== undefined && item.owned < item.amount)

  return {
    status: insufficient ? 'insufficient' : 'ready',
    hint: insufficient ? '资源不足' : '资源充足',
    items,
  }
}

export function getStarUpFallbackCost(stars: number) {
  return STAR_UP_FRAGMENT_COSTS[stars] ?? null
}

export function formatGrowthCostItem(item: HeroGrowthCostItem) {
  const amountText = item.amount.toLocaleString()
  if (item.owned === undefined) {
    return `${item.name} x${amountText}`
  }

  return `${item.name} ${item.owned.toLocaleString()}/${amountText}`
}

export function getHeroGrowthPreview(hero: Hero, player?: Player | null): HeroGrowthPreview {
  const levelUpItems = normalizeCostItems(getLevelUpCostSource(hero), hero, player)
  const levelUp = buildPreview(levelUpItems, '消耗待后端同步')

  const starCostSource = getStarUpCostSource(hero)
  const starUpItems = normalizeCostItems(starCostSource, hero, player)
  const stars = Number((hero as any).stars ?? (hero as any).star ?? 1)
  const fallbackCost = getStarUpFallbackCost(stars)

  let starUp: HeroGrowthActionPreview
  if (starUpItems.length > 0) {
    starUp = buildPreview(starUpItems, '消耗待后端同步')
  } else if (fallbackCost === null) {
    starUp = {
      status: 'maxed',
      hint: '已达最高星级',
      items: [],
    }
  } else {
    starUp = buildPreview(
      [
        {
          id: 'hero_fragment',
          name: `${hero.name}碎片`,
          amount: fallbackCost,
          owned: Number(hero.fragments || 0),
        },
      ],
      '消耗待后端同步',
    )
  }

  return { levelUp, starUp }
}
