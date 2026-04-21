// 品质颜色映射
export const QUALITY_COLORS = {
  legendary: '#FF8C00',
  epic: '#9932CC',
  rare: '#4169E1',
  common: '#32CD32'
} as const

// 品质名称映射
export const QUALITY_NAMES = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  common: '普通'
} as const

// 获取品质颜色
export function getQualityColor(quality: keyof typeof QUALITY_COLORS): string {
  return QUALITY_COLORS[quality] || QUALITY_COLORS.common
}

// 获取品质名称
export function getQualityName(quality: keyof typeof QUALITY_NAMES): string {
  return QUALITY_NAMES[quality] || QUALITY_NAMES.common
}

// 格式化数字
export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M'
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K'
  }
  return num.toString()
}

// 格式化时间
export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }
  return `${m}:${s.toString().padStart(2, '0')}`
}

// 延迟函数
export function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// 随机整数
export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

// 随机选择数组元素
export function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}