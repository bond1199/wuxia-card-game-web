# 武侠风云 — 回合制卡牌对战游戏

> **项目代号**：wuxia-card-game  
> **引擎**：Cocos Creator 3.8.8 (TypeScript)  
> **当前平台**：微信小游戏（迁移中 → H5 网页版）  
> **设计风格**：国风武侠 · 水墨意境 · 现代游戏 UI

---

## 一、游戏概述

武侠风云是一款**武侠题材的回合制卡牌对战网络游戏**，以侠客收集与武功搭配为核心策略。玩家扮演江湖侠客，通过收集培养侠客、搭配武功招式、组建战斗阵容，在 PVE 江湖闯荡与 PVP 论剑竞技中证明实力。

### 核心循环

```
招募侠客 → 培养养成 → 组建阵容 → 战斗验证 → 获取资源 → 招募更多侠客
```

---

## 二、核心系统

### 2.1 侠客系统

侠客是战斗的核心单位，每位侠客拥有独立的属性、品质、星级和穴位。

#### 品质体系

| 品质 | 等级 | 颜色 | 品质倍率 |
|------|------|------|----------|
| 凡品 | 1 | 灰色 #A0A0A0 | 1.0x |
| 良品 | 2 | 绿色 #4ADE80 | 1.2x |
| 上品 | 3 | 蓝色 #60A5FA | 1.5x |
| 绝品 | 4 | 紫色 #A78BFA | 2.0x |
| 传说 | 5 | 金色 #D4A843 | 3.0x |

#### 侠客属性

- **气血 (HP)**：生命值，归零则阵亡
- **攻击力 (ATK)**：影响武功伤害输出
- **防御力 (DEF)**：减少受到的伤害
- **速度 (SPD)**：决定回合出手顺序
- **暴击率 (CRIT)**：暴击概率（额外 50% 伤害）
- **抗性 (RESIST)**：延迟伤害减免

#### 属性计算公式

```
最终属性 = 基础属性 × 品质倍率 × (1 + 等级 × 0.03) × (1 + (星级 - 1) × 0.08_HP / 0.06_其他) × (1 + 穴位加成)
```

#### 升星系统

| 星级 | 所需碎片 | 说明 |
|------|----------|------|
| 1星 | 0 | 初始状态 |
| 2星 | 10 | 解锁第二个武功槽位 |
| 3星 | 30 | - |
| 4星 | 60 | - |
| 5星 | 100 | - |
| 6星 | 200 | 满星状态 |

#### 穴位系统

每位侠客拥有 **12 个穴位**可开辟，每个穴位提供不同属性加成：

- 攻击、防御、气血、速度、暴击、抗性

开辟穴位消耗游戏内货币（气丹 QiDan），高等级穴位消耗更多。

---

### 2.2 武功系统

武功是侠客的战斗技能，每位侠客最多装备 **4 个武功**。

#### 品质体系

| 品质 | 等级 | 颜色 | 穴位数 | 特效时长 |
|------|------|------|--------|----------|
| 普 | 1 | 灰色 | 1 | 0.6s |
| 良 | 2 | 绿色 | 2 | 0.8s |
| 优 | 3 | 蓝色 | 3 | 1.2s |
| 绝 | 4 | 紫色 | 5 | 1.8s |
| 神 | 5 | 金色 | 8 | 2.5s |

#### 武功五大类型

| 类型 | 枚举 | 说明 |
|------|------|------|
| 即时伤害 | `instant_damage` | 立即对目标造成伤害 |
| 延迟伤害 | `delayed_damage` | 施加持续伤害（DoT），持续数回合 |
| 治疗 | `heal` | 恢复己方侠客气血 |
| 增益 | `buff` | 提升己方侠客属性 |
| 减益 | `debuff` | 降低敌方侠客属性 |

#### 延迟伤害（DoT）子类型

- **中毒 (poison)**：每回合结算毒素伤害
- **灼烧 (burn)**：火焰持续伤害
- **流血 (bleed)**：物理持续伤害

DoT 支持叠加层数，每回合结算后减少持续时间，到期自动移除。

#### 武功穴位属性

武功也有独立的穴位系统，穴位属性与侠客不同：

| 穴位属性 | 说明 |
|----------|------|
| 伤害增幅 (damage_boost) | 提高武功伤害百分比 |
| 暴击增幅 (crit_damage) | 提高暴击伤害 |
| 持续增幅 (duration_boost) | 延迟伤害额外回合 |
| 命中增幅 (hit_boost) | 提高命中概率 |
| 穿透增幅 (penetrate) | 无视部分防御 |
| 冷却缩减 (cooldown) | 减少冷却时间 |
| 吸血增幅 (lifesteal) | 伤害转化为治疗 |

#### 悟道系统

高品质武功可进行「悟道」，悟道后武功特效时长额外 +0.4 秒。

---

### 2.3 卡组系统

玩家从已拥有的侠客中组建**出战阵容**：

- **最大侠客数**：3 人
- **每人最大武功数**：4 个
- 卡组包含侠客-武功的分配关系
- 支持多套卡组切换（由 `CurrentDeckID` 控制）

---

### 2.4 抽卡系统

双池抽卡机制：侠客池 + 武功池。

#### 保底机制

| 类型 | 触发条件 | 说明 |
|------|----------|------|
| 软保底 | 连续 70 抽无高品质 | 概率递增（每次 +6%） |
| 硬保底 | 连续 90 抽无最高品质 | 必出最高品质（传说/神品） |
| 十连保底 | 每 10 连抽 | 至少 1 个上品以上 |

#### 抽卡池配置

- **侠客池** (`gacha_hero.json`)：各品质概率配置
- **武功池** (`gacha_martial.json`)：各品质概率配置
- **限时 UP**：特定侠客/武功概率提升活动

---

### 2.5 战斗系统

#### 2.5.1 回合制 PVE

- 玩家选择关卡进入战斗
- 敌方阵容由 `stages.json` 关卡配置决定
- 回合流程：按速度排序 → 选择武功和目标 → 执行 → 结算 → 下一回合
- 支持**自动战斗**模式（AutoRelease 自动策略选择）
- 战斗结束提交记录到服务器校验，发放经验/金币奖励
- 支持**首通奖励**和扫荡功能（Lv.31 解锁）

#### 2.5.2 实时 PVP

- WebSocket 实时对战
- 每回合 **10 秒**操作时间（`PVP_TURN_TIME`）
- 超时自动提交 `{type: 'auto'}` 操作
- **服务端权威结算**：伤害计算在服务器完成，客户端只做展示
- 支持断线重连

**PVP 消息协议**：

```
匹配流程：match_request → match_found / match_timeout
对战流程：battle_turn_start → battle_action → battle_turn_result → battle_end
特殊事件：battle_disconnect / battle_reconnect
```

**伤害公式**：

```
即时伤害 = (攻击力 × 伤害倍率 + 基础伤害) × 200 / (200 + 防御力)
暴击伤害 = 即时伤害 × 1.5（15% 概率）
品质加成 = (品质 - 1) × 5% 额外伤害
DoT 伤害 = 每回合 = 目标最大HP × 伤害比例 × 层数
治疗量 = ATK × 治疗倍率 + 基础治疗量
```

#### PVE 奖励公式

- **经验** = 50 + 章节数 × 20 + 关卡数 × 5（精英 ×1.5）
- **金币** = 30 + 章节数 × 10
- **体力消耗**：普通 5，精英 10

#### 2.5.4 Buff 系统

- 支持 Buff 叠加（`StackRule`）
- 每回合结算 DoT 伤害
- Buff 过期自动移除
- 增益/减益效果影响属性计算

---

### 2.6 等级与解锁系统

渐进式功能解锁，共 **Lv.1 ~ Lv.35+**：

| 等级 | 解锁功能 | 分类 |
|------|----------|------|
| 1 | PVE 主线冒险、新手引导、每日签到 | 基础 |
| 2 | 侠客图鉴、侠客抽卡 | 收集 |
| 3 | 武功抽卡、武功背包 | 收集 |
| 4 | 卡组编辑 | 策略 |
| 5 | 商城、首充奖励 | 商业化 |
| 6-10 | 精英关卡、侠客/武功升级、每日副本、每日任务 | 深度养成 |
| 11-15 | 侠客升星、穴位开辟、成长任务、周常任务 | 深度养成 |
| 16-20 | 论剑场(PVP)、段位赛、好友系统、侠客换装、经脉共鸣 | 竞技社交 |
| 21-25 | 排行榜、分享奖励、月卡/通行证、限时 UP 抽卡 | 社交商业化 |
| 26-30 | 限时挑战副本、活动中心、帮派系统、帮派战、赛季竞技 | 团队内容 |
| 31-35 | 副本扫荡、皮肤商城、武功共鸣、成就系统 | 终极目标 |

#### 经验表（Lv.1→Lv.20）

| 等级 | 升级所需经验 |
|------|------------|
| 1→2 | 0（初始） |
| 2→3 | 100 |
| 3→4 | 200 |
| 4→5 | 350 |
| 5→6 | 550 |
| 6→7 | 800 |
| 7→8 | 1,100 |
| 8→9 | 1,500 |
| 9→10 | 2,000 |
| 10→11 | 2,600 |
| 15→16 | 7,800 |
| 19→20 | 15,500 |

---

### 2.7 PVP 段位系统

| 段位 | 等级 | 所需积分 |
|------|------|----------|
| 青铜 | 1 | 100 |
| 白银 | 2 | 300 |
| 黄金 | 3 | 600 |
| 铂金 | 4 | 1,000 |
| 钻石 | 5 | 1,500 |
| 大师 | 6 | 2,100 |
| 宗师 | 7 | 3,000 |

（积分规则：胜利 +30，失败 -15，段位由 `calcRankFromScore()` 计算）

---

### 2.8 经济系统

#### 货币

| 货币 | 说明 | 获取方式 |
|------|------|----------|
| 金币 | 基础货币（初始 1000） | PVE 战斗、签到、任务 |
| 钻石 | 高级货币 | 充值、活动奖励 |
| 真气丹 | 穴位开辟材料 | PVE、商店 |
| 体力 | 日常消耗（初始 100） | 自动恢复（每 300 秒恢复 1 点） |

#### 体力系统

- **上限**：120 点
- **恢复**：每 300 秒（5 分钟）恢复 1 点
- **用途**：PVE 战斗消耗（普通 5，精英 10）

---

### 2.9 商城系统

5 个商品分类，共 18 种商品：

| 分类 | 说明 |
|------|------|
| 日常补给 | 金币、体力、气丹等日常消耗品 |
| 令牌兑换 | 使用特定代币兑换稀有物品 |
| 材料商店 | 升星碎片、升级材料 |
| 超值礼包 | 新手礼包、成长礼包 |
| 皮肤商城 | 限定皮肤（Lv.32 解锁） |

支持每日限购和一次性购买限制。

---

### 2.10 活动系统

8 种活动类型：

| 活动 | 说明 | 状态管理 |
|------|------|----------|
| 每日签到 | 连续签到奖励递增 | `DailyActivity` |
| 每日任务 | 完成指定任务领取奖励 | `DailyActivity` |
| 每日副本 | 限时副本挑战 | `DailyActivity` |
| 限时 UP 抽卡 | 特定侠客概率提升 | `LimitedEvent` |
| 限时挑战副本 | 高难度限时挑战 | `LimitedEvent` |
| 成长任务 | 里程碑式成长目标 | `GrowthMissionSystem` |
| 周常任务 | 每周刷新的任务 | `DailyActivity` |
| 分享奖励 | 分享给好友获取奖励 | `DailyActivity` |

---

### 2.11 皮肤系统

#### 皮肤品质

| 品质 | 颜色 | 说明 |
|------|------|------|
| 普通 | 白色 #D4D4D4 | 基础皮肤 |
| 精致 | 蓝色 #60A5FA | 进阶皮肤 |
| 华贵 | 紫色 #A78BFA | 稀有皮肤 |
| 传说 | 金色 #D4A843 | 限定皮肤 |

#### 皮肤来源

- 限时活动获取
- 商城直购
- 成就解锁
- 赛季奖励

---

### 2.12 社交系统

- **好友系统**（Lv.18 解锁）：添加好友、赠送体力
- **排行榜**：
  - 好友排行（Lv.21 解锁）
  - 全服排行（Lv.22 解锁）
- **分享奖励**（Lv.23 解锁）

---

## 三、技术架构

### 3.1 整体架构

```
┌─────────────────────────────────────────────┐
│                  客户端                       │
│  Cocos Creator 3.8.8 + TypeScript            │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐       │
│  │ 表现层 │ │ 逻辑层 │ │ 网络层 │ │ 数据层 │       │
│  │UI面板 │ │战斗引擎│ │HTTP  │ │配置表 │       │
│  │特效   │ │卡牌系统│ │WS    │ │本地缓存│       │
│  └──────┘ └──────┘ └──────┘ └──────┘       │
└──────────────────┬──────────────────────────┘
                   │ HTTP / WebSocket
┌──────────────────▼──────────────────────────┐
│                  服务端                       │
│  Go + Gin + GORM                             │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐       │
│  │Handler│ │Service│ │ PVP  │ │Model │       │
│  │API路由│ │业务逻辑│ │实时对战│ │数据模型│       │
│  └──────┘ └──────┘ └──────┘ └──────┘       │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────┴─────────┐
         │  MySQL    │  Redis  │
         │  持久存储  │  缓存   │
         └───────────┴────────┘
```

### 3.2 客户端模块

| 模块 | 文件数 | 说明 |
|------|--------|------|
| **核心框架** (`core/`) | 6 | GameManager、EventManager、UIManager、TimerManager、AudioManager、ResourceManager |
| **战斗系统** (`battle/`) | 7 | BattleEngine、BattleController、MartialEffect、BuffSystem、AutoRelease、PvPController、BattleRecorder |
| **卡牌系统** (`card/`) | 7 | HeroManager、MartialManager、GachaSystem、DeckEditor、AcupointSystem、SkinManager |
| **活动系统** (`activity/`) | 4 | ActivityManager、DailyActivity、GrowthMission、LimitedEvent |
| **数据层** (`data/`) | 9 | HeroData、MartialData、BuffData、BattleData、ConfigTables、UnlockConfig 等 |
| **网络层** (`net/`) | 4 | HttpClient、WsClient、WsProtocol、ApiList |
| **UI 面板** (`ui/panels/`) | 13 | 所有游戏界面 |
| **性能监控** (`performance/`) | 4 | PerformanceMonitor、QualityManager、EffectLevelManager |
| **通用工具** (`common/`) | 2 | Constants、Utils |

### 3.3 UI 面板清单

| 面板 | 文件 | 功能 |
|------|------|------|
| LoginPanel | `LoginPanel.ts` (33KB) | 国风武侠登录界面，动画特效 |
| MainPanel | `MainPanel.ts` (17KB) | 游戏主界面，功能入口 |
| BattlePanel | `BattlePanel.ts` (36KB) | 战斗界面（PVE+PVP） |
| HeroPanel | `HeroPanel.ts` (21KB) | 侠客列表与详情 |
| DeckPanel | `DeckPanel.ts` (30KB) | 卡组编辑 |
| GachaPanel | `GachaPanel.ts` (28KB) | 抽卡界面 |
| MartialPanel | `MartialPanel.ts` (16KB) | 武功背包 |
| ShopPanel | `ShopPanel.ts` (27KB) | 商城 |
| RankPanel | `RankPanel.ts` (22KB) | 排行榜 |
| ActivityPanel | `ActivityPanel.ts` (22KB) | 活动中心 |
| PvpPanel | `PvpPanel.ts` (30KB) | PVP 竞技场 |
| AcupointPanel | `AcupointPanel.ts` (20KB) | 经脉穴位 |
| HeroSkinPanel | `HeroSkinPanel.ts` (15KB) | 侠客换装 |

### 3.4 配置表

| 文件 | 说明 |
|------|------|
| `heroes.json` (12KB) | 侠客配置（属性、技能、品质） |
| `martials.json` (11KB) | 武功配置（类型、伤害、DoT） |
| `stages.json` (4.9KB) | PVE 关卡配置（敌方阵容） |
| `gacha_hero.json` (987B) | 侠客抽卡池概率 |
| `gacha_martial.json` (1.3KB) | 武功抽卡池概率 |
| `hero_acupoints.json` (3.7KB) | 侠客穴位配置 |
| `martial_acupoints.json` (2KB) | 武功穴位配置 |
| `shop.json` (7.8KB) | 商城商品配置 |
| `skins.json` (2.2KB) | 皮肤配置 |
| `materials.json` (2KB) | 材料配置 |

### 3.5 服务端架构

#### Go 后端模块

| 模块 | 文件 | 说明 |
|------|------|------|
| **入口** | `cmd/server/main.go` | 服务启动、路由注册 |
| **配置** | `internal/config/` | YAML 配置加载 |
| **中间件** | `internal/middleware/` | JWT 鉴权、限流、日志 |
| **数据模型** | `internal/model/` | Player、HeroInstance、MartialInstance、Deck、GachaRecord 等 |
| **HTTP 处理器** | `internal/handler/` | 8 个 Handler（player/hero/martial/gacha/pve/shop/social/acupoint） |
| **业务逻辑** | `internal/service/` | battle_service、gacha_service、hero_martial_service、rank_activity_service |
| **PVP 模块** | `internal/pvp/` | hub（连接管理）、match（匹配）、protocol（协议）、settle（结算 28KB） |

#### 数据库表

| 表名 | 说明 |
|------|------|
| `players` | 玩家基础数据 |
| `hero_instances` | 侠客实例 |
| `martial_instances` | 武功实例 |
| `decks` | 卡组 |
| `skin_records` | 皮肤拥有记录 |
| `gacha_records` | 抽卡记录 |
| `friendships` | 好友关系 |
| `battle_records` | 战斗记录 |
| `signin_records` | 签到记录 |
| `stage_clear_records` | 关卡通关记录 |
| `daily_tasks` | 每日任务 |
| `player_materials` | 玩家材料持有 |

### 3.6 API 接口总览

#### 玩家模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/player/login` | 登录（微信code/手机号），支持开发模式 mock |
| GET | `/api/v1/player/info` | 获取玩家信息（含体力恢复计算） |
| PUT | `/api/v1/player/update` | 更新玩家数据（昵称/头像/当前卡组） |

#### 侠客模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/hero/list` | 获取侠客列表 |
| POST | `/api/v1/hero/upgrade` | 侠客升级 |
| POST | `/api/v1/hero/star-up` | 侠客升星 |
| POST | `/api/v1/hero/skin-equip` | 侠客换装 |

#### 武功模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/martial/list` | 获取武功列表 |
| POST | `/api/v1/martial/equip` | 装备武功 |
| POST | `/api/v1/martial/unequip` | 卸下武功 |

#### 穴位模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/acupoint/open-hero` | 开辟侠客穴位 |
| POST | `/api/v1/acupoint/open-martial` | 开辟武功穴位 |
| GET | `/api/v1/acupoint/status` | 获取穴位状态 |

#### 抽卡模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/gacha/pull` | 抽卡（单抽/十连） |
| GET | `/api/v1/gacha/pity` | 保底进度 |

#### 战斗模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/battle/pve/submit` | PVE 战斗提交（重放校验） |
| POST | `/api/v1/battle/pve/submit-raw` | 原始 PVE 提交（兼容客户端格式） |

#### 皮肤模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/skin/list` | 获取皮肤列表 |
| POST | `/api/v1/skin/equip` | 装备皮肤 |

#### 社交模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/social/friends` | 好友列表 |
| POST | `/api/v1/social/gift-stamina` | 赠送体力 |
| GET | `/api/v1/rank/list` | 排行榜 |

#### 活动模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/activity/signin` | 每日签到 |
| GET | `/api/v1/activity/daily-tasks` | 每日任务 |
| POST | `/api/v1/activity/claim-reward` | 领取任务奖励 |

#### 商城模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/shop/items` | 商品列表 |
| POST | `/api/v1/shop/buy` | 购买商品 |

#### WebSocket

| 路径 | 说明 |
|------|------|
| `/ws/pvp` | PVP 实时对战（JWT 鉴权） |

---

## 四、设计风格

### 4.1 色彩系统

| 用途 | 色值 | 说明 |
|------|------|------|
| 主色调 | #FFD463 | 鎏金色（标题、高亮） |
| 辅助色 | #B8860B | 古铜色（边框、装饰） |
| 深色 | #8B4513 | 深棕色（按钮背景） |
| 背景深 | #19141E | 深墨色 |
| 背景暖 | #2A1810 | 暗红色 |
| 背景中 | #3D2817 | 暗棕色 |
| 文字亮 | #FFF8DC | 米白色 |
| 文字暖 | #D2691E | 巧克力色 |
| 成功 | #32CD32 | 绿色 |
| 危险 | #FF4500 | 橙红色 |
| 警告 | #FFD700 | 金色 |

### 4.2 视觉元素

- **水墨渐变背景**：深墨色到暗红径向渐变
- **鎏金色标题**：「武侠风云」88px 加粗，呼吸光效
- **木质纹理按钮**：深棕背景 + 金色边框 + 古铜色文字
- **古风装饰**：金色边框、花纹角饰、分隔线
- **剑气特效**：横向金色流光周期性划过
- **诗句装饰**：「剑气纵横三万里，一剑光寒十九州」

### 4.3 动画系统

- 标题呼吸光效（2s 周期，透明度 200-255 循环）
- 按钮悬浮动画（3s 周期，上下 10px + 缩放 0.98-1.02）
- 背景色渐变（8s 周期，RGB 缓慢变化）
- 剑气特效（5s 触发，1.5s 横穿）

---

## 五、项目结构

```
wuxia-card-game/
├── assets/
│   ├── scripts/
│   │   ├── common/         # 常量、工具
│   │   ├── core/           # 核心框架
│   │   ├── data/           # 数据定义
│   │   ├── net/            # 网络通信
│   │   ├── battle/         # 战斗系统
│   │   ├── card/           # 卡牌系统
│   │   ├── activity/       # 活动系统
│   │   ├── performance/    # 性能监控
│   │   ├── ui/
│   │   │   ├── UIManager.ts
│   │   │   └── panels/     # 13 个 UI 面板
│   │   └── manager/        # PlayerDataManager
│   └── resources/
│       └── configs/        # 10 个 JSON 配置表
├── server/
│   ├── cmd/server/         # 服务入口
│   ├── internal/
│   │   ├── config/         # 配置
│   │   ├── middleware/     # 中间件
│   │   ├── model/          # 数据模型
│   │   ├── handler/        # API 处理器
│   │   ├── service/        # 业务逻辑
│   │   ├── pvp/            # PVP 模块
│   │   └── pkg/            # 工具包
│   ├── Dockerfile
│   └── config.yaml
├── build-templates/        # 构建模板
├── profiles/               # 构建配置
└── settings/               # 项目设置
```

---

## 六、当前状态与已知问题

### 已完成 ✅

- [x] 完整客户端框架（57 个 TS 文件）
- [x] 13 个 UI 面板（全部动态代码创建，无 prefab 依赖）
- [x] 战斗引擎（PVE + PVP）
- [x] 后端服务（Go + 14 个 API + WebSocket PVP）
- [x] 数据库（12 张表，自动迁移）
- [x] 全流程 API 测试通过（14/14）
- [x] 登录页面国风武侠风格 + 动画特效
- [x] 抽卡资产持久化验证

### 进行中 🔄

- [ ] **H5 平台迁移**（从微信小游戏迁移到网页版）
  - 原因：微信小游戏触摸事件系统与 Button 兼容性问题
  - LoginPanel 按钮点击无响应（纯 UITransform 父容器拦截子节点触摸事件）

### 微信特有 API 需要替换

| 微信 API | 用途 | H5 替代方案 |
|----------|------|-------------|
| `wx.login` | 微信授权登录 | 手机号+验证码 / OAuth 登录 |
| `wx.requestPayment` | 微信支付 | Web 支付（支付宝/微信 H5 支付） |
| `wx.share` | 分享 | Web Share API / 链接分享 |
| `wx.onShow/onHide` | 生命周期 | Page Visibility API |
| `wx.getSystemInfo` | 系统信息 | Navigator API |

---

*文档生成时间：2026-04-03*  
*最后更新：2026-04-03*
