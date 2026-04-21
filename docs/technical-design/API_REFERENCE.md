# API 完整技术文档

> **版本**: v1.0  
> **更新日期**: 2026-04-08  
> **作者**: 游戏设计师 Agent  
> **状态**: 文档补全

---

## 📋 文档概述

本文档汇总武侠风云的全部 HTTP API 接口，包括：
- 接口路径与请求方法
- 请求参数类型
- 返回数据结构
- WebSocket 协议定义

### 技术规格
- **协议**: HTTP/1.1 + WebSocket
- **端口**: HTTP 18080 / WebSocket 18081
- **认证**: JWT Token（Header: `Authorization: Bearer <token>`）
- **编码**: UTF-8 JSON

---

## 📊 API 总览

| 模块 | 接口数量 | 前缀 |
|------|----------|------|
| 玩家 | 3 | `/api/v1/player` |
| 侠客 | 4 | `/api/v1/hero` |
| 武功 | 3 | `/api/v1/martial` |
| 穴位 | 2 | `/api/v1/acupoint` |
| 抽卡 | 2 | `/api/v1/gacha` |
| 战斗 | 2 | `/api/v1/battle` |
| 皮肤 | 2 | `/api/v1/skin` |
| 社交 | 3 | `/api/v1/social` `/api/v1/rank` |
| 活动 | 3 | `/api/v1/activity` |
| 商城 | 2 | `/api/v1/shop` |
| 副本 | 4 | `/api/v1/dungeon` |
| 试炼塔 | 3 | `/api/v1/tower` |
| Boss战 | 6 | `/api/v1/boss` |
| 帮派 | 11 | `/api/guild` |
| 帮派战 | 17 | `/api/guild-war` |
| 组队副本 | 11 | `/api/co-op` |
| **合计** | **78** | - |

---

## 👤 玩家模块

### POST /api/v1/player/login
**登录接口**

**请求体**：
```typescript
interface LoginRequest {
    code: string;                           // 微信 code 或游客标识
    loginType?: 'wx' | 'guest' | 'phone' | 'password';
    nickName?: string;                      // 首次登录昵称
    avatarUrl?: string;                     // 首次登录头像
}
```

**响应体**：
```typescript
interface LoginResponse {
    token: string;                          // JWT Token
    isNewPlayer: boolean;                   // 是否新玩家
    playerData: PlayerData;                 // 玩家完整数据
}
```

### GET /api/v1/player/info
**获取玩家数据**

**响应体**：
```typescript
interface PlayerData {
    playerId: string;
    nickName: string;
    avatar: string;
    level: number;
    exp: number;
    pvpScore: number;                       // PVP 积分
    pvpRank: number;                        // PVP 段位
    gold: number;                           // 金币
    diamond: number;                        // 钻石
    stamina: number;                        // 体力
    staminaRecoverAt: number;               // 体力恢复时间戳
}
```

### POST /api/v1/player/update
**更新玩家数据**

---

## 🦸 侠客模块

### GET /api/v1/hero/list
**获取侠客列表**

**响应体**：
```typescript
interface HeroListResponse {
    heroes: HeroInstance[];
}
```

### POST /api/v1/hero/upgrade
**侠客升级**

**请求体**：
```typescript
interface HeroUpgradeRequest {
    heroInstanceId: string;
}
```

### POST /api/v1/hero/star-up
**侠客升星**

**请求体**：
```typescript
interface HeroStarUpRequest {
    heroInstanceId: string;
}
```

### POST /api/v1/hero/skin-equip
**装备皮肤**

**请求体**：
```typescript
interface SkinEquipRequest {
    heroInstanceId: string;
    skinId: string;
}
```

---

## ⚔️ 武功模块

### GET /api/v1/martial/list
**获取武功列表**

### POST /api/v1/martial/equip
**装备武功**

**请求体**：
```typescript
interface MartialEquipRequest {
    heroInstanceId: string;
    martialInstanceIds: string[];
}
```

### POST /api/v1/martial/unequip
**卸下武功**

---

## 🔘 穴位模块

### POST /api/v1/acupoint/open
**开辟穴位**

**请求体**：
```typescript
interface AcupointOpenRequest {
    heroInstanceId: string;
    acupointId: string;
}
```

### GET /api/v1/acupoint/status
**获取穴位状态**

---

## 🎰 抽卡模块

### POST /api/v1/gacha/pull
**抽卡**

**请求体**：
```typescript
interface GachaRequest {
    pool: 'hero' | 'martial';               // 侠客池/武功池
    count: 1 | 10;                          // 单抽/十连
}
```

**响应体**：
```typescript
interface GachaResponse {
    results: Array<{
        type: 'hero' | 'martial';
        configId: string;
        quality: number;
        isNew: boolean;                     // 是否新获得
    }>;
    pityProgress: {                         // 保底进度
        soft: number;
        hard: number;
    };
}
```

### GET /api/v1/gacha/pity
**获取保底进度**

---

## ⚔️ 战斗模块

### POST /api/v1/battle/pve/submit
**PVE 战斗提交（重放校验）**

**请求体**：
```typescript
interface PvESubmitRequest {
    stageId: string;
    battleRecord: BattleRecord;             // 战斗记录
}
```

### POST /api/v1/battle/pve/settle
**PVE 战斗结算**

---

## 🎨 皮肤模块

### GET /api/v1/skin/list
**获取皮肤列表**

### POST /api/v1/skin/equip
**装备皮肤**

---

## 👥 社交模块

### GET /api/v1/social/friends
**获取好友列表**

### POST /api/v1/social/gift-stamina
**赠送体力**

### GET /api/v1/rank/list
**获取排行榜**

---

## 🎁 活动模块

### POST /api/v1/activity/signin
**每日签到**

### GET /api/v1/activity/daily-tasks
**获取每日任务**

### POST /api/v1/activity/claim-reward
**领取任务奖励**

---

## 🛒 商城模块

### GET /api/v1/shop/items
**获取商城商品列表**

**响应体**：
```typescript
interface ShopItemsResponse {
    items: Array<{
        id: string;
        name: string;
        category: string;                   // 分类
        price: number;
        currency: 'gold' | 'diamond';
        limit: number;                      // 限购次数（0=无限）
        bought: number;                     // 已购次数
    }>;
}
```

### POST /api/v1/shop/buy
**购买商品**

---

## 🏰 副本模块

### GET /api/v1/dungeon/list
**获取副本列表**

### GET /api/v1/dungeon/info
**获取副本详情**

### POST /api/v1/dungeon/enter
**进入副本**

### POST /api/v1/dungeon/submit
**提交副本结果**

---

## 🗼 试炼塔模块

### GET /api/v1/tower/status
**获取试炼塔状态**

### POST /api/v1/tower/challenge
**挑战试炼塔**

### GET /api/v1/tower/rank
**试炼塔排行榜**

---

## 👹 Boss 战模块

### GET /api/v1/boss/list
**获取 Boss 列表**

### GET /api/v1/boss/info
**获取 Boss 详情**

### POST /api/v1/boss/challenge
**开始挑战 Boss**

### POST /api/v1/boss/submit
**提交 Boss 战结果**

### GET /api/v1/boss/records
**获取击杀记录**

### GET /api/v1/boss/rank/damage
**Boss 伤害排行榜**

---

## 🏯 帮派模块

### POST /api/guild/create
**创建帮派**

### GET /api/guild/list
**帮派列表（分页搜索）**

**查询参数**：
- `page`: 页码
- `pageSize`: 每页数量
- `keyword`: 搜索关键词

### POST /api/guild/apply
**申请加入帮派**

### GET /api/guild/info
**获取帮派信息**

### GET /api/guild/members
**获取成员列表**

### POST /api/guild/leave
**退出帮派**

### GET /api/guild/applies
**获取待审批申请**

### POST /api/guild/approve
**审批申请**

### POST /api/guild/kick
**踢出成员**

### POST /api/guild/promote
**升降职位**

### POST /api/guild/set-announcement
**设置公告**

---

## ⚔️ 帮派战模块

### GET /api/guild-war/season
**当前赛季信息**

### POST /api/guild-war/sign-up
**报名参赛**

### GET /api/guild-war/match
**获取匹配结果**

### POST /api/guild-war/defense/set
**设置防守布阵**

### GET /api/guild-war/defense/view
**查看己方布阵**

### GET /api/guild-war/enemy/view
**查看敌方布阵**

### POST /api/guild-war/attack
**发起阵地进攻**

### GET/POST /api/guild-war/battles
**战斗记录 / 提交结果**

### GET /api/guild-war/scoreboard
**积分榜**

### GET /api/guild-war/result
**结算结果**

### POST /api/guild-war/mode
**切换模式（1v1 / 3v3）**

### POST /api/guild-war/defense/set-v3
**3v3 设置防守阵容**

### GET /api/guild-war/defense/view-v3
**3v3 查看防守阵容**

### POST /api/guild-war/attack-v3
**3v3 发起进攻**

### POST /api/guild-war/turn/action
**3v3 提交回合操作**

### GET /api/guild-war/turn/result
**3v3 拉取回合结算**

### GET /api/guild-war/turn/sync
**3v3 全量同步（断线重连）**

---

## 🤝 组队副本模块

### POST /api/co-op/create
**创建房间**

### GET /api/co-op/list
**房间列表**

### GET /api/co-op/room
**房间详情**

### POST /api/co-op/join
**加入房间**

### POST /api/co-op/leave
**离开房间**

### POST /api/co-op/ready
**准备 / 取消准备**

### POST /api/co-op/battle/enter
**进入战斗**

### POST /api/co-op/battle/action
**提交回合操作**

### GET /api/co-op/boss/state
**Boss 当前状态**

### POST /api/co-op/battle/end
**结束战斗**

### GET /api/co-op/battle/result
**结算结果**

---

## 📡 WebSocket 协议

### 连接地址
```
ws://localhost:18081
wss://ws.yourdomain.com
```

### 认证
连接时携带 Token：
```typescript
WsClient.instance.connect(token);
```

### 消息格式

```typescript
interface WsMessage {
    type: WsMsgType;
    data: any;
    timestamp: number;
}
```

### 消息类型

| 类型 | 方向 | 说明 |
|------|------|------|
| `MATCH_REQUEST` | C→S | PVP 请求匹配 |
| `MATCH_CANCEL` | C→S | 取消匹配 |
| `MATCH_FOUND` | S→C | 匹配成功 |
| `ROOM_READY` | C→S | 准备就绪 |
| `BATTLE_TURN_START` | S→C | 回合开始 |
| `BATTLE_ACTION` | C→S | 提交操作 |
| `BATTLE_TURN_RESULT` | S→C | 回合结果 |
| `BATTLE_END` | S→C | 对战结束 |
| `BATTLE_DISCONNECT` | S→C | 对手断线 |
| `ROOM_INFO` | S→C | 重连数据 |
| `ERROR` | S→C | 错误消息 |

### PVP 匹配请求

```typescript
interface MatchRequest {
    playerId: string;
    rank: number;                          // 当前段位
    score: number;                         // 当前积分
    deck: {
        heroIds: string[];
        martialAssignment: Record<string, string[]>;
    };
}
```

### 匹配成功

```typescript
interface MatchFound {
    roomId: string;
    opponentId: string;
    opponentName: string;
    opponentRank: number;
    turnTimeMs: number;                    // 回合时间
}
```

### 回合开始

```typescript
interface TurnStart {
    turn: number;
    turnTime: number;                      // 剩余时间（毫秒）
    serverTime: number;
}
```

### 提交操作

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

---

## 🔒 错误码

| 错误码 | 说明 |
|--------|------|
| 0 | 成功 |
| 1001 | Token 无效/过期 |
| 1002 | 权限不足 |
| 2001 | 参数错误 |
| 2002 | 资源不存在 |
| 3001 | 金币不足 |
| 3002 | 钻石不足 |
| 3003 | 体力不足 |
| 4001 | 已在帮派中 |
| 4002 | 未加入帮派 |
| 5001 | 匹配超时 |
| 5002 | 房间已满 |

---

## 🔗 引用关系

本文档是技术参考文档，被所有产品设计文档引用。

---

*文档结束*
