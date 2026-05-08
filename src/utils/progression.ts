import type { Player } from '../store/gameStore'
import { GAME_CONFIG } from './constants'

export interface ProgressionRewardDelta {
  gold?: number
  exp?: number
  diamond?: number
  stamina?: number
}

export interface ProgressionResult {
  playerPatch: Partial<Player>
  levelGain: number
  newLevel: number
  leveledUp: boolean
}

export function calculatePlayerExpToNext(level: number) {
  const safeLevel = Math.max(1, Math.min(level, GAME_CONFIG.maxLevel))
  const raw = 100 * safeLevel * Math.pow(1.1, safeLevel / 10)

  if (safeLevel <= 3) {
    return Math.max(100, Math.round(raw / 10) * 10)
  }

  return Math.max(100, Math.round(raw / 50) * 50)
}

export function applyPlayerProgressionRewards(
  player: Player,
  rewardDelta: ProgressionRewardDelta,
): ProgressionResult {
  const goldDelta = Number(rewardDelta.gold || 0)
  const expDelta = Number(rewardDelta.exp || 0)
  const diamondDelta = Number(rewardDelta.diamond || 0)
  const staminaDelta = Number(rewardDelta.stamina || 0)

  let nextLevel = Math.max(1, Number(player.level || 1))
  let nextExp = Math.max(0, Number(player.exp || 0) + expDelta)
  let nextExpToNext = Math.max(1, Number(player.expToNext || calculatePlayerExpToNext(nextLevel)))

  while (nextLevel < GAME_CONFIG.maxLevel && nextExp >= nextExpToNext) {
    nextExp -= nextExpToNext
    nextLevel += 1
    nextExpToNext = calculatePlayerExpToNext(nextLevel)
  }

  if (nextLevel >= GAME_CONFIG.maxLevel) {
    nextLevel = GAME_CONFIG.maxLevel
    nextExp = Math.min(nextExp, nextExpToNext)
  }

  return {
    playerPatch: {
      gold: Math.max(0, Number(player.gold || 0) + goldDelta),
      exp: nextExp,
      expToNext: nextExpToNext,
      diamond: Math.max(0, Number(player.diamond || 0) + diamondDelta),
      stamina: Math.max(0, Number(player.stamina || 0) + staminaDelta),
      level: nextLevel,
    },
    levelGain: nextLevel - Math.max(1, Number(player.level || 1)),
    newLevel: nextLevel,
    leveledUp: nextLevel > Math.max(1, Number(player.level || 1)),
  }
}
