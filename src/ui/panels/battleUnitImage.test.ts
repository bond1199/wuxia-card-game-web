import { resolveEnemyBattleImagePath } from './battleUnitImage'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

assert(
  resolveEnemyBattleImagePath({ portrait: 'enemy_bandit' }) === 'enemies/enemy_bandit.png',
  'portrait id should resolve to enemy image path',
)

assert(
  resolveEnemyBattleImagePath({ image_path: 'enemies/custom_boss.png', portrait: 'enemy_bandit' }) === 'enemies/custom_boss.png',
  'explicit image_path should take priority over portrait-derived path',
)

assert(
  resolveEnemyBattleImagePath({ boss_image_path: 'enemies/enemy_boss_blood_blade.png' }) === 'enemies/enemy_boss_blood_blade.png',
  'boss_image_path should resolve boss battle image path',
)

assert(
  resolveEnemyBattleImagePath({ boss_portrait: 'enemy_boss_shadow_leader' }) === 'enemies/enemy_boss_shadow_leader.png',
  'boss_portrait id should resolve to enemy image path',
)

assert(
  resolveEnemyBattleImagePath({}) === '',
  'missing portrait data should return empty path',
)
