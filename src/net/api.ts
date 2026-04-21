import axios, { AxiosError, AxiosRequestConfig } from 'axios'
import { useGameStore } from '../store/gameStore'

// API 配置
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1'

// 重试配置
const MAX_RETRIES = 3
const RETRY_DELAY = 1000 // 1秒

// 创建 axios 实例
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// ========== Token 自动刷新 ==========
let isRefreshing = false // 刷新中标志
let refreshSubscribers: Array<(token: string) => void> = [] // 等待刷新的请求

// 订阅 token 刷新
const subscribeTokenRefresh = (cb: (token: string) => void) => {
  refreshSubscribers.push(cb)
}

// 通知所有订阅者
const onTokenRefreshed = (newToken: string) => {
  refreshSubscribers.forEach(cb => cb(newToken))
  refreshSubscribers = []
}

// 刷新 Token
const refreshToken = async (): Promise<string> => {
  const state = useGameStore.getState()
  const refreshToken = state.refreshToken

  if (!refreshToken) {
    throw new Error('No refresh token')
  }

  try {
    const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
      refresh_token: refreshToken
    })

    if (response.data.code === 0) {
      const newToken = response.data.data.token
      state.setRefreshToken(newToken) // 更新 store
      return newToken
    } else {
      throw new Error(response.data.message || 'Refresh failed')
    }
  } catch (error) {
    // 刷新失败，清除所有 token 并登出
    state.logout()
    throw error
  }
}

// 判断是否应该重试
const shouldRetry = (error: AxiosError): boolean => {
  // 网络错误或 5xx 错误时重试
  if (!error.response) {
    return true // 网络错误
  }
  const status = error.response.status
  return status >= 500 || status === 429 // 服务器错误或限流
}

// 带重试的请求方法
const requestWithRetry = async <T>(
  config: AxiosRequestConfig,
  retries = MAX_RETRIES
): Promise<T> => {
  try {
    const response = await api(config)
    return response.data
  } catch (error) {
    const axiosError = error as AxiosError

    // 如果还有重试次数且应该重试
    if (retries > 0 && shouldRetry(axiosError)) {
      console.log(`请求失败，${retries} 秒后重试...`)
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY))
      return requestWithRetry<T>(config, retries - 1)
    }

    throw error
  }
}

// 请求拦截器 - 添加 token
api.interceptors.request.use(
  (config) => {
    // 等待 store 数据恢复
    const state = useGameStore.getState()
    if (state._hydrated && state.token) {
      config.headers.Authorization = `Bearer ${state.token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 响应拦截器 - 处理错误（包括 Token 自动刷新）
api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config

    // 如果是 401 且不是刷新 Token 请求
    if (error.response?.status === 401 && !originalRequest._retry) {
      const state = useGameStore.getState()

      // 如果没有 refreshToken，直接登出
      if (!state.refreshToken) {
        state.logout()
        return Promise.reject(error.response?.data || error)
      }

      // 如果正在刷新，等待刷新完成
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          subscribeTokenRefresh((newToken: string) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            resolve(api(originalRequest))
          })
        })
      }

      // 开始刷新 token
      originalRequest._retry = true
      isRefreshing = true

      try {
        const newToken = await refreshToken()
        isRefreshing = false

        // 通知所有等待的请求
        onTokenRefreshed(newToken)

        // 重试原请求
        originalRequest.headers.Authorization = `Bearer ${newToken}`
        return api(originalRequest)
      } catch (refreshError) {
        isRefreshing = false
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error.response?.data || error)
  }
)

// 封装 GET/POST 请求，自动处理重试
export const get = <T>(url: string, config?: AxiosRequestConfig) => 
  requestWithRetry<T>({ ...config, method: 'GET', url })

export const post = <T>(url: string, data?: any, config?: AxiosRequestConfig) => 
  requestWithRetry<T>({ ...config, method: 'POST', url, data })

export const put = <T>(url: string, data?: any, config?: AxiosRequestConfig) => 
  requestWithRetry<T>({ ...config, method: 'PUT', url, data })

export const del = <T>(url: string, config?: AxiosRequestConfig) => 
  requestWithRetry<T>({ ...config, method: 'DELETE', url })

// API 接口
export const playerApi = {
  // 登录 - 支持多种登录方式
  login: (code: string, loginType: 'wx' | 'guest' | 'phone' = 'wx', password?: string) => {
    const data: any = { code, login_type: loginType }
    if (loginType === 'phone' && password) {
      data.password = password
    }
    return api.post('/player/login', data)
  },
  
  // 微信登录（快捷登录）
  loginWithWeChat: (code: string) => api.post('/player/login', { code, login_type: 'wx' }),
  
  // 手机号密码登录
  loginWithPhone: (phone: string, password: string) => 
    api.post('/player/login', { code: phone, login_type: 'phone', password }),
  
  // 获取玩家信息
  getInfo: () => api.get('/player/info'),
  
  // 更新玩家名称
  updateName: (name: string) => api.put('/player/name', { name }),
}

export const heroApi = {
  // 获取侠客列表
  getList: () => api.get('/hero/list'),
  
  // 获取侠客详情
  getDetail: (id: number) => api.get(`/hero/${id}`),
  
  // 升级侠客
  levelUp: (id: number) => api.post(`/hero/${id}/levelup`),
  
  // 升星侠客
  starUp: (id: number) => api.post(`/hero/${id}/starup`),
}

export const martialApi = {
  // 获取武功列表
  getList: () => api.get('/martial/list'),
  
  // 装备武功
  equip: (heroId: number, martialId: number, slot: number) => 
    api.post(`/martial/equip`, { heroId, martialId, slot }),
  
  // 卸下武功
  unequip: (heroId: number, slot: number) => 
    api.post(`/martial/unequip`, { heroId, slot }),
}

export const gachaApi = {
  // 抽卡
  pull: (pool: string, count: number) => 
    api.post('/gacha/pull', { pool, count }),
  
  // 获取保底进度
  getPity: (pool: string) => api.get(`/gacha/pity?pool=${pool}`),
}

export const deckApi = {
  // 获取阵容
  get: () => api.get('/deck'),
  
  // 保存阵容（前端 slots -> 后端 hero_ids）
  save: (
    slots: Array<number | string | null>,
    martialAssignment?: Record<string, string[]>,
    deckType: 'default' | 'pvp' | 'pve' = 'default'
  ) => api.post('/deck/save', {
    name: deckType === 'default' ? '默认阵容' : deckType.toUpperCase() + ' 阵容',
    deck_type: deckType,
    hero_ids: slots.map((slot) => slot ? String(slot) : ''),
    martial_assignment: martialAssignment || {}
  }),
}

export const battleApi = {
  // ============ PVE 战斗 ============
  // 开始 PVE 战斗
  startPve: (
    stageId: string | number,
    deck?: {
      deckId?: string
      deckType?: 'default' | 'pvp' | 'pve'
      heroIds?: string[]
      martialAssignment?: Record<string, string[]>
    }
  ) => api.post('/battle/pve/start', {
    stageId,
    deckId: deck?.deckId,
    deckType: deck?.deckType,
    heroIds: deck?.heroIds,
    martialAssignment: deck?.martialAssignment,
  }),
  
  // 提交回合操作
  submitTurn: (battleId: string, actions: any[], round: number = 1) => 
    api.post('/battle/turn', { battle_id: battleId, actions, round }),
  
  // PVE 战斗结算
  submitPve: (battleId: string, result: 'win' | 'lose' | 'draw', record: {
    seed: number
    actions: any[]
    round_results: any[]
    duration: number
  }) => api.post('/battle/pve/submit', {
    battle_id: battleId,
    result,
    battle_record: {
      seed: record.seed,
      actions: record.actions,
      round_results: record.round_results,
      result: result,
      duration: record.duration
    }
  }),

  // ============ PVP 战斗 ============
  // 开始 PVP 匹配
  startPvp: () => api.post('/battle/pvp/match'),
  
  // 取消 PVP 匹配
  cancelPvp: () => api.post('/battle/pvp/cancel'),
  
  // 获取 PVP 状态
  getPvpStatus: () => api.get('/battle/pvp/status'),
}

export const shopApi = {
  // 获取商品列表
  getProducts: (category: string) => api.get(`/shop/list?category=${category}`),
  
  // 购买商品
  buy: (productId: number, count: number) => 
    api.post('/shop/buy', { goods_id: productId, count }),
}

export const guildApi = {
  // 获取帮派信息
  getInfo: () => api.get('/guild/info'),
  
  // 获取成员列表
  getMembers: () => api.get('/guild/members'),
  
  // 加入帮派
  join: (guildId: number) => api.post('/guild/join', { guildId }),
}

export const rankApi = {
  // 获取排行榜
  getRankList: (rankType: string = 'pvp', page: number = 1, pageSize: number = 20) => 
    api.get(`/rank/list?rank_type=${rankType}&page=${page}&page_size=${pageSize}`),
  
  // 获取玩家排名
  getPlayerRank: (rankType: string = 'pvp') => 
    api.get(`/rank/player?rank_type=${rankType}`),
}

export const activityApi = {
  // 签到
  signIn: () => api.post('/activity/signin'),
  
  // 获取每日任务
  getDailyTasks: () => api.get('/activity/daily-tasks'),
  
  // 领取任务奖励
  claimReward: (taskId: number) => api.post('/activity/claim-reward', { task_id: taskId }),
}

export const coopApi = {
  // 获取房间列表
  getRoomList: () => api.get('/co-op/list'),
  
  // 获取房间详情
  getRoomInfo: (roomId: number) => api.get(`/co-op/room?room_id=${roomId}`),
  
  // 创建房间
  createRoom: (stageId: number) => api.post('/co-op/create', { stage_id: stageId }),
  
  // 加入房间
  joinRoom: (roomId: number) => api.post('/co-op/join', { room_id: roomId }),
  
  // 离开房间
  leaveRoom: (roomId: number) => api.post('/co-op/leave', { room_id: roomId }),
  
  // 准备/取消准备
  setReady: (roomId: number, ready: boolean) => api.post('/co-op/ready', { room_id: roomId, ready }),
  
  // 进入战斗
  enterBattle: (roomId: number) => api.post('/co-op/battle/enter', { room_id: roomId }),
  
  // 提交战斗操作
  submitAction: (roomId: number, actions: any[]) => api.post('/co-op/battle/action', { room_id: roomId, actions }),
  
  // 获取 Boss 状态
  getBossState: (roomId: number) => api.get(`/co-op/boss/state?room_id=${roomId}`),
  
  // 结束战斗
  endBattle: (roomId: number) => api.post('/co-op/battle/end', { room_id: roomId }),
  
  // 获取伤害排行榜
  getDamageRank: (roomId: number) => api.get(`/co-op/rank/damage?room_id=${roomId}`),
}

export default api
