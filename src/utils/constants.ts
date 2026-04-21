// 游戏配置常量

// API 配置
export const API_CONFIG = {
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  wsURL: import.meta.env.VITE_WS_URL || 'ws://localhost:18081',
  timeout: 10000
}

// 游戏配置
export const GAME_CONFIG = {
  // 阵容最大人数（设计文档规定）
  maxFormationSize: 3,
  // 武功槽位数量
  maxMartialSlots: 3,
  // 最大星级
  maxStars: 5,
  // 最大等级
  maxLevel: 100,
  // 保底次数
  pityThreshold: 90,
  smallPityStart: 70
}

// 资源配置
export const RESOURCE_CONFIG = {
  // 初始资源
  initialDiamond: 1000,
  initialGold: 10000,
  initialStamina: 150,
  maxStamina: 150,
  staminaRecoveryTime: 6 * 60 * 1000 // 6分钟恢复1点
}

// 战斗配置
export const BATTLE_CONFIG = {
  maxTurns: 10,
  turnTime: 10, // 秒
  maxHandCards: 5
}