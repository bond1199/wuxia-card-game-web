import { buildPveReplayRoundResult, normalizePveSettlementDetail } from './pveSettlement'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const detail = normalizePveSettlementDetail({
  data: {
    exp_gained: 320,
    gold_gained: 680,
    level_up: true,
    new_level: 13,
    first_clear: true,
    rewards: [
      { type: 'item', id: 'item_martial_scroll', count: 2 },
      { type: 'feature_unlock', id: 'daily_dungeon', count: 1 },
    ],
  },
}, 'win')

assert(detail !== null, 'submit payload should normalize into a settlement detail')
assert(detail?.title === '凯旋而归', 'win settlement should use the victory title')
assert(detail?.summary.includes('铜钱 +680'), 'summary should include backend gold delta')
assert(detail?.summary.includes('首通奖励已结算'), 'summary should mention first clear when applicable')
assert(detail?.summary.includes('升至 Lv.13'), 'summary should include level-up info')
assert(detail?.rewards.length === 2, 'reward list should preserve backend reward entries')
assert(detail?.rewards[0].label === '武功残卷' && detail?.rewards[0].count === 2, 'item rewards should resolve readable Chinese labels')
assert(detail?.rewards[1].label === '解锁 每日历练', 'feature unlock rewards should become readable Chinese labels')

const mixedRewardDetail = normalizePveSettlementDetail({
  data: {
    rewards: [
      { type: 'hero', id: 'hero_001', count: 1 },
      { type: 'item', id: 'hero_summon_ticket', count: 10 },
      { type: 'feature_unlock', id: 'gacha_hero', count: 1 },
      { type: 'feature_unlock', id: 'gacha_martial', count: 1 },
    ],
  },
}, 'win')

assert(mixedRewardDetail?.rewards[0].label === '叶孤城', 'hero reward ids should resolve to hero names')
assert(mixedRewardDetail?.rewards[1].label === '侠客令', 'item reward ids should resolve to item names')
assert(mixedRewardDetail?.rewards[2].label === '解锁 侠客寻访', 'hero gacha unlock should resolve to readable copy')
assert(mixedRewardDetail?.rewards[3].label === '解锁 武功寻访', 'martial gacha unlock should resolve to readable copy')

const loseDetail = normalizePveSettlementDetail({ data: {} }, 'lose')
assert(loseDetail?.title === '惜败而归', 'lose settlement should use the defeat title')

const replayRound = buildPveReplayRoundResult({
  turn: 2,
  damages: [{ actor_id: 'hero_a', target_id: 'enemy_b', damage: 120 }],
  buffChanges: [{ hero_id: 'enemy_b', buff_type: 'burn', stacks: 1, duration: 2 }],
  hpChanges: [{ hero_id: 'enemy_b', delta: -120, current_hp: 300 }],
  deaths: [],
  presentation: { version: 2 },
})

assert(replayRound.round === 2, 'replay round builder should normalize turn -> round')
assert(Array.isArray(replayRound.buff_changes) && replayRound.buff_changes.length === 1, 'replay round builder should normalize camelCase buffChanges')
assert(Array.isArray(replayRound.hp_changes) && replayRound.hp_changes.length === 1, 'replay round builder should normalize camelCase hpChanges')
assert(replayRound.presentation?.version === 2, 'replay round builder should preserve presentation payload')
