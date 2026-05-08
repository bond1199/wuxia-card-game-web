export type RewardDisplaySourceEntry = {
  id?: string
  configId?: string
  config_id?: string
  itemId?: string
  item_id?: string
  name?: string
  label?: string
}

export type RewardDisplaySources = {
  items?: RewardDisplaySourceEntry[]
  heroes?: RewardDisplaySourceEntry[]
  martials?: RewardDisplaySourceEntry[]
}

export type RewardDisplay = {
  label: string
  count?: number
  isUnlock?: boolean
}

const RESOURCE_LABELS: Record<string, string> = {
  gold: '铜钱',
  coin: '铜钱',
  coins: '铜钱',
  money: '铜钱',
  exp: '阅历',
  experience: '阅历',
  player_exp: '阅历',
  diamond: '玉珏',
  diamonds: '玉珏',
  jade: '玉珏',
  gem: '玉珏',
  gems: '玉珏',
  stamina: '心力',
  energy: '心力',
  contribution: '贡献',
  guild_contribution: '门派贡献',
  hero_exp: '侠客阅历',
  martial_exp: '武功心得',
  item: '道具',
  material: '材料',
  hero: '侠客',
  martial: '武功',
}

const KNOWN_REWARD_NAMES: Record<string, string> = {
  hero_summon_ticket: '侠客令',
  martial_summon_ticket: '武功令',
  item_martial_scroll: '武功残卷',
  martial_scroll: '武功残卷',
  qidan: '气丹',
  qi_dan: '气丹',
  stamina_pill_small: '小还心丹',
  hero_fragment_box: '侠影匣',
  hero_fragment_random: '随机侠客碎片',
  fragment_common: '凡品碎片',
  fragment_fine: '良品碎片',
  newbie_pack: '新手礼包',
  growth_pack: '成长礼包',
  battle_pack: '战斗礼包',
  skin_token: '皮肤令',
  backend_new_item: '新入库物件',
  backend_collectible: '江湖藏品',
  gacha_hero: '侠客寻访',
  gacha_martial: '武功寻访',
  daily_dungeon: '每日历练',
  elite_dungeon: '精英关隘',
  martial_bag: '武功背包',
  deck_editor: '卡组编辑',
  hero_archive: '侠客图鉴',
  daily_task: '日常任务',
  activity_center: '活动中心',
  guild: '门派',
  shop: '商行',
  hero_001: '叶孤城',
  hero_002: '令狐冲',
  hero_003: '郭靖',
  hero_004: '张无忌',
  hero_005: '韦小宝',
  hero_006: '段天涯',
  hero_007: '柳随风',
  hero_008: '铁山',
  hero_009: '苏若雪',
  hero_011: '萧峰',
  hero_012: '黄蓉',
  hero_013: '东方不败',
  hero_014: '孤独求败',
  hero_015: '达摩祖师',
  martial_001: '基础剑法',
  martial_002: '落英掌',
  martial_003: '烈焰刀法',
  martial_004: '九阳神功',
  martial_005: '毒蛇掌',
  martial_006: '铁砂掌',
  martial_007: '冰魄银针',
  martial_008: '降龙十八掌',
  martial_009: '独孤九剑',
  martial_010: '天外飞仙',
  martial_011: '基本掌法',
  martial_012: '蛇形刁手',
  martial_013: '金钟罩',
  martial_014: '混元功',
  martial_015: '迷魂大法',
  martial_016: '碎心掌',
  martial_017: '打狗棒法',
  martial_018: '降龙十八掌·奥义',
  martial_019: '葵花宝典',
  martial_020: '玄铁剑法',
  martial_021: '易筋经',
}

function normalizeToken(value: unknown) {
  return String(value ?? '').trim()
}

function normalizeKey(value: unknown) {
  return normalizeToken(value).toLowerCase()
}

function normalizeLooseRewardKey(value: unknown) {
  return normalizeKey(value)
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
}

function normalizeCount(value: unknown): number | undefined {
  const count = Number(value)
  return Number.isFinite(count) && count > 0 ? count : undefined
}

function entryIdCandidates(entry: RewardDisplaySourceEntry) {
  return [
    entry.id,
    entry.configId,
    entry.config_id,
    entry.itemId,
    entry.item_id,
  ].map(normalizeToken).filter(Boolean)
}

function findSourceName(id: string, entries?: RewardDisplaySourceEntry[]) {
  if (!id || !entries?.length) return ''

  const matched = entries.find((entry) => entryIdCandidates(entry).includes(id))
  return normalizeToken(matched?.name || matched?.label)
}

function tierLabel(value: string | number) {
  const tier = Number(value)
  const labels = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
  if (Number.isInteger(tier) && tier >= 0 && tier <= 10) {
    return `${labels[tier]}阶`
  }

  return `${value}阶`
}

function resolvePatternRewardName(id: string, sources: RewardDisplaySources): string {
  const key = normalizeLooseRewardKey(id)

  const expBookMatch = key.match(/^exp_book_(\d+)$/)
  if (expBookMatch) {
    return `经验书·${tierLabel(expBookMatch[1])}`
  }

  const materialMatch = key.match(/^mat_(\d+)$/)
  if (materialMatch) {
    return `养成材料·${tierLabel(materialMatch[1])}`
  }

  const heroFragmentMatch = key.match(/^hero_fragment_(hero_[a-z0-9_]+)$/)
  if (heroFragmentMatch) {
    return `${resolveRewardName(heroFragmentMatch[1], 'hero', sources)}碎片`
  }

  const martialFragmentMatch = key.match(/^martial_fragment_(martial_[a-z0-9_]+)$/)
  if (martialFragmentMatch) {
    return `${resolveRewardName(martialFragmentMatch[1], 'martial', sources)}残卷`
  }

  const skinFragmentMatch = key.match(/^skin_fragment_(hero_\d+)(?:_signature)?$/)
  if (skinFragmentMatch) {
    return `${resolveRewardName(skinFragmentMatch[1], 'hero', sources)}外观残页`
  }

  return ''
}

function humanizeUnknownId(id: string, type?: string) {
  const key = normalizeLooseRewardKey(id)
  if (!key) return ''
  if (/^hero_[\w-]+$/.test(key)) return `侠客 ${id}`
  if (/^martial_[\w-]+$/.test(key)) return `武功 ${id}`
  if (type === 'feature_unlock' || type === 'feature') return id

  return id
    .replace(/^item[_-]/, '')
    .replace(/^feature[_-]/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
}

export function resolveRewardName(idOrType: unknown, type?: unknown, sources: RewardDisplaySources = {}): string {
  const id = normalizeToken(idOrType)
  const rewardType = normalizeKey(type)
  const key = normalizeLooseRewardKey(id)
  if (!id && !rewardType) return '奖励'

  if (RESOURCE_LABELS[key]) return RESOURCE_LABELS[key]

  const sourceName =
    rewardType === 'hero'
      ? findSourceName(id, sources.heroes)
      : rewardType === 'martial' || rewardType === 'skill'
        ? findSourceName(id, sources.martials)
        : rewardType === 'item' || rewardType === 'material' || rewardType === 'skin'
          ? findSourceName(id, sources.items)
          : findSourceName(id, sources.items) || findSourceName(id, sources.heroes) || findSourceName(id, sources.martials)

  if (sourceName) return sourceName
  if (KNOWN_REWARD_NAMES[key]) return KNOWN_REWARD_NAMES[key]

  const patternName = resolvePatternRewardName(id, sources)
  if (patternName) return patternName

  const typeLabel = RESOURCE_LABELS[rewardType] || KNOWN_REWARD_NAMES[rewardType]
  if (!id && typeLabel) return typeLabel

  return humanizeUnknownId(id || rewardType, rewardType) || '奖励'
}

export function extractRewardType(raw: any) {
  return normalizeToken(
    raw?.type ||
      raw?.resource ||
      raw?.reward_type ||
      raw?.rewardType ||
      raw?.item_type ||
      raw?.itemType ||
      raw?.currency ||
      '',
  )
}

export function extractRewardId(raw: any) {
  return normalizeToken(
    raw?.id ||
      raw?.itemId ||
      raw?.item_id ||
      raw?.reward_id ||
      raw?.rewardId ||
      raw?.goods_id ||
      raw?.goodsId ||
      raw?.config_id ||
      raw?.configId ||
      raw?.feature_id ||
      raw?.featureId ||
      '',
  )
}

export function extractRewardCount(raw: any) {
  return normalizeCount(raw?.count ?? raw?.amount ?? raw?.value ?? raw?.num ?? raw?.quantity ?? raw?.reward_count ?? raw?.rewardCount)
}

export function normalizeRewardDisplay(raw: any, sources: RewardDisplaySources = {}): RewardDisplay | null {
  if (typeof raw === 'string' || typeof raw === 'number') {
    const label = resolveRewardText(String(raw), sources)
    return label ? { label } : null
  }

  if (!raw || typeof raw !== 'object') return null

  const type = extractRewardType(raw)
  const id = extractRewardId(raw)
  const rawExplicitName = normalizeToken(raw.name || raw.label || raw.item_name || raw.itemName || raw.reward_name || raw.rewardName)
  const explicitName = rawExplicitName ? resolveRewardText(rawExplicitName, sources) : ''
  const isUnlock = normalizeKey(type) === 'feature_unlock' || normalizeKey(type) === 'unlock' || Boolean(raw.unlock || raw.is_unlock)
  const count = extractRewardCount(raw)
  const name = explicitName || resolveRewardName(id || type, type, sources)
  const label = isUnlock ? `解锁 ${name.replace(/^解锁\s*/, '')}` : name

  return label ? { label, count: isUnlock ? undefined : count, isUnlock } : null
}

export function formatRewardDisplay(raw: any, sources: RewardDisplaySources = {}) {
  const reward = normalizeRewardDisplay(raw, sources)
  if (!reward) return ''
  return reward.count ? `${reward.label} +${reward.count}` : reward.label
}

export function resolveRewardText(value: string, sources: RewardDisplaySources = {}) {
  const text = normalizeToken(value)
  if (!text) return ''

  const looseKey = normalizeLooseRewardKey(text)
  const exact = KNOWN_REWARD_NAMES[looseKey] || RESOURCE_LABELS[looseKey]
  if (exact) return exact

  if (/^[a-z][a-z0-9_\s:-]*$/i.test(text)) {
    const resolved = resolveRewardName(looseKey, undefined, sources)
    if (resolved && resolved !== looseKey && !resolved.includes(' ')) {
      return resolved
    }
  }

  return text
    .replace(/金币/g, '铜钱')
    .replace(/钻石/g, '玉珏')
    .replace(/\b(hero_summon_ticket|martial_summon_ticket|item_martial_scroll|gacha_hero|gacha_martial|daily_dungeon|exp_book_\d+|mat_\d+|hero_fragment_hero_[a-z0-9_]+|martial_fragment_martial_[a-z0-9_]+|skin_fragment_hero_[a-z0-9_]+)\b/gi, (token) =>
      resolveRewardName(token, undefined, sources),
    )
}
