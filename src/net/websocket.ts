/**
 * WebSocket 管理器
 * 负责与后端 Go WebSocket 通信
 * 注意：后端使用原生 WebSocket（非 socket.io），这里改为原生实现
 * 事件类型与后端 protocol.go 保持一致
 */
import { useGameStore } from '../store/gameStore'

// WebSocket 消息类型（与后端 protocol.go 一致）
export type WsEventType =
  // 心跳
  | 'ping'
  | 'pong'
  // 匹配
  | 'match_request'
  | 'match_cancel'
  | 'match_found'
  | 'match_timeout'
  // 房间
  | 'room_join'
  | 'room_ready'
  | 'room_info'
  | 'room_leave'
  // 对战
  | 'battle_turn_start'
  | 'battle_action'
  | 'battle_turn_result'
  | 'battle_end'
  | 'battle_disconnect'
  | 'battle_reconnect'
  // 系统
  | 'error'
  | 'kick'
  | 'ack'
  // 聊天
  | 'chat_send'
  | 'chat_message'
  // 兼容旧事件名（映射到新事件）
  | 'pvp:matched'
  | 'pvp:action'
  | 'net:error'

// 连接状态枚举
export enum ConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  RECONNECTING = 'reconnecting',
}

// WebSocket 消息格式（与 Go 后端 WsProtocol 对应）
export interface WsMessage {
  type: string
  data: any
  seq?: number // 消息序列号，用于消息确认
}

type WsCallback = (data: any) => void

// 待确认消息结构
interface PendingMessage {
  seq: number
  message: WsMessage
  timestamp: number
  retryCount: number
  resolve?: (data: any) => void
  reject?: (error: Error) => void
}

class WebSocketManager {
  private ws: WebSocket | null = null
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private listeners: Map<string, Set<WsCallback>> = new Map()
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private url: string = ''

  // ========== 消息确认 + 重发 ==========
  private _sequenceId = 0 // 原子序列号
  private _pendingMessages = new Map<number, PendingMessage>() // seq → 消息
  private _ackTimeout = 5000 // ACK 超时时间（毫秒）
  private _maxRetryCount = 3 // 最大重试次数
  private _retryTimer: ReturnType<typeof setInterval> | null = null

  // ========== 消息队列 ==========
  private _messageQueue: WsMessage[] = [] // 离线消息队列
  private _maxQueueSize = 50 // 队列最大长度

  // ========== 连接状态管理 ==========
  private _connectionState: ConnectionState = ConnectionState.DISCONNECTED

  /** 连接 WebSocket */
  connect(token: string) {
    console.log('[WS] connect() called, current state:', {
      ws: this.ws ? 'exists' : 'null',
      readyState: this.ws?.readyState,
      connectionState: this._connectionState
    })

    // 如果已经连接，直接返回（不要关闭旧连接！）
    if (this.ws?.readyState === WebSocket.OPEN) {
      console.log('[WS] ✅ Already connected, skipping...')
      return
    }

    // 如果正在连接，直接返回
    if (this._connectionState === ConnectionState.CONNECTING) {
      console.log('[WS] ⏳ Already connecting, skipping...')
      return
    }

    // 如果有旧连接（但不是 OPEN 状态），先关闭
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED && this.ws.readyState !== WebSocket.OPEN) {
      console.log('[WS] 🔄 Closing old WebSocket connection (not OPEN), state:', this.ws.readyState)
      this.ws.onclose = null
      this.ws.onerror = null
      this.ws.onmessage = null
      this.ws.onopen = null
      this.ws.close()
      this.ws = null
    }

    this.setConnectionState(ConnectionState.CONNECTING)
    
    // 优先使用环境变量，否则使用当前页面的 host（通过 Vite 代理）
    const wsBaseUrl = import.meta.env.VITE_WS_URL || ''
    if (wsBaseUrl) {
      this.url = wsBaseUrl
    } else {
      // 通过 Vite 代理连接，使用当前页面的协议和 host
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      this.url = `${protocol}//${window.location.host}`
    }

    // 后端 WebSocket 路径是 /ws，使用 query 参数传 token
    const wsUrl = `${this.url}/ws?token=${encodeURIComponent(token)}`

    console.log('[WS] Creating new WebSocket connection to:', wsUrl)

    try {
      this.ws = new WebSocket(wsUrl)
      this.setupEventHandlers()
    } catch (error) {
      console.error('[WS] WebSocket connection error:', error)
      this.tryReconnect(token)
    }
  }

  /** 设置连接状态 */
  private setConnectionState(state: ConnectionState) {
    this._connectionState = state

    // 触发全局事件
    switch (state) {
      case ConnectionState.CONNECTED:
        this.dispatch('net:connected', {})
        break
      case ConnectionState.DISCONNECTED:
        this.dispatch('net:disconnected', {})
        break
      case ConnectionState.RECONNECTING:
        this.dispatch('net:reconnecting', {})
        break
    }

    // 同步到 store
    useGameStore.getState().setConnectionState(state)
  }

  /** 获取连接状态 */
  get connectionState(): ConnectionState {
    return this._connectionState
  }

  /** 设置 WebSocket 事件处理 */
  private setupEventHandlers() {
    if (!this.ws) return

    this.ws.onopen = () => {
      console.log('WebSocket connected')
      this.reconnectAttempts = 0
      this.setConnectionState(ConnectionState.CONNECTED)
      this.startHeartbeat()
      this.startRetryChecker()
      this.flushMessageQueue() // 重连后发送队列中的消息
    }

    this.ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data)

        // 处理心跳响应
        if (msg.type === 'pong') return

        // 处理 ACK 消息
        if (msg.type === 'ack') {
          this.handleAck(msg.data)
          return
        }

        // 分发事件到监听器
        this.dispatch(msg.type, msg.data)
      } catch (e) {
        console.warn('WebSocket message parse error:', e)
      }
    }

    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error)
      this.dispatch('net:error', { error })
    }

    this.ws.onclose = (event) => {
      console.log('[WS] ⚠️ WebSocket closed:', {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
        time: new Date().toISOString()
      })
      this.stopHeartbeat()
      this.stopRetryChecker()

      // 非正常关闭则尝试重连
      if (event.code !== 1000) {
        console.log('[WS] Connection closed abnormally, attempting to reconnect...')
        this.setConnectionState(ConnectionState.RECONNECTING)
        const token = useGameStore.getState().token
        if (token) {
          this.tryReconnect(token)
        }
      } else {
        console.log('[WS] Connection closed normally')
        this.setConnectionState(ConnectionState.DISCONNECTED)
      }
    }

    this.ws.onerror = (error) => {
      console.error('[WS] ❌ WebSocket error:', {
        error: error,
        readyState: this.ws?.readyState,
        time: new Date().toISOString()
      })
    }
  }

  /** 处理 ACK 消息 */
  private handleAck(ackData: { original_seq: number; success: boolean; message?: string }) {
    console.log('[WS] Received ACK:', ackData)
    const seq = ackData.original_seq
    const pending = this._pendingMessages.get(seq)

    if (!pending) {
      console.warn(`[WS] Received ACK for unknown seq: ${seq}`)
      return
    }

    if (ackData.success) {
      // 成功，从待确认队列中移除
      console.log(`[WS] Message seq:${seq} confirmed, removing from pending queue`)
      this._pendingMessages.delete(seq)
      if (pending.resolve) {
        pending.resolve(ackData)
      }
    } else if (ackData.message === 'duplicate') {
      // 重复消息，服务器已处理，不需要重发
      console.log(`[WS] Message seq:${seq} is duplicate, ignored`)
      this._pendingMessages.delete(seq)
      if (pending.resolve) {
        pending.resolve(ackData)
      }
    } else {
      console.warn(`[WS] Message seq:${seq} failed:`, ackData.message)
    }
  }

  /** 启动重试检查器 */
  private startRetryChecker() {
    this.stopRetryChecker()
    this._retryTimer = setInterval(() => {
      this.checkPendingMessages()
    }, 1000)
  }

  /** 停止重试检查器 */
  private stopRetryChecker() {
    if (this._retryTimer) {
      clearInterval(this._retryTimer)
      this._retryTimer = null
    }
  }

  /** 检查待确认消息，超时重发 */
  private checkPendingMessages() {
    const now = Date.now()
    const pendingCount = this._pendingMessages.size
    
    if (pendingCount > 0) {
      console.log(`[WS] Checking ${pendingCount} pending messages...`)
    }

    this._pendingMessages.forEach((pending, seq) => {
      const elapsed = now - pending.timestamp

      if (elapsed > this._ackTimeout) {
        console.log(`[WS] Message seq:${seq} timeout, elapsed: ${elapsed}ms, timeout: ${this._ackTimeout}ms`)
        
        if (pending.retryCount >= this._maxRetryCount) {
          // 超过最大重试次数，放弃
          console.error(`[WS] Message seq:${seq} failed after ${this._maxRetryCount} retries`)
          this._pendingMessages.delete(seq)
          if (pending.reject) {
            pending.reject(new Error('Message timeout'))
          }
        } else {
          // 重发消息
          pending.retryCount++
          pending.timestamp = now
          console.log(`[WS] Resending message seq:${seq}, attempt: ${pending.retryCount}`)
          console.log(`[WS] Message content:`, pending.message)
          this.sendRaw(pending.message)
        }
      }
    })
  }

  /** 生成序列号 */
  private generateSeqId(): number {
    return ++this._sequenceId
  }

  /** 尝试重连 */
  private tryReconnect(token: string) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setConnectionState(ConnectionState.DISCONNECTED)
      useGameStore.getState().setError('网络连接失败，请刷新页面重试')
      return
    }

    this.reconnectAttempts++
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000)

    console.log(`WebSocket reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`)

    setTimeout(() => {
      this.connect(token)
    }, delay)
  }

  // ========== 消息队列方法 ==========

  /** 将消息添加到队列（离线时使用） */
  private enqueueMessage(message: WsMessage) {
    if (this._messageQueue.length >= this._maxQueueSize) {
      // 队列满，移除最旧的消息
      this._messageQueue.shift()
    }
    this._messageQueue.push(message)
    console.log(`[WS] Message queued, queue size: ${this._messageQueue.length}`)
  }

  /** 发送队列中的所有消息 */
  private async flushMessageQueue() {
    if (this._messageQueue.length === 0) return

    console.log(`[WS] Flushing message queue, size: ${this._messageQueue.length}`)

    const queue = [...this._messageQueue]
    this._messageQueue = []

    for (const msg of queue) {
      await this.sendRawAsync(msg)
    }

    console.log('[WS] Message queue flushed')
  }

  /** 获取队列大小 */
  get queueSize(): number {
    return this._messageQueue.length
  }

  /** 启动心跳 */
  private startHeartbeat() {
    this.stopHeartbeat()
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: 'ping', data: null })
    }, 30000)
  }

  /** 停止心跳 */
  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  /** 分发事件到监听器 */
  private dispatch(event: string, data: any) {
    this.listeners.get(event)?.forEach(callback => {
      try {
        callback(data)
      } catch (e) {
        console.error(`Error in listener for ${event}:`, e)
      }
    })
  }

  /** 订阅事件 */
  on(event: WsEventType, callback: WsCallback): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event)!.add(callback)

    // 返回取消订阅函数
    return () => this.off(event, callback)
  }

  /** 取消订阅 */
  off(event: WsEventType, callback: WsCallback) {
    this.listeners.get(event)?.delete(callback)
  }

  /** 订阅事件（只触发一次） */
  once(event: WsEventType, callback: WsCallback): () => void {
    const wrapper: WsCallback = (data: any) => {
      this.off(event, wrapper)
      callback(data)
    }
    return this.on(event, wrapper)
  }

  /** 发送消息（带确认机制） */
  send(message: WsMessage): Promise<any> {
    // 如果未连接，加入消息队列
    if (this.ws?.readyState !== WebSocket.OPEN) {
      console.warn('[WS] Not connected, queuing message:', message.type, 'state:', this.ws?.readyState)
      this.enqueueMessage(message)
      return Promise.resolve() // 不阻塞
    }

    // 生成序列号
    const seq = this.generateSeqId()
    const msgWithSeq = { ...message, seq }

    console.log('[WS] Preparing to send message:', msgWithSeq)
    console.log('[WS] WebSocket state:', this.ws?.readyState, '(OPEN=', WebSocket.OPEN, ')')

    // 返回 Promise，等待 ACK
    return new Promise((resolve, reject) => {
      const pending: PendingMessage = {
        seq,
        message: msgWithSeq,
        timestamp: Date.now(),
        retryCount: 0,
        resolve,
        reject,
      }

      this._pendingMessages.set(seq, pending)
      console.log('[WS] Message seq:' + seq + ' added to pending queue, calling sendRaw...')
      this.sendRaw(msgWithSeq)
      console.log('[WS] sendRaw completed for seq:' + seq)
    })
  }

  /** 直接发送消息（不带确认，用于心跳等） */
  private sendRaw(message: WsMessage) {
    console.log('[WS] sendRaw called, checking WebSocket state...')
    console.log('[WS] this.ws:', this.ws)
    console.log('[WS] readyState:', this.ws?.readyState, 'OPEN:', WebSocket.OPEN)
    
    if (this.ws?.readyState === WebSocket.OPEN) {
      const jsonStr = JSON.stringify(message)
      console.log('[WS] Sending JSON:', jsonStr)
      console.log('[WS] JSON length:', jsonStr.length, 'bytes')
      
      try {
        this.ws.send(jsonStr)
        console.log('[WS] ✅ Message sent successfully')
      } catch (err) {
        const error = err as Error
        console.error('[WS] ❌ Failed to send message:', error, message)
        console.error('[WS] Error type:', error?.constructor?.name)
        console.error('[WS] Error message:', error?.message)
        // 如果发送失败，可能是连接已断开，触发重连
        this.setConnectionState(ConnectionState.RECONNECTING)
        const token = useGameStore.getState().token
        if (token) {
          this.tryReconnect(token)
        }
      }
    } else {
      console.warn('[WS] Not connected, message dropped:', message)
      console.warn('[WS] Current state:', this.ws?.readyState)
    }
  }

  /** 异步发送消息（不带确认） */
  private sendRawAsync(message: WsMessage): Promise<void> {
    return new Promise((resolve) => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify(message))
          resolve()
        } catch (error) {
          console.error('[WS] Failed to send message (async):', error, message)
          resolve() // 仍然 resolve，避免阻塞
        }
      } else {
        console.warn('[WS] Not connected, message dropped:', message)
        resolve()
      }
    })
  }

  /** 发送消息（不带确认，用于非关键消息） */
  sendNoAck(message: WsMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(message))
      } catch (error) {
        console.error('[WS] Failed to send message (noAck):', error, message)
      }
    } else {
      console.warn('[WS] Not connected, message dropped:', message)
    }
  }

  /** 断开连接 */
  disconnect() {
    this.stopHeartbeat()
    this.stopRetryChecker()
    this._pendingMessages.clear()
    this._messageQueue = []
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect')
      this.ws = null
    }
    this.listeners.clear()
    this.setConnectionState(ConnectionState.DISCONNECTED)
  }

  /** 发送战斗操作 - 与后端 battle_action 一致 */
  async sendBattleAction(roomId: string, turn: number, action: {
    action_type: 'use_martial' | 'meditate' | 'skip' | 'auto'
    martial_id?: string
    target_id?: string
  }): Promise<void> {
    // 检查连接状态
    if (this.ws?.readyState !== WebSocket.OPEN) {
      const error = new Error('WebSocket 未连接，无法发送战斗操作')
      console.error('[WS] sendBattleAction failed: WebSocket not connected')
      throw error
    }

    // 检查 roomId 是否有效
    if (!roomId) {
      const error = new Error('roomId 为空，无法发送战斗操作')
      console.error('[WS] sendBattleAction failed: roomId is null or empty')
      throw error
    }

    console.log('[WS] Sending battle_action:', {
      room_id: roomId,
      turn,
      action_type: action.action_type,
      martial_id: action.martial_id,
      target_id: action.target_id
    })

    try {
      // send 方法已经返回 Promise，会等待 ACK
      await this.send({
        type: 'battle_action',
        data: {
          room_id: roomId,
          turn: turn,
          action_type: action.action_type,
          martial_id: action.martial_id,
          target_id: action.target_id
        }
      })
      console.log('[WS] battle_action ACK received, message confirmed')
    } catch (error) {
      console.error('[WS] sendBattleAction failed:', error)
      throw error
    }
  }

  /** 发送 PVP 匹配请求 - 与后端 match_request 一致 */
  sendPvpMatch(rank: number = 1, score: number = 0, heroIds: string[] = [], martialMap: Record<string, string[]> = {}) {
    this.send({
      type: 'match_request',
      data: { rank, score, hero_ids: heroIds, martial_assignment: martialMap }
    })
  }

  /** 取消 PVP 匹配 - 与后端 match_cancel 一致 */
  sendPvpCancel() {
    this.send({ type: 'match_cancel', data: {} })
  }

  /** 发送 PVP 操作（兼容旧接口） */
  sendPvpAction(action: any) {
    if (action.action === 'match') {
      this.sendPvpMatch()
    } else if (action.action === 'cancel') {
      this.sendPvpCancel()
    }
  }

  /** 发送聊天消息 */
  sendChatMessage(channel: 'world' | 'guild', content: string) {
    return this.send({
      type: 'chat_send',
      data: { channel, content }
    })
  }

  /** 获取连接状态 */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN
  }
}

// 单例导出
export const wsManager = new WebSocketManager()
