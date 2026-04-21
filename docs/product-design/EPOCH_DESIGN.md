# 武侠风云 — 江湖纪元系统设计

> **系统代号**：Server Epoch Timeline  
> **核心目标**：通过开服时间控制内容解锁节奏，用叙事包装让玩家感受江湖从平静到风云变幻的演进  
> **设计原则**：不替代等级解锁，而是在其之上叠加一层**时间维度**，双轨并行

---

## 一、设计理念

### 1.1 为什么需要开服时间线

| 问题 | 解决方案 |
|------|----------|
| 新玩家同时面对所有系统，信息过载 | 分阶段暴露系统，降低学习曲线 |
| 高品质内容过早消耗，后期空虚 | 高品质侠客/武功按时间分批登场 |
| 活动缺乏叙事感，只是单纯的奖励入口 | 每个阶段有故事主题和世界观推进 |
| 运营缺乏节奏感，活动投放随意 | 固定的内容日历，运营可按节奏准备 |
| 玩家缺乏期待感 | "即将开放"预览 + 倒计时制造期待 |

### 1.2 双轨解锁机制

```
功能解锁 = 等级条件 AND 时间条件
```

- **等级轨道**：玩家自身进度，控制个人功能开放（保留现有 30 个节点不变）
- **时间轨道**：服务器全局进度，控制全服内容开放（新增）
- 两个条件**同时满足**才解锁，取较晚的那个

**示例**：
- PVP 需要等级 16 + 开服 15 天 → Lv.16 但第 10 天的玩家看到「还需 5 天开放」
- 传说侠客卡池需要开服 30 天 → 第 20 天的玩家在卡池界面看到「30天后登场」倒计时

---

## 二、江湖纪元 — 五幕叙事结构

整个开服时间线以「江湖风云录」为叙事主线，分五幕推进：

```
第一幕：江湖初现（Day 1-7）
    ↓
第二幕：风云暗涌（Day 8-14）
    ↓
第三幕：群雄逐鹿（Day 15-30）
    ↓
第四幕：天下争锋（Day 31-60）
    ↓
第五幕：永恒江湖（Day 60+）
    → 进入月度赛季循环
```

每幕有独立的：
- 📜 **剧情文案**：世界观推进
- 🎭 **主题色调**：UI/主界面氛围变化
- ⚔️ **新侠客登场**：特定侠客加入卡池
- 📖 **新武功现世**：特定武功加入武功池
- 🎪 **主题活动**：限时活动开启
- 🏆 **PVP 赛事**：段位/规则变化

---

## 三、第一幕：江湖初现（Day 1-7）

### 📜 叙事主题

> *「天下太平已久，江湖中各门各派相安无事。然而，一封神秘信笺打破了沉寂——昆仑山巅，有人设下论剑之约，邀天下英雄赴会……」*

- **UI 主题**：青山绿水，竹林晨雾
- **主界面背景**：竹林小径 + 远山薄雾
- **BGM 风格**：悠扬古琴，宁静祥和

### 🎭 内容开放

#### 侠客卡池（开服初始池）

| 侠客 | 品质 | 加入时间 | 叙事 |
|------|------|----------|------|
| 郭靖 | 上品(3) | Day 1 | 大侠归隐，听闻论剑之约重新出山 |
| 韦小宝 | 良品(2) | Day 1 | 被误卷入江湖纷争，混水摸鱼 |
| hero_006（新） | 凡品(1) | Day 1 | 普通江湖小卒，玩家的起点 |
| hero_007（新） | 良品(2) | Day 1 | 门派弟子，初出茅庐 |
| hero_008（新） | 良品(2) | Day 1 | 行走江湖的镖师 |
| hero_009（新） | 上品(3) | Day 1 | 武林中颇有名望的前辈 |
| hero_010（新） | 上品(3) | Day 1 | 隐居山林的高人 |

**设计意图**：首周只有凡品/良品/上品侠客，让玩家先熟悉基础机制。上品侠客作为首周目标，给玩家初期追求。

#### 武功池（开服初始池）

| 武功 | 品质 | 类型 | 加入时间 |
|------|------|------|----------|
| 基础剑法 | 凡品(1) | 即时伤害 | Day 1 |
| 落英掌 | 良品(2) | 即时伤害 | Day 1 |
| 烈焰刀法 | 良品(2) | 延迟伤害(灼烧) | Day 1 |
| 九阳神功 | 上品(3) | 治疗 | Day 1 |
| 毒蛇掌 | 上品(3) | 延迟伤害(中毒) | Day 1 |
| 铁砂掌 | 上品(3) | 即时伤害 | Day 1 |
| 冰魄银针 | 上品(3) | 即时伤害+减益 | Day 1 |

**设计意图**：覆盖 5 种武功类型但品质较低，让玩家先理解机制再接触高威力武功。

#### PVE 章节

| 章节 | 主题 | Day 1 解锁 |
|------|------|-----------|
| 第一章 | 江湖初行 | ✅ 全部开放 |
| 第二章 | 门派试炼 | ✅ 全部开放 |

#### 活动日历

| 日期 | 活动 | 说明 |
|------|------|------|
| Day 1 | 开服七日礼 | 每日登录领取递增奖励（总计 1000 金币 + 20 抽卡券） |
| Day 1-7 | 新手成长任务 | 7 个成长里程碑：首次升级/首次通关/首次抽卡等 |
| Day 3 | 首次充值奖励 | 开服 3 天内首充双倍钻石 |
| Day 5 | 日常副本开放 | 金币副本/经验副本/材料副本 |

#### 不开放

- ❌ PVP 论剑场
- ❌ 绝品(4)/传说(5) 侠客卡池
- ❌ 绝品(4)/神品(5) 武功池
- ❌ 排行榜
- ❌ 好友系统

---

## 四、第二幕：风云暗涌（Day 8-14）

### 📜 叙事主题

> *「论剑之约的消息传遍江湖，各路高手纷纷出山。暗处，一股神秘势力悄然涌动，有传言称魔教余孽密谋东山再起……」*

- **UI 主题**：暮色苍茫，风云初起
- **主界面背景**：夕阳古道 + 远处乌云
- **BGM 风格**：古琴转萧瑟，暗流涌动

### 🎭 新增内容

#### 新侠客登场

| 侠客 | 品质 | 加入时间 | 叙事 |
|------|------|----------|------|
| 张无忌 | 绝品(4) | Day 8 | 明教教主出山，应约前往论剑 |
| 令狐冲 | 绝品(4) | Day 10 | 独孤九剑传人现身江湖 |

**卡池变化**：
- 绝品侠客概率解锁：绝品 3% 加入卡池
- 限时 UP 活动：「独孤九剑传人」令狐冲概率提升（Day 10-14）

#### 新武功现世

| 武功 | 品质 | 类型 | 加入时间 | 叙事 |
|------|------|------|----------|------|
| 降龙十八掌 | 绝品(4) | 即时伤害 | Day 8 | 传说中失传的至刚掌法重现江湖 |
| 独孤九剑 | 绝品(4) | 即时伤害+暴击Buff | Day 10 | 与令狐冲一同登场 |

#### 活动日历

| 日期 | 活动 | 说明 |
|------|------|------|
| Day 8 | 「暗流涌动」限时活动 | 限时 PVE 挑战副本，击退魔教探子 |
| Day 10 | 令狐冲 UP 卡池 | 独孤九剑传人登场，限时概率提升 |
| Day 12 | PVP 论剑场开放 | 1v1 实时对战正式开启（限青铜段位） |
| Day 14 | 第二幕结算奖励 | 全服完成「暗流涌动」的玩家获得额外奖励 |

#### 系统开放

| 系统 | 开放时间 | 说明 |
|------|----------|------|
| PVP 论剑场 | Day 12 | 初始只开放青铜→白银段位 |
| 好友系统 | Day 10 | 添加好友、赠送体力 |
| 每日副本 | Day 8 | 精英副本追加魔教主题关卡 |

---

## 五、第三幕：群雄逐鹿（Day 15-30）

### 📜 叙事主题

> *「昆仑论剑大会正式召开！天下英雄齐聚一堂，各展绝学。然而，就在论剑最盛之时，一道惊天剑光从天而降——传说中的剑神，重现人间。」*

- **UI 主题**：华灯初上，英雄大会
- **主界面背景**：昆仑山顶论剑台 + 漫天灯笼
- **BGM 风格**：激昂战鼓，气势恢宏

### 🎭 新增内容

#### 新侠客登场

| 侠客 | 品质 | 加入时间 | 叙事 |
|------|------|----------|------|
| 叶孤城 | 传说(5) | Day 15 | 白云城主驾临论剑，天外飞仙惊艳全场 |
| hero_011（新） | 绝品(4) | Day 20 | 西域高手远道而来 |
| hero_012（新） | 传说(5) | Day 25 | 隐世剑圣破关而出 |

**卡池变化**：
- 传说侠客概率解锁：传说 0.5% 加入卡池
- 叶孤城登场限定 UP（Day 15-21）
- 传说限定 UP 轮换（每月 1 个传说侠客 UP）

#### 新武功现世

| 武功 | 品质 | 类型 | 加入时间 | 叙事 |
|------|------|------|----------|------|
| 天外飞仙 | 神品(5) | 即时伤害+暴击Buff | Day 15 | 叶孤城独门绝技，武林至高剑法 |

**卡池变化**：
- 神品武功概率解锁：神品 0.5% 加入武功池

#### 活动日历

| 日期 | 活动 | 说明 |
|------|------|------|
| Day 15 | 「昆仑论剑」赛季 PVP 开启 | 首个 PVP 赛季，持续 15 天 |
| Day 15-21 | 叶孤城限定 UP | 天外飞仙剑神登场 |
| Day 18 | 排行榜开放 | 全服战力/PVP 排行 |
| Day 20 | 帮派系统开放 | 创建/加入帮派 |
| Day 22 | 「群英会」限时活动 | 限时组队挑战，帮派合作副本 |
| Day 25 | 传说剑圣登场 UP | 第二个传说侠客限定 |
| Day 28 | 帮派战试运营 | 帮派间 PVP 对战 |
| Day 30 | 第三幕大结算 | 赛季奖励发放 + 全服排名奖励 |

#### 系统开放

| 系统 | 开放时间 | 说明 |
|------|----------|------|
| PVP 全段位 | Day 15 | 青铜→宗师全段位开放 |
| PVP 赛季制 | Day 15 | 每 30 天为一个赛季 |
| 排行榜 | Day 18 | 战力/PVP/积分三种排行 |
| 帮派系统 | Day 20 | 创建帮派、帮派任务 |
| 帮派战 | Day 28 | 帮派间对战 |

---

## 六、第四幕：天下争锋（Day 31-60）

### 📜 叙事主题

> *「论剑虽散，风云未止。各路英雄纷纷开宗立派，江湖进入群雄割据之势。而更深的秘密逐渐浮出水面——那封论剑邀约的幕后之人，究竟是谁？」*

- **UI 主题**：烽火连天，各方势力
- **主界面背景**：各门派旗帜 + 战场远景
- **BGM 风格**：紧张急促，战意昂扬

### 🎭 新增内容

#### 新侠客登场

| 时间 | 内容 | 说明 |
|------|------|------|
| Day 35 | 新绝品侠客 ×2 | 扩展绝品阵容 |
| Day 40 | 限定联动活动 | 限时联动侠客登场（非永久卡池） |
| Day 45 | 新传说侠客 ×1 | 第三位传说 |
| Day 55 | 「觉醒」系统预告 | 暗示传说侠客觉醒机制 |

#### 武功池扩展

| 时间 | 内容 |
|------|------|
| Day 35 | 新绝品武功 ×3 |
| Day 40 | 联动限定武功 |
| Day 50 | 新神品武功 ×1 |

#### 活动日历

| 日期 | 活动 | 说明 |
|------|------|------|
| Day 31 | 赛季 2 开启 | 新赛季 + 赛季奖励更新 |
| Day 35-41 | 新绝品 UP 周活动 | 两位新绝品侠客轮换 UP |
| Day 40-50 | 「跨界论剑」联动活动 | 限时联动剧情 + 联动侠客/武功 |
| Day 45 | 传说 UP 活动 | 新传说侠客登场 |
| Day 50 | 「天下第一武道会」 | 全服大型赛事，跨服预演 |
| Day 60 | 第四幕结算 | 大型奖励 + 下阶段预告 |

#### 系统开放

| 系统 | 开放时间 | 说明 |
|------|----------|------|
| 联动活动系统 | Day 40 | 外部联动内容框架 |
| 限定卡池系统 | Day 40 | 限时 UP + 联动专属池 |
| 成就系统 | Day 45 | 里程碑成就 + 称号 |
| 赛季通行证 | Day 31 | 赛季任务 + 通行证奖励 |

---

## 七、第五幕：永恒江湖（Day 60+，月度循环）

### 📜 叙事主题

> *「江湖永远不会平静。每月都有新的英雄涌现，新的武功现世，新的传说诞生……」*

- 进入**月度赛季循环**，每月一个主题
- 不再有固定叙事推进，转为**周期性内容更新**

### 月度内容节奏

| 周次 | 固定内容 |
|------|----------|
| 第 1 周 | 新侠客/武功登场 + 限定 UP |
| 第 2 周 | 限时主题活动 |
| 第 3 周 | PVP 赛季中段冲刺 + 赛道任务 |
| 第 4 周 | 赛季结算 + 下赛季预告 |

### 月度赛季主题示例

| 月份 | 主题 | 特色 |
|------|------|------|
| 第 3 月 | 「四象归元」 | 四象阵法限时副本 |
| 第 4 月 | 「六脉神剑」 | 新传说侠客 + 攻略型活动 |
| 第 5 月 | 「华山论剑」 | 全服大型赛事 |
| 第 6 月 | 「江湖半载庆典」 | 大型周年庆活动 |

---

## 八、完整时间解锁配置表

### 8.1 侠客解锁时间线

```jsonc
// hero_timeline.json
[
  // 第一幕：江湖初现
  { "heroId": "hero_006", "unlockDay": 1, "narrative": "初入江湖" },
  { "heroId": "hero_005", "unlockDay": 1, "narrative": "市井小侠" },
  { "heroId": "hero_007", "unlockDay": 1, "narrative": "门派弟子" },
  { "heroId": "hero_008", "unlockDay": 1, "narrative": "行走镖师" },
  { "heroId": "hero_009", "unlockDay": 1, "narrative": "武林前辈" },
  { "heroId": "hero_010", "unlockDay": 1, "narrative": "隐居高人" },
  { "heroId": "hero_003", "unlockDay": 1, "narrative": "侠之大者" },

  // 第二幕：风云暗涌
  { "heroId": "hero_004", "unlockDay": 8, "narrative": "明教出山" },
  { "heroId": "hero_002", "unlockDay": 10, "narrative": "独孤传人" },

  // 第三幕：群雄逐鹿
  { "heroId": "hero_001", "unlockDay": 15, "narrative": "白云城主" },
  { "heroId": "hero_011", "unlockDay": 20, "narrative": "西域高手" },
  { "heroId": "hero_012", "unlockDay": 25, "narrative": "隐世剑圣" },

  // 第四幕：天下争锋
  { "heroId": "hero_013", "unlockDay": 35, "narrative": "待定" },
  { "heroId": "hero_014", "unlockDay": 35, "narrative": "待定" },
  { "heroId": "hero_015", "unlockDay": 45, "narrative": "待定" }
]
```

### 8.2 武功解锁时间线

```jsonc
// martial_timeline.json
[
  // 第一幕：Day 1 全部普品/良品/上品开放
  { "martialId": "martial_001", "unlockDay": 1 },
  { "martialId": "martial_002", "unlockDay": 1 },
  { "martialId": "martial_003", "unlockDay": 1 },
  { "martialId": "martial_004", "unlockDay": 1 },
  { "martialId": "martial_005", "unlockDay": 1 },
  { "martialId": "martial_006", "unlockDay": 1 },
  { "martialId": "martial_007", "unlockDay": 1 },

  // 第二幕：绝品武功
  { "martialId": "martial_008", "unlockDay": 8,  "narrative": "降龙十八掌重现" },
  { "martialId": "martial_009", "unlockDay": 10, "narrative": "独孤九剑现世" },

  // 第三幕：神品武功
  { "martialId": "martial_010", "unlockDay": 15, "narrative": "天外飞仙至高剑法" }
]
```

### 8.3 系统解锁时间线

```jsonc
// system_timeline.json
[
  // 第一幕
  { "systemId": "pve_normal",     "unlockDay": 1,  "requiredLevel": 1 },
  { "systemId": "signin",         "unlockDay": 1,  "requiredLevel": 1 },
  { "systemId": "gacha_hero",     "unlockDay": 1,  "requiredLevel": 2 },
  { "systemId": "gacha_martial",  "unlockDay": 1,  "requiredLevel": 3 },
  { "systemId": "deck_edit",      "unlockDay": 1,  "requiredLevel": 4 },
  { "systemId": "shop",           "unlockDay": 1,  "requiredLevel": 5 },

  // 第二幕
  { "systemId": "pvp",            "unlockDay": 12, "requiredLevel": 16 },
  { "systemId": "friends",        "unlockDay": 10, "requiredLevel": 18 },
  { "systemId": "daily_dungeon",  "unlockDay": 8,  "requiredLevel": 6 },

  // 第三幕
  { "systemId": "pvp_rank_all",   "unlockDay": 15, "requiredLevel": 16 },
  { "systemId": "pvp_season",     "unlockDay": 15, "requiredLevel": 20 },
  { "systemId": "rank",           "unlockDay": 18, "requiredLevel": 21 },
  { "systemId": "guild",          "unlockDay": 20, "requiredLevel": 28 },
  { "systemId": "guild_war",      "unlockDay": 28, "requiredLevel": 30 },

  // 第四幕
  { "systemId": "collab_event",   "unlockDay": 40, "requiredLevel": 10 },
  { "systemId": "achievement",    "unlockDay": 45, "requiredLevel": 15 },
  { "systemId": "battle_pass",    "unlockDay": 31, "requiredLevel": 10 }
]
```

### 8.4 活动时间线

```jsonc
// event_timeline.json
[
  // 第一幕
  { "eventId": "launch_7day",       "type": "daily",   "startDay": 1,  "endDay": 7,   "name": "开服七日礼" },
  { "eventId": "growth_mission_1",  "type": "growth",  "startDay": 1,  "endDay": 7,   "name": "新手成长任务" },
  { "eventId": "first_recharge",    "type": "limited", "startDay": 1,  "endDay": 7,   "name": "首充双倍" },

  // 第二幕
  { "eventId": "dark_current",      "type": "limited", "startDay": 8,  "endDay": 14,  "name": "暗流涌动" },
  { "eventId": "up_linghu",         "type": "gacha",   "startDay": 10, "endDay": 14,  "name": "令狐冲 UP" },

  // 第三幕
  { "eventId": "kunlun_tournament", "type": "season",  "startDay": 15, "endDay": 30,  "name": "昆仑论剑" },
  { "eventId": "up_ye_gucheng",     "type": "gacha",   "startDay": 15, "endDay": 21,  "name": "叶孤城 UP" },
  { "eventId": "heroes_gathering",  "type": "limited", "startDay": 22, "endDay": 28,  "name": "群英会" },
  { "eventId": "up_sword_saint",    "type": "gacha",   "startDay": 25, "endDay": 30,  "name": "剑圣 UP" },

  // 第四幕
  { "eventId": "season_2",          "type": "season",  "startDay": 31, "endDay": 60,  "name": "第二赛季" },
  { "eventId": "collab_event_1",    "type": "collab",  "startDay": 40, "endDay": 50,  "name": "跨界论剑" },
  { "eventId": "martial_tournament","type": "limited", "startDay": 50, "endDay": 58,  "name": "天下第一武道会" }
]
```

---

## 九、UI 展示设计

### 9.1 「即将开放」预览

未解锁的功能在界面上显示为**半透明 + 锁图标 + 倒计时**：

```
┌─────────────────────────┐
│  🔒 论剑场（PVP）        │
│  ─────────────────────  │
│  还需 5 天开放           │
│  ████████░░░░ 80%       │
│  [预览内容]              │
└─────────────────────────┘
```

### 9.2 江湖时间线面板

新增「江湖风云录」入口（主界面），展示完整时间线：

```
┌─────────────────────────────┐
│  📜 江湖风云录               │
│  ─────────────────────────  │
│                              │
│  ✅ 第一幕：江湖初现         │
│     Day 1-7 · 已完成        │
│                              │
│  ✅ 第二幕：风云暗涌         │
│     Day 8-14 · 已完成       │
│                              │
│  🔄 第三幕：群雄逐鹿 ← 当前  │
│     Day 15-30 · 进行中      │
│     ┌─ Day 20: 西域高手登场  │
│     ├─ Day 22: 群英会活动   │
│     └─ Day 25: 传说剑圣 UP  │
│                              │
│  🔒 第四幕：天下争锋         │
│     Day 31-60 · 12天后开放   │
│                              │
│  🔒 第五幕：永恒江湖         │
│     Day 60+ · 月度循环       │
└─────────────────────────────┘
```

### 9.3 卡池时间预告

在抽卡界面，未开放的卡池以「预告」形式展示：

```
┌─────────────────────────────┐
│  ┌─────────────────────┐    │
│  │ 🌟 传说卡池          │    │
│  │ 📅 15天后开放        │    │
│  │ 「传说侠客将登场……」  │    │
│  │ ██████░░░░░ 60%     │    │
│  └─────────────────────┘    │
│                              │
│  ┌─────────────────────┐    │
│  │ ⚔️ 神品武功池        │    │
│  │ 📅 15天后开放        │    │
│  └─────────────────────┘    │
└─────────────────────────────┘
```

### 9.4 主界面氛围变化

每幕切换时，主界面背景、BGM、色调同步变化，并有**过场动画**：

```
第一幕 → 第二幕：
  画面从竹林晨雾渐变为夕阳古道
  旁白：「七日已过，暗流涌动……」
  
第二幕 → 第三幕：
  画面从夕阳古道渐变为昆仑论剑台
  旁白：「群雄汇聚，论剑开始！」
  特效：金色剑光划过全屏
```

---

## 十、技术实现方案

### 10.1 服务端

#### 新增配置

```yaml
# server/config.yaml
server_launch_time: "2026-04-10T00:00:00+08:00"  # 开服时间

epoch:
  enabled: true
  # 各幕定义
  acts:
    - id: "act_1"
      name: "江湖初现"
      start_day: 1
      end_day: 7
      theme: "bamboo_forest"
    - id: "act_2"
      name: "风云暗涌"
      start_day: 8
      end_day: 14
      theme: "sunset_road"
    - id: "act_3"
      name: "群雄逐鹿"
      start_day: 15
      end_day: 30
      theme: "kunlun_peak"
    - id: "act_4"
      name: "天下争锋"
      start_day: 31
      end_day: 60
      theme: "battlefield"
    - id: "act_5"
      name: "永恒江湖"
      start_day: 61
      end_day: -1  # 永久
      theme: "eternal_jianghu"
```

#### 新增 API

```go
// GET /api/v1/epoch/status — 获取当前纪元状态
type EpochStatusResponse struct {
    LaunchTime     time.Time   `json:"launch_time"`
    CurrentDay     int         `json:"current_day"`
    CurrentAct     ActInfo     `json:"current_act"`
    NextAct        *ActInfo    `json:"next_act,omitempty"`
    UnlockedHeroes []string    `json:"unlocked_heroes"`
    UnlockedMartials []string  `json:"unlocked_martials"`
    UnlockedSystems []string   `json:"unlocked_systems"`
    ActiveEvents   []EventInfo `json:"active_events"`
    UpcomingEvents []EventInfo `json:"upcoming_events"`
}
```

```go
// GET /api/v1/epoch/timeline — 获取完整时间线
type TimelineResponse struct {
    Acts      []ActInfo     `json:"acts"`
    Heroes    []HeroUnlock  `json:"heroes"`
    Martials  []MartialUnlock `json:"martials"`
    Events    []EventInfo   `json:"events"`
    Systems   []SystemUnlock `json:"systems"`
}
```

### 10.2 客户端

#### 新增数据结构

```typescript
// EpochManager.ts
interface EpochConfig {
    launchTime: string;       // 开服时间 ISO
    acts: ActConfig[];
}

interface ActConfig {
    id: string;
    name: string;
    startDay: number;
    endDay: number;
    theme: string;
    narrative: string;
    bgImage: string;
    bgmPath: string;
}

class EpochManager {
    private launchTime: Date;
    private currentDay: number;
    private currentAct: ActConfig;
    
    /** 计算开服天数 */
    getDaysSinceLaunch(): number;
    
    /** 获取当前幕 */
    getCurrentAct(): ActConfig;
    
    /** 检查功能是否解锁（等级 + 时间双轨） */
    isUnlocked(systemId: string, playerLevel: number): {
        unlocked: boolean;
        reason?: string;
        remainingDays?: number;
        requiredLevel?: number;
    };
    
    /** 获取卡池可用品质上限 */
    getPoolQualityLimit(poolType: 'hero' | 'martial'): number;
    
    /** 获取即将开放的内容预告 */
    getUpcomingContent(days: number): UpcomingContent[];
}
```

#### 与现有系统的集成点

| 系统 | 集成方式 |
|------|----------|
| **UnlockManager** | 在 `isFeatureUnlocked()` 中叠加时间条件 |
| **GachaSystem** | 抽卡时检查品质上限，过滤未开放的卡池 |
| **ActivityManager** | 活动列表根据开服天数过滤 |
| **PvpPanel** | PVP 入口检查时间 + 等级双条件 |
| **ShopPanel** | 商品根据时间线动态显示/隐藏 |
| **MainPanel** | 主界面根据当前幕切换背景和 BGM |
| **HeroPanel** | 未开放侠客在图鉴中显示「即将登场」 |

---

## 十一、运营工具需求

### 11.1 时间线配置热更新

- 支持通过后台修改 `server_launch_time`
- 支持动态调整各阶段日期（紧急延迟/加速）
- 支持插入临时活动（不影响主时间线）

### 11.2 数据统计

| 指标 | 说明 |
|------|------|
| 各阶段活跃率 | 追踪每幕玩家留存变化 |
| 新卡池首日付费 | 新侠客登场当天的充值数据 |
| 活动参与率 | 各活动的参与/完成率 |
| 留存对比 | 有无时间线的 DAU/留存对比 |

---

## 十二、现有侠客重新分配

基于时间线，现有 5 个侠客的品质和登场时间调整如下：

| 原始分配 | 新分配 | 理由 |
|----------|--------|------|
| 叶孤城 传说(5) Day 1 | 传说(5) Day 15 | 传说不宜首日开放，移至第三幕高潮 |
| 令狐冲 绝品(4) Day 1 | 绝品(4) Day 10 | 绝品移至第二幕，制造期待感 |
| 郭靖 上品(3) Day 1 | 上品(3) Day 1 ✅ | 不变，上品适合首周 |
| 张无忌 绝品(4) Day 1 | 绝品(4) Day 8 | 绝品移至第二幕 |
| 韦小宝 良品(2) Day 1 | 良品(2) Day 1 ✅ | 不变，良品适合首周新手 |

**需要新增的侠客**（目前只有 5 个，需要补充到至少 12 个）：

| ID | 品质 | 登场时间 | 定位建议 |
|----|------|----------|----------|
| hero_006 | 凡品(1) | Day 1 | 新手初始侠客 |
| hero_007 | 良品(2) | Day 1 | 平衡型 |
| hero_008 | 良品(2) | Day 1 | 速度型 |
| hero_009 | 上品(3) | Day 1 | 防御型 |
| hero_010 | 上品(3) | Day 1 | 治疗型 |
| hero_011 | 绝品(4) | Day 20 | 第四幕扩展 |
| hero_012 | 传说(5) | Day 25 | 第四幕高潮 |
| hero_013 | 绝品(4) | Day 35 | 后续扩展 |
| hero_014 | 绝品(4) | Day 35 | 后续扩展 |
| hero_015 | 传说(5) | Day 45 | 月度循环首位 |

---

## 十三、实施优先级

### Phase 1：数据层（与 H5 迁移同步）

1. ✅ 新增 `hero_timeline.json`、`martial_timeline.json` 配置表
2. ✅ 服务端新增 `epoch` 配置和 API
3. ✅ 客户端新增 `EpochManager.ts`
4. ✅ `UnlockManager` 集成双轨解锁逻辑
5. ✅ `GachaSystem` 集成品质上限过滤

### Phase 2：UI 展示

6. 🔲 主界面背景/BGM 随幕切换
7. 🔲 江湖风云录面板
8. 🔲 卡池「即将开放」预告
9. 🔲 功能入口「未解锁」状态 + 倒计时
10. 🔲 幕切换过场动画

### Phase 3：运营工具

11. 🔲 后台时间线配置管理
12. 🔲 活动调度器
13. 🔲 数据埋点和统计

---

*文档版本：v1.0*  
*创建时间：2026-04-03*  
*状态：设计稿，待确认后实施*
