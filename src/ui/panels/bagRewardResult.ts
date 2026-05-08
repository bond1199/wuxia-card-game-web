import {
  getItemConfig,
  type InventoryItem,
  type ItemConfig,
  type ItemQuality,
} from '../../config/itemConfig'
import { resolveRewardName } from '../../utils/rewardDisplay'

export type BagRewardCard = {
  key: string
  label: string
  count: number
  icon: string
  quality: ItemQuality
  desc: string
}

const RESOURCE_META: Record<string, { label: string; icon: string; desc: string; quality: ItemQuality }> = {
  gold: { label: '铜钱', icon: '金', desc: '江湖行路常用资财。', quality: 'NORMAL' },
  diamond: { label: '玉珏', icon: '玉', desc: '珍贵货币，可作要紧兑换。', quality: 'LUXURY' },
  stamina: { label: '心力', icon: '气', desc: '可用于继续历练与挑战。', quality: 'FINE' },
  exp: { label: '阅历', icon: '阅', desc: '助你稳步成长的历练所得。', quality: 'FINE' },
}

function getRewardArrays(source: any): unknown[][] {
  if (!source || typeof source !== 'object') {
    return []
  }

  return [
    source.rewards,
    source.reward,
    source.items,
    source.item_rewards,
    source.itemRewards,
    source.reward?.rewards,
    source.reward?.items,
    source.data?.rewards,
    source.data?.reward,
    source.data?.items,
  ].filter(Array.isArray) as unknown[][]
}

function normalizeRewardCount(raw: any) {
  const count = Number(raw?.count ?? raw?.amount ?? raw?.num ?? raw?.quantity ?? raw?.reward_count ?? raw?.rewardCount ?? 1)
  return Number.isFinite(count) && count > 0 ? count : 1
}

function normalizeRewardType(raw: any) {
  return String(raw?.type || raw?.resource || raw?.reward_type || raw?.rewardType || raw?.item_type || raw?.itemType || '').trim()
}

function normalizeRewardId(raw: any) {
  return String(raw?.id || raw?.itemId || raw?.item_id || raw?.reward_id || raw?.rewardId || raw?.goods_id || '').trim()
}

function buildResourceReward(type: string, count: number): BagRewardCard | null {
  const meta = RESOURCE_META[type]
  if (!meta) {
    return null
  }

  return {
    key: `${type}-${count}`,
    label: meta.label,
    count,
    icon: meta.icon,
    quality: meta.quality,
    desc: meta.desc,
  }
}

function buildConfigReward(config: ItemConfig, count: number): BagRewardCard {
  return {
    key: `${config.id}-${count}`,
    label: config.name,
    count,
    icon: config.icon,
    quality: config.quality,
    desc: config.desc,
  }
}

function buildUnknownReward(raw: any, count: number): BagRewardCard {
  const rewardId = normalizeRewardId(raw)
  const rewardType = normalizeRewardType(raw)
  const label = String(raw?.name || raw?.label || raw?.item_name || raw?.itemName || resolveRewardName(rewardId || rewardType, rewardType) || '江湖奖励').trim()
  const icon = String(raw?.icon || raw?.glyph || '赏').trim().slice(0, 2) || '赏'

  return {
    key: `${label}-${count}`,
    label,
    count,
    icon,
    quality: 'NORMAL',
    desc: '此项奖赏已入库，图鉴细目尚待补录。',
  }
}

function normalizeBagReward(raw: any, configs: ItemConfig[]): BagRewardCard | null {
  const count = normalizeRewardCount(raw)
  const type = normalizeRewardType(raw)
  const rewardId = normalizeRewardId(raw)

  const resourceReward = buildResourceReward(type, count)
  if (resourceReward) {
    return resourceReward
  }

  if (rewardId) {
    const config = getItemConfig(rewardId, configs)
    if (config) {
      return buildConfigReward(config, count)
    }
  }

  if (type === 'item' || type === 'material' || type === 'skin' || rewardId || raw?.name || raw?.item_name) {
    return buildUnknownReward(raw, count)
  }

  return null
}

export function extractBagRewards(response: any, configs: ItemConfig[] = []) {
  const sources = [response?.data, response, response?.data?.reward, response?.reward]

  return sources
    .flatMap((source) => getRewardArrays(source))
    .flatMap((entry) => entry)
    .map((entry) => normalizeBagReward(entry, configs))
    .filter((entry): entry is BagRewardCard => Boolean(entry))
    .filter((entry, index, list) => list.findIndex((candidate) => candidate.key === entry.key) === index)
}

export function buildFallbackPackRewards(item: InventoryItem): BagRewardCard[] {
  if (item.itemId === 'hero_fragment_box') {
    return [
      {
        key: 'sample-hero-fragment',
        label: '随机侠客碎片',
        count: 5,
        icon: '碎',
        quality: 'LUXURY',
        desc: '奖赏清单尚未送达，先展示常见收获。',
      },
      {
        key: 'sample-gold',
        label: '铜钱',
        count: 300,
        icon: '金',
        quality: 'NORMAL',
        desc: '基础整备赏钱。',
      },
    ]
  }

  return [
    {
      key: `${item.itemId}-sample`,
      label: '礼包奖励',
      count: 1,
      icon: item.config.icon || '赏',
      quality: item.config.quality,
      desc: '奖赏清单尚未送达，先展示常见收获。',
    },
  ]
}
