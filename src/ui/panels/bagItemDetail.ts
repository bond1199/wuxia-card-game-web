import type { InventoryItem } from '../../config/itemConfig'

export type BagDetailFact = {
  label: string
  value: string
}

const ROUTE_LABELS: Record<string, string> = {
  '/hero': '前往侠客页整备或换装',
  '/martial': '前往武功页继续整备',
  '/shop': '前往商行查看相关兑换',
}

function getRouteHint(route: string) {
  return ROUTE_LABELS[route] || '前往对应去处继续处理'
}

function getDefaultUsage(item: InventoryItem) {
  if (item.config.relatedSkinId) {
    return '集齐残页后可合成对应外观，再前往侠客页换装。'
  }

  if (item.config.useType === 'stamina') {
    return '服下后可恢复心力，适合历练前整备使用。'
  }

  if (item.config.useType === 'pack') {
    return '开启后可获得一批奖励，适合在整备阶段统一处理。'
  }

  if (item.config.useType === 'navigate' && item.config.targetRoute) {
    return item.config.category === 'skin'
      ? '用于外观兑换、合成或换装，可在侠客页继续处理。'
      : '这是功能型材料，需要前往对应系统继续使用。'
  }

  if (item.config.category === 'special') {
    return '更适合作为收藏或后续玩法消耗，当前不支持直接使用。'
  }

  return '可作为整备物资保留，待相关玩法开放后继续使用。'
}

function getDefaultSource(item: InventoryItem) {
  if (item.config.category === 'skin') {
    return '多见于活动、兑换或残页收集。'
  }

  if (item.config.category === 'pack') {
    return '常见于活动奖励、关卡掉落或邮件发放。'
  }

  if (item.config.category === 'consumable') {
    return '可通过关卡、活动与日常整备持续补充。'
  }

  if (item.config.category === 'material') {
    return '多来自培养玩法、日常挑战或功能奖励。'
  }

  return '暂作江湖收藏，后续可关注活动与特殊玩法投放。'
}

function getDefaultDestination(item: InventoryItem) {
  if (item.config.targetRoute) {
    return getRouteHint(item.config.targetRoute)
  }

  if (item.config.relatedSkinId) {
    return '留待残页集齐后，再去侠客页完成合成与换装。'
  }

  if (item.config.category === 'special') {
    return '暂且留待行囊中保管，等待后续开放对应去处。'
  }

  return '当前可继续留在行囊中，待需要时再使用。'
}

export function buildBagDetailFacts(item: InventoryItem): BagDetailFact[] {
  return [
    {
      label: '用途',
      value: item.config.usageHint || getDefaultUsage(item),
    },
    {
      label: '去处',
      value: item.config.actionHint || getDefaultDestination(item),
    },
    {
      label: '获取',
      value: item.config.sourceHint || getDefaultSource(item),
    },
  ]
}
