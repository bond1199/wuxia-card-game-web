import {
  hasInventoryItemsPayload,
  getInventoryItemAction,
  normalizeInventoryItems,
  resolveInventoryItemConfig,
  type ItemConfig,
} from './itemConfig'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const configs: ItemConfig[] = [
  {
    id: 'stamina_pill_small',
    name: '小还心丹',
    desc: '恢复 30 点心力',
    category: 'consumable',
    quality: 'FINE',
    icon: '丹',
    stackable: true,
    usable: true,
    useType: 'stamina',
    targetRoute: '',
  },
  {
    id: 'skin_token',
    name: '皮肤令',
    desc: '可在外观系统中兑换皮肤',
    category: 'skin',
    quality: 'LUXURY',
    icon: '令',
    stackable: true,
    usable: false,
    useType: 'navigate',
    targetRoute: '/hero',
  },
]

const items = normalizeInventoryItems(
  {
    data: {
      materials: [
        { material_id: 'stamina_pill_small', count: 2 },
        { itemId: 'skin_token', amount: 5 },
      ],
    },
  },
  configs,
)

assert(items.length === 2, 'inventory response should normalize material_id and itemId fields')
assert(items[0].config.name === '小还心丹', 'inventory item should attach config metadata')
assert(getInventoryItemAction(items[0]).type === 'use', 'usable consumables should expose use action')
assert(getInventoryItemAction(items[1]).type === 'navigate', 'skin related items should navigate to hero skin entry')

const nestedItems = normalizeInventoryItems(
  {
    data: {
      inventory: {
        items: [
          { item_config_id: 'stamina_pill_small', quantity: 1 },
          { item_id: 'backend_new_item', count: 3, name: '新入库物件' },
        ],
      },
    },
  },
  configs,
)

assert(nestedItems.length === 2, 'inventory response should support nested inventory.items payloads')
assert(nestedItems[1].config.name === '新入库物件', 'unknown backend item should still be visible with backend metadata')
assert(hasInventoryItemsPayload({ data: { inventory: { items: [] } } }), 'empty backend inventory should be treated as a real empty payload')

const inspectItem = normalizeInventoryItems(
  {
    data: {
      items: [
        { item_id: 'backend_collectible', count: 1, name: '江湖藏品', category: 'special' },
      ],
    },
  },
  configs,
)

assert(getInventoryItemAction(inspectItem[0]).type === 'inspect', 'non-usable items without routes should remain inspect actions')
assert(getInventoryItemAction(inspectItem[0]).label === '查看详情', 'inspect actions should present a meaningful detail label')

const heroFragment = resolveInventoryItemConfig(
  'hero_fragment_hero_001',
  undefined,
  configs,
  {
    heroes: [{ id: 'hero_001', name: '叶孤城', quality: 5 }],
    martials: [],
  },
)

assert(heroFragment?.name === '叶孤城碎片', 'dynamic hero fragments should resolve hero names from config')
assert(heroFragment?.category === 'material', 'hero fragments should belong to the material category')
assert(heroFragment?.targetRoute === '/hero', 'hero fragments should guide users to the hero panel')

const martialFragment = resolveInventoryItemConfig(
  'martial_fragment_martial_004',
  undefined,
  configs,
  {
    heroes: [],
    martials: [{ id: 'martial_004', name: '九阳神功', quality: 3 }],
  },
)

assert(martialFragment?.name === '九阳神功残卷', 'dynamic martial fragments should resolve martial names from config')
assert(martialFragment?.targetRoute === '/martial', 'martial fragments should guide users to the martial panel')

const materialItems = normalizeInventoryItems(
  {
    data: {
      items: [
        { item_id: 'fragment_common', count: 12 },
        { item_id: 'hero_fragment_hero_001', count: 50 },
      ],
    },
  },
  configs,
  {
    heroes: [{ id: 'hero_001', name: '叶孤城', quality: 5 }],
    martials: [],
  },
)

assert(materialItems[0].config.name === '凡品碎片', 'common fragment materials should use configured copy instead of fallback ids')
assert(materialItems[1].config.name === '叶孤城碎片', 'dynamic hero fragments should stay readable in normalized inventory results')
