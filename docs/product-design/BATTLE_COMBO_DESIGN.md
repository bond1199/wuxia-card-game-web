# 武侠风云 — 战斗系统优化设计：连击链 + 弱点系统

> 版本：v1.0
> 日期：2026-04-07
> 状态：设计阶段
> 依赖：基于现有 BattleEngine / MartialEffect / BuffSystem 架构扩展

---

## 目录

- [1. 设计动机与目标](#1-设计动机与目标)
- [2. 连击链系统（Combo Chain）](#2-连击链系统combo-chain)
- [3. 弱点系统（Weakness System）](#3-弱点系统weakness-system)
- [4. 数据结构扩展](#4-数据结构扩展)
- [5. 客户端代码改动](#5-客户端代码改动)
- [6 服务端代码改动](#6-服务端代码改动)
- [7. UI/交互改动](#7-ui交互改动)
- [8. 配置表改动（武功/侠客）](#8-配置表改动武功侠客)
- [9. 平衡性分析与调参表](#9-平衡性分析与调参表)
- [10. 开发路线图](#10-开发路线图)

---

## 1. 设计动机与目标

### 1.1 当前问题诊断

经过全量代码审查，当前战斗系统的核心问题：

| 问题 | 具体表现 | 严重度 |
|------|----------|--------|
| **数值对撞** | 每回合 = 选武功 → 选目标 → 看伤害数字 → 结束。无战术决策深度 | 🔴 高 |
| **先手即胜** | SPD 最快的角色先出手，若无制衡机制，PVP 退化为"比速度" | 🔴 高 |
| **治疗稀缺** | 仅 1 个治疗武功（九阳神功），阵容构建单一化 | 🟡 中 |
| **内容消耗快** | 7 个 PVE 关卡，2 天可推完，后续无事可做 | 🟡 中 |

### 1.2 设计目标

引入两个轻量级但高影响力的战斗交互机制：

**连击链（Combo Chain）**
- 让"武功释放顺序"成为有意义的策略维度
- 玩家需要思考："我应该先减速他再打高伤害，还是直接 Rush？"
- 增加操作的满足感和技巧深度
- 不增加操作复杂度（仍然是选武功→选目标）

**弱点系统（Weakness System）**
- 给每个侠客一个明确的属性弱点，让阵容搭配和目标选择更有策略
- 解决"所有人打同一个最弱目标"的集火问题
- 让低速度/低血量的角色有机会发挥作用（因为他是某些敌人的克星）

### 1.3 设计约束

- **不改变现有回合制架构**：仍然是 3v3、速度排序、10 秒操作窗口
- **不引入新 UI 组件**：在现有 BattlePanel 内扩展提示信息即可
- **配置驱动**：所有数值通过 JSON 配置表控制，无需改代码即可调参
- **PVP 兼容**：连击和弱点的计算逻辑必须在客户端和服务端一致（服务端权威）

---

## 2. 连击链系统（Combo Chain）

### 2.1 核心概念

```
连击链 = 当本回合内，我方侠客按特定顺序释放武功时触发的额外效果

┌─────────────────────────────────────────────────────────────┐
│                    连击链示例                              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   链式：【减速】→【高伤】                                      │
│                                                             │
│   回合 3:                                                      │
│     令狐冲 先用「冰心诀」(减速)                               │
│     → 触发标记: 敌方处于"迟缓"状态                      │
│     然后令狐冲用「独孤九剑」(高伤害)                          │
│     → 连击判定: 迟缓 + 高伤 = ✅ "破绽连击"!              │
│     → 额外效果: 伤害 × 1.5 + 暴击率 +30%                    │
│                                                             │
│   链式：【减防】→【群攻】                                     │
│   链式：【中毒】→【引爆】                                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 设计原则

1. **每回合独立**：连击链不跨回合累积，避免记忆负担
2. **最多 2-3 步**：链越长越难触发，但奖励越高
3. **视觉反馈清晰**：连击成功时有明显的特效+文字提示
4. **AI 可执行**：AutoRelease 自动模式下也能触发连击（降低 AI 难度时）
5. **不是必须的**：不打连击也有正常伤害，连击是**奖励**而非门槛

### 2.3 连击链数据结构

```typescript
/** 连击链 ID */
type ComboChainId = string;

/** 连击条件类型 */
enum ComboTriggerType {
    /** 前一个技能施加了指定 Debuff */
    DEBUFF_STATE = 'debuff_state',      // 如: 敌方有[减速/中毒/防御下降]
    /** 前一个技能属于指定类型 */
    MARTIAL_TYPE_SEQUENCE = 'martial_type_seq', // 如: 控制类 → 伤害类
    /** 目标 HP 低于阈值 */
    LOW_HP_THRESHOLD = 'low_hp',           // 如: 目标 HP < 30%
    /** 我方有增益状态 */
    SELF_BUFF_STATE = 'self_buff_state',    // 如: 自身有[攻击上升]
}

/** 连击奖励类型 */
enum ComboRewardType {
    DAMAGE_MULTIPLIER = 'damage_multiplier',  // 伤害倍率 (如 x1.5)
    EXTRA_DAMAGE = 'extra_damage',           // 额外固定伤害
    CRIT_RATE_BONUS = 'crit_rate_bonus',       // 暴击率加成
    COOLDOWN_REDUCE = 'cooldown_reduce',      // 冷却缩减 (回合)
    AOE_SPREAD = 'aoe_spread',               // 单体变群体
    IGNORE_PARTIAL_RESIST = 'ignore_resist',    // 忽略部分抗性
}

/**
 * 连击链配置定义
 * 每条连击链代表一种"正确打法"
 */
interface ComboConfig {
    id: ComboChainId;                  // "combo_slow_damage"
    name: string;                      // "破绽连击"
    description: string;               // "对处于异常状态的敌人造成巨额伤害"
    
    /** 连击条件 */
    trigger: {
        type: ComboTriggerType;
        // 根据 type 不同，使用不同字段:
        requiredDebuffs?: BuffType[];        // DEBUFF_STATE: 需要的 Debuff 列表
        requiredSequence?: MartialType[];    // MARTIAL_TYPE_SEQ: 武功类型顺序
        hpThreshold?: number;              // LOW_HP: HP 百分比阈值
        requiredSelfBuffs?: BuffType[];    // SELF_BUFF_STATE: 自身需要的 Buff
    };
    
    /** 连击奖励 */
    reward: {
        type: ComboRewardType;
        value: number;                     // 奖励数值 (倍率/百分比/固定值)
    };
    
    /** 连击步数 (2-3) */
    steps: number;
    
    /** 视觉提示 */
    visualHint: {
        icon: string;                       // 特效图标路径
        text: string;                       // 浮动文字: "连击!!"
        color: string;                       // "#FF6600"
        screenShake?: boolean;                // 是否震屏
    };
    
    /** 品质限制 (高品质连击需要更难触发) */
    minQuality?: MartialQuality;
    
    /** 冷却 (同一条连击每 N 回合只能触发一次, 0=无冷却) */
    cooldownTurns?: number;
}
```

### 2.4 预设连击链表

以下为初始版本的 **12 条连击链**，覆盖主要战术模式：

#### 【伤害型连击】（4 条）

| ID | 名称 | 条件 | 奖励 | 步数 | 品质限制 |
|----|------|------|------|------|----------|
| `combo_slow_damage` | 破绽连击 | 敌方有[减速/命中下降] | 伤害×1.5 | 2 | 良品+ |
| `combo_def_break` | 破防连击 | 敌方有[防御下降] | 伤害×1.8 + 穿透+30% | 2 | 上品+ |
| `combo_dot_burst` | 引爆连击 | 敌方有[中毒/灼烧/流血] | 额外伤害=ATK×1.0 + DoT层数×200 | 2 | 上品+ |
| `combo_finish` | 终结连击 | 目标HP<30% | 伤害×2.0 + 必定暴击 | 1 | 良品+ |

#### 【控制型连击】（3 条）

| ID | 名称 | 条件 | 奖励 | 步数 | 品质限制 |
|----|------|------|------|------|----------|
| `combo_debuff_extend` | 痛苦连击 | 敌方已有 Debuff | Debuff 时长+2回 | 2 | 良品+ |
| `combo_aoe` | 乘势连击 | 先用群体伤害→再用单体 | 第二个伤害扩散到全体(50%伤害) | 2 | 上品+ |
| `combo_counter` | 反制连击 | 敌方有攻击增益 | 无视该增益 + 额外真实伤害 | 2 | 绝品+ |

#### 【生存型连击】（3 条）

| ID | 名称 | 条件 | 奖息 | 步数 | 品质限制 |
|----|------|------|------|------|----------|
| `combo_heal_boost` | 妙术连击 | 自身有[攻击上升]→治疗 | 治疗量×1.5 + 清除1个Debuff | 2 | 良品+ |
| `combo_shield` | 护盾连击 | 自身有防御增益→受击 | 获得护盾=MAX_HP×15% | 2 | 良品+ |
| `combo_revive` | 复活连击 | 队友阵亡→自身攻击 | 伤害×1.3 + 下回合速度+20% | 2 | 绝品+ |

#### 【特殊连击】（2 条）

| ID | 名称 | 条件 | 奖励 | 步数 | 品质限制 |
|----|------|------|------|------|----------|
| `combo_martial_type` | 武艺连击 | 控制类→伤害类 | 伤害×1.3 + 冷却-1 | 2 | 凡品+ |
| `combo_triple` | 三段连击 | 3个不同类型武功连续释放 | 伤害×2.0 + 全体获得Buff | 3 | 传说 |

### 2.5 连击判定流程

```
回合执行中（BattleEngine.executeRound 内）:

对于每个侠客的操作:
  1. 正常执行武功效果（MartialEffect.execute）
  2. 在 effect 应用后、冷却设置前:
     a. 记录本回合已触发的连击链 (Set<ComboChainId>)
     b. 遍历所有 ComboConfig:
        - 检查 trigger 条件是否满足
        - 检查 steps 是否匹配（记录本回合内该侠客已使用的武功序列）
        - 检查品质限制
        - 检查冷却
     c. 若匹配成功:
        - 应用 reward 效果（修改最终伤害/附加效果）
        - 标记 RoundResult 中新增 comboHit 字段
        - 发送 BATTLE_COMBO_HIT 事件（UI 播放特效）
```

### 2.6 连击结果数据结构扩展

```typescript
// === RoundResult 新增字段 ===
interface RoundResult {
    // ... 现有字段 ...
    
    /** 本回合触发的连击 */
    comboHits: Array<{
        chainId: ComboChainId;
        chainName: string;
        actorId: string;          // 触发者
        targetId: string;          // 承受者
        rewardType: ComboRewardType;
        rewardValue: number;      // 实际奖励值
        martialIds: string[];       // 参与连击的武功ID列表
    }>;
}
```

---

## 3. 弱点系统（Weakness System）

### 3.1 核心概念

```
每个侠客有一个"属性弱点"，对应 5 种基础属性之一：
  - HP 弱点（体质薄弱）→ 受到特定类型伤害 +25%
  - ATK 弱点（破绽外露）→ 受到特定类型伤害 +20%
  - DEF 弱点（防守疏忽）→ 受到特定类型伤害 +20%
  - SPD 弱点（反应迟钝）→ 被命中概率 +10%
  - CRIT 弱点（要害暴露）→ 被暴击率 +10%

┌───────────────────────────────────────────────────────────┐
│                    弱点分配示例                        │
├───────────────────────────────────────────────────────────┤
│                                                           │
│   李存昊 (凡品·村少): SPD弱点                              │
│   └→ 他的速度本来就低，被高速侠客克制是合理的             │
│                                                           │
│   东方不败 (绝品·教主): CRIT弱点                         │
│   └→ 他暴击率极高，但如果被打出暴击会更疼            │
│   → 这给了低速高攻角色反制他的机会！                   │
│                                                           │
│   苏若雪 (良品·医仙): ATK弱点                             │
│   └→ 她治疗不主输出，被高攻击角色克制                   │
│                                                           │
│   郭靖 (上品·大侠): DEF弱点                             │
│   └→ 血厚但防御可以被穿透型武功克制                 │
│                                                           │
└───────────────────────────────────────────────────────────�
```

### 3.2 弱点与武侠类型的映射

为了让弱点系统有意义且好理解，将**武侠类型**与**弱点属性**关联：

```
武功类型 → 克制的弱点属性:

  剑法 (Sword)     → 克制 DEF弱点  (穿甲!)
  拳法 (Fist)      → 克制 SPD弱点  (打断节奏!)
  掌法 (Palm)      → 克制 CRIT弱点 (压制要害!)
  轻功 (Lightness)  → 克制 ATK弱点  (以巧破力!)
  指法 (Finger)    → 克制 HP弱点   (点穴截脉!)
  内功 (Internal)  → 克制 CRIT弱点 (内力反噬!)
  刀法 (Blade)     → 克制 DEF弱点  (破防!)
  棍法 (Staff)     → 克制 SPD weakness  (扰乱心神!)
```

### 3.3 弱点伤害公式修正

```typescript
// === 当前伤害公式 (MartialEffect.execute) ===
baseDamage = stats.finalDamage * (1 - defReduction);

// === 加入弱点修正后的公式 ===
baseDamage = stats.finalDamage * (1 - defReduction);

// 新增: 弱点乘区
if (this.isWeakTo(defender, attacker)) {
    const weakMultiplier = this.getWeakMultiplier(attacker.weakness);
    baseDamage *= weakMultiplier;  // 通常 1.2 ~ 1.25
}

// 同时：如果攻击方的武功类型克制目标的弱点，暴击率额外 +10%
// （已在连击系统中体现）
```

### 3.4 弱点数据结构

```typescript
/** 弱点属性类型 */
export enum WeaknessType {
    HP_WEAK = 'hp_weak',         // 体质薄弱 (+25% 伤害)
    ATK_WEAK = 'atk_weak',       // 破绽外露 (+20% 伤害)
    DEF_WEAK = 'def_weak',       // 防守疏忽 (+20% 伤害)
    SPD_WEAK = 'spd_weak',       // 反应迟钝 (+10% 命中率)
    CRIT_WEAK = 'crit_weak',     // 要害暴露 (+10% 被暴击率)
}

/**
 * 弱点配置（属于 HeroConfig 的一部分，或独立配置表）
 */
interface WeaknessConfig {
    /** 侠客配置 ID */
    heroConfigId: string;
    
    /** 主弱点 (受伤害加成最大) */
    primaryWeakness: WeaknessType;
    primaryBonus: number;          // 默认 1.25
    
    /** 副弱点 (受伤害加成较小) */
    secondaryWeakness?: WeaknessType;
    secondaryBonus: number;       // 默认 1.10
    
    /** 弱点提示文案 (UI 展示用) */
    hint: string;                  // "体质薄弱"
}

/** 默认弱点分配规则 (自动生成或配置) */
const DEFAULT_WEAKNESS_MAP: Record<HeroQuality, WeaknessType[]> = {
    [HeroQuality.FAN]:     [WeaknessType.SPD_WEAK],           // 凡品: 速度弱
    [HeroQuality.LIANG]:   [WeaknessType.HP_WEAK, WeaknessType.ATK_WEAK],  // 良品: 双弱
    [HeroQuality.SHANG]:  [WeaknessType.ATK_WEAK, WeaknessType.DEF_WEAK], // 上品: 攻防弱
    [HeroQuality.JUE]:    [WeaknessType.CRIT_WEAK, WeaknessType.SPD_WEAK], // 绝品: 暴击弱
    [HeroQuality.CHUAN]:  [WeaknessType.DEF_WEAK],                   // 传说: 只有微弱
};
```

### 3.5 弱点的 UI 表现

```
战斗界面中，敌方侠客头像旁显示弱点图标:

  ┌─────────────┐
  │  👤 东方不败  │ ← 头像
  │  ⚡️ 要害弱   │ ← 弱点图标 + 文字提示
  │  HP ████████ │ ← 血条
  └─────────────┘

图标规范:
  HP弱点: 💔 (红心碎裂)
  ATK弱点: ⚔️ (剑刃断裂)
  DEF弱点: 🛡️ (盾牌碎裂)
  SPD弱点: 💨 (风旋加速)
  CRIT弱点: ⚡ (闪电劈中)

当使用克制武功攻击弱点目标时:
  - 数字飘字显示 "弱点!" 或 "克制!"
  - 伤害数字颜色变为橙色 (区别于普通白色/暴击红色)
```

---

## 4. 数据结构扩展

### 4.1 Constants.ts 新增枚举

```typescript
// ====== 新增: 连击相关 ======
export enum ComboTriggerType {
    DEBUFF_STATE = 'debuff_state',
    MARTIAL_TYPE_SEQUENCE = 'martial_type_seq',
    LOW_HP_THRESHOLD = 'low_hp',
    SELF_BUFF_STATE = 'self_buff_state',
}

export enum ComboRewardType {
    DAMAGE_MULTIPLIER = 'damage_multiplier',
    EXTRA_DAMAGE = 'extra_damage',
    CRIT_RATE_BONUS = 'crit_rate_bonus',
    COOLDOWN_REDUCE = 'cooldown_reduce',
    AOE_SPREAD = 'aoe_spread',
    IGNORE_PARTIAL_RESIST = 'ignore_resist',
}

// ====== 新增: 弱点相关 ======
export enum WeaknessType {
    HP_WEAK = 'hp_weak',
    ATK_WEAK = 'atk_weak',
    DEF_WEAK = 'def_weak',
    SPD_WEAK = 'spd_weak',
    CRIT_WEAK = 'crit_weak',
}

/** 武功类型 → 克制的弱点映射 */
export const MARTIAL_TYPE_TO_WEAKNESS: Record<string, WeaknessType> = {
    'sword': WeaknessType.DEF_WEAK,
    'fist': WeaknessType.SPD_WEAK,
    'palm': WeaknessType.CRIT_WEAK,
    'lightness': WeaknessType.ATK_WEAK,
    'finger': WeaknessType.HP_WEAK,
    'internal': WeaknessType.CRIT_WEAK,
    'blade': WeaknessType.DEF_WEAK,
    'staff': WeaknessType.SPD_WEAK,
};

/** 弱点伤害加成 */
export const WEAKNESS_DAMAGE_BONUS: Record<WeaknessType, number> = {
    [WeaknessType.HP_WEAK]: 1.25,
    [WeaknessType.ATK_WEAK]: 1.20,
    [WeaknessType.DEF_WEAK]: 1.20,
    [WeaknessType.SPD_WEAK]: 1.10,  // 命中率+10%，非伤害
    [WeaknessType.CRIT_WEAK]: 1.10,  // 暴击率+10%，非伤害
};
```

### 4.2 BattleData.ts 新增字段

```typescript
// === RoundResult 新增 ===
export interface RoundResult {
    round: number;
    damages: { ... }[];
    buffChanges: { ... }[];
    hpChanges: { ... }[];
    deaths: string[];
    
    // ====== 新增 ======
    /** 本回合连击列表 */
    comboHits: Array<{
        chainId: string;
        chainName: string;
        actorId: string;
        targetId: string;
        rewardType: string;
        rewardValue: number;
        martialIds: string[];
    }>;
}
```

### 4.3 MartialData.ts 新增字段

```typescript
// === MartialConfig 新增 ===
export interface MartialConfig {
    // ... 现有字段 ...
    
    // ====== 新增 ======
    /** 武功类型标签 (用于连击链的类型序列判定) */
    martialTag: MartialTag;  // 'control' | 'damage' | 'heal' | 'buff' | 'debuff'
    
    /** 克制的弱点属性 (用于弱点系统) */
    counterWeakness: WeaknessType;
}
```

### 4.4 HeroData.ts 新增字段

```typescript
// === HeroConfig 新增 ===
export interface HeroConfig {
    // ... 现有字段 ...
    
    // ====== 新增 ======
    /** 主弱点属性 */
    primaryWeakness: WeaknessType;
    
    /** 副弱点属性 (可选) */
    secondaryWeakness?: WeaknessType;
}
```

### 4.5 EventManager.ts 新增事件

```typescript
// ====== 新增事件 ======
static BATTLE_COMBO_HIT = 'battle_combo_hit';     // 连击触发
```

---

## 5. 客户端代码改动

### 5.1 新增文件：`ComboSystem.ts`

```
assets/scripts/battle/ComboSystem.ts
```

职责：管理连击链配置加载、连击判定逻辑、连击奖励应用。

核心接口：
```typescript
export class ComboSystem {
    /** 加载连击链配置表 (combos.json) */
    static loadConfigs(): void;
    
    /**
     * 判定单次操作是否触发连击
     * @param actor 行动方侠客
     * @param target 目标侠客
     * @param usedMartialIds 本回合已使用的武功 ID 序列
     * @param existingDebuffs 目标当前 Debuff 列表
     * @param triggeredChains 本回合已触发的连击 (Set)
     * @returns 触发的连击配置，null 表示未触发
     */
    static checkCombo(
        actor: BattleHero,
        target: BattleHero,
        usedMartialIds: string[],
        existingDebuffs: BuffType[],
        triggeredChains: Set<string>,
    ): ComboConfig | null;
    
    /**
     * 应用连击奖励到伤害结果上
     */
    static applyComboReward(
        result: MartialEffectResult,
        combo: ComboConfig,
    ): MartialEffectResult;
}
```

### 5.2 新增文件：`WeaknessSystem.ts`

```
assets/scripts/battle/WeaknessSystem.ts
```

职责：管理弱点配置、弱点判定、弱点伤害修正。

核心接口：
```typescript
export class WeaknessSystem {
    /**
     * 检查目标是否对攻击方有弱点
     * @param defender 防御方
     * @param attacker 攻击方
     * @param martialUsed 使用的武功
     * @returns 弱点信息 (null = 无弱点)
     */
    static getWeaknessInfo(
        defender: BattleHero,
        attacker: BattleHero,
        martialUsed: MartialConfig,
    ): { type: WeaknessType; bonus: number } | null;
    
    /**
     * 应用弱点伤害加成
     */
    static applyWeaknessBonus(
        damage: number,
        weaknessType: WeaknessType,
        bonus: number,
    ): number;
}
```

### 5.3 BattleEngine.ts 改动点

在 `executeRound()` 的操作循环内部（第 ~239-332 行），插入连击和弱点判定：

```typescript
// === 现有代码: 执行武功效果 ===
const effectResult = usedMartial.config.type === 'heal'
    ? MartialEffect.executeHeal(...)
    : MartialEffect.execute(...);

// ====== 新增: 弱点判定 ======
const weaknessInfo = WeaknessSystem.getWeaknessInfo(target, actor, usedMartial.config);
if (weaknessInfo) {
    effectResult.damage = WeaknessSystem.applyWeaknessBonus(
        effectResult.damage, weaknessInfo.type, weaknessInfo.bonus
    );
    effectResult.isWeaknessHit = true;  // 新增字段标记
}

// ====== 新增: 连击判定 ======
const usedMartialIdsThisRound = this._getUsedMartialIds(actor, roundResult);
const existingDebuffs = target.buffSystem.getDebuffTypes();
const combo = ComboSystem.checkCombo(
    actor, target, usedMartialIdsThisRound, existingDebuffs, this._triggeredCombos
);
if (combo) {
    ComboSystem.applyComboReward(effectResult, combo);
    roundResult.comboHits.push({ /* ... */ });
}
```

### 5.4 MartialEffect.ts 改动点

在 `execute()` 方法返回前，检查是否需要标记弱点命中：

```typescript
result.isWeaknessHit = false;  // 新增默认字段

// 在防御计算之后:
if (weaknessInfo) {
    result.damage = Math.floor(baseDamage * weaknessBonus);
    result.isWeaknessHit = true;
}
```

### 5.5 AutoRelease.ts 改动

AI 自动选择策略增强 — 优先尝试触发连击：

```typescript
// 在 evaluateScore() 中:
// 如果这个武功可以完成一条连击链，评分加权 +30%
if (this.canCompleteCombo(actor, martial, target, allMartials)) {
    score *= 1.3;
}
```

### 6. BattlePanel.ts UI 改动

1. **敌方侠客头像旁显示弱点图标**（小图标 + 文字标签）
2. **连击触发时播放浮动文字** ("连击!!" / "破绽!" / "克制!")
3. **伤害数字颜色区分**：
   - 白色 = 普通伤害
   - 红色 = 暴击
   - 橙色 = 弱点克制
   - 金色 = 连击奖励

---

## 6. 服务端代码改动

### 6.1 settle.go 改动点

在 `calculateTurnDamage()` 中，镜像客户端的连击和弱点逻辑：

```go
// 在 applyInstantDamage 之后:
// 1. 弱点判定
weakBonus := mgr.calculateWeaknessBonus(target, actor, martialCfg)
effectiveDamage = int(float64(effectiveDamage) * weakBonus)

// 2. 连击判定 (简化版: 只做 DEBUFF_STATE 和 MARTIAL_TYPE_SEQ)
comboBonus := mgr.checkComboBonus(room, actorID, targetID, action, result)
if comboBonus > 0 {
    effectiveDamage = int(float64(effectiveDamage) * comboBonus)
    
    // 记录连击信息到 TurnResult
    // (需要在 TurnResultData 中新增 ComboHits 字段)
}
```

### 6.2 protocol.go 新增字段

```go
// TurnResultData 新增
type TurnResultData struct {
    // ... 现有字段 ...
    
    // 新增: 连击列表
    ComboHits []ComboHitInfo `json:"combo_hits,omitempty"`
    // 新增: 弱点命中列表
    WeaknessHits []WeaknessHitInfo `json:"weakness_hits,omitempty"`
}

type ComboHitInfo struct {
    ChainID    string `json:"chain_id"`
    ChainName  string `json:"chain_name"`
    ActorID    string `json:"actor_id"`
    TargetID   string `json:"target_id"`
    RewardType string `json:"reward_type"`
    RewardValue float64 `json:"reward_value"`
    MartialIDs []string `json:"martial_ids"`
}

type WeaknessHitInfo struct {
    TargetID   string `json:"target_id"`
    WeakType  string `json:"weak_type"`
    Bonus     float64 `json:"bonus"`
}
```

---

## 7. UI/交互改动

### 7.1 战斗界面布局变化

```
改动前:
  敌方侠客区域:
  ┌─────────┐
  │ [头像]  │
  │ HP ████ │
  └─────────┘

改动后:
  ┌─────────────┐
  │ [头像] ⚡️ │  ← 新增弱点图标
  │ HP ██████ │
  │ 要害弱     │  ← 弱点文字
  └─────────────┘
```

### 7.2 连击反馈动画

```
连击触发时的动画序列 (时间轴):

T+0ms:   伤害数字飘出 (放大 1.5x, 金色边框)
T+0ms:   特效粒子爆发 (圆形扩散)
T+200ms: 浮动文字从伤害位置向上飘起: "连击!!"
T+200ms: 轻微震屏 (强度: 3)
T+500ms: 音效: "combo_success" (清脆的金属音 + 武功音效叠加)
T+600ms: 侠客头像短暂高亮 (金色光晕)
```

### 7.3 武功手牌区的连击提示

```
当玩家选择的武功可以与前一个武功形成连击时:

  [飞燕穿柳] [独孤九剑]
       ↑
  └── "配合前一招可触发【破绽连击】!"
  
  (显示在武功卡片上方的小字提示，帮助新手理解)
```

---

## 8. 配置表改动

### 8.1 新增 combos.json

```json
{
    "version": 1.0,
    "chains": [
        {
            "id": "combo_slow_damage",
            "name": "破绽连击",
            "description": "对处于异常状态的敌人造成巨额伤害",
            "trigger": {
                "type": "debuff_state",
                "requiredDebuffs": ["spd_debuff", "hit_debuff"]
            },
            "reward": {
                "type": "damage_multiplier",
                "value": 1.5
            },
            "steps": 2,
            "minQuality": 2,
            "cooldownTurns": 0,
            "visualHint": {
                "icon": "textures/combo/break.png",
                "text": "连击!!",
                "color": "#FF6600",
                "screenShake": true
            }
        },
        // ... 其余 11 条连击链
    ]
}
```

### 8.2 heroes.json 每个侠客新增字段

```json
{
    "id": "hero_001",
    "name": "李存昊",
    // ... 现有字段 ...
    "primaryWeakness": "spd_weak",
    "secondaryWeakness": null,
    "weaknessHint": "反应迟钝"
}
```

### 8.3 martials.json 每个武功新增字段

```json
{
    "id": "martial_001",
    "name": "无名剑法",
    // ... 现有字段 ...
    "martialTag": "damage",
    "counterWeakness": "def_weak"
}
```

---

## 9. 平衡性分析与调参表

### 9.1 连击平衡原则

| 参数 | 取值范围 | 影响 | 调参方向 |
|------|---------|------|---------|
| 伤害倍率 | 1.3~2.0 | 越高则连击太强 | 从 1.3 开始，观察测试 |
| 连击步数 | 2~3 | 太短容易触发，太难没人用 | 先只做 2 步 |
| 冷却回合 | 0~3 | 0=每回合都能触发可能过强 | 同一链条 3 回合冷却 |
| 品质限制 | 良品+/上品+ | 太早解锁会稀释策略深度 | 低品质链简单，高品质链强力 |

### 9.2 弱点平衡原则

| 参数 | 取值 | 影响 | 调参方向 |
|------|-----|------|---------|
| 主弱点加成 | 1.20~1.30 | 太高会让脆皮更脆 | 1.25 是甜点 |
| 副弱点加成 | 1.10~1.15 | 给双弱点角色更多压力 | 1.10 |
| 传说只有微弱 | 0 | 传说应该强 | 0 或极弱(1.05) |
| 武功类型克制 | +10% 命中/暴击 | 间接影响，主要是引导 | 合理 |

### 9.3 蒙特卡洛模拟预期

```
场景: 令狐冲(SPD125) vs 东方不败(SPD150, CRIT弱点)

当前（无连击无弱点）:
  - 东方不败先手 → 令狐冲承受高伤害
  - 令狐冲反击 → 伤害被东方不败的高DEF减免
  -> 东方不败大概率获胜 (约 65% 胜率)

加入弱点后:
  - 东方不败 CRIT弱点 → 令狐冲用掌法(CRIT克制) 暴击率+10%
  - 令狐冲用独孤九剑(DEF克制) 穿透+25%
  -> 令狐冲胜率提升至 ~48%（之前约 35%）

再加入连击后:
  - 令狐冲可以先减速(梯云纵)→再打高伤(独孤九剑)触发破绽连击 x1.5
  - 或: 令狐冲先降防(青萍剑)→再打必杀触发破防连击 x1.8
  -> 令狐冲胜率进一步提升至 ~55%
```

结论：两个系统结合后，**速度差不再是唯一决定因素**，策略选择可以弥补属性劣势约 10-20% 胜率。

---

## 10. 开发路线图

### Phase 1: 基础设施（预计 2-3 天）

| # | 任务 | 涉及文件 |
|---|------|---------|
| 1 | 新增 `Constants.ts` 枚举和常量 | Constants.ts |
| 2 | 新增 `ComboSystem.ts` 连击系统 | 新文件 |
| 3 | 新增 `WeaknessSystem.ts` 弱点系统 | 新文件 |
| 4 | 创建 `combos.json` 配置表 | assets/configs/ |
| 5 | 更新 `martials.json` 增加 tag/weakness 字段 | assets/configs/ |
| 6 | 更新 `heroes.json` 增加 weakness 字段 | assets/configs/ |
| 7 | 更新 `BattleData.ts` RoundResult 结构 | data/BattleData.ts |
| 8 | 更新 `MartialData.ts` MartialConfig 结构 | data/MartialData.ts |
| 9 | 更新 `HeroData.ts` HeroConfig 结构 | data/HeroData.ts |

### Phase 2: 核心集成（预计 2-3 天）

| # | 任务 | 涉及文件 |
|---|------|---------|
| 10 | BattleEngine.executeRound() 插入连击+弱点判定 | battle/BattleEngine.ts |
| 11 | MartialEffect.execute() 插入弱点伤害计算 | battle/MartialEffect.ts |
| 12 | AutoRelease.evaluateScore() 连击评分加权 | battle/AutoRelease.ts |
| 13 | EventManager 注册新事件 | core/EventManager.ts |
| 14 | BattlePanel UI: 弱点图标显示 | ui/panels/BattlePanel.ts |
| 15 | BattlePanel UI: 连击飘字+特效 | ui/panels/BattlePanel.ts |

### Phase 3: PVP 同步（预计 1-2 天）

| # | 任务 | 涉及文件 |
|---|------|---------|
| 16 | settle.go 镜像连击+弱点逻辑 | server/internal/pvp/settle.go |
| 17 | protocol.go 新增消息字段 | server/internal/pvp/protocol.go |
| 18 | PvPController.applyPvpTurnResult 解析新字段 | battle/PvPController.ts |

### Phase 4: 测试与调参（预计 2-3 天）

| # | 任务 |
|---|------|
| 19 | 编写单元测试 (ComboSystem/WeaknessSystem 各 5 个以上 case) |
| 20 | 手动战斗测试 (PVE 10 场, 检查连击触发频率) |
| 21 | 自动战斗测试 (验证 AI 能否合理触发连击) |
| 22 | PVP 对战测试 (双方都应能触发连击) |
| 23 | 根据测试结果调整 combos.json 参数 |
| 24 | 边界情况测试 (空 Debuff、无可用连击、多连击同时满足) |

### 总工期: 约 9-13 天

---

## 附录 A: 连击链完整配置表 (combos.json 完整版)

（见 combos.json 文件，包含全部 12 条连击链的详细参数）

## 附录 B: 14 位侠客弱点分配表

| 侠客 | 品质 | 主弱点 | 副弱点 | 设计理由 |
|------|------|--------|--------|----------|
| 李存昊 | 凡品 | SPD 弱点 | 无 | 村少反应慢，合理 |
| 林御史 | 良品 | HP 弱点 | ATK 弱点 | 文官体质差，被攻击容易受伤 |
| 铁捕头 | 良品 | ATK 弱点 | DEF 弱点 | 横行霸道但不耐打 |
| 苏若雪 | 良品 | ATK 弱点 | CRIT 弱点 | 医生不主输出 |
| 郭靖 | 上品 | DEF 弱点 | SPD 弱点 | 厚但笨重 |
| 黄蓉 | 上品 | SPD 弱点 | HP 弱点 | 敏捷但脆弱 |
| 萧峰 | 上品 | CRIT 弱点 | DEF 弱点 | 高输出但暴露要害 |
| 叶孤城 | 绝品 | SPD 弱点 | ATK 弱点 | 快剑但怕控制 |
| 东方不败 | 绝品 | CRIT 弱点 | HP 弱点 | 教主但被点穴克制 |
| 独孤求败 | 绝品 | DEF 弱点 | CRIT 弱点 | 剑神但防御有缝隙 |
| 张无忌 | 绝品 | ATK 弱点 | SPD 弱点 | 太极拳但破绽多 |
| 韦小宝 | 传说 | DEF 弱点 | 无 | 传说级几乎无弱点 (bonus 1.05) |
| 达摩祖师 | 传说 | CRIT 弱点 | HP 弱点 | 佛祖也怕点穴和毒 |

## 附录 C: 20 个武功 Tag 与弱点分配表

| 武功 | 类型 | Tag | 克制弱点 | 备注 |
|------|------|-----|----------|------|
| 劈柴刀法 | 即时伤害 | damage | DEF weak | 基础刀法 |
| 铁布衫 | 增益 | buff | CRIT weak | 基础内功 |
| 青萍剑法 | 即时伤害 | damage | DEF weak | 良品剑法 |
| 罗汉拳 | 即时伤害 | damage | SPD weak | 良品拳法 |
| 混元掌 | 即时伤害 | damage | CRIT weak | 上品掌法 |
| 梯云纵 | 增益(减益) | debuff | SPD weak | 良品轻功 |
| 独孤九剑 | 即时伤害 | damage | DEF weak | 上品剑法 |
| 降龙十八掌 | 即时伤害 | damage | CRIT weak | 上品掌法 |
| 凌波微步 | 增益(减益) | buff | ATK weak | 上品轻功 |
| 打狗棒法 | 即时伤害 | damage | SPD weak | 上品棍法 |
| 六脉神剑 | 即时伤害 | finger | HP weak | 上品指法 |
| 乾坤大挪移 | 增益 | buff | CRIT weak | 绝品内功 |
| 北冥神功 | 治疗 | heal | ATK weak | 绝品内功 |
| 万剑归宗 | 即时伤害(群) | damage | DEF weak | 绝品剑法 |
| 天魔琴音 | 延迟伤害(群) | debuff | SPD weak | 绝品音律 |
| 移花接玉 | 增益(反击) | buff | CRIT weak | 绝品特殊 |
| 不死印法 | 增益 | buff | DEF weak | 绝品秘术 |
| 战神图录 | 即时伤害 | damage | HP weak | 神品终极 |
| 天道无极 | 即时伤害(终极) | damage | CRIT weak | 神品终极 |
| 混沌初开 | 即时伤害(终极) | damage | DEF weak | 神品终极 |

---

> **文档结束**
>
> 版本：v1.0 | 作者：GameDesigner | 日期：2026-04-07
>
> 本文档随开发推进持续更新，所有 `[占位符]` 值应在集成测试前替换为实测数据。
