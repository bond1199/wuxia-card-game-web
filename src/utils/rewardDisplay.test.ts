import {
  formatRewardDisplay,
  normalizeRewardDisplay,
  resolveRewardName,
  resolveRewardText,
} from './rewardDisplay'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const sources = {
  heroes: [{ id: 'hero_001', name: '叶孤城' }],
  martials: [{ id: 'martial_010', name: '天外飞仙' }],
  items: [{ id: 'custom_box', name: '门派礼匣' }],
}

assert(formatRewardDisplay({ type: 'gold', count: 300 }) === '铜钱 +300', 'gold rewards should use 铜钱')
assert(formatRewardDisplay({ type: 'diamond', count: 20 }) === '玉珏 +20', 'diamond rewards should use 玉珏')
assert(formatRewardDisplay({ type: 'exp', count: 85 }) === '阅历 +85', 'exp rewards should use 阅历')
assert(formatRewardDisplay({ type: 'hero', id: 'hero_001', count: 1 }, sources) === '叶孤城 +1', 'hero ids should resolve from sources')
assert(formatRewardDisplay({ type: 'martial', id: 'martial_010', count: 1 }, sources) === '天外飞仙 +1', 'martial ids should resolve from sources')
assert(formatRewardDisplay({ type: 'item', id: 'hero_summon_ticket', count: 10 }) === '侠客令 +10', 'known item ids should resolve to Chinese names')
assert(formatRewardDisplay({ type: 'feature_unlock', id: 'gacha_hero', count: 1 }) === '解锁 侠客寻访', 'feature unlocks should hide meaningless +1 counts')
assert(formatRewardDisplay({ type: 'feature_unlock', id: 'gacha_martial', count: 1 }) === '解锁 武功寻访', 'martial gacha unlock should resolve')
assert(resolveRewardName('daily_dungeon') === '每日历练', 'known feature ids should resolve')
assert(resolveRewardName('custom_box', 'item', sources) === '门派礼匣', 'item sources should resolve custom item names')
assert(resolveRewardName('exp_book_2') === '经验书·二阶', 'backend exp book ids should resolve to Chinese names')
assert(resolveRewardText('exp book 2') === '经验书·二阶', 'space-normalized exp book labels should resolve to Chinese names')
assert(resolveRewardName('mat_003') === '养成材料·三阶', 'backend material ids should resolve to Chinese names')
assert(formatRewardDisplay({ type: 'item', id: 'exp_book_2', count: 2 }) === '经验书·二阶 +2', 'exp book rewards should display readable Chinese labels')
assert(formatRewardDisplay({ label: 'exp book 2', count: 2 }) === '经验书·二阶 +2', 'explicit backend labels should still be localized')
assert(resolveRewardName('backend_new_item') === '新入库物件', 'known backend item fixtures should resolve before falling back')
assert(resolveRewardName('hero_fragment_hero_001') === '叶孤城碎片', 'hero fragment ids should resolve to hero names')
assert(resolveRewardName('martial_fragment_martial_004') === '九阳神功残卷', 'martial fragment ids should resolve to martial names')
assert(resolveRewardName('skin_fragment_hero_001_signature') === '叶孤城外观残页', 'skin fragment ids should resolve to readable hero skin copy')

const normalized = normalizeRewardDisplay({ reward_type: 'item', reward_id: 'item_martial_scroll', reward_count: 2 })
assert(normalized?.label === '武功残卷' && normalized.count === 2, 'snake_case reward payloads should normalize readable item rewards')
