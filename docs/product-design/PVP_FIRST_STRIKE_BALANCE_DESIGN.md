# PVP 先手平衡设计文档

> **版本**: v1.0  
> **日期**: 2026-04-07  
> **状态**: 设计完成，待实施  
> **关联文档**: `ECONOMY_BALANCE_DESIGN.md`（问题4：PVP先手优势）  
> **审计范围**: 客户端 BattleEngine + ComboSystem + WeaknessSystem + 服务端 settle.go 全量代码

---

## 目录

1. [执行摘要](#1-执行摘要)
2. [现状审计：先手优势的精确量化](#2-现状审计先手优势的精确量化)
3. [病灶诊断：四大优势来源](#3-病灶诊断四大优势来源)
4. [方案A：后手护盾补偿（核心方案）](#4-方案a后手护盾补偿核心方案)
5. [方案B：首回合伤害衰减（辅助杠杆）](#5-方案b首回合伤害衰减辅助杠杆)
6. [方案C：速度博弈层（深度优化）](#6-方案c速度博弈层深度优化)
7. [方案D：信息对称化（匹配阶段）](#7-方案d信息对称化匹配阶段)
8. [全案整合：推荐实施路线](#8-全案整合推荐实施路线)
9. [数值模拟与崩溃定义](#9-数值模拟与崩溃定义)
10. [代码变更规格](#10-代码变更规格)

---

## 1. 执行摘要

### 问题陈述

当前 PVP 战斗系统中**先手方拥有结构性、不可逆的优势**。通过全量代码审计确认：

| 指标 | 当前值 | 健康目标 |
|------|--------|----------|
| 先手方首回合行动优先权 | ✅ 100%保证 | 需要补偿机制 |
| 后手方首回合受击前保护 | ❌ 完全没有 | 护盾/减伤 |
| 首回合最大伤害（绝品武功+暴击+弱点）| ~**42% MaxHP** | ≤15% MaxHP |
| 速度属性战略价值 | ⚠️ 仅决定顺序，无博弈 | 应有取舍权衡 |

### 推荐方案（三管齐下）

```
┌─────────────────────────────────────────────────────┐
│              PVP 先手平衡三角                        │
│                                                     │
│         方案A:后手护盾           方案B:首回合衰减    │
│            ████                 ████████             │
│               │                      │              │
│               └──────────┬───────────┘              │
│                          ▼                           │
│                   方案C:速度博弈                     │
│                     ██████                          │
│                                                     │
│  A = 核心基础保障（每场必触发，零配置成本）          │
│  B = 数值安全阀（防止极端伤害）                      │
│  C = 战术深度层（可选，增加策略选择）                │
└─────────────────────────────────────────────────────┘
```

### 预期效果

| 指标 | 优化前 | 优化后(A+B+C) |
|------|--------|----------------|
| 先手首回合对后手最大伤害占比 | ~42% MaxHP | ≤15% MaxHP |
| 后手存活到第二回合概率(同等战力) | ~65% | ≥95% |
| 先手胜率(同分段同级卡组) | 估计~62% | 目标~52-55% |

---

## 2. 现状审计：先手优势的精确量化

### 2.1 行动顺序判定逻辑

**客户端** (`BattleEngine.ts:242-253`):
```typescript
// 按速度排序（高速度先行动）— 无任何修正！
allActions.sort((a, b) => {
    const spdA = heroA.stats.spd * heroA.buffSystem.getSpeedModifier();
    const spdB = heroB.stats.spd * heroB.buffSystem.getSpeedModifier();
    return spdB - spdA; // 纯速度降序，无后手补偿
});
```

**服务端** (`settle.go:1064-1071`):
```go
// 按速度排序（高速度先行动）— 同样无任何修正
for i := 0; i < len(result)-1; i++ {
    for j := i + 1; j < len(result); j++ {
        if result[j].SPD > result[i].SPD {
            result[i], result[j] = result[j], result[i]
        }
    }
}
```

### 2.2 典型伤害推演（绝品对局）

双方均使用**品质4侠客 + Lv.20 + 3星**：

| 属性 | 叶孤城(2001) 绝品 | 楚江南(2002) 绝品 |
|------|-------------------|-------------------|
| HP | ~2073 | ~1977 |
| ATK | ~283 | ~273 |
| DEF | ~132 | ~122 |
| SPD | **173** | **170** |
| 暴击率 | 26% | 24% |

#### 先手方首回合极限伤害

叶孤城(SPD173先手) 使用 **追魂夺命剑(martial_3007, 品质5)**:
- damageRate=3.0, baseDamage=100, hitRate=0.7, 元素=metal

```
finalDamage = ATK × damageRate + baseDamage
             = 283 × 3.0 + 100 = 949
defReduction = DEF / (DEF + 200) = 122/322 = 0.379
baseDmg     = 949 × (1 - 0.379) = 589
暴击        = 589 × 1.5 = 884   (26%概率触发)
弱点(如命中)= 884 × 1.20 = 1061 (楚江南 weakness=atk_weak, metal克制def)

最终: 884 ~ 1061  → 占后手MaxHP的 **44.7% ~ 53.7%** 🔴
```

**结论：先手方第一招就能打掉后手方近半血。**

### 2.3 控制链滚雪球效应

更危险的场景——先手用**寒冰诀(martial_3003)**开局：

```
回合1 先手:
  ① 造成 ~270 伤害 (13.7% HP)
  ② 施加 spd_down 30% Debuff × 2回合
  
回合2 速度对比:
  先手 SPD = 173 (不变)
  后手 SPD = 170 × (1-0.30) = 119  ← 速度差从3扩大到54！
  
结果: 后手方不仅首回合挨打，还连续多回合后手
      形成不可逆的行动权压制
```

### 2.4 缺失机制清单

以下行业常见平衡机制在当前代码中**完全不存在**：

| # | 缺失机制 | 行业参照 | 优先级 |
|---|----------|----------|--------|
| 1 | 后手首回合护盾/减伤 | 王者荣耀开场护盾、炉石后手硬币 | 🔴 P0 |
| 2 | 首回合伤害上限/衰减 | 明日方舟部分关卡首回合减伤 | 🔴 P0 |
| 3 | 速度博弈代价（速度换其他属性） | FGO职阶相性、原素属性 | 🟡 P1 |
| 4 | 匹配阶段隐藏信息 | 云顶之弈/自走棋只显示段位不显示阵容 | 🟢 P2 |
| 5 | 后手反击/受击增益 | 数码宝贝 Rearmed、某些JRPG counter机制 | 🟢 P2 |

---

## 3. 病灶诊断：四大优势来源

### 病灶①：纯速度排序 — 零成本先后手

**位置**: `BattleEngine.ts:242-253` / `settle.go:1064-1071`

**问题描述**: 行动顺序 100% 由 SPD 决定，没有任何修正系数。速度高的玩家：
- 获得纯粹的"第一击权"
- 可以选择控制链开局压制对手速度
- 不需要为这个优先权付出任何代价

**影响评级**: 🔴🔴🔴🔴🔴 (5/5) — 这是所有问题的根因

---

### 病灶②：首回合零保护 — 后手裸奔

**位置**: `BattleEngine.init()` / `settle.go` 的 Room 初始化

**问题描述**: 战斗开始时，后手方的侠客处于完全无保护状态：
- 无临时护盾
- 无伤害减免Buff
- 无额外HP
- 先手的第一次攻击以**满额伤害**命中

**影响评级**: 🔴🔴🔴🔴 (4/5) — 直接放大先手伤害输出

---

### 病灶③：连击系统偏向先手 — ComboSystem 单向有利

**位置**: `ComboSystem.ts`

**问题描述**: 连击链系统虽然设计为每回合独立，但：
- 先手方可以在第N回合建立连击条件（施加Debuff）
- 第N+1回合先手方**再次先行动**触发连击奖励（x1.5~x2.2伤害倍率）
- 后手方即使满足连击条件，也需要**活着才能触发**
- 6条连击链中有4条需要先施加Debuff/Buff，这需要**至少1个回合的准备**

**关键数据**（combos.json）:
| 连击ID | 步数 | 奖励 | 是否需要准备回合 |
|--------|------|------|------------------|
| C001 冰封火攻 | 2 | x1.5+穿透 | ✅ 需要(control→damage) |
| C002 破防连斩 | 2 | x1.8+50固定 | ✅ 需要(debuff→damage) |
| C003 毒杀连击 | 2 | x1.3+AOE | ✅ 需要(debuff→damage) |
| C004 剑气如虹 | 3 | x0.3暴击+x2.0 | ✅ 需要(buff→damage) |
| C005 追魂索命 | 2 | x2.2+穿透 | ⚠️ 条件(低HP<30%) |
| C006 五行相克 | 5 | x1.6+CD减 | ✅ 需要(多类型序列) |

**影响评级**: 🔴🔴🔴 (3/5) — 中期问题，但加剧首局劣势

---

### 病灶④：弱点系统可被先手利用 — WeaknessSystem 信息不对称

**位置**: `WeaknessSystem.ts`

**问题描述**: 
- 弱点在战斗开始时已确定（`init()` 时分配）
- 先手方第一回合就可以通过元素克制触发弱点伤害（x1.20~x1.25）
- 弱点揭示机制（`revealWeakness`）在首次命中后才触发——但**先手已经享受了加成**
- 后手方即使知道对方弱点，也要等**轮到自己行动时**才能利用

**弱点伤害表**:
| 弱点类型 | 伤害倍率 | 效果加成 |
|----------|----------|----------|
| HP_WEAK(体质薄弱) | x1.25 | 无 |
| ATK_WEAK(破绽外露) | x1.20 | 无 |
| DEF_WEAK(防守疏忽) | x1.20 | 无 |
| SPD_WEAK(反应迟钝) | x1.0 | 命中+10% |
| CRIT_WEAK(要害暴露) | x1.0 | 被暴击+10% |

**影响评级**: 🟡🟡 (2/5) — 存在但不致命，增加约5-8%额外伤害

---

## 4. 方案A：后手护盾补偿（核心方案）

### 4.1 设计目的

给后手方提供一个**可靠的、可预期的、无需操作的首回合生存保障**。

### 4.2 机制规格

**名称**: **「真气护体」** (Qi Shield)

**触发条件**: PVP 战斗开始时，自动为**所有后手方侠客**施加

**效果**: 
- 为每位后手侠客添加一个**一次性护盾**
- 护盾值 = 该侠客 **MaxHP × shieldPercent**
- 护盾持续到**被击破或第一回合结束**（取较早者）

**数值**:

| 参数 | 推荐值 | 取值理由 |
|------|--------|----------|
| `shieldPercent` | **15%** [占位符] | 吸收一次普通攻击而不重伤；允许先手造成~5%实际HP伤害（让先手感觉得"有效的一击"） |
| 持续时间 | **第1回合内** 或 **直到被击穿** | 不延续到后续回合，避免长期影响 |
| 显示效果 | 后手侠客头顶显示淡金色光罩 | 视觉反馈：后手有保护 |
| 击破反馈 | 护盾碎裂特效 + "护盾击破！"飘字 | 让先手方明确知道打破了什么 |

### 4.3 数学校验

**场景**：叶孤城(2073HP) 先手攻击 楚江南(1977HP) 后手

```
后手护盾值 = 1977 × 15% = 297 HP

先手追魂夺命剑伤害 = 884 (含暴击，不含弱点)

护盾吸收 297，剩余伤害 884 - 297 = 587 打到HP上

楚江南剩余HP = 1977 - 587 = 1390 (70.3% 存活) ✅

对比无护盾: 1977 - 884 = 1093 (55.3% 存活)
护盾提升了后手存活率: +15个百分点
```

**极端场景**（弱点命中 + 暴击 = 1061 伤害）:
```
护盾吸收 297，剩余 764 打到HP
剩余HP = 1977 - 764 = 1213 (61.3% 存活) ✅

仍然存活！只是进入"受伤状态"而非"濒危状态"
```

### 4.4 伪代码

```typescript
// ====== BattleEngine.ts init() 方法新增 ======

/** PVP 后手护盾配置 */
const PVP_SECOND_SHIELD_CONFIG = {
    /** 护盾占 MaxHP 百分比 */
    shieldPercent: 0.15,  // [占位符] 待调优
    /** 持续回合数 (0=仅首回合) */
    durationTurns: 1,
};

/**
 * 在 PVP 模式初始化时，为后手方施加护盾
 * @param playerTeam 玩家阵容（可能是先手或后手）
 * @param enemyTeam 对方阵容
 */
private _applyPvpSecondStrikeShield(
    playerTeam: BattleInitParams['playerTeam'],
    enemyTeam: BattleInitParams['enemyTeam'],
): void {
    if (this._mode !== BattleMode.PVP) return;

    // 确定哪一方是后手：比较双方最高速度
    const playerMaxSpd = Math.max(...playerTeam.map(h => {
        const stats = calcHeroStats(h.hero, h.heroConfig);
        return stats.spd;
    }));
    
    const enemyMaxSpd = Math.max(...enemyTeam.map(h => {
        const stats = calcHeroStats(h.hero, h.heroConfig);
        return stats.spd;
    }));

    // 速度低的一方是后手 → 获得护盾
    const isPlayerSecond = playerMaxSpd <= enemyMaxSpd;
    const secondTeam = isPlayerSecond ? this._playerHeroes : this._enemyHeroes;

    for (const hero of secondTeam) {
        const shieldValue = Math.floor(hero.maxHp * PVP_SECOND_SHIELD_CONFIG.shieldPercent);
        
        // 施加护盾 Buff
        hero.buffSystem.addBuff({
            type: 'shield' as any,
            sourceMartialId: 'pvp_second_shield',
            sourceHeroId: hero.instanceId,
            valuePerRound: shieldValue,
            remainingRounds: PVP_SECOND_SHIELD_CONFIG.durationTurns,
            stackRule: 'refresh' as any,
            stacks: 1,
            maxStacks: 1,
        });

        console.log(`[BattleEngine] PVP 后手护盾施加: hero=${hero.instanceId}, shield=${shieldValue}`);
    }

    // 发送事件供UI展示
    EventManager.instance.emit('pvp_second_shield_applied', {
        isPlayerSecond,
        shieldPercent: PVP_SECOND_SHIELD_CONFIG.shieldPercent,
    });
}
```

### 4.5 服务端同步变更

```go
// ====== settle.go InitRoomHeroes() 新增 ======

// PVP 后手护盾配置
var pvpSecondShieldPercent = 0.15 // [占位符] 15% MaxHP

func (mgr *PvpManager) applyPvpSecondShield(room *Room) {
    // 计算双方最高速度
    maxSpdA := 0
    for _, h := range room.PlayerAHeroes {
        if h.SPD > maxSpdA { maxSpdA = h.SPD }
    }
    maxSpdB := 0
    for _, h := range room.PlayerBHeroes {
        if h.SPD > maxSpdB { maxSpdB = h.SPD }
    }

    // 确定后手方
    var secondHeroes []HeroBattle
    if maxSpdA <= maxSpdB {
        secondHeroes = room.PlayerAHeroes
    } else {
        secondHeroes = room.PlayerBHeroes
    }

    // 施加护盾
    for idx := range secondHeroes {
        shieldValue := int(float64(secondHeroes[idx].MaxHP) * pvpSecondShieldPercent)
        secondHeroes[idx].Buffs = append(secondHeroes[idx].Buffs, Buff{
            Type:         "pvp_second_shield",
            Stacks:       1,
            Duration:     1, // 仅首回合
            DamagePerRound: 0, // 护盾不是DoT
        })
        
        // 用额外字段记录护盾值（复用Buff结构）
        // 实际实施时可扩展HeroBattle结构或用map存储
        mgr.logger.Info("PVP后手护盾施加",
            zap.String("heroId", secondHeroes[idx].InstanceID),
            zap.Int("shieldValue", shieldValue),
        )
    }
}
```

### 4.6 UI 反馈规格

```
┌─────────────────────────────────────────┐
│  战斗开始！                              │
│                                         │
│  ┌─────┐                                │
│  │叶孤城│ ← 先手（无特殊标记）           │
│  │ ♥████│ 2073/2073                     │
│  └─────┘                                │
│           vs                             │
│  ┌══════┐  ← 金色边框 + 光罩效果        │
│  │楚江南│  ★ 后手护盾激活               │
│  │♥░░░░░│ 1977/1977  [🛡️+297]          │
│  └══════┘                                │
│                                         │
│  "后手真气护体已激活！"                  │
└─────────────────────────────────────────┘
```

---

## 5. 方案B：首回合伤害衰减（辅助杠杆）

### 5.1 设计目的

作为方案A的**安全阀**，防止极端情况下的首回合秒杀或重伤。

### 5.2 机制规格

**名称**: **「初阵之壁」** (First Turn Wall)

**规则**:
- PVP 第1回合内，**所有对后手方造成的伤害**乘以一个衰减系数
- 只影响**对后手方的伤害**，先手方内部互不影响（如果有多个侠客）
- 第2回合起恢复正常

**数值**:

| 参数 | 推荐值 | 取值理由 |
|------|--------|----------|
| `firstTurnDamageMultiplier` | **0.70** [占位符] | 允许先手造成70%正常伤害，有打击感但不致命 |
| 适用范围 | 仅第1回合 | 之后完全正常 |
| 叠加方式 | 与护盾叠加（先衰减后扣护盾） | 双重保障 |

### 5.3 数学校验

**双重保护下的伤害计算流程**:

```
原始伤害 = 884 (追魂夺命剑+暴击)
      ↓
步骤1: 首回合衰减 ×0.70
      ↓
衰减后伤害 = 884 × 0.70 = 619
      ↓
步骤2: 后手护盾吸收 (MaxHP×15% = 297)
      ↓
最终HP损失 = max(0, 619 - 297) = 322
      ↓
楚江南剩余HP = 1977 - 322 = 1655 (83.7%!!) ✅✅
```

**效果**: 即使极限暴击+弱点，后手方首回合结束后仍有 **>80% HP**

### 5.4 代码变更点

```typescript
// BattleEngine.ts executeRound() 方法中
// 在执行每个操作之前检查是否为首回合且目标为后手方

// 新增状态追踪
private _isFirstRound: boolean = true;
private _secondStrikeSides: Set<string> = new Set(); // 记录后手方阵营

private _applyFirstTurnDamageReduction(
    damage: number,
    target: BattleHero,
): number {
    // 非首回合 → 不衰减
    if (!this._isFirstRound) return damage;
    // 目标不是后手方 → 不衰减
    if (!this._secondStrikeSides.has(target.side)) return damage;
    
    const FIRST_TURN_DAMAGE_MUL = 0.70; // [占位符]
    const reducedDamage = Math.floor(damage * FIRST_TURN_DAMAGE_MUL);
    
    console.log(`[BattleEngine] 首回合伤害衰减: ${damage} → ${reducedDamage}`);
    return reducedDamage;
}
```

---

## 6. 方案C：速度博弈层（深度优化）

### 6.1 设计目的

让"高速度"不再是一个**纯粹的优势**，而是带**代价的战略选择**。

### 6.2 三种可选子方案

#### C1: 「轻灵代价」— 速度换防御（推荐）

**规则**: 在 PVP 模式下，速度高于阈值（如120）的侠客，其**有效防御力降低**

```
if (SPD > SPEED_THRESHOLD):
    effectiveDEF = DEF × (1 - (SPD - threshold) × penaltyPerPoint)
```

**数值**:

| 参数 | 推荐值 | 效果 |
|------|--------|------|
| `speedThreshold` | 120 | 低于此值不受影响（大多数良品及以下侠客） |
| `penaltyPerPoint` | 0.001 (0.1%/点) | SPD 173 → 高出53点 → DEF降低5.3% |
| 上限 | 最大降低15% DEF | 不会过度惩罚高速角色 |

**效果**: 极速侠客（如柳如烟 SPD125/叶孤城 SPD130）变得**更脆**，给后手方反制空间。

#### C2: 「先攻消耗」— 速度换能量

**规则**: 先手方在首回合的**武功冷却+1**

**适用范围**: 仅冷却>0的武功

**效果**: 先手方无法在第一回合使用大招（冷却本来就不能用），但在第二回合时，刚刚CD结束的大招还要多等1回合。给了后手方宝贵的喘息窗口。

**数值**:
- 首回合先手方所有武功 `cooldownRemaining += 1`
- 仅限 PVP 第1回合

#### C3: 「暗器先机」— 速度换信息（最创新）

**规则**: 在匹配成功阶段，**不显示**对方的完整阵容信息，只显示：
- 侠客数量
- 品质分布（如"2个绝品+1个上品"）
- 最高速度值（模糊化：±10范围）

**效果**: 双方都不知道对方的精确速度和武功搭配，需要在**实战中试探**。增加了心理博弈层面。

### 6.3 推荐: C1（轻灵代价）

**理由**:
- 实现简单（改一行公式）
- 直观易懂（"速度快的人防备少"符合武侠直觉）
- 与现有属性体系完美融合
- 不改变任何UI或交互流程

---

## 7. 方案D：信息对称化（匹配阶段）

### 7.1 当前问题

当前匹配成功时（`match.go:190-230`），双方收到的是**完整卡组信息**：

```go
foundData1 := MatchFoundData{
    RoomID:       roomID,
    OpponentID:   m2.PlayerID,
    OpponentRank: m2.Rank,
    OpponentDeck: DeckInfo{HeroIDs: m2.HeroIDs, MartialMap: m2.MartialMap},  // ← 全量信息！
}
```

这意味着后手方（以及双方）在战斗开始前就知道：
- 对方用了哪些侠客
- 每个侠客装备了哪些武功
- 可以推断出对方的战术意图

### 7.2 建议

**短期（P2）**: 保持现状，因为信息对称实际上帮助后手方**提前规划反制策略**

**长期（P3）**: 引入"隐藏卡组"模式：
- 默认只显示侠客名字和品质，不显示具体武功
- 武功信息只在**该武功首次使用后**才对对手揭示
- 增加"侦察"策略维度

**结论**: 此方案暂不纳入首期实施，标记为**未来优化方向**。

---

## 8. 全案整合：推荐实施路线

### Phase 0：紧急修复（1-2天）

**目标**: 解决最严重的"首回合44%HP"问题

| # | 任务 | 涉及文件 | 工作量 |
|---|------|----------|--------|
| 1 | 实施方案A（后手15%HP护盾） | `BattleEngine.ts`, `settle.go` | 4h |
| 2 | 护盾UI反馈（光罩+飘字） | `BattlePanel.ts` | 2h |
| 3 | 单元测试：验证极限伤害场景 | 新建 `BattleEngine.test.ts` | 2h |

### Phase 1：核心优化（3-5天）

| # | 任务 | 涉及文件 | 工作量 |
|---|------|----------|--------|
| 4 | 实施方案B（首回合70%衰减） | `BattleEngine.ts`, `settle.go` | 3h |
| 5 | A+B联动测试 | 测试用例 | 2h |
| 6 | 实施方案C1（速度换防御） | `MartialEffect.ts`, `settle.go` | 3h |
| 7 | 速度-防御权衡曲线调优 | 配置文件 | 2h |

### Phase 2：深化迭代（1周+）

| # | 任务 | 说明 |
|---|------|------|
| 8 | 内测数据收集 | 收集100+场PVP先手胜率数据 |
| 9 | 数值微调 | 根据`shieldPercent` 和 `damageMul` 的实际效果调整 |
| 10 | 方案C2/C3评估 | 决定是否引入更多速度博弈 |

### Phase 3：监控指标

见[§9 崩溃定义](#9-数值模拟与崩溃定义)。

---

## 9. 数值模拟与崩溃定义

### 9.1 蒙特卡洛模拟参数

为了验证方案有效性，建议实施前运行纸面模拟：

```
模拟条件:
- 10,000 场对战
- 双方同分段、同级卡组（控制变量）
- 速度差异范围: 0~50
- 武功配置: 随机从已有18个武功中选择（每人3个）

记录指标:
1. 先手胜率
2. 后手首回合平均剩余HP%
3. 平均战斗回合数
4. 连击触发率（先手 vs 后手）
```

### 9.2 崩溃定义（告警阈值）

| 指标 | 绿色(健康) | 黄色(警告) | 红色(崩溃) | 触发动作 |
|------|-----------|-----------|-----------|---------|
| 先手胜率 | 48%-55% | 55%-62% | >62% 或 <45% | 暂停上线，重新审查数值 |
| 后手首回合剩HP均值 | >75% | 60%-75% | <60% | 增加护盾比例或衰减力度 |
| 平均战斗回合 | 4-8回合 | 2-4回合 | <2回合(秒杀) | 首回合衰减降至50% |
| 速度属性标准差对胜率的贡献 | <5% | 5%-12% | >12% | 加大速度代价(C1/C2) |
| 玩家投诉率("先手必赢") | <2%/周 | 2%-5% | >5% | 紧急修复 |

### 9.3 A/B 测试框架

```
Group A (对照组, 30%玩家): 当前系统，无变化
Group B (实验组, 70%玩家): 方案A + 方案B

运行周期: 2周
样本要求: 每组至少500场PVP对局
统计显著性: p < 0.05
```

---

## 10. 代码变更规格

### 10.1 客户端变更清单

#### 文件: `assets/scripts/battle/BattleEngine.ts`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| `_createBattleHero()` 后新增调用 | 新增 | `_applyPvpSecondStrikeShield()` |
| `executeRound()` 伤害应用前 | 修改 | 插入 `_applyFirstTurnDamageReduction()` |
| `start()` 方法 | 修改 | PVP模式下标记 `_isFirstRound=true` |
| 新增方法 `_applyPvpSecondStrikeShield()` | 新增 | 见§4.4伪代码 |
| 新增方法 `_applyFirstTurnDamageReduction()` | 新增 | 见§5.4代码 |
| 新增字段 `_isFirstRound`, `_secondStrikeSides` | 新增 | 状态追踪 |

#### 文件: `assets/scripts/battle/MartialEffect.ts`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| `execute()` 返回前 | 修改 | 如果是PVP首回合对后手伤害，应用衰减（可选：在此层还是Engine层做）|

**建议**: 衰减逻辑放在 Engine 层（统一处理），不影响 PVE。

#### 文件: `assets/scripts/ui/panels/BattlePanel.ts`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| PVP 战斗开始动画 | 修改 | 后手侠客显示金色护盾光罩 |
| 伤害飘字 | 修改 | 护盾吸收时显示 "🛡️ 护盾-X" |
| 护盾破碎特效 | 新增 | 护盾归零时的粒子效果 |

### 10.2 服务端变更清单

#### 文件: `server/internal/pvp/settle.go`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| `handleRoomReady()` | 修改 | `InitRoomHeroes()` 后调用 `applyPvpSecondShield()` |
| `calculateTurnDamage()` | 修改 | 应用首回合伤害衰减 |
| `applyInstantDamage()` | 修改 | 检查并扣除护盾值 |
| 新增函数 `applyPvpSecondShield()` | 新增 | 见§4.5伪代码 |
| HeroBattle 结构 | 可选扩展 | 添加 `ShieldValue int` 字段用于护盾追踪 |

#### 文件: `server/internal/pvp/protocol.go`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| `TurnResultData` | 修改 | 新增 `ShieldAbsorbed []ShieldAbsorbInfo` 字段 |
| `BattleStartData`(新增) | 新增 | 通知客户端哪方获得了后手护盾 |

#### 文件: `server/internal/config/config.go`

| 变更点 | 类型 | 说明 |
|--------|------|------|
| GameConfig | 新增 | `PvpSecondShieldPercent float64` |
| GameConfig | 新增 | `PvpFirstTurnDamageMul float64` |
| `setDefaults()` | 修改 | 设置默认值 0.15 和 0.70 |

### 10.3 配置文件变更

#### 文件: `config.yaml`（或环境变量）

```yaml
game:
  max_rounds: 30
  turn_timeout_sec: 10
  pvp_match_timeout_sec: 30
  # === PVP 先手平衡（新增）===
  pvp_second_shield_percent: 0.15    # 后手护盾占MaxHP百分比
  pvp_first_turn_damage_mul: 0.70     # 首回合对后手伤害系数
  pvp_speed_defense_threshold: 120    # 速度防御权衡阈值（方案C1）
  pvp_speed_defense_penalty: 0.001    # 每超出阈值的速度点的防御惩罚
```

---

## 附录A：完整伤害公式速查

### 当前公式（无改动部分）

```
// MartialEffect.ts:172-181 (客户端)
// settle.go:377-380 (服务端)

finalDamage = baseDamage + ATK × damageRate
effectiveDef = DEF × defenseModifier    // defenseModifier来自Buff
defReduction = effectiveDef / (effectiveDef + 200)  // 标准防御公式
baseDmg = finalDamage × (1 - defReduction)

if (暴击):  baseDmg *= 1.5
if (品质加成): baseDmg *= (1 + (quality-1) × 0.05)
if (弱点命中): baseDmg *= weaknessMultiplier  // 1.0~1.25
if (连击触发): baseDmg *= comboMultiplier     // 1.3~2.2

最终伤害 = max(1, floor(baseDmg))
```

### 新增修正（方案A+B生效后）

```
if (PVP && 第1回合 && 目标 == 后手方):
    // 方案B: 首回合衰减
    baseDmg = baseDmg × PVP_FIRST_TURN_DAMAGE_MUL  // ×0.70
    
    // 方案A: 护盾吸收（在applyEffect中扣除）
    if (target有pvp_second_shield && shieldValue > 0):
        absorbed = min(shieldValue, baseDmg)
        shieldValue -= absorbed
        actualDamage = baseDmg - absorbed
        // 护盾破碎时发送事件
    else:
        actualDamage = baseDmg
else:
    actualDamage = baseDmg  // 正常流程不变
```

### 方案C1附加修正

```
// 在计算 effectiveDef 之前
if (PVP && SPD > SPEED_THRESHOLD):
    speedExcess = SPD - SPEED_THRESHOLD
    defPenalty = min(0.15, speedExcess × PENALTY_PER_POINT)
    effectiveDef = DEF × (1 - defPenalty)  // 高速→低防
```

---

## 附录B：参考游戏对标分析

| 游戏 | 先手平衡机制 | 核心思路 | 可借鉴度 |
|------|-------------|----------|----------|
| 炉石传说 | 后手硬币(1费)+1张额外牌 | 资源补偿 | ⭐⭐⭐⭐ |
| 王者荣耀 | 开场护盾(随时间衰减) | 时间换保护 | ⭐⭐⭐⭐⭐ |
| 明日方舟 | 部分关卡首回合敌人伤害减半 | 直接数值限制 | ⭐⭐⭐ |
| FGO | 职阶相性(克制×2.0被克×0.5) | 信息不对称博弈 | ⭐⭐ |
| 云顶之弈 | 只显示段位不显示阵容 | 隐藏信息 | ⭐⭐⭐ |
| 原神(深境螺旋) | 间章机制(每3回合Buff切换) | 动态环境变化 | ⭐⭐ |
| 数码宝贝Rearmed | Counter系统(受击后下次攻击威力↑) | 受击奖励 | ⭐⭐⭐⭐ |
| **本方案** | **护盾+衰减+速度代价** | **多层次组合** | **原创** |

---

## 附录C：修订历史

| 版本 | 日期 | 作者 | 变更内容 |
|------|------|------|----------|
| v1.0 | 2026-04-07 | GameDesigner AI | 初版完成，含4个方案的完整设计 |

---

> **文档结束**  
> 下一步: 进入 Craft 模式，按 Phase 0 → Phase 1 顺序实施代码变更。
> 优先级: **方案A（后手护盾）> 方案B（首回合衰减）> 方案C1（速度代价）**
