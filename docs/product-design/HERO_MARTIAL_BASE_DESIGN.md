# 侠客与武功基础系统设计文档

> **版本**: v1.0  
> **更新日期**: 2026-04-08  
> **作者**: 游戏设计师 Agent  
> **状态**: 已实现 - 文档补全

---

## 📋 文档概述

本文档描述武侠风云的**侠客与武功基础系统**，包括：
- 品质体系与属性计算
- 升级/升星机制
- 穴位开辟系统
- 武功类型与特性

### 关联文档
- `HERO_MARTIAL_EXPANSION.md` - 侠客武功扩展设计（14侠客+21武功详细配置）
- `GACHA_SYSTEM_DESIGN.md` - 抽卡获取侠客/武功
- `BATTLE_SYSTEM_DESIGN.md` - 战斗中的属性应用

---

## 🎯 设计目标

### 核心体验
1. **收集驱动**：5 档品质形成明确的收集目标
2. **养成深度**：升级、升星、穴位开辟提供多维度成长
3. **策略组合**：侠客武功搭配创造战斗策略空间
4. **武侠沉浸**：穴位经脉系统强化武侠题材特色

---

## 🦸 侠客系统

### 品质体系

| 品质 | 中文名 | 颜色 | 抽卡概率 | 基础属性倍率 |
|------|--------|------|----------|--------------|
| FAN | 凡品 | #A0A0A0（灰） | 40% | 1.0x |
| LIANG | 良品 | #4ADE80（绿） | 30% | 1.2x |
| SHANG | 上品 | #60A5FA（蓝） | 20% | 1.5x |
| JUE | 绝品 | #A78BFA（紫） | 8% | 2.0x |
| CHUAN | 传说 | #D4A843（金） | 2% | 3.0x |

### 侠客数据结构

**静态配置**（`HeroConfig`）：
```typescript
interface HeroConfig {
    id: string;                    // 侠客配置 ID
    name: string;                  // 名称
    quality: HeroQuality;          // 品质
    baseHp: number;                // 基础气血
    baseAtk: number;               // 基础攻击
    baseDef: number;               // 基础防御
    baseSpd: number;               // 基础速度
    exclusiveMartialId: string;    // 独门武功 ID
    exclusiveMartialQuality: number; // 独门武功品质
    story: string;                 // 人物传记
    acupoints: HeroAcupointConfig[]; // 12 穴位配置
    weaknessType?: WeaknessType;   // 固有弱点
}
```

**运行时实例**（`HeroInstance`）：
```typescript
interface HeroInstance {
    id: string;                    // 实例 ID（唯一）
    configId: string;              // 配置 ID
    level: number;                 // 等级 (1-100)
    star: number;                  // 升星等级 (1-6)
    exp: number;                   // 当前经验
    expToNext: number;             // 升级所需经验
    fragments: number;             // 碎片数量
    equippedSkinId: string;        // 装备的皮肤 ID
    acupointOpened: Record<string, boolean>; // 穴位开辟状态
    meridianResonance: string[];   // 已触发经脉共鸣
    equippedMartials: string[];    // 装备的武功 ID 列表
}
```

### 属性计算公式

**最终属性 = 基础属性 × 等级系数 × 升星系数 + 穴位加成**

```typescript
function calcHeroStats(hero: HeroInstance, config: HeroConfig): HeroStats {
    // 1. 等级加成（每级 +5% 基础属性）
    const levelMul = 1 + (hero.level - 1) * 0.05;
    
    // 2. 升星加成（每星 +10%）
    const starMul = 1 + (hero.star - 1) * 0.1;
    
    // 3. 穴位加成
    // 遍历已开辟穴位，累加属性值
    
    // 返回最终属性
    return { hp, atk, def, spd, critRate, resistRate };
}
```

**属性速查表**（以绝品侠客为例）：

| 等级 | 升星 | 基础 HP | 等级系数 | 升星系数 | 最终 HP |
|------|------|---------|----------|----------|---------|
| 1 | 1星 | 1000 | 1.0 | 1.0 | 1000 |
| 50 | 3星 | 1000 | 3.45 | 1.2 | 4140 |
| 100 | 6星 | 1000 | 5.95 | 1.5 | 8925 |

### 升级系统

**经验来源**：
- 侠客经验丹：+100/500/2000 经验
- 闯关奖励：+50-200 经验/关
- 帮派捐献：+20 经验/次

**升级经验曲线**：
```
expToNext = baseExp × level × 1.1^(level/10)
```

| 等级区间 | 升级所需经验 | 累计经验 |
|----------|--------------|----------|
| 1-10 | 100-500 | ~2000 |
| 11-30 | 600-2000 | ~20000 |
| 31-60 | 2500-10000 | ~150000 |
| 61-100 | 12000-50000 | ~1000000 |

### 升星系统

**升星条件**：
- 消耗侠客碎片
- 碎片来源：抽卡重复、商店兑换、活动奖励

**升星碎片消耗**：

| 目标星级 | 碎片消耗 | 累计碎片 |
|----------|----------|----------|
| 1→2星 | 30 | 30 |
| 2→3星 | 60 | 90 |
| 3→4星 | 120 | 210 |
| 4→5星 | 240 | 450 |
| 5→6星 | 480 | 930 |

**升星效果**：
- 每星 +10% 全属性
- 解锁穴位开辟上限
- 部分星级解锁专属武功槽位

### 穴位系统

**穴位数量**：每个侠客 12 个穴位

**穴位配置**（`HeroAcupointConfig`）：
```typescript
interface HeroAcupointConfig {
    id: string;                    // 穴位 ID
    name: string;                  // 穴位名称（武侠风）
    attrType: AcupointAttrType;    // 加成属性类型
    baseValue: number;             // 基础加成值
    valuePerLevel: number;         // 每级额外加成
    costQiDan: number;             // 消耗真气丹
    costFragments: number;         // 消耗侠客碎片
    meridian: string;              // 所属经脉
}
```

**穴位属性类型**（`AcupointAttrType`）：
| 类型 | 说明 | 数值范围 |
|------|------|----------|
| ATTACK | 攻击力 | +50-500 |
| DEFENSE | 防御力 | +30-300 |
| HP | 气血上限 | +200-2000 |
| SPEED | 速度 | +10-100 |
| CRIT | 暴击率 | +1%-10% |
| RESIST | 延迟伤害减免 | +1%-15% |

**经脉共鸣**：
- 同经脉穴位全部开辟 → 触发共鸣效果
- 共鸣效果：额外 +5% 该经脉主属性

---

## ⚔️ 武功系统

### 品质体系

| 品质 | 中文名 | 颜色 | 穴位数量 | 特效时长 |
|------|--------|------|----------|----------|
| PU | 普品 | #A0A0A0 | 1 | 0.6s |
| LIANG | 良品 | #4ADE80 | 2 | 0.8s |
| YOU | 优品 | #60A5FA | 3 | 1.2s |
| JUE | 绝品 | #A78BFA | 5 | 1.8s |
| SHEN | 神品 | #D4A843 | 8 | 2.5s |

### 武功类型

| 类型 | 说明 | 示例 |
|------|------|------|
| INSTANT_DAMAGE | 即时伤害 | 降龙十八掌 |
| DELAYED_DAMAGE | 延迟伤害（DoT） | 化骨绵掌 |
| HEAL | 治疗 | 易筋经 |
| BUFF | 增益 | 金钟罩 |

### 武功数据结构

**静态配置**（`MartialConfig`）：
```typescript
interface MartialConfig {
    id: string;                    // 武功配置 ID
    name: string;                  // 名称
    quality: MartialQuality;       // 品质
    type: MartialType;             // 类型
    damageRate: number;            // 伤害倍率（相对攻击力）
    baseDamage: number;            // 基础伤害固定值
    hitRate: number;               // 命中率 (0-1)
    cooldown: number;              // 冷却回合数
    effectPath: string;            // 特效资源路径
    sfxPath: string;               // 音效资源路径
    dotConfig?: DotConfig;         // 延迟伤害配置
    buffConfig?: MartialBuffConfig; // Buff 配置
    lifestealRate?: number;        // 吸血比率
    shieldConfig?: ShieldConfig;   // 护盾配置
    healPercent?: number;          // 治疗百分比
    acupoints: MartialAcupointConfig[]; // 穴位配置
    element?: Element;             // 五行属性
    tag?: MartialTag;              // 战术标签
}
```

**运行时实例**（`MartialInstance`）：
```typescript
interface MartialInstance {
    id: string;                    // 实例 ID
    configId: string;              // 配置 ID
    level: number;                 // 等级 (1-50)
    exp: number;                   // 当前经验
    expToNext: number;             // 升级所需经验
    acupointOpened: Record<string, boolean>; // 穴位开辟状态
    enlightened: boolean;          // 是否已悟道
}
```

### 伤害计算

**最终伤害 = (基础伤害 + 攻击力 × 伤害倍率) × 穴位加成 × 悟道加成**

```typescript
function calcMartialStats(
    martial: MartialInstance,
    config: MartialConfig,
    heroAtk: number
): MartialStats {
    // 1. 等级加成（每级 +2% 伤害倍率）
    damageRate += (martial.level - 1) * 0.02;
    
    // 2. 穴位加成
    // 遍历已开辟穴位，累加伤害/命中加成
    
    // 3. 悟道加成（全部穴位开辟）
    if (martial.enlightened) {
        damageRate *= 1.15; // +15%
    }
    
    // 计算最终伤害
    const finalDamage = Math.floor(baseDamage + heroAtk * damageRate);
    
    return { finalDamage, hitRate, damageRate, cooldown };
}
```

### 延迟伤害（DoT）

**DoT 配置**（`DotConfig`）：
```typescript
interface DotConfig {
    type: DamageOverTimeType;      // 类型
    damagePerRound: number;        // 每回合伤害（攻击力百分比）
    duration: number;              // 持续回合
    stackRule: 'refresh' | 'stack' | 'independent'; // 叠加规则
}
```

**DoT 类型**：
| 类型 | 说明 | 视觉效果 |
|------|------|----------|
| POISON | 中毒 | 紫色雾气 |
| BURN | 灼烧 | 火焰缠绕 |
| BLEED | 流血 | 血滴飞溅 |
| INTERNAL | 内伤 | 气劲震荡 |

### 治疗能力

**治疗来源**（v1.1 新增）：
1. **直接治疗**：`healPercent` 配置
2. **吸血**：`lifestealRate` 配置
3. **护盾**：`shieldConfig` 配置
4. **Buff 回复**：持续恢复效果

**每品质段至少 1 种治疗手段**（平衡设计）：
- 普品：吸血（吸星大法）
- 良品：护盾（金钟罩）
- 优品：直接治疗（易筋经）
- 绝品：群体治疗（九阳神功）
- 神品：偷取属性+治疗（北冥神功）

### 武功穴位

**穴位数量**：由品质决定
| 品质 | 穴位数 |
|------|--------|
| 普品 | 1 |
| 良品 | 2 |
| 优品 | 3 |
| 绝品 | 5 |
| 神品 | 8 |

**穴位属性类型**（`MartialAcupointAttrType`）：
| 类型 | 说明 |
|------|------|
| DAMAGE_BOOST | 伤害增幅 |
| CRIT_DAMAGE | 暴击增幅 |
| DURATION_BOOST | 持续增幅 |
| HIT_BOOST | 命中增幅 |
| PENETRATE | 穿透增幅 |
| COOLDOWN | 冷却缩减 |
| LIFESTEAL | 吸血增幅 |
| EFFECT_BOOST | 特效增幅 |

### 悟道系统

**悟道条件**：全部穴位开辟

**悟道效果**：
- 伤害 +15%
- 特效时长 +0.4s
- 专属视觉标识

---

## 🔌 API 接口

### 侠客相关

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/v1/hero/list` | GET | 获取侠客列表 |
| `/api/v1/hero/upgrade` | POST | 侠客升级 |
| `/api/v1/hero/star-up` | POST | 侠客升星 |
| `/api/v1/hero/acupoint/open` | POST | 开辟穴位 |
| `/api/v1/hero/skin-equip` | POST | 装备皮肤 |

### 武功相关

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/v1/martial/list` | GET | 获取武功列表 |
| `/api/v1/martial/upgrade` | POST | 武功升级 |
| `/api/v1/martial/acupoint/open` | POST | 开辟穴位 |
| `/api/v1/martial/equip` | POST | 装备到侠客 |

---

## 📊 装备系统

### 武功装备规则

- 每个侠客可装备 **3-5 个武功**（根据星级解锁）
- 同类型武功可重复装备
- 武功不可跨侠客共享
- 卸下武功无损返还

**装备槽位解锁**：
| 侠客星级 | 武功槽位数 |
|----------|------------|
| 1-2星 | 3 |
| 3-4星 | 4 |
| 5-6星 | 5 |

---

## ⚠️ 已知问题

1. **升级经验曲线**：`expToNext` 计算公式需配置表验证
2. **经脉共鸣**：`meridianResonance` 字段逻辑待实现
3. **武功穴位材料**：`materials` 配置需完善

---

## 🔗 引用关系

```
GAME_DESIGN.md (总纲)
└── HERO_MARTIAL_BASE_DESIGN.md (本文档)
    ├── GACHA_SYSTEM_DESIGN.md (获取途径)
    ├── BATTLE_SYSTEM_DESIGN.md (战斗应用)
    └── HERO_MARTIAL_EXPANSION.md (具体配置)
```

---

*文档结束*
