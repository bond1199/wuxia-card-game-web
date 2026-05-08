import { ITEM_CATEGORY_LABELS, type InventoryItem, type ItemConfig } from '../../config/itemConfig'
import { createBagTabs, getVisibleItems, resolveSelectedBagItem } from './bagPanelState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const baseConfig: ItemConfig = {
  id: 'base',
  name: '基础物品',
  desc: '测试用基础物品',
  category: 'consumable',
  quality: 'NORMAL',
  icon: '物',
  stackable: true,
  usable: false,
  useType: 'none',
  targetRoute: '',
}

function createItem(itemId: string, category: ItemConfig['category'], count: number = 1): InventoryItem {
  return {
    id: itemId,
    itemId,
    count,
    config: {
      ...baseConfig,
      id: itemId,
      name: itemId,
      category,
    },
  }
}

const tabs = createBagTabs(ITEM_CATEGORY_LABELS)
assert(tabs.some((tab) => tab.key === 'special'), 'bag tabs should expose the special category')

const items = [
  createItem('stamina_pill_small', 'consumable', 3),
  createItem('skin_fragment', 'skin', 8),
  createItem('rare_relic', 'special', 1),
]

const specialItems = getVisibleItems(items, 'special')
assert(specialItems.length === 1 && specialItems[0].itemId === 'rare_relic', 'special tab should filter to special items only')

const selectedFromHiddenCategory = resolveSelectedBagItem(items, 'skin', 'stamina_pill_small')
assert(selectedFromHiddenCategory?.itemId === 'skin_fragment', 'selected item should fall back to the first visible item when the current selection is filtered out')

const selectedFromAll = resolveSelectedBagItem(items, 'all', 'rare_relic')
assert(selectedFromAll?.itemId === 'rare_relic', 'selected item should keep the current selection when it remains visible')
