import {
  getBattleRoutePath,
  getBattleRoutePathForType,
  isBattleInProgress,
} from './battle'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const activeCoopBattle = {
  battleId: 'room-1',
  battleType: 'coop',
  battleResult: null,
  playerUnits: [{ id: 1 }],
  enemyUnits: [{ id: 2 }],
} as any

const activePveBattle = {
  battleId: 'battle-1',
  battleType: 'pve',
  battleResult: null,
  playerUnits: [{ id: 1 }],
  enemyUnits: [{ id: 2 }],
} as any

assert(isBattleInProgress(activeCoopBattle) === true, 'active coop battle should still count as in progress')
assert(getBattleRoutePath(activeCoopBattle) === '/battle/coop', 'coop battle should resolve to coop battle route')
assert(getBattleRoutePathForType(activeCoopBattle, 'pve') === null, 'coop battle should not hijack pve-only resume entry')
assert(getBattleRoutePathForType(activePveBattle, 'pve') === '/battle/pve', 'pve battle should remain resumable from dungeon entry')
