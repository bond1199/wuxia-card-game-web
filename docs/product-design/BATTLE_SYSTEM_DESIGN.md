# ⚔️ 战斗系统总体设计文档

> 版本：v1.0
> 创建日期：2026-04-07
> 状态：**已实施**
> 关联代码：
> - 核心引擎：`BattleEngine.ts`（633行）
> - 数据定义：`BattleData.ts` + `HeroData.ts`（属性计算）+ `MartialData.ts`
> - 子系统：`BuffSystem.ts`(7.6KB) / `ComboSystem.ts`(12.5KB) / `WeaknessSystem.ts`(8.4KB)
> - 武功效果：`MartialEffect.ts`
> - AI/自动：`AutoRelease.ts` / `AutoStrategy`
> - 控制器：`BattleController.ts` / `PvPController.ts`
> - 服务端：`battle_service.go`(9.1KB)
> - 关联设计：
>   - `BATTLE_COMBO_DESIGN.md` — 连击链+弱点详细机制
>   - `BATTLE_EXPANSION_DESIGN.md` — 扩展技术方案（副本/Boss/帮派战等引擎）

---

## 一、系统概述

战斗系统是武侠风云的**核心玩法循环引擎**，采用经典回合制战斗模式，融合了连击链、弱点克制、Buff 状态机三大策略维度。一套引擎同时支撑 PVE 和 PVP 两种对战模式，并通过子类化扩展出 Boss 战、帮派战、组队副本等多种变体。

### 设计哲学

1. **纯逻辑分离** — BattleEngine 不依赖任何 UI 或网络层，可独立运行和测试
2. **确定性随机** — 使用种子化伪随机数生成器（SeededRandom），支持战斗回放和服务端校验
3. **组合式深度** — 连击链 × 弱点 × Buff 三系统叠加，形成丰富的策略空间
4. **统一引擎、多模式扩展** — 基础引擎 + 6 种变体引擎（Boss/帮派/3v3/组队等）

---

## 二、架构全景

```
                    ┌─────────────────────────────────────┐
                    │         UI 层 (Controller)            │
                    │  BattleController / PvPController    │
                    │  DungeonController / BossController  │
                    │  GuildWarController / CoopDungeon...  │
                    └──────────────┬──────────────────────┘
                                   │  操作提交 / 结果展示
                    ┌──────────────▼──────────────────────┐
                    │        BattleEngine (核心)           │
                    │                                      │
                    │  ┌───────────┐  ┌─────────────────┐  │
                    │  │ComboSystem│  │ WeaknessSystem  │  │
                    │  │ (连击链)   │  │ (弱点克制)      │  │
                    │  └───────────┘  └─────────────────┘  │
                    │  ┌───────────────────────────────┐  │
                    │  │       BuffSystem              │  │
                    │  │  (DoT/HoT/Buff/Debuff 状态机)  │  │
                    │  └───────────────────────────────┘  │
                    │  ┌───────────┐  ┌─────────────────┐  │
                    │  │MartialEffect│ │ AutoRelease/AI  │  │
                    │  │(伤害计算)  │  │(自动战斗决策)   │  │
                    │  └───────────┘  └─────────────────┘  │
                    │  ┌───────────────────────────────┐  │
                    │  │     BattleRecorder (回放记录)   │  │
                    │  └───────────────────────────────┘  │
                    └──────────────────────────────────┘
                                   │
                    ┌──────────────▼──────────────────────┐
                    │          数据层 (Data)               │
                    │  HeroData / MartialData / BattleData │
                    │  calcHeroStats() / calcMartialStats()│
                    └──────────────────────────────────┘
```

---

## 三、战斗模式体系

### 3.1 模式枚举

```typescript
enum BattleMode {
    PVE = 'pve',   // 玩家 vs AI（主线/精英/副本/Boss）
    PVP = 'pvp',   // 玩家 vs 玩家（实时WebSocket对战）
}
```

### 3.2 引擎家族

| 引擎 | 文件 | 模式 | 特殊能力 |
|------|------|------|----------|
| **BattleEngine** | `BattleEngine.ts` | 基础 PVE/PVP | 回合流程、伤害计算、胜负判定 |
| **BossBattleEngine** | `BossBattleEngine.ts` | Boss 战 | 护盾、阶段切换、狂暴、多行动、召唤 |
| **GuildWarEngine** | `GuildWarEngine.ts` | 帮派 1v1 | 瑞士轮匹配、阵地积分、AI 防守策略 |
| **GuildWar3v3Engine** | `GuildWar3v3Engine.ts` | 帮派 3v3 | 三人阵容、阵地占领 |
| **CoopDungeonEngine** | `CoopDungeonEngine.ts` | 组队副本 | 多人贡献度、MVP 判定、防作弊校验 |

所有变体引擎均继承或复用 BattleEngine 的基础回合框架。

---

## 四、回合制流程

### 4.1 单回合执行顺序（5 步）

```
Round N 开始
    │
    ├── Step 1: DoT 结算（延迟伤害）
    │   遍历所有存活侠客 → buffSystem.tick()
    │   ├─ 应用持续伤害 (Poison/Burn/Ice 等)
    │   ├─ 应用持续治疗 (Regen/HealOverTime)
    │   └─ 清理过期 Buff → 记录 buffChanges
    │
    ├── Step 2: 行动执行（按速度排序）
    │   收集 playerActions + enemyActions
    │   按 SPD × speedModifier 降序排列
    │   依次执行每个 action:
    │   │
    │   ├─ 查找 actor(行动者) + target(目标) + martial(武功)
    │   ├─ MartialEffect.execute() → 计算伤害/治疗
    │   │
    │   ├─ 【连击链】ComboSystem.onMartialUsed()
    │   │   └─ 若触发 → damage += comboBonus
    │   │
    │   ├─ 【弱点】WeaknessSystem.checkWeakness()
    │   │   └─ 若命中 → damage += weaknessBonus
    │   │
    │   ├─ MartialEffect.applyEffect() → 扣血/回血
    │   ├─ 吸血处理 → actor HP += lifesteal
    │   ├─ 记录 damages[] + hpChanges[]
    │   ├─ 武功冷却设置 cooldownRemaining = CD
    │   └─ emit(BATTLE_ACTION) 事件
    │
    ├── Step 3: 冷却递减
    │   所有存活侠客的 equippedMartials[].cooldownRemaining--
    │   独门武功 cooldownRemaining--
    │
    ├── Step 4: 阵亡检查
    │   currentHp ≤ 0? → deaths[] + emit(BATTLE_DEATH)
    │
    ├── Step 5: 胜负判定
    │   ├─ 敌方全灭 → WIN ✅
    │   ├─ 我方全灭 → LOSE ❌
    │   ├─ round ≥ maxRounds(30)?
    │   │   ├─ 我方总HP > 敌方总HP → WIN
    │   │   ├─ 我方总HP < 敌方总HP → LOSE
    │   │   └─ 相等 → DRAW
    │   └─ 继续 → null（战斗未结束）
    │
    └── 返回 TurnSettleData { round, result, actions }
```

### 4.2 速度排序规则

```
行动顺序 = SPD × speedModifier (降序)

示例:
  侠客A: SPD=150, 无速度Buff  → 有效速度 150
  侠客B: SPD=120, 寒冰诀减速30% → 有效速度 84
  侠客C: SPD=180, 加速Buff+20%   → 有效速度 216

执行顺序: C(216) → A(150) → B(84)
```

> ⚠️ **PVP 先手优势问题**：详见 `PVP_FIRST_STRIKE_BALANCE_DESIGN.md`，当前纯速度排序无成本先后手已被识别为高优问题。

---

## 五、伤害公式体系

### 5.1 基础伤害公式

```
最终伤害 = BaseDamage × ComboMultiplier × WeaknessMultiplier × CritMultiplier

其中:
  BaseDamage = ATK × SkillMultiplier × (100 - DEF%) / 100
             × QualityMultiplier(品质系数)
             × AcupointBonus(穴位加成)
             ± RandomFactor(±5%浮动)

  ComboMultiplier:  由 ComboSystem 计算 (1.0 ~ 3.0+)
  WeaknessMultiplier: 由 WeaknessSystem 计算 (1.0 ~ 2.0)
  CritMultiplier: 暴击时 = 1.5 (默认), 否则 = 1.0
```

### 5.2 武功效果类型

| 类型 | 标识 | 效果 | 品质影响 |
|------|------|------|----------|
| 即时伤害 | `instant_damage` | 直接扣减目标 HP | 伤害量随品质提升 |
| 延迟伤害 | `delayed_damage` | 施加 DoT Buff | 持续时间/每跳伤害 |
| 治疗 | `heal` | 恢复自身 HP | 治疗量随品质提升 |
| 增益 | `buff` | 给自己/友方施加 Buff | Buff 时长/强度 |
| 减益 | `debuff` | 给敌方施加 Debuff | Debuff 时长/强度 |

### 5.3 品质影响参数

| 参数 | 普(PU) | 良(LIANG) | 优(YOU) | 绝(JUE) | 神(SHEN) |
|------|--------|-----------|----------|---------|-----------|
| 特效时长(s) | 0.6 | 0.8 | 1.2 | 1.8 | 2.5 |
| 悟道额外时长 | — | — | — | — | +0.4s |
| 穴位数量 | 1 | 2 | 3 | 5 | 8 |
| PVP 对方压缩比 | — | — | — | — | 0.7×(对方看到的效果缩短) |

### 5.4 属性计算

侠客属性通过 `calcHeroStats(hero, config)` 函数计算：

```typescript
// HeroData.ts 中的核心公式（简化）
function calcHeroStats(hero: HeroInstance, config: HeroConfig): HeroStats {
    return {
        hp:     baseHp * (1 + level * 0.08) + acupointHpBonus,
        atk:    baseAtk * (1 + level * 0.05) + acupointAtkBonus,
        def:    baseDef * (1 + level * 0.03) + acupointDefBonus,
        spd:    baseSpd + acupointSpdBonus,
        crit:   baseCrit + starCritBonus,
        resist: baseResist + acupointResistBonus,  // DoT 减免
    };
}
```

武功属性通过 `calcMartialStats(martial, config, heroAtk)` 计算——武功伤害基于侠客攻击力。

---

## 六、三大策略子系统

### 6.1 连击链系统 (ComboSystem)

**已有完整文档**：`BATTLE_COMBO_DESIGN.md`

| 要点 | 说明 |
|------|------|
| 触发条件 | 武功使用后检测是否形成连续招式链 |
| 加成范围 | x1.0 ~ x3.0+（链越长倍率越高） |
| 设计目的 | 鼓励玩家搭配互补武功，增加策略深度 |

### 6.2 弱点克制系统 (WeaknessSystem)

**已有完整文档**：`BATTLE_COMBO_DESIGN.md`（同一文档中）

| 要点 | 说明 |
|------|------|
| 触发条件 | 攻击方武功元素 vs 目标侠客属性克制关系 |
| 加成范围 | x1.0 ~ x2.0（克制时大幅增伤） |
| 信息博弈 | 攻击方可观察到目标弱点信息 |
| 设计目的 | 让阵容搭配和出招顺序更有战术意义 |

### 6.3 Buff 状态机 (BuffSystem)

```
Buff 生命周期:

  施加 → tick(每回合) → 到期移除
    ↓                      ↓
 叠加层数(max stack)    触发 onRemove 事件

Buff 分类:
├── DoT (持续伤害): Poison / Burn / Bleed
│   └─ 每回合造成固定%MaxHP伤害
│
├── HoT (持续治疗): Regen
│   └─ 每回合恢复固定值
│
├── Buff (增益):
│   ├── ATK↑ / DEF↑ / SPD↑ (属性增益)
│   └─ Shield (护盾，优先扣护盾不扣HP)
│
└── Debuff (减益):
    ├── ATK↓ / DEF↓ / SPD↓ (属性削弱)
    └── Silence (禁用特定武功)
```

关键 API：
- `buffSystem.tick()` — 回合触发，返回 `{ totalDamage, totalHeal, expired[] }`
- `buffSystem.getSpeedModifier()` — 获取速度修正系数（用于行动排序）
- `buffSystem.addBuff()` / `removeBuff()` — 手动管理

---

## 七、PVE vs PVP 差异

| 维度 | PVE | PVP |
|------|-----|-----|
| **操作来源** | 玩家手动 / 自动战斗(AutoStrategy) | 客户端提交，服务端校验重放 |
| **敌方行为** | AI (`getAIEnemyActions`, MAX_DAMAGE策略) | 对手真实操作 |
| **随机种子** | 客户端生成 `Date.now()` | 服务端下发（保证双方一致） |
| **操作时限** | 无限制 | **10 秒/回合**（超时自动跳过） |
| **结算方式** | 本地计算 | 服务端 `battle_service.go` 重放验证 |
| **网络协议** | HTTP RESTful | WebSocket 实时双向通信 |

### 7.1 自动战斗 AI 策略

```typescript
enum AutoStrategy {
    BALANCED = 'balanced',      // 均衡（PVE 默认）
    MAX_DAMAGE = 'max_damage',  // 最大伤害（敌方 AI 默认）
    SURVIVAL = 'survival',      // 生存优先
}
```

AI 决策逻辑 (`AutoRelease.decide`)：
1. 筛选可用武功（CD 就绪、MP/条件满足）
2. 根据 Strategy 选择目标：
   - BALANCED → 随机选择存活敌人
   - MAX_DAMAGE → 选择当前 HP 最高敌人（集火）
   - SURVIVAL → 选择威胁最大敌人
3. 优先使用高威力/有附加效果的武功

---

## 八、事件系统

战斗过程发出的事件（供 UI 层监听渲染）：

| 事件名 | 数据 | 触发时机 |
|--------|------|----------|
| `BATTLE_START` | `{ mode, playerHeroes, enemyHeroes }` | `engine.start()` |
| `BATTLE_ROUND_START` | `{ round, playerHeroes, enemyHeroes }` | 每回合开始前 |
| `BATTLE_ACTION` | `{ round, actor, target, martial, result }` | 每次武功释放后 |
| `battle_combo_hit` | `{ comboId, name, damage, chainLength }` | 连击触发时 |
| `battle_weakness_hit` | `{ weaknessType, displayText, finalDamage }` | 弱点命中时 |
| `BATTLE_DEATH` | `{ heroId, side }` | 任意侠客阵亡 |
| `BATTLE_ROUND_END` | `{ round, result, battleEnd }` | 每回合结束后 |
| `BATTLE_END` | `{ result, record }` | 战斗终止时 |

---

## 九、数据模型

### 9.1 战斗初始化参数

```typescript
interface BattleInitParams {
    mode: BattleMode;                          // PVE or PVP
    seed?: number;                              // 随机种子
    playerTeam: Array<{                         // 玩家阵容
        hero: HeroInstance;
        heroConfig: HeroConfig;
        martials: Array<{                       // 已装备武功列表
            martial: MartialInstance;
            martialConfig: MartialConfig;
        }>;
    }>;
    enemyTeam: Array<{ ... };                   // 敌方阵容（同结构）
    stageId?: string;                           // 关卡ID（PVE）
    maxRounds?: number;                         // 最大回合数（默认30）
    autoMode?: boolean;                         // 是否自动战斗
}
```

### 9.2 战斗中的侠客 (BattleHero)

```typescript
interface BattleHero {
    instanceId: string;
    configId: string;
    side: 'player' | 'enemy';
    stats: HeroStats;                  // { hp, atk, def, spd, crit, resist }
    currentHp: number;
    maxHp: number;
    equippedMartials: EquippedMartial[];
    buffSystem: BuffSystem;            // 每个侠客独立的状态机
    alive: boolean;                    // getter: currentHp > 0
}
```

### 9.3 战斗结果

```typescript
interface TurnSettleData {
    round: number;
    result: RoundResult;              // { damages[], buffChanges[], hpChanges[], deaths[], comboResults[] }
    playerActions: BattleAction[];
    enemyActions: BattleAction[];
}

enum BattleResult {
    WIN = 'win',
    LOSE = 'lose',
    DRAW = 'draw',
}
```

---

## 十、服务端集成

### 10.1 PVP 流程

```
[客户端] ←WebSocket→ [服务端 Hub]
    │
    ├─ 匹配请求 → Matchmaker.findOpponent()
    │
    ├─ 匹配成功 → 双方收到对手信息 + seed
    │
    ├─ 回合循环 (≤30回合):
    │   ├─ 客户端提交 actions (10秒内)
    │   ├─ 服务端 battle_service.replay():
    │   │   用相同 seed + 双方 actions 重放
    │   │   校验结果一致性
    │   └─ 广播 RoundResult 给双方
    │
    └─ 结算 → settle.go (积分/段位变更)
```

### 10.2 PVE 流程

```
[客户端] ←HTTP→ [服务端]
    │
    ├─ 进入关卡 → POST /api/v1/pve/enter
    │   返回: 敌方阵容配置 + seed
    │
    ├─ 本地执行 BattleEngine（纯客户端）
    │
    ├─ 结算 → POST /api/v1/pve/submit
    │   提交: actions[] + finalResult
    │   服务端可选校验
    │
    └─ 返回奖励
```

---

## 十一、已知问题与优化方向

### 🔴 高优先级

| # | 问题 | 来源文档 | 建议 |
|---|------|---------|------|
| 1 | **先手优势过大** | `PVP_FIRST_STRIKE_BALANCE_DESIGN.md` | 实施后手护盾/首回合衰减方案 |
| 2 | **PVP 服务端校验不足** | 代码审计 | 当前 settle.go 只做积分计算，缺少完整的 actions 重放校验 |
| 3 | **自动战斗 AI 过于简单** | 代码审查 | AutoRelease 只有 BALANCED/MAX_DAMAGE/SURVIVAL 三种硬编码策略 |

### 🟡 中优先级

| # | 优化方向 | 说明 |
|---|---------|------|
| 4 | **战斗动画系统** | 当前 BattlePanel 有基本飘字但缺少刀光/技能特效 |
| 5 | **战斗回放功能** | Recorder 已实现但缺 UI 播放器 |
| 6 | **战斗跳过** | 已通关关卡支持一键跳过（扫荡），需确认与 SweepDungeon 的整合 |
| 7 | **阵容推荐** | 进入战斗前根据敌方阵容给出建议 |
| 8 | **伤害数字显示优化** | 大数字用 K/M 后缀、暴击/弱点特殊颜色/字号 |

### 🟢 低优先级

| # | 优化方向 | 说明 |
|---|---------|------|
| 9 | **观战模式** | PVP 时好友可观战（只读视角） |
| 10 | **战斗日志导出** | JSON 格式战斗记录分享到社交平台 |
| 11 | **模拟器** | 战前沙盒模拟对阵结果（消耗少量体力） |

---

## 十二、配置参考

| 配置项 | 默认值 | 来源 |
|--------|--------|------|
| maxRounds (最大回合) | 30 | BattleEngine 构造函数 / config.go |
| turnTimeout (操作超时) | 10秒 | Constants.TURN_TIMEOUT / config.go |
| crit multiplier (暴击倍率) | 1.5x | MartialEffect 内部 |
| random factor (伤害浮动) | ±5% | Utils.SeededRandom |
| quality effect duration | 0.6~2.5s | Constants.MartialEffectDuration |
| pvp match timeout | 配置值 | config.go.PvpMatchTimeoutSec |

---

*本文档基于 BattleEngine(633行)、BattleData、BuffSystem/ComboSystem/WeaknessSystem 三个子系统、6 个变体引擎、以及 BattlePanel/PvPController 等控制器完整代码生成。是 BATTLE_COMBO_DESIGN.md（机制细节）和 BATTLE_EXPANSION_DESIGN.md（技术扩展）的总体补充。*
