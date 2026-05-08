import type { BattleResult } from './pveSettlementTypes'
import { normalizeRewardDisplay } from '../../utils/rewardDisplay'

export type PveSettlementReward = {
  label: string
  count?: number
}

export type PveSettlementDetail = {
  title: string
  summary: string
  expGained?: number
  goldGained?: number
  newLevel?: number
  firstClear: boolean
  rewards: PveSettlementReward[]
}

export type PveReplayRoundResult = {
  round: number
  damages: any[]
  buff_changes: any[]
  hp_changes: any[]
  deaths: string[]
  combo_results: any[]
  presentation?: any
}

function normalizeReward(raw: any): PveSettlementReward | null {
  const reward = normalizeRewardDisplay(raw)
  return reward ? { label: reward.label, count: reward.count } : null
}

function uniqueRewards(rewards: PveSettlementReward[]) {
  const seen = new Set<string>()
  return rewards.filter((reward) => {
    const key = `${reward.label}:${reward.count ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function normalizePveSettlementDetail(payload: any, result: BattleResult): PveSettlementDetail | null {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload
  if (!data || typeof data !== 'object') {
    return null
  }

  const expGained = Number(data.exp_gained ?? data.expGained ?? NaN)
  const goldGained = Number(data.gold_gained ?? data.goldGained ?? NaN)
  const newLevel = Number(data.new_level ?? data.newLevel ?? NaN)
  const firstClear = Boolean(data.first_clear ?? data.firstClear)
  const leveledUp = Boolean(data.level_up ?? data.levelUp)
  const rewards = uniqueRewards(
    (Array.isArray(data.rewards) ? data.rewards : [])
      .map(normalizeReward)
      .filter((reward: PveSettlementReward | null): reward is PveSettlementReward => Boolean(reward)),
  )

  const summaryParts = [
    Number.isFinite(goldGained) && goldGained > 0 ? `铜钱 +${goldGained}` : '',
    Number.isFinite(expGained) && expGained > 0 ? `阅历 +${expGained}` : '',
    firstClear ? '首通奖励已结算' : '',
    leveledUp && Number.isFinite(newLevel) && newLevel > 0 ? `升至 Lv.${newLevel}` : '',
  ].filter(Boolean)

  const title =
    result === 'win'
      ? '凯旋而归'
      : result === 'lose'
        ? '惜败而归'
        : '战成平局'

  const summary =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : result === 'win'
        ? '本场历练赏格已入账。'
        : '本场结果已记录。'

  return {
    title,
    summary,
    expGained: Number.isFinite(expGained) ? expGained : undefined,
    goldGained: Number.isFinite(goldGained) ? goldGained : undefined,
    newLevel: leveledUp && Number.isFinite(newLevel) ? newLevel : undefined,
    firstClear,
    rewards,
  }
}

export function buildPveReplayRoundResult(payload: any): PveReplayRoundResult {
  const round = Number(payload?.round ?? payload?.turn ?? 0) || 0
  const damages = Array.isArray(payload?.damages) ? payload.damages : []
  const buffChanges = Array.isArray(payload?.buff_changes)
    ? payload.buff_changes
    : Array.isArray(payload?.buffChanges)
      ? payload.buffChanges
      : []
  const hpChanges = Array.isArray(payload?.hp_changes)
    ? payload.hp_changes
    : Array.isArray(payload?.hpChanges)
      ? payload.hpChanges
      : []
  const deaths = Array.isArray(payload?.deaths) ? payload.deaths : []
  const comboResults = Array.isArray(payload?.combo_results)
    ? payload.combo_results
    : Array.isArray(payload?.comboResults)
      ? payload.comboResults
      : []

  return {
    round,
    damages,
    buff_changes: buffChanges,
    hp_changes: hpChanges,
    deaths,
    combo_results: comboResults,
    presentation: payload?.presentation,
  }
}
