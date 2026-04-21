# 每日签到与日常系统设计文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、系统概述

### 1.1 设计目的

每日签到和日常任务是游戏留存的核心机制，通过每日奖励培养玩家登录习惯，通过任务引导玩家参与核心玩法。

### 1.2 玩家体验目标

- **签到**：低成本获取奖励，培养每日登录习惯
- **任务**：引导玩家体验游戏核心功能
- **副本**：提供定向资源产出渠道

### 1.3 核心循环

```
登录 → 签到 → 领取首登奖励 → 完成日常任务 → 刷每日副本 → 消耗体力 → 领取任务奖励
```

---

## 二、每日签到系统

### 2.1 签到规则

| 规则 | 说明 |
|------|------|
| 刷新时间 | 每日 0:00 重置 |
| 连续签到 | 连续天数累计，断签重置为 0 |
| 补签 | 不支持（MVP 版本） |
| 循环周期 | 7 天一循环，第 7 天为大额奖励 |

### 2.2 签到奖励配置

| 天数 | 金币 | 侠客令 | 武功令 | 气丹 | 备注 |
|------|------|--------|--------|------|------|
| Day 1 | 50 | - | - | - | 基础奖励 |
| Day 2 | 60 | - | - | - | |
| Day 3 | 70 | 1 | - | - | 首次侠客令 |
| Day 4 | 80 | - | - | - | |
| Day 5 | 90 | - | 1 | - | 首次武功令 |
| Day 6 | 100 | - | - | 1 | 首次气丹 |
| Day 7 | 500 | 5 | - | - | **大奖** |

**奖励总价值**（单周期）：
- 金币：950
- 侠客令：6
- 武功令：1
- 气丹：1

### 2.3 签到数据结构

```typescript
interface SignInInfo {
    streak: number;         // 连续签到天数
    todaySigned: boolean;   // 今日是否已签到
    streakReward: number;   // 连续签到奖励基数
}
```

### 2.4 签到 API

| API | 方法 | 请求 | 响应 |
|-----|------|------|------|
| `/api/v1/activity/signin` | POST | `{}` | `SignInInfo` |

---

## 三、每日任务系统

### 3.1 任务类型

| 任务ID | 任务名称 | 目标 | 奖励 |
|--------|----------|------|------|
| `clear_stage` | 通关关卡 | 3次 | 金币 50 |
| `pvp_battle` | PVP对战 | 1场 | 金币 50 |
| `gacha_pull` | 抽卡 | 5次 | 金币 50 |
| `hero_upgrade` | 侠客升级 | 1次 | 金币 50 |
| `signin` | 每日签到 | 1次 | 金币 50 |

### 3.2 任务数据结构

```typescript
interface DailyTask {
    id: string;           // 任务实例ID
    taskID: string;       // 任务类型ID
    progress: number;     // 当前进度
    target: number;       // 目标值
    claimed: boolean;     // 是否已领取
}
```

### 3.3 任务完成逻辑

```typescript
// 任务进度更新
updateTaskProgress(taskID: string, increment: number = 1): void

// 获取完成数量
getTaskCompleteCount(): number

// 获取可领取数量
getTaskClaimableCount(): number
```

### 3.4 任务 API

| API | 方法 | 说明 |
|-----|------|------|
| `/api/v1/activity/daily-tasks` | GET | 获取每日任务列表 |
| `/api/v1/activity/claim-reward` | POST | 领取任务奖励 |

---

## 四、每日副本系统

### 4.1 副本类型

| 类型 | 名称 | 体力消耗 | 每日上限 | 主要产出 |
|------|------|----------|----------|----------|
| `gold` | 聚宝副本 | 10 | 3次 | 金币 200 |
| `exp` | 修炼副本 | 10 | 3次 | 经验 150 |
| `material` | 秘境副本 | 15 | 2次 | 材料 x5 |

### 4.2 副本数据结构

```typescript
interface DailyDungeonInfo {
    type: DailyDungeonType;
    name: string;
    staminaCost: number;
    clearCount: number;       // 已通关次数
    maxClearCount: number;    // 最大次数
    rewards: { type: string; id: string; count: number }[];
}
```

### 4.3 副本进入条件

```typescript
canEnterDungeon(type: DailyDungeonType, currentStamina: number): boolean {
    return clearCount < maxClearCount && currentStamina >= staminaCost;
}
```

### 4.4 副本通关逻辑

```typescript
clearDailyDungeon(type: DailyDungeonType): void {
    if (clearCount < maxClearCount) {
        clearCount++;
        updateTaskProgress('clear_stage');  // 同步更新任务进度
    }
}
```

---

## 五、数据重置

### 5.1 重置时机

每日 0:00（服务器时间）自动重置以下数据：

- 签到状态（今日是否签到）
- 每日任务进度
- 每日副本通关次数

### 5.2 重置 API

```typescript
resetDaily(): void {
    this._dungeonClearCount = { gold: 0, exp: 0, material: 0 };
    this._signInInfo = null;
}
```

> ⚠️ 服务端应有定时任务处理跨日重置

---

## 六、经济平衡考量

### 6.1 每日产出估算

| 来源 | 金币 | 经验 | 其他 |
|------|------|------|------|
| 签到 | ~136/日 | - | 侠客令0.86/日 |
| 每日任务 | 250 | - | - |
| 聚宝副本 | 600 | - | - |
| 修炼副本 | - | 450 | - |
| 秘境副本 | - | - | 材料10 |
| **合计** | **~986** | **450** | 侠客令~1, 材料10 |

### 6.2 调整杠杆

| 变量 | 当前值 | 调整建议 |
|------|--------|----------|
| 签到周期 | 7天 | 可扩展为14/30天 |
| 任务数量 | 5个 | 可增减至3-8个 |
| 副本次数 | 3/3/2 | 可根据体力消耗调整 |
| 奖励数值 | 见上表 | 按通胀率动态调整 |

---

## 七、已知问题

| # | 问题描述 | 优先级 | 状态 |
|---|----------|--------|------|
| 1 | 补签功能未实现 | P3 | MVP 不做 |
| 2 | 任务进度未持久化到服务端 | P1 | 待实现 |
| 3 | 每日重置依赖服务端定时任务 | P1 | 待实现 |
| 4 | 副本关卡内容缺失，仅有数据结构 | P1 | 待实现 |

---

## 八、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/activity/DailyActivity.ts` | 每日活动核心逻辑 |
| `assets/scripts/ui/panels/ActivityPanel.ts` | 活动中心入口 |
| `assets/scripts/net/ApiList.ts` | API 定义 |

---

*本文档基于代码实现分析生成，如有遗漏请补充更新。*
