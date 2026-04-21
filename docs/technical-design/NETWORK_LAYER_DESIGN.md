# 网络通信层技术文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、架构概览

```
┌─────────────────────────────────────────────────────────────┐
│                      游戏业务层                              │
├──────────────────────────┬──────────────────────────────────┤
│    HttpClient（HTTP）    │    WsClient（WebSocket）         │
│    - RESTful API 调用    │    - PVP 实时对战                │
│    - JWT 鉴权            │    - 心跳保活                    │
│    - 请求重试            │    - 断线重连                    │
├──────────────────────────┴──────────────────────────────────┤
│                   Platform 抽象层                            │
│         wx.request / XMLHttpRequest                         │
│         wx.connectSocket / WebSocket                        │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、HttpClient

### 2.1 核心功能

| 功能 | 说明 |
|------|------|
| JWT 鉴权 | 自动附加 `Authorization: Bearer <token>` |
| 请求重试 | 失败自动重试 2 次，指数退避 |
| 请求去重 | 相同请求返回同一个 Promise |
| Token 持久化 | 本地存储 Token，启动时恢复 |
| 超时控制 | 默认 10 秒超时 |

### 2.2 请求配置

```typescript
interface RequestConfig {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    url: string;
    data?: Record<string, any>;
    headers?: Record<string, string>;
    needAuth?: boolean;      // 默认 true
    timeout?: number;        // 默认 10000ms
    retryCount?: number;     // 默认 2
    retryDelay?: number;     // 默认 1000ms
}
```

### 2.3 响应格式

```typescript
interface ApiResponse<T = any> {
    code: number;
    msg: string;
    data: T;
    timestamp: number;
}
```

### 2.4 错误处理

| 错误码 | 处理方式 |
|--------|----------|
| 401 | Token 过期，触发 `NET_ERROR` 事件 |
| 4xx | 业务错误，抛出 `ApiError` |
| 5xx | 服务器错误，重试 |
| -1 | 网络错误，重试 |

### 2.5 使用示例

```typescript
// 初始化
HttpClient.instance.init('https://api.wuxia-game.com');

// GET 请求
const res = await HttpClient.instance.get(API.GET_PLAYER_INFO);

// POST 请求
const result = await HttpClient.instance.post(API.LOGIN, { code: 'xxx' });

// 设置 Token
HttpClient.instance.setToken('jwt_token_here');
```

---

## 三、WsClient

### 3.1 核心功能

| 功能 | 说明 |
|------|------|
| 心跳保活 | 每 15 秒发送 PING，5 秒超时断开 |
| 断线重连 | 指数退避，最多 5 次 |
| 消息队列 | 未连接时暂存消息 |
| 事件订阅 | 按 type 注册处理器 |
| 连接状态 | DISCONNECTED / CONNECTING / CONNECTED / RECONNECTING |

### 3.2 配置参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| heartbeatInterval | 15000ms | 心跳间隔 |
| heartbeatTimeout | 5000ms | 心跳超时 |
| reconnectInterval | 2000ms | 初始重连间隔 |
| maxReconnect | 5 | 最大重连次数 |
| reconnectBackoff | 2 | 指数退避倍数 |

### 3.3 消息格式

```typescript
interface WsMessage {
    type: string;           // 消息类型
    data: any;              // 消息数据
    timestamp: number;      // 时间戳
    seq?: number;           // 序列号（用于排序）
}
```

### 3.4 使用示例

```typescript
// 初始化
WsClient.instance.init('wss://ws.wuxia-game.com/pvp');

// 连接
WsClient.instance.connect(HttpClient.instance.getToken());

// 发送消息
WsClient.instance.send('match_request', { rank: 5, score: 1500 });

// 注册处理器
const unsubscribe = WsClient.instance.on('match_found', (msg) => {
    console.log('Match found:', msg.data);
});

// 断开连接
WsClient.instance.disconnect();
```

---

## 四、WebSocket 协议定义

### 4.1 消息类型枚举

```typescript
enum WsMsgType {
    // 心跳
    PING = 'ping',
    PONG = 'pong',
    
    // 匹配
    MATCH_REQUEST = 'match_request',
    MATCH_CANCEL = 'match_cancel',
    MATCH_FOUND = 'match_found',
    MATCH_TIMEOUT = 'match_timeout',
    
    // 房间
    ROOM_JOIN = 'room_join',
    ROOM_READY = 'room_ready',
    ROOM_INFO = 'room_info',
    ROOM_LEAVE = 'room_leave',
    
    // 对战
    BATTLE_TURN_START = 'battle_turn_start',
    BATTLE_ACTION = 'battle_action',
    BATTLE_TURN_RESULT = 'battle_turn_result',
    BATTLE_END = 'battle_end',
    BATTLE_DISCONNECT = 'battle_disconnect',
    BATTLE_RECONNECT = 'battle_reconnect',
    
    // 系统
    ERROR = 'error',
    KICK = 'kick',
}
```

### 4.2 关键消息结构

**匹配成功**
```typescript
interface MatchFound {
    roomId: string;
    opponentId: string;
    opponentName: string;
    opponentRank: number;
    opponentDeck: { heroIds, martialAssignment };
}
```

**回合操作**
```typescript
interface BattleActionMsg {
    roomId: string;
    turn: number;
    playerId: string;
    action: {
        type: 'use_martial' | 'skip' | 'auto';
        martialInstanceId?: string;
        targetHeroInstanceId?: string;
    };
    timestamp: number;
}
```

**回合结果**
```typescript
interface TurnResult {
    roomId: string;
    turn: number;
    playerActions: { playerId, action }[];
    damages: { actorId, targetId, damage, isCrit, martialId? }[];
    buffChanges: { heroId, buffType, stacks, duration, added }[];
    hpChanges: { heroId, delta, currentHp, maxHp }[];
    deaths: string[];
}
```

---

## 五、事件系统

### 5.1 网络事件

| 事件 | 触发时机 |
|------|----------|
| `NET_CONNECTED` | WebSocket 连接成功 |
| `NET_DISCONNECTED` | WebSocket 断开 |
| `NET_RECONNECTING` | WebSocket 重连中 |
| `NET_ERROR` | 网络错误（HTTP 401 等） |

---

## 六、错误码表

| 错误码 | 含义 | 处理建议 |
|--------|------|----------|
| 0 | 成功 | - |
| 401 | 未授权 | 重新登录 |
| 403 | 禁止访问 | 检查权限 |
| 404 | 资源不存在 | 检查请求路径 |
| 500 | 服务器错误 | 重试或反馈 |
| 1001 | 参数错误 | 检查请求参数 |
| 1002 | 资源不足 | 提示用户 |
| 1003 | 操作频繁 | 稍后重试 |
| 2001 | 匹配超时 | 提示并重试 |
| 2002 | 房间已满 | 提示用户 |
| 2003 | 对手断线 | 判定胜负 |

---

## 七、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/net/HttpClient.ts` | HTTP 客户端 |
| `assets/scripts/net/WsClient.ts` | WebSocket 客户端 |
| `assets/scripts/net/WsProtocol.ts` | 协议定义 |
| `assets/scripts/net/ApiList.ts` | API 路径定义 |
| `assets/scripts/platform/Platform.ts` | 平台抽象层 |

---

*本文档基于代码实现分析生成。*
