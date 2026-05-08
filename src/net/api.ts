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

const isBackendNetworkFailure = (error: AxiosError): boolean => {
  if (!error.response) {
    return true
  }

  return false
}

const markApiReachable = () => {
  useGameStore.getState().setApiReachable(true)
}

const markApiUnavailable = (error: AxiosError) => {
  const fallbackMessage =
    error.code === 'ECONNABORTED'
      ? '请求超时，后端服务暂未响应'
      : typeof error.message === 'string' && error.message.trim()
        ? error.message
        : '后端服务暂不可用'

  useGameStore.getState().setApiReachable(false, fallbackMessage)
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
  (response) => {
    markApiReachable()
    return response.data
  },
  async (error) => {
    const originalRequest = error.config
    const axiosError = error as AxiosError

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

    if (isBackendNetworkFailure(axiosError)) {
      markApiUnavailable(axiosError)
    } else {
      markApiReachable()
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

const getFirstAvailable = async (endpoints: string[]) => {
  let lastError: any = null

  for (const endpoint of endpoints) {
    try {
      return await api.get(endpoint)
    } catch (error) {
      lastError = error
    }
  }

  throw lastError
}

const postFirstAvailable = async (endpoints: string[], data?: any) => {
  let lastError: any = null

  for (const endpoint of endpoints) {
    try {
      return await api.post(endpoint, data)
    } catch (error) {
      lastError = error
    }
  }

  throw lastError
}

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
  
  // 发送短信验证码
  sendSmsCode: (phone: string) => 
    api.post('/player/sms/send', { phone }),
  
  // 获取玩家信息
  getInfo: () => api.get('/player/info'),
  
  // 更新玩家资料
  updateProfile: (data: {
    nick_name?: string
    avatar?: string
    avatar_url?: string
    avatar_type?: 'preset' | 'url'
  }) => api.post('/player/update', {
    ...data,
    avatar_url: data.avatar_url || data.avatar,
    avatar: undefined,
    avatar_type: undefined,
  }),
}

export const heroApi = {
  // 获取侠客列表
  getList: () => api.get('/hero/list'),
  
  // 获取侠客详情
  getDetail: (id: number) => api.get(`/hero/${id}`),
  
  // 升级侠客
  levelUp: (id: number | string) => api.post('/hero/upgrade', { hero_instance_id: String(id) }),
  
  // 升星侠客
  starUp: (id: number | string) => api.post('/hero/star-up', { hero_instance_id: String(id) }),
}

export const martialApi = {
  // 获取武功列表
  getList: () => api.get('/martial/list'),

  // 注入武功经验
  addExp: (id: number | string, count: number, materialId: string = 'martial_exp') =>
    api.post('/martial/add-exp', {
      martial_instance_id: String(id),
      material_id: materialId,
      count,
    }),

  // 武功升级
  upgrade: (id: number | string) =>
    api.post('/martial/upgrade', { martial_instance_id: String(id) }),

  // 武功升阶
  rankUp: (id: number | string) =>
    api.post('/martial/rank-up', { martial_instance_id: String(id) }),
  
  // 装备武功
  equip: (heroId: number | string, martialId: number | string, slot: number) => 
    api.post(`/martial/equip`, { hero_id: String(heroId), martial_id: String(martialId), slot }),
  
  // 卸下武功
  unequip: (heroId: number | string, slot: number) => 
    api.post(`/martial/unequip`, { hero_id: String(heroId), slot }),
}

export const gachaApi = {
  // 获取奖池列表
  getPools: () => api.get('/gacha/pools'),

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

export const chatApi = {
  getMessages: (channel: 'world' | 'guild' | 'system' = 'world', limit: number = 50) =>
    api.get(`/chat/messages?channel=${encodeURIComponent(channel)}&limit=${limit}`),

  sendMessage: (channel: 'world' | 'guild', content: string) =>
    api.post('/chat/send', { channel, content }),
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
    stageId?: string | number
    seed: number
    actions: any[]
    round_results: any[]
    duration: number
  }) => api.post('/battle/pve/submit', {
    battle_id: battleId,
    stage_id: record.stageId ? String(record.stageId) : battleId,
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
  startPvp: () => Promise.reject(new Error('PVP 匹配请通过 WebSocket match_request 发起')),
  
  // 取消 PVP 匹配
  cancelPvp: () => Promise.reject(new Error('PVP 取消请通过 WebSocket match_cancel 发起')),
  
  // 获取 PVP 状态
  getPvpStatus: () => Promise.reject(new Error('后端暂未提供 HTTP PVP 状态接口')),
}

export const shopApi = {
  // 获取商品列表
  getProducts: (category: string) => api.get(`/shop/list?category=${category}`),
  
  // 购买商品
  buy: (productId: number | string, count: number) => 
    api.post('/shop/buy', { goods_id: String(productId), count }),
}

export const guildApi = {
  // 创建帮派
  create: (name: string, icon: string, announcement: string = '') =>
    api.post('/guild/create', { name, icon, announcement }),

  // 获取帮派列表
  getList: (page: number = 1, pageSize: number = 20, keyword: string = '') =>
    api.get(`/guild/list?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(keyword)}`),

  // 获取帮派信息
  getInfo: () => api.get('/guild/info'),
  
  // 获取成员列表
  getMembers: () => api.get('/guild/members'),
  
  // 申请加入帮派
  apply: (guildId: number | string) => api.post('/guild/apply', { guildId: String(guildId) }),

  // 退出帮派
  leave: () => api.post('/guild/leave'),

  // 帮派管理
  getApplies: () => api.get('/guild/applies'),
  approveApply: (applyId: string | number, approve: boolean) =>
    api.post('/guild/approve', { applyId: String(applyId), approve }),
  kickMember: (playerId: string | number) =>
    api.post('/guild/kick', { playerId: String(playerId) }),
  promoteMember: (playerId: string | number, position: string) =>
    api.post('/guild/promote', { playerId: String(playerId), position }),
  setAnnouncement: (announcement: string) =>
    api.post('/guild/set-announcement', { announcement }),
  transfer: (playerId: string | number) =>
    api.post('/guild/transfer', { playerId: String(playerId) }),
  disband: () => api.post('/guild/disband'),

  // 帮派战赛季信息
  getWarSeason: () => getFirstAvailable([
    '/guild-war/season',
  ]),

  // 帮派战匹配信息
  getWarMatch: () => getFirstAvailable([
    '/guild-war/match',
  ]),

  // 帮派战积分
  getWarScoreboard: (matchId?: string | number) => getFirstAvailable([
    matchId ? `/guild-war/scoreboard?matchId=${encodeURIComponent(String(matchId))}` : '/guild-war/scoreboard',
  ]),

  // 帮派战结算
  getWarResult: (matchId?: string | number) => getFirstAvailable([
    matchId ? `/guild-war/result?matchId=${encodeURIComponent(String(matchId))}` : '/guild-war/result',
  ]),

  // 帮派战记录
  getWarBattles: (matchId: string | number) => api.get(`/guild-war/battles?matchId=${encodeURIComponent(String(matchId))}`),

  // 帮派战布防/敌方信息
  getWarDefense: (matchId: string | number) => api.get(`/guild-war/defense/view?matchId=${encodeURIComponent(String(matchId))}`),
  getWarEnemy: (matchId: string | number) => api.get(`/guild-war/enemy/view?matchId=${encodeURIComponent(String(matchId))}`),
  setWarDefense: (matchId: string | number, defenses: Array<{ zoneId: number; order?: number; memberId?: string | number; deckData: any }>) =>
    api.post('/guild-war/defense/set', { matchId: String(matchId), defenses }),
  attackWar: (matchId: string | number, targetZoneId: number, targetDefenderId?: string | number) =>
    api.post('/guild-war/attack', { matchId: String(matchId), targetZoneId, targetDefenderId: targetDefenderId ? String(targetDefenderId) : undefined }),
  switchWarMode: (mode: '1v1' | '3v3', matchId?: string | number) =>
    api.post('/guild-war/mode', { mode, matchId: matchId ? String(matchId) : undefined }),

  // 报名帮派战
  signUpWar: (guildId: number | string) => postFirstAvailable([
    '/guild-war/sign-up',
  ], { guildId: String(guildId) }),

  // 帮派商店列表
  getShopItems: () => getFirstAvailable([
    '/guild/shop/list',
  ]),

  // 购买帮派商店商品
  buyShopItem: (itemId: number | string, count: number = 1) => postFirstAvailable([
    '/guild/shop/buy',
  ], {
    itemId,
    count,
  }),

  // 帮派捐赠
  donate: (amount: number, currency: 'gold' | 'diamond' = 'gold') => postFirstAvailable([
    '/guild/donate',
  ], {
    amount,
    currency,
  }),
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
  // 获取活动列表
  getActivityList: () => getFirstAvailable([
      '/activity/list',
    ]),

  // 签到
  signIn: () => api.post('/activity/signin'),
  
  // 获取每日任务
  getDailyTasks: () => api.get('/activity/daily-tasks'),

  // 获取周常任务
  getWeeklyTasks: () => api.get('/activity/weekly-tasks'),

  // 获取成长任务
  getGrowthTasks: () => api.get('/activity/growth-tasks'),
  
  // 领取任务奖励
  claimReward: (taskId: number | string) => api.post('/activity/claim-reward', { task_id: String(taskId) }),

  // 领取周常任务奖励
  claimWeeklyReward: (taskId: number | string) => api.post('/activity/claim-weekly-reward', { task_id: String(taskId) }),

  // 领取成长任务奖励
  claimGrowthReward: (taskId: number | string) => api.post('/activity/claim-growth-reward', { task_id: String(taskId) }),
}

export const skinApi = {
  getList: () => api.get('/skin/list'),
  equip: (heroInstanceId: number | string, skinId: number | string) =>
    api.post('/skin/equip', {
      heroInstanceId: String(heroInstanceId),
      hero_instance_id: String(heroInstanceId),
      skinId: String(skinId),
      skin_id: String(skinId),
    }),
  unlock: (heroInstanceId: number | string, skinId: number | string) =>
    postFirstAvailable([
      '/skin/unlock',
      '/skin/activate',
      '/skin/exchange',
      '/skin/buy',
    ], {
      heroInstanceId: String(heroInstanceId),
      hero_instance_id: String(heroInstanceId),
      skinId: String(skinId),
      skin_id: String(skinId),
    }),
}

export const inventoryApi = {
  getList: () => getFirstAvailable([
    '/inventory/list',
    '/inventory/items',
    '/bag/list',
    '/bag/items',
    '/item/list',
  ]),
  useItem: (itemId: number | string, count: number = 1) => postFirstAvailable([
    '/inventory/use',
    '/inventory/item/use',
    '/bag/use',
    '/bag/item/use',
    '/item/use',
  ], {
    itemId: String(itemId),
    item_id: String(itemId),
    count,
  }),
}

export const bossApi = {
  getList: () => api.get('/boss/list'),
  getInfo: (stageId: number | string) => api.get(`/boss/info?stageId=${encodeURIComponent(String(stageId))}`),
  challenge: (stageId: number | string) => api.post('/boss/challenge', { stageId: String(stageId) }),
  submit: (payload: any) => api.post('/boss/submit', payload),
  getRecords: () => api.get('/boss/records'),
  getRank: () => api.get('/boss/rank'),
}

export const epochApi = {
  getStatus: () => api.get('/epoch/status'),
  getTimeline: () => api.get('/epoch/timeline'),
}

export const towerApi = {
  getStatus: () => api.get('/tower/status'),
  challenge: (floor?: number) => api.post('/tower/challenge', floor ? { floor } : {}),
  submit: (payload: any) => api.post('/tower/submit', payload),
  getRank: (page: number = 1, pageSize: number = 20) =>
    api.get(`/tower/rank?page=${page}&page_size=${pageSize}`),
}

export const acupointApi = {
  getStatus: () => api.get('/acupoint/status'),
  openHero: (heroInstanceId: string | number, acupointId: string) =>
    api.post('/acupoint/open', {
      hero_instance_id: String(heroInstanceId),
      acupoint_id: acupointId,
    }),
  openMartial: (martialInstanceId: string | number, acupointId: string) =>
    api.post('/acupoint/martial-open', {
      martial_instance_id: String(martialInstanceId),
      acupoint_id: acupointId,
    }),
}

export const socialApi = {
  getFriends: () => api.get('/social/friends'),
  getFriendRequests: () => api.get('/social/friend-requests'),
  applyFriend: (targetOpenId: string) => api.post('/social/friend-apply', { target_openid: targetOpenId }),
  handleFriend: (targetOpenId: string, action: 'accept' | 'reject') =>
    api.post('/social/friend-handle', { target_openid: targetOpenId, action }),
  deleteFriend: (targetOpenId: string) => api.post('/social/friend-delete', { target_openid: targetOpenId }),
  giftStamina: (targetOpenId: string) => api.post('/social/gift-stamina', { target_openid: targetOpenId }),
  claimStamina: (senderOpenId: string) => api.post('/social/claim-stamina', { sender_openid: senderOpenId }),
}

export const dungeonApi = {
  // 获取副本总览
  getList: () => api.get('/dungeon/list'),

  // 获取副本详情
  getInfo: (stageId: string) => api.get(`/dungeon/info?stage_id=${encodeURIComponent(stageId)}`),
}

export const coopApi = {
  // 获取房间列表
  getRoomList: () => api.get('/co-op/list'),
  
  // 获取房间详情
  getRoomInfo: (roomId: number | string) => api.get(`/co-op/room?roomId=${encodeURIComponent(String(roomId))}`),
  
  // 创建房间
  createRoom: (stageId: number | string) => api.post('/co-op/create', { bossConfigId: String(stageId) }),
  
  // 加入房间
  joinRoom: (roomId: number | string) => api.post('/co-op/join', { roomId: String(roomId) }),
  
  // 离开房间
  leaveRoom: (roomId: number | string) => api.post('/co-op/leave', { roomId: String(roomId) }),
  
  // 准备/取消准备
  setReady: (roomId: number | string, ready: boolean) => api.post('/co-op/ready', { roomId: String(roomId), ready }),
  
  // 进入战斗
  enterBattle: (roomId: number | string) => api.post('/co-op/battle/enter', { roomId: String(roomId) }),
  
  // 提交战斗操作
  submitAction: (roomId: number | string, actions: any[]) => {
    const firstAction = actions[0] || {}
    return api.post('/co-op/battle/action', {
      roomId: String(roomId),
      martialId: firstAction.martialInstanceId || firstAction.martialId || 'meditate',
      targetIndex: Number(firstAction.targetIndex || firstAction.actorIndex || 0),
      damage: Number(firstAction.damage || 0),
      healing: Number(firstAction.healing || 0),
      turnNumber: Number(firstAction.round || firstAction.turnNumber || 1),
      actions,
    })
  },
  
  // 获取 Boss 状态
  getBossState: (roomId: number | string) => api.get(`/co-op/boss/state?roomId=${encodeURIComponent(String(roomId))}`),
  
  // 结束战斗
  endBattle: (roomId: number | string) => api.post('/co-op/battle/end', { roomId: String(roomId), reason: 'quit' }),

  // 获取结算结果
  getBattleResult: (roomId: number | string) => api.get(`/co-op/battle/result?roomId=${encodeURIComponent(String(roomId))}`),
  
  // 获取伤害排行榜
  getDamageRank: (roomId: number | string) => api.get(`/co-op/rank/damage?roomId=${encodeURIComponent(String(roomId))}`),
}

export default api
