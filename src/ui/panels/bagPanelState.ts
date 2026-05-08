import { type InventoryItem, type ItemCategory } from '../../config/itemConfig'

export type BagTab = 'all' | ItemCategory

export function createBagTabs(labels: Record<ItemCategory | 'all', string>) {
  return [
    { key: 'all' as const, label: labels.all },
    { key: 'consumable' as const, label: labels.consumable },
    { key: 'material' as const, label: labels.material },
    { key: 'skin' as const, label: labels.skin },
    { key: 'pack' as const, label: labels.pack },
    { key: 'special' as const, label: labels.special },
  ]
}

export function getVisibleItems(items: InventoryItem[], activeTab: BagTab) {
  if (activeTab === 'all') {
    return items
  }

  return items.filter((item) => item.config.category === activeTab)
}

export function resolveSelectedBagItem(items: InventoryItem[], activeTab: BagTab, selectedItemId: string) {
  const visibleItems = getVisibleItems(items, activeTab)
  return visibleItems.find((item) => item.itemId === selectedItemId) || visibleItems[0] || null
}
