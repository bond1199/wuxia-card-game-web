import type { BattleState } from '../store/gameStore'

export function isBattleInProgress(battle?: BattleState | null): boolean {
  if (!battle) return false

  return Boolean(
    battle.battleId &&
      !battle.battleResult &&
      battle.playerUnits.length > 0 &&
      battle.enemyUnits.length > 0,
  )
}

export function getBattleRoutePath(battle?: BattleState | null): string {
  const battleType = battle?.battleType || 'pve'
  return `/battle/${battleType}`
}

export function getBattleRoutePathForType(
  battle: BattleState | null | undefined,
  battleType: BattleState['battleType'],
): string | null {
  if (!isBattleInProgress(battle) || battle?.battleType !== battleType) {
    return null
  }

  return getBattleRoutePath(battle)
}
