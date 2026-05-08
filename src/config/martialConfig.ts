/**
 * 武功配置数据
 * 从 martials.json 加载配置表，合并实例数据
 */

export interface MartialAcupoint {
  id: string
  name: string
  attrType: string
  value: number
  valueUnit: string
  materials: Array<{ materialId: string; count: number }>
  order: number
}

export interface DotConfig {
  type: string
  damagePerRound: number
  duration: number
  stackRule: string
}

export interface BuffConfig {
  type: string
  value: number
  duration: number
  target: string
}

export interface MartialConfig {
  id: string
  name: string
  quality: number // 1-5
  type: 'instant_damage' | 'delayed_damage' | 'heal' | 'buff' | 'debuff'
  neiliCost?: number
  neiliRecover?: number
  damageRate: number
  baseDamage: number
  hitRate: number
  cooldown?: number
  imagePath?: string
  effectPath: string
  sfxPath: string
  dotConfig: DotConfig | null
  buffConfig: BuffConfig | null
  lifesteal: number
  acupoints: MartialAcupoint[]
}

// 品质名称映射
export const MARTIAL_QUALITY_NAMES: Record<number, string> = {
  1: '凡品',
  2: '良品',
  3: '上品',
  4: '绝品',
  5: '神品',
}

// 品质颜色映射
export const MARTIAL_QUALITY_COLORS: Record<number, string> = {
  1: '#808080', // 灰色
  2: '#32CD32', // 绿色
  3: '#4169E1', // 蓝色
  4: '#9932CC', // 紫色
  5: '#FF8C00', // 橙色
}

// 品质英文映射（用于前端样式）
export const MARTIAL_QUALITY_KEYS: Record<number, string> = {
  1: 'common',
  2: 'uncommon',
  3: 'rare',
  4: 'epic',
  5: 'legendary',
}

// 武功类型名称映射
export const MARTIAL_TYPE_NAMES: Record<string, string> = {
  instant_damage: '瞬发伤害',
  delayed_damage: '延迟伤害',
  heal: '治疗',
  buff: '增益',
  debuff: '减益',
}

let martialConfigs: MartialConfig[] | null = null

function deriveNeiliCost(quality: number): number {
  const normalizedQuality = Math.min(Math.max(Number(quality) || 1, 1), 5)
  return normalizedQuality + 1
}

/**
 * 加载武功配置表
 */
export async function loadMartialConfigs(): Promise<MartialConfig[]> {
  if (martialConfigs) {
    return martialConfigs
  }

  try {
    // 从 public 目录加载配置
    const response = await fetch('/configs/martials.json')
    if (!response.ok) {
      throw new Error(`加载武功配置失败: ${response.status}`)
    }
    martialConfigs = await response.json()
    return martialConfigs!
  } catch (error) {
    console.error('加载武功配置失败:', error)
    return []
  }
}

/**
 * 根据 config_id 获取配置
 */
export function getMartialConfig(configId: string): MartialConfig | undefined {
  if (!martialConfigs) {
    console.warn('武功配置未加载，请先调用 loadMartialConfigs()')
    return undefined
  }
  return martialConfigs.find(m => m.id === configId)
}

/**
 * 合并实例数据和配置数据
 */
export function mergeMartialData(instance: any): any {
  const config = getMartialConfig(instance.config_id)
  if (!config) {
    console.warn(`未找到武功配置: ${instance.config_id}`)
    return null
  }

  return {
    id: instance.id,
    configId: instance.config_id,
    name: config.name,
    quality: MARTIAL_QUALITY_KEYS[config.quality],
    qualityNum: config.quality,
    qualityName: MARTIAL_QUALITY_NAMES[config.quality],
    qualityColor: MARTIAL_QUALITY_COLORS[config.quality],
    level: instance.level,
    exp: instance.exp,
    expToNext: instance.exp_to_next,
    type: config.type,
    typeName: MARTIAL_TYPE_NAMES[config.type],
    neiliCost: config.neiliCost ?? deriveNeiliCost(config.quality),
    neiliRecover: config.neiliRecover ?? 0,
    damageRate: config.damageRate,
    baseDamage: config.baseDamage,
    hitRate: config.hitRate,
    cooldown: config.cooldown,
    imagePath: config.imagePath,
    lifesteal: config.lifesteal,
    dotConfig: config.dotConfig,
    buffConfig: config.buffConfig,
    acupoints: config.acupoints,
    acupointOpened: instance.acupoint_opened || {},
    enlightened: instance.enlightened || false,
  }
}

/**
 * 批量合并实例数据
 */
export function mergeMartialList(instances: any[]): any[] {
  return instances.map(mergeMartialData).filter(m => m !== null)
}
