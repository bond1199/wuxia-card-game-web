import { loadHeroConfigs, type HeroConfig } from './heroConfig'
import { loadMartialConfigs, type MartialConfig } from './martialConfig'

export type ItemCategory = 'consumable' | 'material' | 'skin' | 'pack' | 'special'
export type ItemQuality = 'NORMAL' | 'FINE' | 'LUXURY' | 'LEGEND'
export type ItemUseType = 'none' | 'stamina' | 'pack' | 'navigate'

export interface ItemConfig {
  id: string
  name: string
  desc: string
  category: ItemCategory
  quality: ItemQuality
  icon: string
  stackable: boolean
  usable: boolean
  useType: ItemUseType
  targetRoute: string
  relatedSkinId?: string
  usageHint?: string
  sourceHint?: string
  actionHint?: string
}

export interface InventoryItem {
  id: string
  itemId: string
  count: number
  config: ItemConfig
  obtainTime?: number
}

export interface ItemResolutionSources {
  heroes?: Pick<HeroConfig, 'id' | 'name' | 'quality'>[]
  martials?: Pick<MartialConfig, 'id' | 'name' | 'quality'>[]
}

type InventoryCandidate = {
  list: unknown[]
  explicit: boolean
}

export type InventoryAction =
  | { type: 'use'; label: string }
  | { type: 'navigate'; label: string; route: string }
  | { type: 'inspect'; label: string }

export const ITEM_CATEGORY_LABELS: Record<ItemCategory | 'all', string> = {
  all: '全部',
  consumable: '丹药',
  material: '材料',
  skin: '外观',
  pack: '礼包',
  special: '珍藏',
}

export const ITEM_QUALITY_META: Record<ItemQuality, { name: string; color: string }> = {
  NORMAL: { name: '普通', color: '#D4D4D4' },
  FINE: { name: '精致', color: '#60A5FA' },
  LUXURY: { name: '华贵', color: '#A78BFA' },
  LEGEND: { name: '传说', color: '#D4A843' },
}

export const LOCAL_INVENTORY_FALLBACK: Array<{ itemId: string; count: number }> = [
  { itemId: 'stamina_pill_small', count: 3 },
  { itemId: 'qi_dan', count: 12 },
  { itemId: 'skin_token', count: 5 },
  { itemId: 'skin_fragment_hero_001_signature', count: 8 },
  { itemId: 'hero_fragment_box', count: 1 },
]

let itemConfigs: ItemConfig[] | null = null
let itemResolutionSources: ItemResolutionSources = { heroes: [], martials: [] }

const ITEM_ID_ALIASES: Record<string, string> = {
  qidan: 'qi_dan',
}

const BUILTIN_ITEM_CONFIGS: ItemConfig[] = [
  {
    id: 'fragment_common',
    name: '凡品碎片',
    desc: '用于基础培养与低阶养成的通用碎片材料，可消耗于穴位与成长玩法。',
    category: 'material',
    quality: 'NORMAL',
    icon: '碎',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/hero',
    usageHint: '可用于侠客早期培养、穴位开辟与相关成长消耗。',
    sourceHint: '多来自日常任务、基础商店与前期玩法奖励。',
  },
  {
    id: 'fragment_fine',
    name: '良品碎片',
    desc: '较高品质的通用碎片材料，常用于中期养成与突破消耗。',
    category: 'material',
    quality: 'FINE',
    icon: '碎',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/hero',
    usageHint: '用于中期侠客培养、穴位开辟与通用成长消耗。',
    sourceHint: '多来自材料商店、礼包奖励与周常玩法。',
  },
  {
    id: 'hero_exp',
    name: '经验卷轴',
    desc: '记录江湖心得的卷轴，使用于侠客培养可转化为成长经验。',
    category: 'material',
    quality: 'FINE',
    icon: '卷',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/hero',
    usageHint: '用于侠客升级与成长培养，前往侠客页继续整备。',
    sourceHint: '多来自商行补给、成长礼包与活动奖励。',
  },
  {
    id: 'martial_exp',
    name: '武功秘籍',
    desc: '记载招式心得的秘籍，可为武功注入经验并提升等级。',
    category: 'material',
    quality: 'FINE',
    icon: '秘',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/martial',
    usageHint: '用于武功升级与强化，前往武功页继续精研。',
    sourceHint: '多来自材料商店、战斗补给与养成奖励。',
  },
  {
    id: 'hero_summon_ticket',
    name: '侠客令',
    desc: '用于侠客寻访的信物，可在招贤处延请江湖侠客。',
    category: 'special',
    quality: 'LUXURY',
    icon: '令',
    stackable: true,
    usable: true,
    useType: 'navigate',
    targetRoute: '/gacha',
    usageHint: '前往招贤页进行侠客寻访。',
    sourceHint: '常见于首通奖励、活动与日常补给。',
  },
  {
    id: 'martial_summon_ticket',
    name: '武功令',
    desc: '用于武功寻访的信物，可在招贤处搜罗武学传承。',
    category: 'special',
    quality: 'LUXURY',
    icon: '令',
    stackable: true,
    usable: true,
    useType: 'navigate',
    targetRoute: '/gacha',
    usageHint: '前往招贤页进行武功寻访。',
    sourceHint: '常见于首通奖励、活动与副本产出。',
  },
  {
    id: 'item_martial_scroll',
    name: '武功残卷',
    desc: '可用于武功培养与相关突破的残卷材料。',
    category: 'material',
    quality: 'FINE',
    icon: '卷',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/martial',
    usageHint: '前往武功页继续精研。',
    sourceHint: '常见于关隘、副本与活动奖励。',
  },
  {
    id: 'hero_fragment_random',
    name: '随机侠客碎片',
    desc: '开启后可获得随机侠客的专属碎片，用于升星与穴位培养。',
    category: 'pack',
    quality: 'LUXURY',
    icon: '匣',
    stackable: true,
    usable: true,
    useType: 'pack',
    targetRoute: '',
    usageHint: '适合在需要补充侠客碎片时统一开启。',
    sourceHint: '常见于通关奖励、活动与成长节点发放。',
  },
]

export async function loadItemConfigs(): Promise<ItemConfig[]> {
  if (itemConfigs) {
    return itemConfigs
  }

  try {
    const [response, heroes, martials] = await Promise.all([
      fetch('/configs/items.json'),
      loadHeroConfigs().catch(() => []),
      loadMartialConfigs().catch(() => []),
    ])
    if (!response.ok) {
      throw new Error(`加载物品配置失败: ${response.status}`)
    }
    itemConfigs = await response.json()
    itemResolutionSources = { heroes, martials }
    return itemConfigs!
  } catch (error) {
    console.error('加载物品配置失败:', error)
    itemConfigs = []
    return []
  }
}

export function getLoadedItemConfigs() {
  return itemConfigs || []
}

function normalizeItemId(itemId: string) {
  const normalized = String(itemId || '').trim()
  return ITEM_ID_ALIASES[normalized] || normalized
}

function getBuiltinItemConfig(itemId: string) {
  return BUILTIN_ITEM_CONFIGS.find((item) => item.id === itemId)
}

export function getItemConfig(itemId: string, configs: ItemConfig[] = getLoadedItemConfigs()) {
  const normalizedId = normalizeItemId(itemId)
  return configs.find((item) => item.id === normalizedId) || getBuiltinItemConfig(normalizedId)
}

function extractInventoryItemId(raw: unknown): string {
  if (typeof raw === 'string' || typeof raw === 'number') {
    return String(raw)
  }

  if (!raw || typeof raw !== 'object') {
    return ''
  }

  const record = raw as Record<string, any>
  const value =
    record.itemId ||
    record.item_id ||
    record.itemConfigId ||
    record.item_config_id ||
    record.materialId ||
    record.material_id ||
    record.configId ||
    record.config_id ||
    record.goodsId ||
    record.goods_id ||
    record.item?.id ||
    record.item?.itemId ||
    record.item?.item_id ||
    record.id ||
    ''

  return normalizeItemId(String(value || '').trim())
}

function mapCollectionQualityToItemQuality(quality?: number): ItemQuality {
  switch (Number(quality) || 1) {
    case 5:
      return 'LEGEND'
    case 4:
      return 'LUXURY'
    case 3:
      return 'FINE'
    default:
      return 'NORMAL'
  }
}

function buildHeroFragmentConfig(itemId: string, hero: Pick<HeroConfig, 'id' | 'name' | 'quality'>): ItemConfig {
  return {
    id: itemId,
    name: `${hero.name}碎片`,
    desc: `${hero.name}的专属碎片，可用于升星与穴位培养。重复获得该侠客时，也会转化为此物。`,
    category: 'material',
    quality: mapCollectionQualityToItemQuality(hero.quality),
    icon: '侠',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/hero',
    usageHint: `用于${hero.name}的升星与养成，前往侠客页继续整备。`,
    sourceHint: `主要来自抽卡重复转化、碎片副本与相关活动奖励。`,
    actionHint: '前往侠客',
  }
}

function buildMartialFragmentConfig(itemId: string, martial: Pick<MartialConfig, 'id' | 'name' | 'quality'>): ItemConfig {
  return {
    id: itemId,
    name: `${martial.name}残卷`,
    desc: `${martial.name}的专属残卷，可用于升阶、穴位与相关武学培养。重复获得该武功时，也会转化为此物。`,
    category: 'material',
    quality: mapCollectionQualityToItemQuality(martial.quality),
    icon: '卷',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/martial',
    usageHint: `用于${martial.name}的升阶与养成，前往武功页继续精研。`,
    sourceHint: `主要来自抽卡重复转化、碎片副本与武学相关奖励。`,
    actionHint: '前往武功',
  }
}

export function resolveInventoryItemConfig(
  itemId: string,
  raw?: unknown,
  configs: ItemConfig[] = getLoadedItemConfigs(),
  sources: ItemResolutionSources = itemResolutionSources,
) {
  const normalizedId = normalizeItemId(itemId)
  const exact = getItemConfig(normalizedId, configs)
  if (exact) {
    return exact
  }

  const heroFragmentMatch = normalizedId.match(/^hero_fragment_(hero_[a-zA-Z0-9_]+)$/)
  if (heroFragmentMatch) {
    const hero = sources.heroes?.find((entry) => entry.id === heroFragmentMatch[1])
    if (hero) {
      return buildHeroFragmentConfig(normalizedId, hero)
    }
  }

  const martialFragmentMatch = normalizedId.match(/^martial_fragment_(martial_[a-zA-Z0-9_]+)$/)
  if (martialFragmentMatch) {
    const martial = sources.martials?.find((entry) => entry.id === martialFragmentMatch[1])
    if (martial) {
      return buildMartialFragmentConfig(normalizedId, martial)
    }
  }

  const record = raw && typeof raw === 'object' ? raw as Record<string, any> : {}
  const nested = record.item && typeof record.item === 'object' ? record.item as Record<string, any> : {}
  const hintedName = String(record.name || record.itemName || record.item_name || nested.name || '').trim()
  if (hintedName) {
    const hintedCategory = 'special' as ItemCategory
    const hintedQuality = 'NORMAL' as ItemQuality
    const hintedUseType = 'none' as ItemUseType

    return {
      id: normalizedId,
      name: hintedName,
      desc: String(record.desc || record.description || nested.desc || nested.description || '新近入库的江湖物件，图鉴细目尚待补录。'),
      category: hintedCategory,
      quality: hintedQuality,
      icon: String(record.icon || nested.icon || '物').slice(0, 2),
      stackable: true,
      usable: Boolean(record.usable || nested.usable),
      useType: hintedUseType,
      targetRoute: '',
      usageHint: String(record.usageHint || record.usage_hint || nested.usageHint || nested.usage_hint || '').trim() || undefined,
      sourceHint: String(record.sourceHint || record.source_hint || nested.sourceHint || nested.source_hint || '').trim() || undefined,
      actionHint: String(record.actionHint || record.action_hint || nested.actionHint || nested.action_hint || '').trim() || undefined,
    }
  }

  return null
}

function extractInventoryCount(raw: unknown): number {
  if (!raw || typeof raw !== 'object') {
    return 1
  }

  const record = raw as Record<string, any>
  const count = Number(record.count ?? record.amount ?? record.num ?? record.quantity ?? record.item_count ?? record.itemCount ?? 1)
  return Number.isFinite(count) && count > 0 ? count : 0
}

function collectInventoryCandidates(payload: any): InventoryCandidate {
  if (Array.isArray(payload)) {
    return { list: payload, explicit: true }
  }

  if (!payload || typeof payload !== 'object') {
    return { list: [], explicit: false }
  }

  const candidates = [
    payload.items,
    payload.inventory,
    payload.inventory?.items,
    payload.inventory?.materials,
    payload.bag,
    payload.bag?.items,
    payload.bag?.materials,
    payload.materials,
    payload.list,
    payload.records,
    payload.data?.items,
  ]

  const list = candidates.find(Array.isArray)
  return { list: list || [], explicit: Boolean(list) }
}

export function hasInventoryItemsPayload(response: any) {
  const payload = response?.data ?? response
  return collectInventoryCandidates(payload).explicit
}

function buildUnknownItemConfig(itemId: string, raw: unknown): ItemConfig {
  const normalizedId = normalizeItemId(itemId)
  const record = raw && typeof raw === 'object' ? raw as Record<string, any> : {}
  const nested = record.item && typeof record.item === 'object' ? record.item as Record<string, any> : {}
  const category = String(record.category || record.type || nested.category || nested.type || 'special')
  const safeCategory: ItemCategory = ['consumable', 'material', 'skin', 'pack', 'special'].includes(category)
    ? category as ItemCategory
    : 'special'

  return {
    id: normalizedId,
    name: String(record.name || record.itemName || record.item_name || nested.name || normalizedId),
    desc: String(record.desc || record.description || nested.desc || nested.description || '新近入库的江湖物件，图鉴细目尚待补录。'),
    category: safeCategory,
    quality: 'NORMAL',
    icon: String(record.icon || nested.icon || '物').slice(0, 2),
    stackable: true,
    usable: Boolean(record.usable || nested.usable),
    useType: 'none',
    targetRoute: '',
    usageHint: String(record.usageHint || record.usage_hint || nested.usageHint || nested.usage_hint || '').trim() || undefined,
    sourceHint: String(record.sourceHint || record.source_hint || nested.sourceHint || nested.source_hint || '').trim() || undefined,
    actionHint: String(record.actionHint || record.action_hint || nested.actionHint || nested.action_hint || '').trim() || undefined,
  }
}

export function normalizeInventoryItems(
  response: any,
  configs: ItemConfig[] = getLoadedItemConfigs(),
  sources: ItemResolutionSources = itemResolutionSources,
) {
  return normalizeInventoryItemsWithSources(response, configs, sources)
}

export function normalizeInventoryItemsWithSources(
  response: any,
  configs: ItemConfig[] = getLoadedItemConfigs(),
  sources: ItemResolutionSources = itemResolutionSources,
) {
  const payload = response?.data ?? response

  return collectInventoryCandidates(payload).list
    .map((raw): InventoryItem | null => {
      const itemId = extractInventoryItemId(raw)
      const config = resolveInventoryItemConfig(itemId, raw, configs, sources) || buildUnknownItemConfig(itemId, raw)
      const count = extractInventoryCount(raw)

      if (!itemId || !config || count <= 0) {
        return null
      }

      const record = raw && typeof raw === 'object' ? raw as Record<string, any> : {}

      return {
        id: String(record.id || itemId),
        itemId,
        count,
        config,
        obtainTime: record.obtainTime || record.obtain_time,
      }
    })
    .filter((item): item is InventoryItem => Boolean(item))
}

export function buildLocalInventoryFallback(configs: ItemConfig[] = getLoadedItemConfigs()) {
  return normalizeInventoryItems({ items: LOCAL_INVENTORY_FALLBACK }, configs)
}

export function getInventoryItemAction(item: InventoryItem): InventoryAction {
  if (item.config.useType === 'navigate' && item.config.targetRoute) {
    return { type: 'navigate', label: item.config.category === 'skin' ? '去换装' : '前往', route: item.config.targetRoute }
  }

  if (item.config.usable) {
    return { type: 'use', label: item.config.useType === 'pack' ? '开启' : '使用' }
  }

  return { type: 'inspect', label: '查看详情' }
}

export function getItemQualityColor(quality: ItemQuality) {
  return ITEM_QUALITY_META[quality]?.color || ITEM_QUALITY_META.NORMAL.color
}

export function getItemQualityName(quality: ItemQuality) {
  return ITEM_QUALITY_META[quality]?.name || ITEM_QUALITY_META.NORMAL.name
}
