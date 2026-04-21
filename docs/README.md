# 📚 武侠风云 — 项目文档索引

> 最后更新：2026-04-21
> 文档分类：**产品设计** | **技术设计**

---

## 📁 docs/product-design/ — 产品设计文档

游戏机制、数值平衡、内容规划、系统设计等面向玩法和体验的文档。

| 序号 | 文件名 | 说明 | 规模 |
|------|--------|------|------|
| 1 | `GAME_DESIGN.md` | 总体 GDD：游戏概述、核心循环、全系统概览 | ~21KB |
| 2 | `EPOCH_DESIGN.md` | 江湖纪元开服时间线（五幕叙事 + 双轨解锁） | ~25KB |
| 3 | `HERO_MARTIAL_EXPANSION.md` | 侠客武功补充设计（14侠客+21武功） | ~21KB |
| 4 | `BATTLE_COMBO_DESIGN.md` | 连击链+弱点战斗系统设计 | ~33KB |
| 5 | `ECONOMY_BALANCE_DESIGN.md` | 经济平衡优化（来源/汇/4大病灶方案） | ~37KB |
| 6 | `PVP_FIRST_STRIKE_BALANCE_DESIGN.md` | PVP先手优势问题诊断与平衡方案 | ~28KB |
| 7 | `GACHA_SYSTEM_DESIGN.md` | 抽卡/Gacha系统：双池保底概率模型 | ~18KB |
| 8 | `UNLOCK_SYSTEM_DESIGN.md` | 等级解锁系统：40功能节点节奏控制 | ~16KB |
| 9 | `SHOP_ECONOMY_SYSTEM_DESIGN.md` | 商店与经济体系：5分类18SKU货币流转 | ~22KB |
| 10 | `BATTLE_SYSTEM_DESIGN.md` | 战斗总体设计：回合流程/伤害公式/架构全景 | ~20KB |
| 11 | `GUILD_SYSTEM_DESIGN.md` | 帮派系统：基础功能+帮派战(1v1/3v3) | ~25KB |
| 12 | `SKIN_SYSTEM_DESIGN.md` | 皮肤系统：品质体系/获取途径/商城定价 | ~12KB |
| 13 | `HERO_MARTIAL_BASE_DESIGN.md` | 侠客武功基础：品质/属性计算/升星/穴位 | ~18KB |
| 14 | `PVP_SYSTEM_DESIGN.md` | PVP系统总体：匹配/段位/实时对战流程 | ~16KB |
| 15 | **`ACTIVITY_SYSTEM_DESIGN.md`** ⬆️ 新 | **活动中心：活动分类/状态/列表展示** | **~10KB** |
| 16 | **`DAILY_SIGNIN_DESIGN.md`** ⬆️ 新 | **每日签到与日常：7日循环/每日任务/每日副本** | **~12KB** |
| 17 | **`GROWTH_MISSION_DESIGN.md`** ⬆️ 新 | **成长任务：里程碑奖励/四类任务/进度追踪** | **~10KB** |
| 18 | **`RANK_SYSTEM_DESIGN.md`** ⬆️ 新 | **排行榜系统：好友/全服排行/段位展示** | **~10KB** |
| 19 | **`ACUPOINT_SYSTEM_DESIGN.md`** ⬆️ 新 | **穴位系统：12穴位/经脉共鸣/属性加成** | **~12KB** |
| 20 | **`BATTLE_PRESENTATION_DESIGN.md`** ⬆️ 新 | **战斗表现改造：策略可视化 + 武侠演出 + 分阶段落地** | **~16KB** |

### 阅读顺序建议

```
新手入门:  GAME_DESIGN.md → EPOCH_DESIGN.md → HERO_MARTIAL_EXPANSION.md
核心系统:  UNLOCK_SYSTEM_DESIGN.md → GACHA_SYSTEM_DESIGN.md → SHOP_ECONOMY_SYSTEM_DESIGN.md
战斗深挖:  BATTLE_SYSTEM_DESIGN.md → BATTLE_COMBO_DESIGN.md → BATTLE_PRESENTATION_DESIGN.md → BATTLE_EXPANSION_DESIGN.md (技术)
数值调优:  ECONOMY_BALANCE_DESIGN.md → PVP_FIRST_STRIKE_BALANCE_DESIGN.md
日常玩法:  ACTIVITY_SYSTEM_DESIGN.md → DAILY_SIGNIN_DESIGN.md → GROWTH_MISSION_DESIGN.md
```

---

## 📁 docs/technical-design/ — 技术设计文档

技术架构、代码实现、部署方案、工具指南等面向开发和工程的文档。

| 序号 | 文件名 | 说明 | 来源 |
|------|--------|------|------|
| 1 | `BATTLE_EXPANSION_DESIGN.md` | 战斗系统扩展技术方案（5模块完整版） | 项目根目录 |
| 2 | `LOGIN_OPTIMIZATION_SUMMARY.md` | 登录页技术优化总结（UI/动画/H5迁移） | 项目根目录 |
| 3 | `server-readme.md` | 后端服务技术 README（API/数据库/部署） | server/README.md |
| 4 | `AI_ART_PROMPTS.md` | AI 水墨风立绘 Prompt 生成指南 | assets/resources/ |
| 5 | `API_REFERENCE.md` | API完整技术文档：78个HTTP接口+WebSocket协议 | 新建 |
| 6 | **`NETWORK_LAYER_DESIGN.md`** ⬆️ 新 | **网络通信层：HttpClient/WsClient/协议定义** | **新建** |
| 7 | **`AUDIO_SYSTEM_DESIGN.md`** ⬆️ 新 | **音频系统：BGM/音效/品质音效/资源规范** | **新建** |
| 8 | **`PERFORMANCE_QUALITY_DESIGN.md`** ⬆️ 新 | **性能与画质：三档预设/自动选择/运行时降级** | **新建** |
| 9 | **`PLATFORM_ADAPTER_DESIGN.md`** ⬆️ 新 | **平台适配：微信/H5双平台抽象层** | **新建** |
| 10 | **`DATA_LAYER_DESIGN.md`** ⬆️ 新 | **数据存储层：12个数据类/配置表/服务端同步** | **新建** |
| 11 | **`BATTLE_PRESENTATION_V1_TASKS.md`** ⬆️ 新 | **战斗表现 V1 任务单：BattleScene 函数级拆解与落地顺序** | **新建** |
| 12 | **`BATTLE_SYSTEM_IMPLEMENTATION_V1.md`** ⬆️ 新 | **第一版战斗系统实现文档：H5 架构/PVE/PVP/阵容/联调约束** | **新建** |

> ⚠️ `server-readme.md` 和 `AI_ART_PROMPTS.md` 为副本，原始位置分别在 `server/README.md` 和 `assets/resources/AI_ART_PROMPTS.md`

---

## 📊 文档统计

| 类别 | 数量 | 总规模 | 覆盖领域 |
|------|------|--------|----------|
| 产品设计 | **20 个** | ~345 KB | GDD、纪元、内容、战斗、经济、PVP、抽卡、解锁、商店、帮派、皮肤、侠客基础、PVP总体、**⬆活动、签到、成长、排行、穴位、战斗表现** |
| 技术设计 | **12 个** | ~192 KB | 战斗技术、登录实现、后端架构、美术资源、API文档、**⬆网络、音频、性能、平台、数据层、战斗表现任务、战斗实现文档** |
| 差距分析 | **1 个** | ~8 KB  | 文档 vs 代码实现审计 |
| **合计** | **33 个** | **~549 KB** | 全栈覆盖 + 差距追踪 |

---

## ⚠️ 文档覆盖进度

详见 [`GAP_ANALYSIS.md`](./GAP_ANALYSIS.md) 完整报告。

**第一批补充完成 (2026-04-07)：**
- ✅ `GACHA_SYSTEM_DESIGN.md` — 双池保底概率模型
- ✅ `UNLOCK_SYSTEM_DESIGN.md` — 40功能节点等级节奏控制
- ✅ `SHOP_ECONOMY_SYSTEM_DESIGN.md` — 5分类18SKU商店经济体系
- ✅ `BATTLE_SYSTEM_DESIGN.md` — 战斗引擎架构/回合流程/伤害公式

**第二批补充完成 (2026-04-08 上午)：**
- ✅ `GUILD_SYSTEM_DESIGN.md` — 帮派基础+帮派战(1v1/3v3)
- ✅ `SKIN_SYSTEM_DESIGN.md` — 皮肤品质/获取途径/商城定价
- ✅ `HERO_MARTIAL_BASE_DESIGN.md` — 侠客武功品质/属性计算/升星/穴位
- ✅ `PVP_SYSTEM_DESIGN.md` — PVP段位/匹配/实时对战流程
- ✅ `API_REFERENCE.md` — 78个HTTP接口+WebSocket协议

**第三批补充完成 (2026-04-08 下午)：**
- ✅ `ACTIVITY_SYSTEM_DESIGN.md` — 活动中心分类/状态/列表
- ✅ `DAILY_SIGNIN_DESIGN.md` — 7日签到/每日任务/每日副本
- ✅ `GROWTH_MISSION_DESIGN.md` — 里程碑奖励/四类任务
- ✅ `RANK_SYSTEM_DESIGN.md` — 好友/全服排行/段位展示
- ✅ `ACUPOINT_SYSTEM_DESIGN.md` — 12穴位/经脉共鸣

**第四批补充完成 (2026-04-08 下午)：**
- ✅ `NETWORK_LAYER_DESIGN.md` — HttpClient/WsClient/协议
- ✅ `AUDIO_SYSTEM_DESIGN.md` — BGM/音效/资源规范
- ✅ `PERFORMANCE_QUALITY_DESIGN.md` — 三档画质/性能监控
- ✅ `PLATFORM_ADAPTER_DESIGN.md` — 微信/H5双平台抽象
- ✅ `DATA_LAYER_DESIGN.md` — 12个数据类/配置表

**第五批补充完成 (2026-04-17)：**
- ✅ `BATTLE_PRESENTATION_DESIGN.md` — 战斗表现改造：策略可视化/武侠演出/分阶段落地
- ✅ `BATTLE_PRESENTATION_V1_TASKS.md` — 战斗表现 V1 任务单：BattleScene 函数级拆解

**第六批补充完成 (2026-04-21)：**
- ✅ `BATTLE_SYSTEM_IMPLEMENTATION_V1.md` — 第一版战斗系统实现文档：H5 架构/PVE/PVP/阵容/联调约束

**文档覆盖率估算：约 97%（33文档 / ~34系统）**

### 剩余空白领域（优先级较低）
- 🔵 新手引导系统
- 🔵 邮件系统
- 🔵 好友/聊天系统
- 🔵 成就系统
- 🔵 赛季/版本系统

---

## 🔗 关联文档引用关系

```
GAME_DESIGN.md (总纲)
├── EPOCH_DESIGN.md          ← 开服时间线
├── HERO_MARTIAL_EXPANSION.md ← 内容扩充
│   └── HERO_MARTIAL_BASE_DESIGN.md ← 基础系统
├── UNLOCK_SYSTEM_DESIGN.md  ← 功能节奏控制（Lv.1~35）
├── GACHA_SYSTEM_DESIGN.md   ← 抽卡概率模型（双池保底）
├── SHOP_ECONOMY_SYSTEM_DESIGN.md ← 商店经济体系
│   └── ECONOMY_BALANCE_DESIGN.md ← 经济平衡
├── BATTLE_SYSTEM_DESIGN.md  ← 战斗总体架构
│   ├── BATTLE_COMBO_DESIGN.md ← 连击链+弱点机制
│   ├── BATTLE_PRESENTATION_DESIGN.md ← 战斗表现改造
│   │   ├── [tech] BATTLE_PRESENTATION_V1_TASKS.md ← V1任务拆解
│   │   ├── [tech] BATTLE_SYSTEM_IMPLEMENTATION_V1.md ← 当前实现状态
│   │   └── [tech] BATTLE_EXPANSION_DESIGN.md ← 技术扩展
│   └── PVP_FIRST_STRIKE_BALANCE_DESIGN.md ← PVP平衡
│       └── PVP_SYSTEM_DESIGN.md ← PVP总体设计
├── GUILD_SYSTEM_DESIGN.md   ← 帮派系统
├── SKIN_SYSTEM_DESIGN.md    ← 皮肤系统
├── ACUPOINT_SYSTEM_DESIGN.md ← 穴位系统
├── ACTIVITY_SYSTEM_DESIGN.md ← 活动中心
│   ├── DAILY_SIGNIN_DESIGN.md ← 每日签到/任务/副本
│   └── GROWTH_MISSION_DESIGN.md ← 成长任务
├── RANK_SYSTEM_DESIGN.md    ← 排行榜
└── [tech] 技术文档系列
    ├── API_REFERENCE.md     ← API 完整清单
    ├── NETWORK_LAYER_DESIGN.md ← 网络通信层
    ├── AUDIO_SYSTEM_DESIGN.md ← 音频系统
    ├── PERFORMANCE_QUALITY_DESIGN.md ← 性能画质
    ├── PLATFORM_ADAPTER_DESIGN.md ← 平台适配
    ├── DATA_LAYER_DESIGN.md ← 数据存储层
    ├── BATTLE_SYSTEM_IMPLEMENTATION_V1.md ← 战斗实现文档
    └── LOGIN_OPTIMIZATION_SUMMARY.md ← H5迁移
        └── server-readme.md ← 后端配套
```

---

## 📁 docs/GAP_ANALYSIS.md — 差距分析报告

文档 vs 代码实现的完整审计（2026-04-07），含优先级建议。

---

*本文档由文档补充流程自动更新。*
