import {
  buildCoopFallbackTurnPlayback,
  estimateCoopActionImpact,
  getCoopBattleHeroes,
  getCoopBossHp,
  getCoopBossMartials,
  getCoopBossMartialIds,
  getCoopBossMaxHp,
  isMatchingCoopBattleRoom,
} from './battleCoopState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const bossState = {
  currentHp: 22400,
  maxHp: 22400,
}

assert(getCoopBossHp({ bossState }) === 22400, 'camelCase boss state should expose currentHp')
assert(getCoopBossMaxHp({ bossState }) === 22400, 'camelCase boss state should expose maxHp')

const nestedRoom = {
  room: {
    bossCurrentHp: 12000,
    bossMaxHp: 22400,
  },
}

assert(getCoopBossHp(nestedRoom) === 12000, 'room bossCurrentHp should be supported')
assert(getCoopBossMaxHp(nestedRoom) === 22400, 'room bossMaxHp should be supported')

const attackImpact = estimateCoopActionImpact(
  { actionType: 'use_martial', martialId: 'martial_001' },
  { type: 'attack', value: 2 },
  { atk: 385 },
  { def: 183 },
)
assert(attackImpact.damage === 402, `expected estimated damage 402, got ${attackImpact.damage}`)
assert(attackImpact.healing === 0, 'attack should not report healing')

const explicitImpact = estimateCoopActionImpact(
  { damage: 999 },
  { type: 'attack', value: 2 },
  { atk: 100 },
  { def: 100 },
)
assert(explicitImpact.damage === 999, 'explicit server/local damage should win over estimation')

const explicitBossMartials = getCoopBossMartialIds({
  boss_skills: [{ martial_id: 'martial_020' }, { id: 'martial_017' }],
})
assert(explicitBossMartials[0] === 'martial_020', 'boss skill martial_id should be recognized')
assert(explicitBossMartials[1] === 'martial_017', 'boss skill id should be recognized')

const defaultBossMartials = getCoopBossMartialIds({ stage_id: 'dungeon_event_trial' })
assert(defaultBossMartials[0] === 'martial_020', 'event trial boss should receive a default martial')

const richStartPayload = {
  player_heroes: [{ instance_id: 'hero-a', martials: [9, 10] }],
  battle_snapshot: {
    player_heroes: [{
      id: 'hero-a',
      martials: [{ config_id: 'martial_009', name: '独孤九剑' }],
    }],
    enemy_heroes: [{
      id: 'enemy-boss',
      is_boss: true,
      martials: [{ config_id: 'martial_3003', name: '寒冰诀' }],
    }],
  },
}

assert(
  typeof getCoopBattleHeroes(richStartPayload, 'player')[0].martials[0] === 'object',
  'coop player heroes should prefer rich battle snapshot martial objects',
)
assert(
  getCoopBattleHeroes(richStartPayload, 'enemy')[0].id === 'enemy-boss',
  'coop enemy heroes should come from battle snapshot enemy_heroes',
)

const bossMartials = getCoopBossMartials(richStartPayload.battle_snapshot.enemy_heroes[0])
assert(bossMartials[0].id === 'martial_3003', 'boss martial manifest should keep backend config id')
assert(bossMartials[0].name === '寒冰诀', 'boss martial manifest should keep backend martial name')

assert(
  isMatchingCoopBattleRoom('coop:54a73ff1-4472-45a9-9adf-6190fc03c6c2:dev_wechat_test_001', '54a73ff1-4472-45a9-9adf-6190fc03c6c2') === true,
  'coop battle id should match embedded room id',
)
assert(
  isMatchingCoopBattleRoom('3e54c8ac-e418-4681-9c09-19adea46fa5e', '54a73ff1-4472-45a9-9adf-6190fc03c6c2') === false,
  'different coop room id should not restore stale battle snapshot',
)

const fallbackPlayback = buildCoopFallbackTurnPlayback({
  round: 2,
  actions: [{
    round: 2,
    type: 'use_martial',
    actorHeroInstanceId: 'hero-a',
    martialInstanceId: 'martial_001',
    targetHeroInstanceId: 'boss-1',
    damage: 402,
  }],
  playerUnits: [{ instanceId: 'hero-a', hp: 650, maxHp: 650, atk: 80, def: 35 }],
  enemyUnits: [{ instanceId: 'boss-1', hp: 22400, maxHp: 22400, atk: 120, def: 80 }],
  bossMartials: [{ id: 'martial_3003', name: '寒冰诀' }],
})

assert(fallbackPlayback.actions.length === 2, 'fallback playback should include player action and boss counter action')
assert(fallbackPlayback.damages[0].martial_id === 'martial_001', 'player fallback damage should keep martial id')
assert(fallbackPlayback.damages[1].martial_id === 'martial_3003', 'boss fallback damage should use boss martial id')
assert(fallbackPlayback.damages[1].martial_name === '寒冰诀', 'boss fallback damage should keep boss martial name')
assert(fallbackPlayback.hp_changes.some((change) => change.hero_id === 'hero-a'), 'boss fallback action should change player hp')
