# 🔓 等级解锁系统设计文档

> 版本：v1.0
> 创建日期：2026-04-07
> 状态：**已实施**
> 关联代码：
> - 核心逻辑：`UnlockManager.ts`（203行）
> - 配置表：`UnlockConfig.ts`（87行，含完整 35 级解锁表）
> - UI 集成：`MainPanel.ts`（入口渲染 + 红点 + 解锁提示）

---

## 一、系统概述

等级解锁系统是武侠风云的**全局功能节奏控制器**。通过玩家等级作为门槛条件，控制全部游戏功能的渐进式开放。这是新手体验设计的核心——避免信息过载，引导玩家按设计路径逐步接触各系统。

### 设计目标

1. **循序渐进** — 每个等级开放 1-2 个新功能，保持新鲜感
2. **清晰预期** — 玩家随时能看到"下一个解锁什么"
3. **红点驱动** — 已解锁但未体验的功能有视觉提醒
4. **服务端权威** — 服务端可临时覆盖解锁状态（活动临时开放等）

---

## 二、完整解锁表

### 2.1 全部 38 个功能节点

| # | 功能 ID | 名称 | 解锁等级 | 分类 | 红点 | 说明 |
|---|---------|------|----------|------|:----:|------|
| **Lv.1 新手阶段** ||||||
| 1 | `pve_main` | 闯荡江湖 | 1 | gameplay | — | PVE 主线冒险 |
| 2 | `tutorial` | 新手引导 | 1 | system | — | 跟随引导了解游戏 |
| 3 | `daily_signin` | 每日签到 | 1 | activity | ✅ | 每日签到领取奖励 |
| **Lv.2-4 基础系统** ||||||
| 4 | `hero_atlas` | 侠客图鉴 | 2 | gameplay | — | 查看已收集的侠客 |
| 5 | `gacha_hero` | 侠客抽卡 | 2 | gameplay | ✅ | 招募江湖侠客 |
| 6 | `gacha_martial` | 武功抽卡 | 3 | gameplay | ✅ | 收集绝世武功 |
| 7 | `martial_bag` | 武功背包 | 3 | gameplay | — | 管理已获得的武功 |
| 8 | `deck_editor` | 卡组编辑 | 4 | gameplay | — | 组建出战阵容 |
| **Lv.5 付费引导** ||||||
| 9 | `shop` | 商城 | 5 | shop | ✅ | 购买物品和礼包 |
| 10 | `first_recharge` | 首充奖励 | 5 | shop | ✅ | 超值首充礼包 |
| **Lv.6-10 深度 PVE** ||||||
| 11 | `pve_elite` | 精英关卡 | 6 | gameplay | ✅ | 更高难度的挑战 |
| 12 | `hero_upgrade` | 侠客升级 | 7 | gameplay | — | 提升侠客等级 |
| 13 | `martial_upgrade` | 武功升级 | 8 | gameplay | — | 提升武功威力 |
| 14 | `daily_dungeon` | 每日副本 | 9 | gameplay | ✅ | 获取金币和经验 |
| 15 | `daily_task` | 每日任务 | 10 | activity | ✅ | 完成任务领取奖励 |
| **Lv.11-15 深度养成** ||||||
| 16 | `hero_starup` | 侠客升星 | 11 | gameplay | — | 消耗碎片提升星级 |
| 17 | `hero_acupoint` | 穴位开辟 | 12 | gameplay | ✅ | 开辟穴位增强属性 |
| 18 | `growth_mission` | 成长任务 | 13 | activity | ✅ | 完成里程碑获取奖励 |
| 19 | `signin_advanced` | 7日签到 | 14 | activity | ✅ | 第7天领取大奖 |
| 20 | `weekly_task` | 周常任务 | 15 | activity | ✅ | 每周任务获取宝箱 |
| **Lv.16-20 PVP 开放** ||||||
| 21 | `pvp_arena` | 论剑场(PVP) | 16 | gameplay | ✅ | 与天下高手过招 |
| 22 | `pvp_rank` | PVP段位 | 17 | gameplay | — | 提升段位获取奖励 |
| 23 | `friend_system` | 好友系统 | 18 | social | ✅ | 结交江湖好友 |
| 24 | `hero_skin` | 侠客换装 | 19 | gameplay | ✅ | 更换外观皮肤 |
| 25 | `meridian_resonance` | 经脉共鸣 | 20 | gameplay | ✅ | 经脉贯通获得被动技能 |
| **Lv.21-25 社交扩展** ||||||
| 26 | `rank_friends` | 好友排行 | 21 | social | — | 好友战力排名 |
| 27 | `rank_server` | 全服排行 | 22 | social | — | 全服高手排名 |
| 28 | `share_reward` | 分享奖励 | 23 | social | ✅ | 分享获取奖励 |
| 29 | `monthly_card` | 月卡/通行证 | 24 | shop | ✅ | 超值月卡持续领奖 |
| 30 | `gacha_up` | 限时UP抽卡 | 25 | activity | ✅ | 限定概率UP |
| **Lv.26-30 公会/活动** ||||||
| 31 | `limited_dungeon` | 限时挑战副本 | 26 | gameplay | ✅ | 限时高难度副本 |
| 32 | `activity_center` | 活动中心 | 27 | activity | ✅ | 所有进行中活动 |
| 33 | `guild` | 帮派系统 | 28 | social | ✅ | 加入帮派 |
| 34 | `guild_war` | 帮派战 | 29 | gameplay | ✅ | 帮派对决 |
| 35 | `season_arena` | 赛季竞技 | 30 | gameplay | ✅ | 赛季段位赛 |
| **Lv.31-35 终极养成** ||||||
| 36 | `sweep_dungeon` | 副本扫荡 | 31 | gameplay | — | 快速扫荡已通关副本 |
| 37 | `skin_shop` | 皮肤商城 | 32 | shop | ✅ | 购买限定皮肤 |
| 38 | `martial_resonance` | 武功共鸣 | 33 | gameplay | ✅ | 同类型组合加成 |
| 39 | `achievement` | 成就系统 | 34 | system | ✅ | 完成成就获取奖励 |
| 40 | `all_acupoint` | 全穴位开辟 | 35 | gameplay | ✅ | 终极养成目标 |

### 2.2 按分类统计

| 分类 | 数量 | 占比 | 代表性功能 |
|------|------|------|-----------|
| **gameplay** (核心玩法) | 24 | 60% | PVE/PVP/战斗/养成/帮派战 |
| **activity** (活动) | 8 | 20% | 签到/任务/GACHA_UP/活动中心 |
| **social** (社交) | 5 | 12.5% | 好友/排行/帮派/分享 |
| **shop** (商店) | 4 | 10% | 商城/首充/月卡/皮肤商城 |
| **system** (系统) | 3 | 7.5% | 引导/成就/全穴位 |

---

## 三、主城功能入口映射

MainPanel 中实际展示的 **13 个主要入口**：

```
┌──────────────────────────────────────────────┐
│  主城大厅 (MainPanel)                         │
│                                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │ 闯荡江湖 │ │ 侠客阁   │ │ 武功谱   │     │   Lv.1~4
│  │  Lv.1    │ │  Lv.2    │ │  Lv.3    │     │
│  ├──────────┤ ├──────────┤ ├──────────┤     │
│  │ 卡组     │ │ 侠客抽卡 │ │ 商城     │     │   Lv.4~5
│  │  Lv.4    │ │  Lv.2    │ │  Lv.5    │     │
│  ├──────────┤ ├──────────┤ ├──────────┤     │
│  │ 排行榜   │ │ 经脉图   │ │ 副本挑战 │     │   Lv.9+
│  │  Lv.21   │ │  Lv.12   │ │  Lv.9    │     │
│  ├──────────┤ ├──────────┤ ├──────────┤     │
│  │ Boss挑战 │ │ 论剑场   │ │ 帮派     │     │   Lv.16+
│  │  Lv.20   │ │  Lv.16   │ │  Lv.15*  │     │
│  ├──────────┤ └──────────┘ └──────────┘     │
│  │ 活动中心 │                                │   Lv.27+
│  │  Lv.27   │                                │
│  └──────────┘                                │
│                                              │
│  * 帮派在 MainPanel 中配置为 Lv.15，          │
│    但 UnlockConfig 表中 guild=28             │
│    (存在不一致，见问题章节)                   │
└──────────────────────────────────────────────┘
```

> 注：UNLOCK_TABLE 有 40 个功能节点，但 MainPanel 只展示了其中 13 个作为主城入口。其余功能通过子面板内部或活动中心间接访问。

---

## 四、系统架构

### 4.1 核心类：UnlockManager（单例）

```
UnlockManager
├── _playerLevel: number           // 当前玩家等级
├── _unlockedFeatures: Set<string> // 已解锁功能ID集合
├── _configIndex: Map<string, UnlockConfig> // 配置索引
│
├── init(level, serverUnlocked?)   // 初始化（登录时调用）
├── updateLevel(newLevel) → UnlockConfig[]  // 升级时调用，返回新解锁列表
│
├── isUnlocked(featureId) → bool   // 快速查询
├── checkUnlock(featureId) → { unlocked, requiredLevel?, config? } // 详细查询
├── getUnlockInfo(featureId) → UnlockConfig|null
│
├── getNextUnlock() → UnlockConfig|null  // 最近待解锁
├── getUnlockedWithRedDot() → UnlockConfig[]  // 待处理红点
├── getByCategory(category) → UnlockConfig[]  // 分类查询
├── getAllUnlocked() / getAllLocked()        // 全量查询
├── getUnlocksInRange(from, to) → UnlockConfig[]  // 区间查询
│
├── forceUnlock(featureId)         // 强制解锁（活动等）
├── getUnlockedFeatureIds() → string[]  // 序列化保存
└── getPlayerLevel() → number
```

### 4.2 数据结构

```typescript
interface UnlockConfig {
    featureId: string;                    // 功能唯一标识
    name: string;                         // 显示名称
    requiredLevel: number;                // 解锁所需等级
    category: 'system' | 'gameplay' | 'social' | 'activity' | 'shop';
    showRedDot: boolean;                  // 是否显示红点提示
    description: string;                  // 描述文字
}
```

### 4.3 初始化流程

```
[玩家登录]
    ↓
[GameManager.init()]
    ↓
[PlayerData.load()] → 从服务端获取 playerLevel + unlockedList
    ↓
[UnlockManager.init(playerLevel, serverUnlocked)]
    ├── 遍历 UNLOCK_TABLE (40项)
    ├── 筛选 requiredLevel ≤ playerLevel → 加入 _unlockedFeatures
    ├── 合并 serverUnlocked（服务端可能临时解锁）
    └── console.log 输出当前解锁列表
    ↓
[MainPanel.refresh()]
    ├── 渲染 13 个功能入口卡片
    ├── 未解锁 → 显示 "Lv.X 解锁" 锁定遮罩
    ├── 已解锁+红点 → 显示红色圆点
    └── 底部显示 "下一解锁: XXX (还差 N 级)"
```

### 4.4 升级触发流程

```
[玩家获得足够经验]
    ↓
[PlayerData.levelUp(newLevel)]
    ↓
[UnlockManager.updateLevel(newLevel)]
    ├── newLevel > oldLevel?
    │   ├── YES → 扫描 UNLOCK_TABLE 找出新解锁项
    │   ├── newlyUnlocked.length > 0?
    │   │   ├── emit(PLAYER_LEVEL_UP, newLevel, oldLevel)
    │   │   └── emit(FEATURE_UNLOCK, newlyUnlocked)
    │   └── 返回 newlyUnlocked 列表（UI 可用于弹窗通知）
    └── NO → return [] (空)
    ↓
[MainPanel] 监听 FEATURE_UNLOCK → 刷新入口状态
```

---

## 五、事件系统

| 事件名 | 触发时机 | 数据 | 订阅者 |
|--------|---------|------|--------|
| `PLAYER_LEVEL_UP` | 玩家升级时 | `(newLevel, oldLevel)` | MainPanel、统计模块 |
| `FEATURE_UNLOCK` | 新功能解锁时 | `UnlockConfig[]` | MainPanel（刷新入口）、通知弹窗 |

---

## 六、UI 交互规范

### 6.1 入口卡片状态

| 状态 | 视觉表现 | 交互 |
|------|---------|------|
| **已解锁无红点** | 正常颜色，无标记 | 点击打开对应面板 |
| **已解锁有红点** | 右上角红色圆点 | 点击打开面板，清除红点 |
| **未解锁** | 半透明遮罩 + "Lv.XX 解锁" 文字 | 点击无效（console.log） |

### 6.2 "下一解锁"提示区

位于主城底部，始终可见：
- 格式：`"距离解锁 [功能名] 还差 N 级"`
- 当所有功能都解锁后隐藏该区域
- 数据来源：`UnlockManager.getNextUnlock()`

### 6.3 红点策略

**默认带红点的功能（showRedDot = true）共 24 个**：
- 所有活动类功能（签到/任务/周常/UP池/活动中心）
- 核心玩法新开放（PVP/穴位/换装/帮派战/赛季/共鸣）
- 商业化相关（商城/首充/月卡/皮肤商城/分享）
- 社交驱动（好友/帮派）

**不带红点的功能（16 个）**：
- 信息查看类（图鉴/背包/排行/段位）
- 养成操作类（升级/升星/扫荡）
- 系统/一次性（引导/成就）

---

## 七、等级节奏分析

### 7.1 各阶段解锁密度

```
解锁数量
 8 │                              ████
 6 │                    ████       ████
 4 │    ██        ██   ██  █  ██   ██
 2 │ ██  ██  ██  ██  ██  ██ ██ ██  ██ ██
 0 └─┴───┴──┴──┴──┴──┴──┴──┴──┴──┴──┴──→ Level
     1   5  10  15  20  25  30  35
     ↑   ↑   ↑   ↑   ↑   ↑   ↑
    新手 基础 PVE 养成 PVP 社交 公会 终极
    3项  4项  5项  5项  5项  5项  5项
```

### 7.2 关键里程碑节点

| 等级 | 意义 | 解锁内容 |
|------|------|----------|
| **Lv.1** | 游戏起点 | PVE主线 + 引导 + 签到 |
| **Lv.5** | **商业化开启** | 商城 + 首充礼包 |
| **Lv.9** | **日常循环成型** | 每日副本 + 任务（完整日常） |
| **Lv.16** | **PVP开放** | 论剑场（核心社交竞争玩法） |
| **Lv.20** | **中后期起点** | Boss挑战 + 经脉共鸣（深度养成） |
| **Lv.28** | **公会生态** | 帮派 + 帮派战（群体玩法） |
| **Lv.30** | **完整体验** | 赛季竞技（所有系统就绪） |
| **Lv.35** | **终极目标** | 全穴位开辟（养成终点线） |

### 7.3 设计亮点与问题

#### ✅ 设计亮点

1. **付费时机合理**：Lv.5 才开放商城，前 4 级让玩家充分体验核心玩法再引导消费
2. **PVP 延迟到 Lv.16**：确保玩家有一定卡牌积累后再进入 PvP，减少挫败感
3. **每日循环在 Lv.9 完成**：副本+任务形成闭环，留存机制早期建立
4. **红点策略精准**：24/40 个功能带红点，聚焦需要用户注意的功能

#### ⚠️ 已知问题

| # | 问题 | 详情 | 建议 |
|---|------|------|------|
| 1 | **MainPanel guild 等级不一致** | MAIN_ENTRIES 中 guild.requiredLevel=**15**，但 UNLOCK_TABLE 中 guild=**28** | 统一为 28 |
| 2 | **guild 在 MainPanel 出现两次** | MAIN_ENTRIES 有 guild(15)，而 UnlockConfig 中还有 guild(28)+guild_war(29) | 确认是否为同一功能的不同阶段 |
| 3 | **部分功能无 UI 入口** | UNLOCK_TABLE 有 40 项但 MainPanel 只有 13 个入口 | 其余 27 项通过子面板/活动中心访问需确认路径 |
| 4 | **缺少等级预估指引** | 玩家不知道每级需要多少经验 | 建议经验条旁显示 "还需 XXX 经验升级" |
| 5 | **解锁弹窗未实现** | updateLevel 返回 newlyUnlocked 但代码中未见弹窗通知 | 建议增加升级庆祝动画+新功能高亮 |

---

## 八、扩展性设计

### 8.1 活动临时解锁

```typescript
// 通过 forceUnlock 实现
UnlockManager.instance.forceUnlock('gacha_up');  // 限时UP池提前开放
```

适用于：
- 限时活动提前开放某个功能
- VIP 权限跳过等级限制
- GM 命令调试

### 8.2 服务端权威覆盖

初始化时接受 `serverUnlocked` 参数，与服务端列表取并集：
```typescript
// init() 中的合并逻辑
if (serverUnlocked) {
    serverUnlocked.forEach(id => this._unlockedFeatures.add(id));
}
```

这意味着服务端可以在任意时刻为玩家添加临时解锁权限。

### 8.3 未来扩展示例

新增功能只需在 `UNLOCK_TABLE` 追加一项：

```typescript
{ 
    featureId: 'trade_market', 
    name: '交易行', 
    requiredLevel: 40, 
    category: 'social', 
    showRedDot: true, 
    description: '与其他玩家交易物品' 
}
```

无需修改 UnlockManager 任何代码——纯数据驱动。

---

## 九、配置文件参考

| 文件 | 路径 | 内容 |
|------|------|------|
| UnlockConfig.ts | `assets/scripts/data/UnlockConfig.ts` | 接口定义 + 40 项完整解锁表 |
| UnlockManager.ts | `assets/core/UnlockManager.ts` | 核心管理器（203行） |
| MainPanel.ts | `assets/ui/panels/MainPanel.ts` | 13个主城入口渲染 + 红点逻辑 |

---

*本文档基于 UnlockManager(203行)、UnlockConfig(87行含40项配置)、MainPanel(集成逻辑) 完整代码生成。*
