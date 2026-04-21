# 武侠风云 — 战斗系统扩展技术设计方案

> 版本：v1.0  
> 日期：2026-04-03  
> 状态：设计阶段  
> 依赖：基于现有 BattleEngine / BattleController / PvPController 架构扩展

---

## 目录

- [1. 现有架构分析](#1-现有架构分析)
- [2. 模块一：单人副本系统](#2-模块一单人副本系统)
- [3. 模块二：Boss 战系统](#3-模块二boss-战系统)
- [4. 模块三：帮派战（1v1 阵地）](#4-模块三帮派战1v1-阵地)
- [5. 模块四：组队副本系统](#5-模块四组队副本系统)
- [6. 模块五：帮派战（3v3 阵地）](#6-模块五帮派战3v3-阵地)
- [7. 开发路线图与优先级](#7-开发路线图与优先级)

---

## 1. 现有架构分析

### 1.1 战斗引擎核心能力

| 能力 | 描述 | 代码位置 |
|------|------|---------|
| 多侠客 vs 多侠客 | `playerTeam[]` / `enemyTeam[]` | `BattleEngine.ts` |
| 速度排序行动 | 高速度先出手 | `BattleEngine.executeRound()` |
| 武功系统 | 装备多个武功，有冷却时间 | `MartialEffect.ts` |
| Buff 系统 | 独立 BuffSystem，每回合结算 | `BuffSystem.ts` |
| DoT/吸血/暴击 | burn/poison 持续伤害、lifesteal | `MartialEffect.execute()` |
| AI 策略 | MAX_DAMAGE / BALANCED 自动操作 | `AutoRelease.ts` |
| 确定性随机 | SeededRandom + 种子 | `Utils.ts` |
| PVP 实时对战 | WebSocket 10秒回合制 | `PvPController.ts` |
| 服务端权威 | PVP 伤害服务端计算 | `pvp/settle.go` |

### 1.2 现有数据规模

- 侠客配置：5 个（hero_001~hero_005），品质 2-5
- 武功配置：10 个（martial_001~martial_010），品质 1-5
- 主线关卡：5 个普通 + 2 个精英 = 7 关
- 敌方阵容：复用侠客配置，通过 `heroConfigId + level + star` 描述
- 数据库表：12 张（无帮派相关表）
- 等级解锁：Lv.1-30，其中 `guild`(Lv.28)、`guild_war`(Lv.29) 已规划未实现

### 1.3 现有不足

| 缺失 | 影响 |
|------|------|
| 无 Boss 特殊机制 | 无法做 Boss 战 |
| 无副本配置表 | 无法做日常/限时副本 |
| 无帮派数据层 | 无法做帮派战 |
| 好友系统空壳 | 无法做组队副本 |
| 关卡数量少 | 内容量不足 |

---

## 2. 模块一：单人副本系统

### 2.1 概述

**开发难度：★★☆☆☆（最低）**  
**核心策略：复用现有 BattleEngine + BattleController，只新增配置表和轻量 UI**

单人副本不改动战斗引擎，只是在现有 PVE 框架上新增多种副本类型、次数限制和奖励系统。

### 2.2 副本类型总览

```
┌──────────────────────────────────────────────────────────┐
│                    单人副本体系                           │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │  每日副本     │  │  限时副本     │  │  挑战副本     │   │
│  │  (Lv.9 解锁) │  │ (Lv.15 解锁) │  │(Lv.26 解锁)  │   │
│  ├──────────────┤  ├──────────────┤  ├──────────────┤   │
│  │• 经验副本     │  │• 碎片副本     │  │• 试炼塔       │   │
│  │• 金币副本     │  │• 武功秘境     │  │• 无尽挑战     │   │
│  │• 体力副本     │  │• 特殊活动     │  │• 排行榜       │   │
│  └──────────────┘  └──────────────┘  └──────────────┘   │
│                                                          │
│  复用 BattleEngine + BattleController                    │
│  只需新增：副本配置表 + 次数管理 + 奖励结算               │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 2.3 副本配置表设计

**新增文件**：`assets/resources/configs/dungeons.json`

```typescript
/** 副本类型 */
enum DungeonType {
    EXP = 'exp',           // 经验副本
    GOLD = 'gold',         // 金币副本
    STAMINA = 'stamina',   // 体力副本
    HERO_FRAGMENT = 'hero_fragment',     // 碎片副本
    MARTIAL_MATERIAL = 'martial_material', // 武功秘境
    CHALLENGE = 'challenge', // 挑战副本
}

/** 副本刷新周期 */
enum DungeonRefresh {
    DAILY = 'daily',       // 每日刷新
    WEEKLY = 'weekly',     // 每周刷新
    NEVER = 'never',       // 永久（试炼塔）
}

/** 副本难度等级 */
interface DungeonDifficulty {
    id: string;              // "dungeon_exp_1_easy"
    name: string;            // "初入江湖"
    staminaCost: number;     // 体力消耗
    recommendedLevel: number; // 推荐等级
    recommendedPower: number; // 推荐战力
    enemyTeam: EnemyDef[];   // 敌方阵容（复用 StageConfig 格式）
    clearRewards: Reward[];  // 通关奖励
    firstClearRewards: Reward[]; // 首通额外奖励
}

/** 副本配置 */
interface DungeonConfig {
    id: string;                   // "dungeon_exp"
    name: string;                 // "经验副本"
    type: DungeonType;
    description: string;
    unlockLevel: number;          // 解锁等级
    refresh: DungeonRefresh;
    maxAttempts: number;          // 每周期最大次数
    staminaCost: number;          // 基础体力消耗
    difficulties: DungeonDifficulty[];
}
```

### 2.4 各副本类型详细设计

#### 2.4.1 经验副本（每日）

| 属性 | 值 |
|------|---|
| 解锁等级 | Lv.9（与现有 `daily_dungeon` 对齐） |
| 刷新周期 | 每日 05:00 |
| 次数限制 | 3 次/天 |
| 体力消耗 | 10/次 |
| 敌方特征 | 低攻低防，血量少，高经验奖励 |

**配置示例**：
```json
{
    "id": "dungeon_exp",
    "name": "修练场",
    "type": "exp",
    "description": "击败练功木人，获取大量经验",
    "unlockLevel": 9,
    "refresh": "daily",
    "maxAttempts": 3,
    "staminaCost": 10,
    "difficulties": [
        {
            "id": "dungeon_exp_easy",
            "name": "初级修练",
            "staminaCost": 10,
            "recommendedLevel": 9,
            "recommendedPower": 2000,
            "enemyTeam": [
                { "heroConfigId": "hero_005", "level": 5, "star": 1 },
                { "heroConfigId": "hero_005", "level": 5, "star": 1 }
            ],
            "clearRewards": [
                { "type": "item", "id": "exp", "count": 500 }
            ],
            "firstClearRewards": []
        },
        {
            "id": "dungeon_exp_hard",
            "name": "高级修练",
            "staminaCost": 15,
            "recommendedLevel": 15,
            "recommendedPower": 5000,
            "enemyTeam": [
                { "heroConfigId": "hero_003", "level": 10, "star": 2 },
                { "heroConfigId": "hero_005", "level": 10, "star": 2 },
                { "heroConfigId": "hero_005", "level": 10, "star": 2 }
            ],
            "clearRewards": [
                { "type": "item", "id": "exp", "count": 1500 }
            ],
            "firstClearRewards": []
        }
    ]
}
```

#### 2.4.2 金币副本（每日）

| 属性 | 值 |
|------|---|
| 解锁等级 | Lv.9 |
| 刷新周期 | 每日 |
| 次数限制 | 3 次/天 |
| 体力消耗 | 10/次 |
| 敌方特征 | 低攻高防，金币掉落丰厚 |

#### 2.4.3 碎片副本（限时/周常）

| 属性 | 值 |
|------|---|
| 解锁等级 | Lv.15（`limited_dungeon`） |
| 刷新周期 | 每周 |
| 次数限制 | 每种碎片 2 次/周 |
| 机制 | 按星期轮换：周一/三/五=侠客碎片，周二/四/六=武功碎片 |

**碎片轮换表**：
```
周一、三、五：侠客碎片副本
  → 随机从品质≥3的侠客中选3个作为掉落池
  → 通关后随机获得其中1个的碎片 ×5

周二、四、六：武功材料副本
  → 随机从品质≥3的武功中选择材料掉落

周日：全部开放（各1次额外机会）
```

#### 2.4.4 试炼塔（挑战副本）

| 属性 | 值 |
|------|---|
| 解锁等级 | Lv.26（`challenge_dungeon`） |
| 刷新周期 | 永久（不重置） |
| 次数限制 | 无限（每层失败后可重试） |
| 机制 | 无尽递增难度，记录最高层数 |

**试炼塔特殊规则**：
```
层数 1-10：   敌方 Lv.1-10，1-2 个敌人
层数 11-30：  敌方 Lv.10-20，2-3 个敌人，开始有武功
层数 31-50：  敌方 Lv.20-30，3 个敌人，有技能组合
层数 51-100： 敌方 Lv.30-50，3-4 个敌人，有特殊 Buff
层数 100+：   每层敌方属性 ×1.05 递增

每 10 层：里程碑奖励（气丹、钻石、限定皮肤）
排行榜：全服试炼塔层数排名（复用 RankService）
```

### 2.5 数据库扩展

**新增表**：`dungeon_attempt_records`

```go
// DungeonAttemptRecord 副本挑战记录
type DungeonAttemptRecord struct {
    ID         string    `gorm:"column:id;primaryKey;size:128" json:"id"`
    // playerid:dungeonid:difficultyid
    OpenID         string    `gorm:"column:openid;size:64;index" json:"openid"`
    DungeonID      string    `gorm:"column:dungeon_id;size:64;index" json:"dungeon_id"`
    DifficultyID   string    `gorm:"column:difficulty_id;size:64" json:"difficulty_id"`
    AttemptsUsed   int       `gorm:"column:attempts_used;default:0" json:"attempts_used"`     // 已用次数
    BestResult     string    `gorm:"column:best_result;size:16;default:''" json:"best_result"` // win/lose/空
    ResetDate      string    `gorm:"column:reset_date;size:16;index" json:"reset_date"`       // 重置日期
    CreateTime     time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
    UpdateTime     time.Time `gorm:"column:update_time;autoUpdateTime" json:"update_time"`
}
func (DungeonAttemptRecord) TableName() string { return "dungeon_attempt_records" }
```

**新增表**：`tower_records`（试炼塔）

```go
// TowerRecord 试炼塔记录
type TowerRecord struct {
    ID           string    `gorm:"column:id;primaryKey;size:64" json:"id"` // openid
    OpenID       string    `gorm:"column:openid;size:64;primaryKey" json:"openid"`
    HighestFloor int       `gorm:"column:highest_floor;default:0" json:"highest_floor"`
    CurrentFloor int       `gorm:"column:current_floor;default:1" json:"current_floor"`
    TotalStars   int       `gorm:"column:total_stars;default:0" json:"total_stars"` // 每层0-3星
    UpdateTime   time.Time `gorm:"column:update_time;autoUpdateTime" json:"update_time"`
}
func (TowerRecord) TableName() string { return "tower_records" }
```

### 2.6 客户端代码改动

**新增文件**：

```
assets/scripts/
├── data/
│   └── DungeonData.ts          // 副本数据结构定义
├── ui/panels/
│   └── DungeonPanel.ts         // 副本选择界面
├── manager/
│   └── DungeonManager.ts       // 副本次数管理、奖励领取
└── battle/
    └── DungeonController.ts    // 副本战斗控制器（继承 BattleController 逻辑）
```

**修改文件**：

| 文件 | 改动 |
|------|------|
| `data/ConfigTables.ts` | 加载 `dungeons.json` 配置表 |
| `net/ApiList.ts` | 新增副本相关 API |
| `ui/UIManager.ts` | 注册 DungeonPanel |

**不需要改动**：
- `battle/BattleEngine.ts` ✅ 完全复用
- `battle/BattleController.ts` ✅ 可复用 `initPveBattle()` 或轻微扩展
- `battle/MartialEffect.ts` ✅ 完全复用

### 2.7 后端 API 设计

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/dungeon/list` | 获取可用副本列表（含次数、状态） |
| GET | `/api/dungeon/:dungeonId/info` | 获取副本详情（难度、奖励） |
| POST | `/api/dungeon/enter` | 进入副本（扣体力、扣次数） |
| POST | `/api/dungeon/submit` | 提交副本战斗结果（发奖励） |
| GET | `/api/tower/status` | 获取试炼塔状态 |
| POST | `/api/tower/challenge` | 挑战试炼塔某一层 |
| GET | `/api/tower/rank` | 试炼塔排行榜 |

### 2.8 每日任务联动

在现有 `initDailyTasks()` 基础上新增任务项：

```go
// 新增每日任务定义
{"clear_dungeon", 2},     // 完成2次副本
{"tower_challenge", 1},    // 挑战1次试炼塔
```

---

## 3. 模块二：Boss 战系统

### 3.1 概述

**开发难度：★★★★☆（高）**  
**核心策略：扩展 BattleEngine，新增 Boss 实体类型、阶段切换、特殊技能机制**

Boss 战是战斗系统的核心升级，需要引擎层面的改动。Boss 不是一个普通侠客，而是一个拥有多阶段、特殊技能、高额血量的独立战斗实体。

### 3.2 Boss 战类型

```
┌────────────────────────────────────────────────────┐
│                   Boss 战体系                      │
├────────────────────────────────────────────────────┤
│                                                    │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐     │
│  │ 副本 Boss  │  │ 世界 Boss  │  │ 帮派 Boss  │     │
│  │ (单人)     │  │ (全服)     │  │ (帮派)     │     │
│  ├───────────┤  ├───────────┤  ├───────────┤     │
│  │ 通关制      │  │ 共享血量    │  │ 共享血量    │     │
│  │ 固定难度    │  │ 限时挑战    │  │ 帮派协作    │     │
│  │ 专属掉落    │  │ 伤害排名    │  │ 贡献度奖励  │     │
│  └───────────┘  └───────────┘  └───────────┘     │
│                                                    │
│  本文档先实现「副本 Boss」，世界/帮派 Boss 在后续模块│
│                                                    │
└────────────────────────────────────────────────────┘
```

### 3.3 副本 Boss 详细设计

#### 3.3.1 Boss 核心机制

```
┌──────────────────────────────────────────────────────┐
│                   Boss 战斗流程                       │
├──────────────────────────────────────────────────────┤
│                                                      │
│  玩家阵容（3-5 侠客）                                │
│          │                                           │
│          ▼                                           │
│  ┌─────────────────┐                                │
│  │    Boss 实体     │                                │
│  │                 │                                │
│  │  HP: ██████████ │ ← 超高血量                      │
│  │  护盾: ████     │ ← 可再生护盾                    │
│  │  阶段: [1/4]    │ ← 血量触发的阶段切换            │
│  │  狂暴: 倒计时   │ ← 超时变强                      │
│  │                 │                                │
│  │  技能:           │                                │
│  │  [群伤][点名][召唤][护盾][治疗]│                  │
│  └─────────────────┘                                │
│                                                      │
│  阶段1 (100%-75%) → 阶段2 (75%-50%)                  │
│    → 阶段3 (50%-25%) → 阶段4 (25%-0%)               │
│                                                      │
│  每阶段切换时：                                      │
│    • 解锁新技能                                      │
│    • Boss 获得增益 Buff                              │
│    • AI 策略变更                                     │
│                                                      │
└──────────────────────────────────────────────────────┘
```

#### 3.3.2 Boss 配置表

**新增文件**：`assets/resources/configs/bosses.json`

```typescript
/** Boss 技能类型 */
type BossSkillType = 'single' | 'aoe' | 'summon' | 'shield' | 'heal' | 'buff_self' | 'debuff_all' | 'execute';

/** Boss 技能配置 */
interface BossSkill {
    id: string;                    // "boss_skill_001"
    name: string;                  // "烈焰风暴"
    type: BossSkillType;
    damageMultiplier: number;      // 攻击力倍率（如 1.5 = 150% 攻击力伤害）
    baseDamage: number;            // 固定伤害部分
    targetCount: number;           // 目标数量（1=单体, 0=全体）
    cooldown: number;              // 冷却回合数
    hitRate: number;               // 命中率
    specialEffects: {              // 特殊效果
        type: string;              // burn/poison/stun/weakness
        value: number;             // 效果值
        duration: number;          // 持续回合
    }[];
    summonPool?: string[];         // 可召唤的小怪 ID
    description: string;
}

/** Boss 阶段配置 */
interface BossPhase {
    hpThreshold: number;           // 血量阈值百分比 (75/50/25/0)
    aiStrategy: 'balanced' | 'aggro' | 'aoe_focus' | 'summon_priority';
    newSkills: string[];           // 本阶段解锁的新技能 ID
    selfBuffs: {                   // 阶段切换时给自己加的 Buff
        buffType: string;
        value: number;
        duration: number;
    }[];
    speedMultiplier: number;       // 速度倍率变化
    damageMultiplier: number;      // 伤害倍率变化
}

/** Boss 配置 */
interface BossConfig {
    id: string;                    // "boss_001"
    name: string;                  // "魔教教主"
    story: string;                 // 背景故事
    quality: number;               // Boss 品质（影响属性基础值）
    baseHp: number;                // 基础血量（远超普通侠客）
    baseAtk: number;               // 基础攻击
    baseDef: number;               // 基础防御
    baseSpd: number;               // 基础速度
    maxShield: number;             // 最大护盾值
    shieldRegenRate: number;       // 每回合护盾恢复
    actionsPerTurn: number;        // 每回合行动次数（1-3）
    enrageTurn: number;            // 狂暴回合数
    enrageMultiplier: number;      // 狂暴攻击倍率
    phases: BossPhase[];           // 阶段配置
    skills: BossSkill[];           // 技能表
    drops: {                       // 掉落表
        itemId: string;
        count: [number, number];   // [最小, 最大]
        chance: number;            // 掉落概率 0-1
    }[];
    firstKillRewards: any[];       // 首杀额外奖励
}

/** Boss 关卡配置（关联 Boss 和副本） */
interface BossStageConfig {
    id: string;                    // "boss_stage_001"
    bossConfigId: string;          // "boss_001"
    bossLevel: number;             // Boss 等级（影响属性缩放）
    bossStar: number;              // Boss 星级
    playerTeamSize: [number, number]; // 玩家阵容人数范围 [最少, 最多]
    maxRounds: number;             // 最大回合数
    turnTime: number;              // 每回合操作时间（秒）
    rewards: any[];                // 通关奖励
    weeklyAttempts: number;        // 每周挑战次数
}
```

#### 3.3.3 Boss 配置示例

```json
{
    "id": "boss_001",
    "name": "东方不败",
    "story": "日月神教教主，葵花宝典大成者，武功天下无敌。",
    "quality": 5,
    "baseHp": 50000,
    "baseAtk": 500,
    "baseDef": 250,
    "baseSpd": 150,
    "maxShield": 5000,
    "shieldRegenRate": 500,
    "actionsPerTurn": 2,
    "enrageTurn": 20,
    "enrageMultiplier": 2.0,
    "phases": [
        {
            "hpThreshold": 75,
            "aiStrategy": "balanced",
            "newSkills": [],
            "selfBuffs": [],
            "speedMultiplier": 1.0,
            "damageMultiplier": 1.0
        },
        {
            "hpThreshold": 50,
            "aiStrategy": "aoe_focus",
            "newSkills": ["boss_skill_aoe_001"],
            "selfBuffs": [{ "buffType": "atk_up", "value": 0.3, "duration": 99 }],
            "speedMultiplier": 1.1,
            "damageMultiplier": 1.2
        },
        {
            "hpThreshold": 25,
            "aiStrategy": "aggro",
            "newSkills": ["boss_skill_execute_001", "boss_skill_shield_001"],
            "selfBuffs": [
                { "buffType": "atk_up", "value": 0.5, "duration": 99 },
                { "buffType": "spd_up", "value": 0.3, "duration": 99 }
            ],
            "speedMultiplier": 1.3,
            "damageMultiplier": 1.5
        }
    ],
    "skills": [
        {
            "id": "boss_skill_basic",
            "name": "葵花刺",
            "type": "single",
            "damageMultiplier": 1.0,
            "baseDamage": 200,
            "targetCount": 1,
            "cooldown": 0,
            "hitRate": 0.95,
            "specialEffects": [],
            "description": "极速一刺，直取要害"
        },
        {
            "id": "boss_skill_aoe_001",
            "name": "绣花针雨",
            "type": "aoe",
            "damageMultiplier": 0.8,
            "baseDamage": 150,
            "targetCount": 0,
            "cooldown": 2,
            "hitRate": 0.90,
            "specialEffects": [
                { "type": "weakness", "value": -0.15, "duration": 2 }
            ],
            "description": "万千银针齐发，伤敌于无形"
        },
        {
            "id": "boss_skill_execute_001",
            "name": "葵花灭世",
            "type": "execute",
            "damageMultiplier": 3.0,
            "baseDamage": 500,
            "targetCount": 1,
            "cooldown": 4,
            "hitRate": 1.0,
            "specialEffects": [],
            "description": "对气血最低的目标造成毁灭性打击"
        },
        {
            "id": "boss_skill_shield_001",
            "name": "葵花护体",
            "type": "shield",
            "damageMultiplier": 0,
            "baseDamage": 0,
            "targetCount": 0,
            "cooldown": 3,
            "hitRate": 1.0,
            "specialEffects": [],
            "description": "凝聚内力形成护盾"
        }
    ],
    "drops": [
        { "itemId": "hero_token_boss", "count": [5, 15], "chance": 1.0 },
        { "itemId": "mat_boss_001", "count": [1, 3], "chance": 0.5 },
        { "itemId": "skin_boss_001", "count": [1, 1], "chance": 0.02 }
    ],
    "firstKillRewards": [
        { "type": "currency", "id": "diamond", "count": 200 },
        { "type": "item", "id": "title_boss_slayer", "count": 1 }
    ]
}
```

### 3.4 BattleEngine 扩展

#### 3.4.1 新增 BossBattleEngine

**新增文件**：`assets/scripts/battle/BossBattleEngine.ts`

```typescript
/**
 * Boss 战斗引擎
 * 继承/复用 BattleEngine 的核心逻辑
 * 新增：Boss 实体、阶段切换、多行动、特殊技能、护盾、狂暴
 */
export class BossBattleEngine {
    // === 复用 BattleEngine 的能力 ===
    private _random: SeededRandom;
    private _recorder: BattleRecorder;
    private _currentRound: number = 0;
    private _maxRounds: number;
    private _running: boolean = false;

    // === Boss 专属属性 ===
    private _boss: BossBattleEntity;           // Boss 实体
    private _playerHeroes: BattleHero[] = [];   // 玩家阵容
    private _summonedEnemies: BattleHero[] = []; // Boss 召唤的小怪
    private _currentPhase: number = 0;          // 当前阶段

    // === 护盾系统 ===
    private _bossShield: number = 0;            // 当前护盾值
    private _bossMaxShield: number = 0;         // 最大护盾值

    // === 狂暴系统 ===
    private _enraged: boolean = false;
    private _enrageTurn: number = 20;

    /**
     * 执行 Boss 战回合
     * 与 BattleEngine.executeRound 类似，但：
     * 1. Boss 可以行动多次
     * 2. 检查阶段切换
     * 3. 处理护盾吸收
     * 4. 检查狂暴状态
     */
    executeBossRound(playerActions: BattleAction[]): BossRoundResult {
        this._currentRound++;

        const result: BossRoundResult = {
            round: this._currentRound,
            phaseChanged: false,
            newPhase: 0,
            bossShield: 0,
            // ... 复用 RoundResult 的字段
        };

        // Step 1: DoT 结算
        this._settleDotDamage(result);

        // Step 2: 玩家行动
        const playerActionsSorted = this._sortBySpeed(playerActions, 'player');
        for (const action of playerActionsSorted) {
            this._executePlayerAction(action, result);
        }

        // Step 3: 检查阶段切换
        this._checkPhaseTransition(result);

        // Step 4: Boss 行动（可能多次）
        const bossActions = this._generateBossActions();
        for (let i = 0; i < this._boss.config.actionsPerTurn; i++) {
            if (bossActions[i]) {
                this._executeBossAction(bossActions[i], result);
            }
        }

        // Step 5: 护盾恢复
        this._regenShield(result);

        // Step 6: 冷却减少
        this._reduceCooldowns();

        // Step 7: 检查胜负
        const battleEnd = this._checkBossBattleEnd(result);

        return result;
    }

    /** 护盾吸收伤害 */
    private _applyShieldAbsorption(damage: number): { actualDamage: number; shieldAbsorbed: number } {
        if (this._bossShield <= 0) return { actualDamage: damage, shieldAbsorbed: 0 };
        const absorbed = Math.min(damage, this._bossShield);
        this._bossShield -= absorbed;
        return { actualDamage: damage - absorbed, shieldAbsorbed: absorbed };
    }

    /** 检查阶段切换 */
    private _checkPhaseTransition(result: BossRoundResult): void {
        const hpPercent = (this._boss.currentHp / this._boss.maxHp) * 100;
        const phases = this._boss.config.phases;

        for (let i = phases.length - 1; i >= 0; i--) {
            if (hpPercent <= phases[i].hpThreshold && i > this._currentPhase) {
                this._currentPhase = i;
                result.phaseChanged = true;
                result.newPhase = i;
                this._applyPhaseBuffs(phases[i]);
                break;
            }
        }
    }

    /** 检查狂暴 */
    private _checkEnrage(): boolean {
        if (!this._enraged && this._currentRound >= this._enrageTurn) {
            this._enraged = true;
            this._boss.stats.atk *= this._boss.config.enrageMultiplier;
            return true;
        }
        return false;
    }
}
```

#### 3.4.2 Boss AI 策略

```typescript
/** Boss AI 策略 */
enum BossAIStrategy {
    BALANCED = 'balanced',       // 均衡攻击
    AGGRO = 'aggro',             // 优先攻击低血量
    AOE_FOCUS = 'aoe_focus',     // 优先使用群攻
    SUMMON_PRIORITY = 'summon_priority', // 优先召唤
}

class BossAI {
    /**
     * 根据当前阶段策略，为 Boss 选择技能和目标
     */
    static decideAction(
        boss: BossBattleEntity,
        targets: BattleHero[],
        strategy: BossAIStrategy,
        random: SeededRandom
    ): BossAction {
        const availableSkills = this._getAvailableSkills(boss);

        switch (strategy) {
            case BossAIStrategy.AGGRO:
                // 优先对最低血量目标使用高伤害技能
                const lowestHpTarget = targets
                    .filter(t => t.currentHp > 0)
                    .sort((a, b) => a.currentHp - b.currentHp)[0];
                const executeSkill = availableSkills.find(s => s.type === 'execute');
                if (executeSkill && lowestHpTarget) {
                    return { skill: executeSkill, targetId: lowestHpTarget.instanceId };
                }
                break;

            case BossAIStrategy.AOE_FOCUS:
                // 优先使用群攻技能
                const aoeSkill = availableSkills.find(s => s.type === 'aoe');
                if (aoeSkill) {
                    return { skill: aoeSkill, targetId: '' }; // '' = 全体
                }
                break;

            case BossAIStrategy.SUMMON_PRIORITY:
                // 如果场上有召唤物数量不足，优先召唤
                if (/* 召唤物 < 上限 */) {
                    const summonSkill = availableSkills.find(s => s.type === 'summon');
                    if (summonSkill) return { skill: summonSkill, targetId: '' };
                }
                break;
        }

        // 默认：随机选择可用技能 + 随机目标
        const skill = availableSkills[Math.floor(random.next() * availableSkills.length)];
        const aliveTargets = targets.filter(t => t.currentHp > 0);
        const target = aliveTargets[Math.floor(random.next() * aliveTargets.length)];
        return { skill, targetId: target?.instanceId || '' };
    }
}
```

### 3.5 数据库扩展

**新增表**：`boss_kill_records`

```go
// BossKillRecord Boss 击杀记录
type BossKillRecord struct {
    ID           string    `gorm:"column:id;primaryKey;size:128" json:"id"` // openid:bossid
    OpenID       string    `gorm:"column:openid;size:64;index" json:"openid"`
    BossID       string    `gorm:"column:boss_id;size:64;index" json:"boss_id"`
    FirstKillAt  *time.Time `gorm:"column:first_kill_at" json:"first_kill_at"`
    KillCount    int       `gorm:"column:kill_count;default:0" json:"kill_count"`
    FastestTurns int       `gorm:"column:fastest_turns;default:0" json:"fastest_turns"` // 最速击杀回合
    TotalDamage  int64     `gorm:"column:total_damage;default:0" json:"total_damage"`
    UpdateTime   time.Time `gorm:"column:update_time;autoUpdateTime" json:"update_time"`
}
func (BossKillRecord) TableName() string { return "boss_kill_records" }
```

### 3.6 UI 设计

```
┌────────────────────────────────────┐
│         Boss 战界面布局              │
├────────────────────────────────────┤
│                                    │
│  ┌────────────────────────────┐    │
│  │     Boss 信息栏             │    │
│  │  [头像] 东方不败  Lv.50    │    │
│  │  HP: ████████████░░ 62%    │    │
│  │  护盾: ████░░░░░░ 40%     │    │
│  │  阶段: [■■□□] 第2阶段      │    │
│  │  狂暴倒计时: 15 回合        │    │
│  └────────────────────────────┘    │
│                                    │
│  ┌──────────┐  VS  ┌──────────┐   │
│  │ 玩家阵容  │      │  Boss    │   │
│  │ [侠1][侠2]│      │ [大招]   │   │
│  │ [侠3][侠4]│      │ [Boss]   │   │
│  │ [侠5]    │      │ [小怪]   │   │
│  └──────────┘      └──────────┘   │
│                                    │
│  ┌────────────────────────────┐    │
│  │     武功手牌区              │    │
│  │  [武功1] [武功2] [武功3]   │    │
│  └────────────────────────────┘    │
│                                    │
│  [确认]    [自动]    [投降]       │
│                                    │
└────────────────────────────────────┘
```

### 3.7 后端 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/boss/list` | 获取可挑战的 Boss 列表 |
| GET | `/api/boss/:bossId/info` | Boss 详细信息（属性、技能、掉落） |
| POST | `/api/boss/challenge` | 开始挑战 Boss（扣次数） |
| POST | `/api/boss/submit` | 提交 Boss 战斗结果 |
| GET | `/api/boss/records` | 获取击杀记录和统计 |
| GET | `/api/boss/rank/damage` | Boss 伤害排行榜 |
| GET | `/api/boss/rank/speed` | Boss 最速击杀排行榜 |

---

## 4. 模块三：帮派战（1v1 阵地）

### 4.1 概述

**开发难度：★★★★☆（高）**  
**核心策略：先实现帮派基础系统（数据层 + 管理），再做 1v1 阵地战**

帮派战是第一个需要多人社交系统的玩法。需要先完成帮派创建/管理的基础设施，然后实现简单的 1v1 阵地对战。

### 4.2 帮派基础系统

#### 4.2.1 数据库设计

**新增表**：

```go
// Guild 帮派
type Guild struct {
    ID           string    `gorm:"column:id;primaryKey;size:64" json:"id"`
    Name         string    `gorm:"column:name;size:32;uniqueIndex" json:"name"`
    LeaderID     string    `gorm:"column:leader_id;size:64;index" json:"leader_id"`
    Announcement string    `gorm:"column:announcement;size:256;default:''" json:"announcement"`
    Level        int       `gorm:"column:level;default:1" json:"level"`
    Exp          int       `gorm:"column:exp;default:0" json:"exp"`
    MemberCount  int       `gorm:"column:member_count;default:1" json:"member_count"`
    MaxMembers   int       `gorm:"column:max_members;default:30" json:"max_members"`
    TotalPower   int64     `gorm:"column:total_power;default:0" json:"total_power"`
   CreateTime   time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
    UpdateTime   time.Time `gorm:"column:update_time;autoUpdateTime" json:"update_time"`
}
func (Guild) TableName() string { return "guilds" }

// GuildMember 帮派成员
type GuildMember struct {
    ID         string    `gorm:"column:id;primaryKey;size:128" json:"id"` // guildid:openid
    GuildID    string    `gorm:"column:guild_id;size:64;index" json:"guild_id"`
    OpenID     string    `gorm:"column:openid;size:64;index" json:"openid"`
    Role       int       `gorm:"default:0" json:"role"` // 0=成员 1=长老 2=副帮主 3=帮主
    JoinTime   time.Time `gorm:"column:join_time;autoCreateTime" json:"join_time"`
    LastActive time.Time `gorm:"column:last_active;autoUpdateTime" json:"last_active"`
}
func (GuildMember) TableName() string { return "guild_members" }

// GuildLog 帮派日志
type GuildLog struct {
    ID         string    `gorm:"column:id;primaryKey;size:128" json:"id"`
    GuildID    string    `gorm:"column:guild_id;size:64;index" json:"guild_id"`
    Type       string    `gorm:"column:type;size:32" json:"type"` // join/leave/kick/promote/donate
    Content    string    `gorm:"column:content;size:256" json:"content"`
    CreateTime time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}
func (GuildLog) TableName() string { return "guild_logs" }

// GuildApplication 入帮申请
type GuildApplication struct {
    ID         string    `gorm:"column:id;primaryKey;size:128" json:"id"` // guildid:openid
    GuildID    string    `gorm:"column:guild_id;size:64;index" json:"guild_id"`
    OpenID     string    `gorm:"column:openid;size:64;index" json:"openid"`
    Message    string    `gorm:"column:message;size:128;default:''" json:"message"`
    Status     int       `gorm:"default:0" json:"status"` // 0=待审核 1=通过 2=拒绝
    CreateTime time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}
func (GuildApplication) TableName() string { return "guild_applications" }
```

**修改 Player 表**：

```go
// 在 Player struct 中新增字段
GuildID   string `gorm:"column:guild_id;size:64;default:'';index" json:"guild_id"`
```

#### 4.2.2 帮派管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/guild/create` | 创建帮派（Lv.28+，消耗 1000 金币） |
| GET | `/api/guild/search` | 搜索帮派（按名称/战力） |
| POST | `/api/guild/apply` | 申请入帮 |
| POST | `/api/guild/approve` | 审批申请（帮主/副帮主） |
| GET | `/api/guild/info` | 获取帮派信息 |
| GET | `/api/guild/members` | 获取成员列表 |
| POST | `/api/guild/leave` | 退出帮派 |
| POST | `/api/guild/kick` | 踢出成员 |
| POST | `/api/guild/promote` | 升职/降职 |
| POST | `/api/guild/set-announcement` | 修改公告 |
| GET | `/api/guild/list` | 帮派列表（分页） |

### 4.3 1v1 阵地战设计

#### 4.3.1 战斗模式概述

```
┌──────────────────────────────────────────────────────┐
│              帮派战 1v1 阵地战                        │
├──────────────────────────────────────────────────────┤
│                                                      │
│  A 帮 (30人)              B 帮 (30人)                │
│  ┌────────────────┐      ┌────────────────┐          │
│  │  5 个阵地       │ VS  │  5 个阵地       │          │
│  ├────────────────┤      ├────────────────┤          │
│  │ 前锋阵地 (6人)  │      │ 前锋阵地 (6人)  │          │
│  │ 左翼阵地 (6人)  │      │ 左翼阵地 (6人)  │          │
│  │ 中军阵地 (6人)  │      │ 中军阵地 (6人)  │          │
│  │ 右翼阵地 (6人)  │      │ 右翼阵地 (6人)  │          │
│  │ 大本营 (6人)    │      │ 大本营 (6人)    │          │
│  └────────────────┘      └────────────────┘          │
│                                                      │
│  战斗规则：                                          │
│  • 每个阵地 1v1 对决                                 │
│  • 攻方选择要攻击的阵地                              │
│  • 防方该阵地成员自动应战（离线用 AI）               │
│  • 胜方占据阵地，获得 100 积分                       │
│  • 每人有 3 次进攻机会                               │
│  • 击败对手额外获得 1 次进攻机会                     │
│  • 占领大本营 = 500 积分（直接获胜条件）             │
│                                                      │
└──────────────────────────────────────────────────────┘
```

#### 4.3.2 帮派战生命周期

```
┌─────────────────────────────────────────────────────────┐
│                  帮派战生命周期                          │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Day 1-2: 准备期                                       │
│  ┌──────────────────────────────┐                       │
│  │ • 帮主/副帮主布阵             │                       │
│  │ • 为 5 个阵地分配防守成员     │                       │
│  │ • 设定出战顺序                │                       │
│  │ • 系统匹配对手帮派            │                       │
│  │ • 查看对手布阵信息            │                       │
│  └──────────────────────────────┘                       │
│                    ↓                                    │
│  Day 3: 战斗期（24小时）                                │
│  ┌──────────────────────────────┐                       │
│  │ • 10:00 战斗开始             │                       │
│  │ • 攻方选择阵地发起进攻        │                       │
│  │ • 防方自动应战（离线 = AI）   │                       │
│  │ • 每次战斗 10 分钟准备       │                       │
│  │ • 22:00 战斗结束             │                       │
│  └──────────────────────────────┘                       │
│                    ↓                                    │
│  Day 4: 结算期                                          │
│  ┌──────────────────────────────┐                       │
│  │ • 统计阵地积分                │                       │
│  │ • 积分高方获胜                │                       │
│  │ • 发放帮派战奖励              │                       │
│  │ • 帮派经验/资金变化           │                       │
│  │ • 帮派排行更新                │                       │
│  └──────────────────────────────┘                       │
│                                                         │
│  周期：每周一次（周一准备，周三战斗，周四结算）          │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

#### 4.3.3 阵地战数据结构

```go
// GuildWarSeason 帮派战赛季
type GuildWarSeason struct {
    ID              string    `gorm:"column:id;primaryKey;size:64" json:"id"` // season_yyyymmdd
    SeasonNumber    int       `gorm:"column:season_number" json:"season_number"`
    Status          string    `gorm:"column:status;size:16;default:'preparing'" json:"status"`
    // preparing/matching/battle/settling/finished
    MatchStartTime  *time.Time `gorm:"column:match_start_time" json:"match_start_time"`
    BattleStartTime *time.Time `gorm:"column:battle_start_time" json:"battle_start_time"`
    EndTime         *time.Time `gorm:"column:end_time" json:"end_time"`
    CreateTime      time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}

// GuildWarMatch 帮派战匹配
type GuildWarMatch struct {
    ID             string    `gorm:"column:id;primaryKey;size:128" json:"id"`
    SeasonID       string    `gorm:"column:season_id;size:64;index" json:"season_id"`
    GuildAID       string    `gorm:"column:guild_a_id;size:64;index" json:"guild_a_id"`
    GuildBID       string    `gorm:"column:guild_b_id;size:64;index" json:"guild_b_id"`
    ScoreA         int       `gorm:"column:score_a;default:0" json:"score_a"`
    ScoreB         int       `gorm:"column:score_b;default:0" json:"score_b"`
    Winner         string    `gorm:"column:winner;size:64;default:''" json:"winner"` // guild_a_id / guild_b_id / draw
    Status         string    `gorm:"column:status;size:16;default:'preparing'" json:"status"`
    CreateTime     time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}

// GuildWarBattle 阵地战斗记录
type GuildWarBattle struct {
    ID             string    `gorm:"column:id;primaryKey;size:128" json:"id"`
    MatchID        string    `gorm:"column:match_id;size:128;index" json:"match_id"`
    ZoneID         int       `gorm:"column:zone_id" json:"zone_id"` // 1-5
    AttackerGuild  string    `gorm:"column:attacker_guild;size:64" json:"attacker_guild"`
    DefenderGuild  string    `gorm:"column:defender_guild;size:64" json:"defender_guild"`
    AttackerID     string    `gorm:"column:attacker_id;size:64" json:"attacker_id"`
    DefenderID     string    `gorm:"column:defender_id;size:64" json:"defender_id"`
    Result         string    `gorm:"column:result;size:16" json:"result"` // win/lose/draw
    Turns          int       `gorm:"column:turns;default:0" json:"turns"`
    Seed           int64     `gorm:"column:seed;default:0" json:"seed"`
    CreateTime     time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}

// GuildWarDefense 帮派防守布阵
type GuildWarDefense struct {
    ID         string    `gorm:"column:id;primaryKey;size:128" json:"id"` // matchid:guildid:zoneid
    MatchID    string    `gorm:"column:match_id;size:128;index" json:"match_id"`
    GuildID    string    `gorm:"column:guild_id;size:64;index" json:"guild_id"`
    ZoneID     int       `gorm:"column:zone_id" json:"zone_id"`
    MemberID   string    `gorm:"column:member_id;size:64" json:"member_id"` // 守阵成员 openid
    DeckData   string    `gorm:"column:deck_data;type:text" json:"deck_data"` // JSON: 阵容快照
    Order      int       `gorm:"column:order;default:0" json:"order"` // 出战顺序
}
```

#### 4.3.4 匹配算法

```go
/**
 * 帮派战匹配算法
 * 采用分段+瑞士轮匹配，避免强者恒强
 */
func MatchGuildWars(seasonID string, db *gorm.DB) ([]GuildWarMatch, error) {
    // 1. 获取所有已报名的帮派（按总战力排序）
    var guilds []Guild
    db.Where("level >= ?", 3).Order("total_power DESC").Find(&guilds)

    // 2. 分段（每 8 个帮派一个段位）
    brackets := splitIntoBrackets(guilds, 8)

    var matches []GuildWarMatch
    for _, bracket := range brackets {
        // 3. 瑞士轮配对
        pairs := swissPairing(bracket)
        for _, pair := range pairs {
            match := GuildWarMatch{
                ID:       seasonID + ":" + pair[0].ID + ":" + pair[1].ID,
                SeasonID: seasonID,
                GuildAID: pair[0].ID,
                GuildBID: pair[1].ID,
                Status:   "preparing",
            }
            db.Create(&match)
            matches = append(matches, match)
        }
    }
    return matches, nil
}
```

#### 4.3.5 阵地战战斗流程

```
攻方发起进攻：
1. 攻方选择要攻击的敌方阵地
2. 系统检查：
   - 攻方剩余进攻次数 > 0
   - 目标阵地未被占领（或可以抢占）
   - 防守方已布阵
3. 扣除进攻次数
4. 创建战斗记录（GuildWarBattle）
5. 执行战斗（复用 BattleEngine，双方 1v1）
6. 防守方离线时使用 AI 控制（MAX_DAMAGE 策略）
7. 战斗结算：
   - 攻方胜：占领阵地，积分 +100
   - 攻方胜：额外获得 1 次进攻机会
   - 攻方败：不扣积分，进攻次数已消耗
8. 广播战斗结果给双方帮派
```

#### 4.3.6 帮派战 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/guild-war/season` | 当前赛季信息 |
| POST | `/api/guild-war/sign-up` | 帮派报名参战 |
| GET | `/api/guild-war/match` | 获取匹配结果 |
| POST | `/api/guild-war/defense/set` | 设置防守布阵 |
| GET | `/api/guild-war/defense/view` | 查看己方布阵 |
| GET | `/api/guild-war/enemy/view` | 查看敌方布阵 |
| POST | `/api/guild-war/attack` | 发起阵地进攻 |
| GET | `/api/guild-war/battles` | 战斗记录列表 |
| GET | `/api/guild-war/scoreboard` | 积分榜 |
| GET | `/api/guild-war/result` | 获取结算结果 |

### 4.4 客户端改动

```
assets/scripts/
├── data/
│   └── GuildData.ts            // 帮派数据结构
├── manager/
│   └── GuildManager.ts         // 帮派管理（创建/加入/布阵）
├── ui/panels/
│   ├── GuildPanel.ts           // 帮派主界面
│   ├── GuildWarPanel.ts        // 帮派战主界面
│   └── GuildWarBattlePanel.ts  // 阵地战战斗界面
└── net/
    └── ApiList.ts              // 新增帮派 API
```

---

## 5. 模块四：组队副本系统

### 5.1 概述

**开发难度：★★★★★（最高）**  
**核心策略：异步协作 + 共享 Boss 血量 + 贡献度奖励**

组队副本不需要实时多人在线，而是多个玩家各自独立战斗，共同消耗同一个 Boss 的血量。

### 5.2 核心机制

```
┌──────────────────────────────────────────────────────────┐
│                 组队副本机制                               │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  服务端维护 Boss 状态（权威）                             │
│  ┌──────────────────────────────┐                        │
│  │  Boss: 世界Boss_A             │                        │
│  │  HP: 1,000,000 / 1,000,000  │                        │
│  │  阶段: [■■■■]                 │                        │
│  │  参与者: 3/3                  │                        │
│  │  剩余时间: 23:45:12           │                        │
│  └──────────────────────────────┘                        │
│       ▲          ▲          ▲                            │
│       │          │          │                            │
│  玩家 A      玩家 B      玩家 C                            │
│  ┌─────┐    ┌─────┐    ┌─────┐                         │
│  │独立  │    │独立  │    │独立  │                         │
│  │战斗  │    │战斗  │    │战斗  │                         │
│  │场景  │    │场景  │    │场景  │                         │
│  └──┬──┘    └──┬──┘    └──┬──┘                         │
│     │上报      │上报      │上报                           │
│     ▼          ▼          ▼                              │
│  ┌──────────────────────────────┐                        │
│  │     服务端：统一扣减 Boss HP  │                        │
│  │     广播：当前 HP/阶段/事件    │                        │
│  └──────────────────────────────┘                        │
│                                                          │
│  每人面对的是 Boss 的「快照」（当前属性/阶段）            │
│  但伤害是实时的，直接扣减服务端 Boss 血量               │
│  Boss 的回合行动由服务端统一计算，广播给所有参与者      │
│  击杀后按贡献度分配奖励                                │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 5.3 参与与房间机制

```
┌──────────────────────────────────────────────────────────┐
│                  组队副本流程                              │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  1. 创建/加入房间                                        │
│     • 房主创建房间，选择副本 Boss                         │
│     • 房间 ID 分享给队友（聊天/链接）                     │
│     • 1-3 人参与，人数越多 Boss 越强（血量 × 人数）       │
│                                                          │
│  2. 准备阶段                                            │
│     • 每人锁定阵容（战斗中不可更换）                      │
│     • 所有人点击「准备」后开始                            │
│     • 或倒计时 60 秒自动开始                              │
│                                                          │
│  3. 战斗阶段（限时 24 小时）                             │
│     • 每人进入独立的 Boss 战场景                          │
│     • 各自打各自的回合，互不等待                          │
│     • 伤害实时上报服务端                                  │
│     • Boss 血量变化实时同步                               │
│     • Boss 被击杀 → 所有人收到结算                        │
│     • 超时未击杀 → 按伤害排名发奖励                       │
│                                                          │
│  4. 结算                                                │
│     • 击杀奖励 + 贡献度排名奖励                           │
│     • 伤害 MVP 称号                                      │
│     • 每周重置副本进度                                    │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 5.4 数据库设计

```go
// DungeonRoom 组队副本房间
type DungeonRoom struct {
    ID           string     `gorm:"column:id;primaryKey;size:128" json:"id"` // uuid
    BossConfigID string     `gorm:"column:boss_config_id;size:64;index" json:"boss_config_id"`
    CreatorID    string     `gorm:"column:creator_id;size:64;index" json:"creator_id"`
    Status       string     `gorm:"column:status;size:16;default:'waiting'" json:"status"`
    // waiting / in_progress / cleared / expired
    MaxMembers   int        `gorm:"column:max_members;default:3" json:"max_members"`
    BossCurrentHp int64     `gorm:"column:boss_current_hp" json:"boss_current_hp"`
    BossMaxHp    int64      `gorm:"column:boss_max_hp" json:"boss_max_hp"`
    BossShield   int64      `gorm:"column:boss_shield;default:0" json:"boss_shield"`
    BossPhase    int        `gorm:"column:boss_phase;default:0" json:"boss_phase"`
    TotalDamage  int64      `gorm:"column:total_damage;default:0" json:"total_damage"`
    CreatedAt    time.Time  `gorm:"column:created_at" json:"created_at"`
    ExpiresAt    time.Time  `gorm:"column:expires_at;index" json:"expires_at"`
}
func (DungeonRoom) TableName() string { return "dungeon_rooms" }

// DungeonRoomMember 组队副本成员
type DungeonRoomMember struct {
    ID           string    `gorm:"column:id;primaryKey;size:128" json:"id"` // roomid:openid
    RoomID       string    `gorm:"column:room_id;size:128;index" json:"room_id"`
    PlayerID     string    `gorm:"column:player_id;size:64;index" json:"player_id"`
    DeckSnapshot string    `gorm:"column:deck_snapshot;type:text" json:"deck_snapshot"` // JSON: 阵容快照
    DamageDealt  int64     `gorm:"column:damage_dealt;default:0" json:"damage_dealt"`
    TurnsPlayed  int       `gorm:"column:turns_played;default:0" json:"turns_played"`
    HealingDone  int64     `gorm:"column:healing_done;default:0" json:"healing_done"`
    Status       string    `gorm:"column:status;size:16;default:'alive'" json:"status"`
    // alive / dead / left
    LastActiveAt time.Time `gorm:"column:last_active_at" json:"last_active_at"`
    JoinTime     time.Time `gorm:"column:join_time;autoCreateTime" json:"join_time"`
}
func (DungeonRoomMember) TableName() string { return "dungeon_room_members" }
```

### 5.5 贡献度计算

```
贡献度 = 造成伤害占比 × 60% + 存活回合数占比 × 20% + 治疗量占比 × 20%

MVP 称号：
  贡献度最高的玩家获得「伤害 MVP」称号
  治疗量最高的玩家获得「医术 MVP」称号

奖励分配：
  基础奖励（所有人都拿）= 副本配置的 clearRewards
  贡献度奖励 = 基础奖励 × 贡献度系数（0.5 ~ 1.5）

  贡献度系数表：
    第 1 名（最高贡献）：1.5x
    第 2 名：1.2x
    第 3 名：1.0x
    第 4 名+：0.8x
  MVP 额外奖励 = 钻石 × 50
```

### 5.6 客户端-服务端通信

组队副本不需要 WebSocket 实时对战，使用 **HTTP 轮询 + SSE 推送**：

```
客户端                         服务端
  │                              │
  │── POST /room/create ───────→│ 创建房间
  │←── room_id ────────────────│
  │                              │
  │── POST /room/join ─────────→│ 加入房间
  │←── 房间信息 ──────────────│
  │                              │
  │── POST /room/ready ────────→│ 准备就绪
  │←── SSE: boss_state ────────│ 推送 Boss 状态变化
  │                              │
  │── POST /boss/action ───────→│ 提交回合伤害
  │   {damage: 3200}           │
  │←── {bossHp: 996800,        │
  │    phase: 1}               │
  │                              │
  │── GET /boss/state ─────────→│ 轮询 Boss 状态
  │←── 当前 Boss 状态 ─────────│
  │                              │
  │── SSE event: boss_killed ──→│ Boss 被击杀广播
  │←── 结算数据 ──────────────│
```

### 5.7 UI 设计

```
┌────────────────────────────────────┐
│       组队副本大厅                  │
├────────────────────────────────────┤
│                                    │
│  ┌────────────────────────────┐    │
│  │  Boss: 东方不败 (组队)      │    │
│  │  HP: ████████░░ 80%         │    │
│  │  参与者: [A] [B] [C]        │    │
│  │  剩余时间: 23:45:12        │    │
│  │                            │    │
│  │  贡献榜:                   │    │
│  │  1. 叶孤城 A  320,000伤害  │    │
│  │  2. 令狐冲 B  180,000伤害  │    │
│  │  3. 韦小宝 C   50,000伤害  │    │
│  └────────────────────────────┘    │
│                                    │
│  [创建房间]  [加入房间]  [排行榜]  │
│                                    │
└────────────────────────────────────┘
```

### 5.8 后端 API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/co-op/create` | 创建组队副本房间 |
| POST | `/api/co-op/join` | 加入房间 |
| POST | `/api/co-op/leave` | 离开房间 |
| POST | `/api/co-op/ready` | 准备就绪 |
| GET | `/api/co-op/room/:roomId` | 房间信息 |
| POST | `/api/co-op/battle/enter` | 进入战斗（锁定阵容） |
| POST | `/api/co-op/battle/action` | 提交回合伤害 |
| GET | `/api/co-op/boss/state` | Boss 当前状态 |
| POST | `/api/co-op/battle/end` | 玩家战斗结束（死亡/退出） |
| GET | `/api/co-op/battle/result` | 副本结算结果 |
| GET | `/api/co-op/rank/damage` | 伤害贡献排行榜 |

---

## 6. 模块五：帮派战（3v3 阵地）

### 6.1 概述

**开发难度：★★★★★（最高）**
**核心策略：在模块三（1v1 阵地）基础上升级为 3v3，增加多人协作战斗**

3v3 帮派战是整个战斗系统扩展的终极形态，需要将 1v1 阵地战升级为 3 人小队协作，同时保证网络延迟和匹配效率。

### 6.2 与 1v1 阵地战的差异

```
┌──────────────────────────────────────────────────────────┐
│               1v1 vs 3v3 对比                             │
├──────────────────────────────────────────────────────────┤
│                                                          │
│                    1v1 阵地              3v3 阵地          │
│  ┌──────────────────────┐    ┌──────────────────────┐   │
│  │ 每个阵地 1 人 vs 1 人│    │ 每个阵地 3 人 vs 3 人│   │
│  │ 离线 = AI 代替       │    │ 离线 = AI 代替       │   │
│  │ 同步战斗              │    │ 异步回合制            │   │
│  │ 5 个阵地              │    │ 3 个阵地              │   │
│  │ 30 秒准备              │    │ 5 分钟准备            │   │
│  └──────────────────────┘    └──────────────────────┘   │
│                                                          │
│  核心变化：                                            │
│  1. 阵地从 5 个减为 3 个（降低匹配复杂度）            │
│  2. 每个阵地需要 3 人组队                               │
│  3. 3 人共用一个 BattleEngine 实例                       │
│  4. 操作方式：异步提交 + 服务端排序执行                  │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 6.3 3v3 战斗机制详解

#### 6.3.1 操作模式

3v3 阵地战采用 **异步回合制**，而非实时同步：

```
┌──────────────────────────────────────────────────────────┐
│              3v3 异步回合制流程                           │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  回合开始（服务端广播）                                  │
│       │                                                  │
│       ▼                                                  │
│  ┌──────────────────────────────┐                        │
│  │       10 秒操作窗口          │                        │
│  │                              │                        │
│  │  A帮玩家1 ──→ 提交操作      │                        │
│  │  A帮玩家2 ──→ 提交操作      │                        │
│  │  A帮玩家3 ──→ （离线，AI）  │                        │
│  │  B帮玩家1 ──→ 提交操作      │                        │
│  │  B帮玩家2 ──→ 提交操作      │                        │
│  │  B帮玩家3 ──→ 超时，随机    │                        │
│  └──────────────────────────────┘                        │
│       │                                                  │
│       ▼                                                  │
│  服务端收到双方所有操作后：                               │
│  1. 合并 6 个玩家的操作                                  │
│  2. 按速度排序执行顺序                                   │
│  3. 依次执行每个操作，计算伤害/治疗/Buff                  │
│  4. 生成回合结算结果                                     │
│  5. 广播给所有客户端                                     │
│       │                                                  │
│       ▼                                                  │
│  客户端收到回合结算 → 播放动画 → 下一回合                 │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

#### 6.3.2 数据流时序

```
时间线（每回合）：

T+0s    服务端发送 BATTLE_TURN_START
        ↓
T+0~10s 双方玩家各自选择武功和目标
        ↓
T+10s   操作窗口关闭
        ↓
        未提交操作 → AI 自动补全
        ↓
T+10~12s 服务端执行所有操作，计算结果
        ↓
T+12s   服务端广播 BATTLE_TURN_RESULT
        ↓
T+12~15s 客户端播放动画（伤害数字、技能特效）
        ↓
T+15s   下一回合开始（或战斗结束）
```

### 6.4 阵地战 3v3 数据结构

在模块三已有表的基础上新增/修改：

```go
// GuildWarBattleV2 3v3 阵地战记录
type GuildWarBattleV2 struct {
    ID             string    `gorm:"column:id;primaryKey;size:128" json:"id"`
    MatchID        string    `gorm:"column:match_id;size:128;index" json:"match_id"`
    ZoneID         int       `gorm:"column:zone_id" json:"zone_id"` // 1-3（3个阵地）

    // 3v3 阵容（JSON 数组）
    TeamAPlayers   string    `gorm:"column:team_a_players;type:text" json:"team_a_players"`
    // JSON: [{"openid":"xxx","heroIds":["h1","h2"],"deckData":{...}}, ...]
    TeamBPlayers   string    `gorm:"column:team_b_players;type:text" json:"team_b_players"`

    // 回合数据（JSON 存储完整操作序列）
    RoundActions   string    `gorm:"column:round_actions;type:text" json:"round_actions"`
    // JSON: {"rounds": [{"round":1,"actions":[...]}, ...]}
    RoundResults   string    `gorm:"column:round_results;type:text" json:"round_results"`
    // JSON: {"rounds": [{"round":1,"result":{...}}, ...]}

    Result         string    `gorm:"column:result;size:16" json:"result"`
    WinnerGuild    string    `gorm:"column:winner_guild;size:64" json:"winner_guild"`
    TotalRounds    int       `gorm:"column:total_rounds;default:0" json:"total_rounds"`
    Seed           int64     `gorm:"column:seed;default:0" json:"seed"`
    CreateTime     time.Time `gorm:"column:create_time;autoCreateTime" json:"create_time"`
}
func (GuildWarBattleV2) TableName() string { return "guild_war_battles_v2" }

// GuildWarDefenseV2 3v3 防守布阵
type GuildWarDefenseV2 struct {
    ID         string    `gorm:"column:id;primaryKey;size:192" json:"id"`
    MatchID    string    `gorm:"column:match_id;size:128;index" json:"match_id"`
    GuildID    string    `gorm:"column:guild_id;size:64;index" json:"guild_id"`
    ZoneID     int       `gorm:"column:zone_id" json:"zone_id"`
    Member1ID  string    `gorm:"column:member1_id;size:64" json:"member1_id"`
    Member2ID  string    `gorm:"column:member2_id;size:64" json:"member2_id"`
    Member3ID  string    `gorm:"column:member3_id;size:64" json:"member3_id"`
    Deck1Data  string    `gorm:"column:deck1_data;type:text" json:"deck1_data"` // JSON: 阵容快照
    Deck2Data  string    `gorm:"column:deck2_data;type:text" json:"deck2_data"`
    Deck3Data  string    `gorm:"column:deck3_data;type:text" json:"deck3_data"`
}
func (GuildWarDefenseV2) TableName() string { return "guild_war_defenses_v2" }
```

### 6.5 3v3 战斗服务端实现

```go
/**
 * 执行 3v3 阵地战回合
 * 收集双方 6 个玩家的操作，统一在服务端执行
 */
func ExecuteGuildWarRound(matchID string, round int, db *gorm.DB) (*GuildWarTurnResult, error) {
    battle, _ := getGuildWarBattle(matchID, db)

    // 1. 解析双方阵容
    teamA := parseTeam(battle.TeamAPlayers)
    teamB := parseTeam(battle.TeamBPlayers)

    // 2. 创建服务端 BattleEngine 实例
    engine := NewServerBattleEngine()
    engine.Init(teamA, teamB, battle.Seed)

    // 3. 获取本回合操作（未提交的用 AI 补全）
    roundData := getRoundData(battle, round)
    allActions := roundData.Actions

    // 补全未提交的玩家操作
    for _, player := range append(teamA.Members, teamB.Members...) {
        if !hasAction(allActions, player.OpenID) {
            aiAction := generateAIAction(player, engine, "MAX_DAMAGE")
            allActions = append(allActions, aiAction)
        }
    }

    // 4. 合并双方操作，按速度排序执行
    sortedActions := engine.SortBySpeed(allActions)
    for _, action := range sortedActions {
        engine.ExecuteAction(action)
    }

    // 5. 获取回合结算结果
    result := engine.GetRoundResult()

    // 6. 检查胜负
    if engine.IsBattleEnd() {
        battle.Result = engine.GetResult()
        battle.WinnerGuild = getWinnerGuild(battle, engine)
        battle.TotalRounds = round
    }

    // 7. 保存回合数据
    saveRoundData(battle, round, allActions, result)

    return result, nil
}
```

### 6.6 客户端改动

```
assets/scripts/
├── battle/
│   └── GuildWarBattleEngine.ts     // 新增：3v3 服务端回合渲染引擎
├── ui/panels/
│   ├── GuildWarPanel.ts            // 修改：增加 3v3 阵地模式切换
│   └── GuildWarBattlePanel.ts      // 修改：支持 6 人战斗场景
└── net/
    ├── WsProtocol.ts               // 修改：新增帮派战 3v3 消息类型
    └── ApiList.ts                  // 修改：新增 3v3 API
```

### 6.7 3v3 帮派战 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/guild-war/season/mode` | 获取当前赛季模式（1v1/3v3） |
| POST | `/api/guild-war/defense/set-v3` | 设置 3v3 防守布阵 |
| GET | `/api/guild-war/defense/view-v3` | 查看 3v3 防守布阵 |
| POST | `/api/guild-war/attack/v3` | 发起 3v3 阵地进攻 |
| POST | `/api/guild-war/turn/action` | 提交回合操作 |
| GET | `/api/guild-war/turn/result` | 获取回合结算结果 |
| GET | `/api/guild-war/turn/sync` | 同步战斗状态（重连用） |

### 6.8 离线玩家 AI 策略

```
离线玩家 AI 行为规则：

1. 自动选择武功和目标（使用 MAX_DAMAGE 策略）
2. 不使用需要手动选择的技能（如 buff_self）
3. 优先攻击对位对手（前军打前军）
4. 每回合固定 3 秒后自动提交（模拟思考时间）
5. AI 操作在回合动画中显示「离线自动」标签

AI 智能度分级：
  - 普通成员：MAX_DAMAGE（纯伤害最大化）
  - 长老：BALANCED（伤害+生存平衡）
  - 帮主/副帮主：SMART（根据对手阵容动态调整）
```

### 6.9 战斗 UI 布局（3v3）

```
┌──────────────────────────────────────────┐
│           3v3 阵地战界面                  │
├──────────────────────────────────────────┤
│                                          │
│  ┌───────┐          ┌───────┐          │
│  │ B 帮  │  VS      │ A 帮  │          │
│  │ 阵地X │          │ 阵地X │          │
│  └───────┘          └───────┘          │
│                                          │
│  B帮成员（敌方）:     A帮成员（己方）:  │
│  ┌──┐ ┌──┐ ┌──┐     ┌──┐ ┌──┐ ┌──┐  │
│  │侠│ │侠│ │侠│     │侠│ │侠│ │侠│  │
│  │1│ │2│ │3│     │4│ │5│ │6│  │
│  │HP│ │HP│ │HP│     │HP│ │HP│ │HP│  │
│  └──┘ └──┘ └──┘     └──┘ └──┘ └──┘  │
│  [离线] [在线] [AI]   [你] [在线] [AI]  │
│                                          │
│  回合: 第 5 回合                           │
│  倒计时: 8s                                │
│                                          │
│  ── 操作提示 ──                           │
│  选择武功 → 选择目标 → 确认提交           │
│                                          │
│  [武功手牌区]                             │
│  [武功1] [武功2] [武功3] [武功4]          │
│                                          │
│  [确认]    [等待对手...]                  │
│                                          │
└──────────────────────────────────────────┘
```

### 6.10 性能考虑

```
3v3 帮派战的性能优化：

1. 回合数据存储
   - 每回合操作数据用 JSON 存入 MySQL
   - 完整战斗记录异步写入，不阻塞战斗流程
   - 使用 Redis 缓存进行中的战斗状态

2. 网络通信
   - 操作提交使用 HTTP POST（非 WebSocket）
   - 回合结果通过 WebSocket 推送
   - 断线重连：从服务端拉取当前回合状态

3. 并发控制
   - 每场战斗使用分布式锁防止重复提交
   - 回合结算使用事务保证数据一致性
   - 帮派战高峰期（战斗日）限制同时进行的战斗数

4. 估算负载（1000 个帮派）
   - 同时在线战斗：~200 场（并发低）
   - 每回合处理时间：< 50ms（纯计算，无 IO）
   - 每日总回合数：~5000 回合
   - 数据库写入：~15000 次/天（可接受）
```

---

## 7. 开发路线图与优先级

### 7.1 总体时间线

```
┌──────────────────────────────────────────────────────────────────┐
│                     开发路线图                                    │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Phase 1: 单人副本（1-2 周）                                    │
│  ├── 新增副本配置表 dungeons.json                               │
│  ├── 后端：副本 API + 次数管理 + 奖励结算                    │
│  ├── 客户端：DungeonPanel + DungeonManager                     │
│  └── 试炼塔 + 每日/周常副本                                    │
│                                                                  │
│  Phase 2: Boss 战（2-3 周）                                     │
│  ├── 新增 Boss 配置表 bosses.json                               │
│  ├── 客户端：BossBattleEngine + 阶段系统 + 护盾                 │
│  ├── Boss AI + 特殊技能 + 狂暴机制                             │
│  ├── BossPanel UI + 掉落系统                                   │
│  └── 后端：Boss API + 击杀记录 + 排行                          │
│                                                                  │
│  Phase 3: 帮派系统 + 1v1 帮派战（3-4 周）                     │
│  ├── 帮派数据层（4 张新表）                                    │
│  ├── 帮派管理 API（创建/加入/审批/踢人）                       │
│  ├── 帮派 UI（GuildPanel + 成员列表 + 日志）                   │
│  ├── 1v1 阵地战：布阵 + 匹配 + 进攻 + 结算                    │
│  └── 匹配算法 + 积分系统 + 赛季管理                           │
│                                                                  │
│  Phase 4: 组队副本（2-3 周）                                   │
│  ├── 房间系统（创建/加入/准备）                                │
│  ├── 共享 Boss 血量 + 贡献度系统                              │
│  ├── SSE 推送 + HTTP 轮询                                      │
│  ├── 贡献度奖励分配                                            │
│  └── 组队副本 UI                                                │
│                                                                  │
│  Phase 5: 帮派战 3v3（2-3 周）                                │
│  ├── 3v3 战斗引擎（服务端回合执行）                            │
│  ├── 异步回合制操作提交                                        │
│  ├── 离线 AI 策略（3 级智能度）                               │
│  ├── 3v3 阵地战 UI（6 人场景）                                │
│  └── 性能优化 + 并发控制                                       │
│                                                                  │
│  总计：约 10-15 周                                              │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 7.2 依赖关系

```
单人副本 ──────────→ 试炼塔数据 ──→ 试炼塔排行榜
    │
    └──→ 副本基础设施（次数/奖励）──→ 可复用于 Boss 战

Boss 战 ──────────→ BossBattleEngine ──→ 可复用于组队副本

帮派系统 ──→ 帮派数据层 ──→ 1v1 阵地战 ──→ 3v3 阵地战

组队副本 ──→ 共享 Boss 机制 ──→ 复用 BossBattleEngine

3v3 阵地战 ─→ 复用 1v1 的匹配/积分/赛季基础设施
```

### 7.3 数据库变更汇总

| 模块 | 新增表 | 修改表 |
|------|--------|--------|
| 单人副本 | `dungeon_attempt_records`、`tower_records` | 无 |
| Boss 战 | `boss_kill_records` | 无 |
| 帮派战 1v1 | `guilds`、`guild_members`、`guild_logs`、`guild_applications`、`guild_war_seasons`、`guild_war_matches`、`guild_war_battles`、`guild_war_defenses` | `players`（+guild_id） |
| 组队副本 | `dungeon_rooms`、`dungeon_room_members` | 无 |
| 帮派战 3v3 | `guild_war_battles_v2`、`guild_war_defenses_v2` | 无（或修改 v1 表） |

**总计新增 12 张表**，修改 1 张表。

### 7.4 客户端文件变更汇总

| 模块 | 新增文件 | 修改文件 |
|------|---------|---------|
| 单人副本 | `DungeonData.ts`、`DungeonPanel.ts`、`DungeonManager.ts`、`DungeonController.ts` | `ConfigTables.ts`、`ApiList.ts`、`UIManager.ts` |
| Boss 战 | `BossBattleEngine.ts`、`BossAI.ts`、`BossPanel.ts` | `ConfigTables.ts`、`ApiList.ts` |
| 帮派战 1v1 | `GuildData.ts`、`GuildManager.ts`、`GuildPanel.ts`、`GuildWarPanel.ts`、`GuildWarBattlePanel.ts` | `ApiList.ts`、`WsProtocol.ts` |
| 组队副本 | `CoopPanel.ts`、`CoopManager.ts` | `ApiList.ts` |
| 帮派战 3v3 | `GuildWarBattleEngine.ts` | `GuildWarPanel.ts`、`GuildWarBattlePanel.ts`、`WsProtocol.ts` |

### 7.5 风险与对策

| 风险 | 影响 | 对策 |
|------|------|------|
| 3v3 战斗延迟 | 回合操作不同步 | 采用异步回合制，服务端等待所有操作 |
| 离线 AI 太强/太弱 | 不公平 | 3 级智能度 + 操作记录可回放审查 |
| 共享 Boss 数据竞争 | 伤害重复扣减 | 服务端分布式锁 + Redis 原子操作 |
| 帮派战匹配不均 | 强帮虐菜帮 | 分段匹配 + 瑞士轮 + 战力系数平衡 |
| 副本难度曲线不合理 | 玩家流失 | 配置表驱动，可热更新调整 |

---

> **文档结束**
>
> 版本：v1.0 | 作者：快速原型师 | 日期：2026-04-03
>
> 本文档随开发推进持续更新，所有配置表结构均可在开发中根据实际情况调整。