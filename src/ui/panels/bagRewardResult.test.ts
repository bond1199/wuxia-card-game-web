import type { InventoryItem, ItemConfig } from '../../config/itemConfig'
import { buildFallbackPackRewards, extractBagRewards } from './bagRewardResult'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const configs: ItemConfig[] = [
  {
    id: 'stamina_pill_small',
    name: '小还心丹',
    desc: '恢复心力',
    category: 'consumable',
    quality: 'FINE',
    icon: '丹',
    stackable: true,
    usable: true,
    useType: 'stamina',
    targetRoute: '',
  },
  {
    id: 'hero_fragment_box',
    name: '侠影匣',
    desc: '开启后可获得随机侠客碎片。',
    category: 'pack',
    quality: 'LUXURY',
    icon: '匣',
    stackable: true,
    usable: true,
    useType: 'pack',
    targetRoute: '',
  },
]

const rewards = extractBagRewards(
  {
    data: {
      rewards: [
        { type: 'gold', count: 300 },
        { type: 'item', id: 'stamina_pill_small', count: 2 },
      ],
    },
  },
  configs,
)

assert(rewards.length === 2, 'reward extraction should keep all reward entries')
assert(rewards[0].label === '铜钱' && rewards[0].count === 300, 'resource rewards should resolve to localized labels')
assert(rewards[1].label === '小还心丹' && rewards[1].icon === '丹', 'configured item rewards should use item config metadata')

const nestedRewards = extractBagRewards(
  {
    data: {
      reward: {
        items: [
          { item_id: 'stamina_pill_small', quantity: 1 },
        ],
      },
    },
  },
  configs,
)

assert(nestedRewards.length === 1 && nestedRewards[0].count === 1, 'reward extraction should support nested reward.items payloads')

const packItem: InventoryItem = {
  id: 'hero_fragment_box',
  itemId: 'hero_fragment_box',
  count: 1,
  config: configs[1],
}

const fallbackRewards = buildFallbackPackRewards(packItem)
assert(fallbackRewards.length > 0, 'pack fallback rewards should provide a visible sample result when backend payload is absent')
