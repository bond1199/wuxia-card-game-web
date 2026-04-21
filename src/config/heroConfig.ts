/**
 * 侠客配置数据
 * 从 heroes.json 加载配置表，合并实例数据
 */

export interface HeroConfig {
  id: string
  name: string
  quality: number // 1-5
  baseHp: number
  baseAtk: number
  baseDef: number
  baseSpd: number
  imagePath: string
  exclusiveMartialId: string
  exclusiveMartialQuality: number
  story: string
}

// 品质名称映射
export const QUALITY_NAMES: Record<number, string> = {
  1: '凡品',
  2: '良品',
  3: '上品',
  4: '绝品',
  5: '传说',
}

// 品质颜色映射
export const QUALITY_COLORS: Record<number, string> = {
  1: '#808080', // 灰色
  2: '#32CD32', // 绿色
  3: '#4169E1', // 蓝色
  4: '#9932CC', // 紫色
  5: '#FF8C00', // 橙色
}

// 品质英文映射（用于前端样式）
export const QUALITY_KEYS: Record<number, string> = {
  1: 'common',
  2: 'uncommon',
  3: 'rare',
  4: 'epic',
  5: 'legendary',
}

let heroConfigs: HeroConfig[] | null = null

/**
 * 加载侠客配置表
 */
export async function loadHeroConfigs(): Promise<HeroConfig[]> {
  if (heroConfigs) {
    return heroConfigs
  }

  try {
    // 从 public 目录加载配置
    const response = await fetch('/configs/heroes.json')
    if (!response.ok) {
      throw new Error(`加载侠客配置失败: ${response.status}`)
    }
    heroConfigs = await response.json()
    return heroConfigs!
  } catch (error) {
    console.error('加载侠客配置失败:', error)
    return []
  }
}

/**
 * 根据 config_id 获取配置
 */
export function getHeroConfig(configId: string): HeroConfig | undefined {
  if (!heroConfigs) {
    console.warn('侠客配置未加载，请先调用 loadHeroConfigs()')
    return undefined
  }
  return heroConfigs.find(h => h.id === configId)
}

/**
 * 合并实例数据和配置数据
 */
export function mergeHeroData(instance: any): any {
  const config = getHeroConfig(instance.config_id)
  if (!config) {
    console.warn(`未找到侠客配置: ${instance.config_id}`)
    return null
  }

  // 计算实际属性（基础值 + 等级加成）
  const level = instance.level || 1
  const hp = config.baseHp + level * 50
  const atk = config.baseAtk + level * 5
  const def = config.baseDef + level * 3
  const spd = config.baseSpd + level * 1

  return {
    id: instance.id,
    configId: instance.config_id,
    name: config.name,
    quality: QUALITY_KEYS[config.quality],
    qualityNum: config.quality,
    qualityName: QUALITY_NAMES[config.quality],
    qualityColor: QUALITY_COLORS[config.quality],
    level: instance.level,
    star: instance.star,
    exp: instance.exp,
    expToNext: instance.exp_to_next,
    fragments: instance.fragments,
    hp,
    atk,
    def,
    spd,
    imagePath: config.imagePath,
    story: config.story,
    exclusiveMartialId: config.exclusiveMartialId,
    equippedMartials: instance.equipped_martials || [],
    acupointOpened: instance.acupoint_opened || {},
  }
}

/**
 * 批量合并实例数据
 */
export function mergeHeroList(instances: any[]): any[] {
  return instances.map(mergeHeroData).filter(h => h !== null)
}