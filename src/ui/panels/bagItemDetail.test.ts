import type { InventoryItem, ItemConfig } from '../../config/itemConfig'
import { buildBagDetailFacts } from './bagItemDetail'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const baseConfig: ItemConfig = {
  id: 'base',
  name: '基础物品',
  desc: '测试用基础物品',
  category: 'special',
  quality: 'NORMAL',
  icon: '物',
  stackable: true,
  usable: false,
  useType: 'none',
  targetRoute: '',
}

function createItem(config: Partial<ItemConfig>): InventoryItem {
  return {
    id: String(config.id || 'item'),
    itemId: String(config.id || 'item'),
    count: 1,
    config: {
      ...baseConfig,
      ...config,
    },
  }
}

const specialItem = createItem({
  id: 'rare_relic',
  name: '古剑残铭',
  category: 'special',
})

const specialFacts = buildBagDetailFacts(specialItem)
assert(specialFacts.some((fact) => fact.label === '用途' && fact.value.includes('收藏')), 'special items should explain their collection-oriented usage')
assert(specialFacts.some((fact) => fact.label === '去处' && fact.value.includes('留待')), 'special items should show a holding destination hint')

const skinFragment = createItem({
  id: 'skin_fragment_hero_001_signature',
  name: '月下飞仙残页',
  category: 'skin',
  useType: 'navigate',
  targetRoute: '/hero',
  relatedSkinId: 'hero_001_signature',
})

const skinFacts = buildBagDetailFacts(skinFragment)
assert(skinFacts.some((fact) => fact.label === '用途' && fact.value.includes('合成')), 'skin fragments should explain that they can be combined')
assert(skinFacts.some((fact) => fact.label === '去处' && fact.value.includes('侠客')), 'route-backed items should point to the destination panel')
