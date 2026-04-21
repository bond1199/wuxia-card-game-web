# 穴位系统设计文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、系统概述

### 1.1 设计目的

穴位系统是侠客/武功的深度养成玩法，通过开辟经脉穴位提供永久属性加成，增加养成深度和策略选择。

### 1.2 玩家体验目标

- **成长感**：每个穴位开辟都有明确收益
- **策略性**：有限资源下的穴位选择优先级
- **期待感**：经脉共鸣的大额属性奖励

### 1.3 核心循环

```
获得侠客/武功 → 查看穴位图 → 收集材料 → 开辟穴位 → 获得属性加成 → 触发共鸣 → 继续收集材料
```

---

## 二、穴位体系

### 2.1 侠客穴位

**每侠客 12 个穴位**，分布在多条经脉上。

| 穴位 | 属性类型 | 基础值 | 成长/级 | 消耗（气丹+碎片） |
|------|----------|--------|---------|-------------------|
| 百会 | 攻击力 | 10 | +2/级 | 5 + 10 |
| 印堂 | 生命值 | 100 | +20/级 | 5 + 10 |
| 膻中 | 防御力 | 5 | +1/级 | 5 + 10 |
| 气海 | 攻击力 | 10 | +2/级 | 8 + 15 |
| 关元 | 生命值 | 100 | +20/级 | 8 + 15 |
| 命门 | 防御力 | 5 | +1/级 | 8 + 15 |
| ... | ... | ... | ... | ... |

### 2.2 武功穴位

**每武功 6 个穴位**，开辟后提升武功效果。

| 穴位 | 属性类型 | 效果 | 消耗 |
|------|----------|------|------|
| 第一穴 | 伤害加成 | +5% | 武功碎片 x10 |
| 第二穴 | 冷却缩减 | -1回合 | 武功碎片 x15 |
| ... | ... | ... | ... |

### 2.3 悟道

武功穴位全部开辟后可"悟道"，解锁额外被动效果。

```typescript
interface MartialInstance {
    // ...
    enlightened: boolean;  // 是否已悟道
}
```

---

## 三、属性加成计算

### 3.1 穴位属性公式

```typescript
// 穴位属性值 = 基础值 + 成长值 × (侠客等级 - 1)
acupointValue = baseValue + valuePerLevel × (heroLevel - 1)
```

### 3.2 总属性计算

```typescript
// 总属性 = 基础属性 + 装备加成 + 穴位加成 + 共鸣加成
totalStats = baseStats + equipmentBonus + acupointBonus + resonanceBonus
```

### 3.3 属性类型枚举

```typescript
enum AcupointAttrType {
    HP = 'hp',              // 生命值
    ATK = 'atk',            // 攻击力
    DEF = 'def',            // 防御力
    SPEED = 'speed',        // 速度
    CRIT_RATE = 'critRate', // 暴击率
    CRIT_DMG = 'critDmg',   // 暴击伤害
}
```

---

## 四、经脉共鸣

### 4.1 共鸣机制

当一条经脉上的所有穴位都被开辟时，触发经脉共鸣，获得额外大额属性奖励。

### 4.2 共鸣配置

```typescript
interface MeridianResonanceConfig {
    meridianId: string;       // 经脉ID
    name: string;             // 经脉名称
    description: string;      // 描述
    acupointIds: string[];    // 需要开辟的穴位ID列表
    bonus: {                  // 共鸣奖励
        attrType: string;
        value: number;
    };
}
```

### 4.3 共鸣触发逻辑

```typescript
private _checkMeridianResonance(hero: HeroInstance, config: HeroConfig): ResonanceResult | null {
    for (const resonance of resonances) {
        // 跳过已触发的共鸣
        if (hero.meridianResonance.includes(resonance.meridianId)) continue;
        
        // 检查是否全部开辟
        const allOpened = resonance.acupointIds.every(id => hero.acupointOpened[id]);
        
        if (allOpened) {
            hero.meridianResonance.push(resonance.meridianId);
            return { resonance, isNew: true };
        }
    }
    return null;
}
```

---

## 五、消耗系统

### 5.1 开辟消耗

| 材料 | 获取途径 | 用途 |
|------|----------|------|
| 气丹（真气丹） | 副本掉落、商店购买 | 侠客穴位开辟 |
| 侠客碎片 | 抽卡重复、副本掉落 | 侠客穴位开辟 |
| 武功碎片 | 抽卡重复、副本掉落 | 武功穴位开辟 |

### 5.2 消耗预览

```typescript
getAcupointCost(heroId: string, acupointId: string): {
    qiDan: number;       // 气丹数量
    fragments: number;   // 碎片数量
} | null
```

---

## 六、数据结构

### 6.1 侠客穴位配置

```typescript
interface HeroAcupointConfig {
    id: string;                    // 穴位ID
    name: string;                  // 穴位名称
    meridian: string;              // 所属经脉
    attrType: AcupointAttrType;    // 属性类型
    baseValue: number;             // 基础属性值
    valuePerLevel: number;         // 每级成长
    costQiDan: number;             // 消耗气丹
    costFragments: number;         // 消耗碎片
}
```

### 6.2 侠客实例穴位状态

```typescript
interface HeroInstance {
    // ...
    acupointOpened: Record<string, boolean>;     // 穴位开辟状态
    meridianResonance: string[];                  // 已触发的经脉共鸣
}
```

### 6.3 武功实例穴位状态

```typescript
interface MartialInstance {
    // ...
    acupointOpened: Record<string, boolean>;     // 穴位开辟状态
    enlightened: boolean;                         // 是否已悟道
}
```

---

## 七、API 接口

### 7.1 开辟穴位

| API | 方法 | 说明 |
|-----|------|------|
| `/api/v1/hero/acupoint/open` | POST | 开辟侠客穴位 |
| `/api/v1/martial/acupoint/open` | POST | 开辟武功穴位 |

### 7.2 请求格式

```typescript
interface OpenAcupointRequest {
    heroId?: string;      // 侠客实例ID（侠客穴位）
    martialId?: string;   // 武功实例ID（武功穴位）
    acupointId: string;   // 穴位ID
}
```

### 7.3 响应格式

```typescript
interface OpenAcupointResponse {
    success: boolean;
    resonance?: ResonanceResult;  // 如果触发了共鸣
    newStats?: HeroStats;         // 更新后的属性
}
```

---

## 八、UI 设计建议

### 8.1 穴位图视图

```
        ┌─────────────────────────────────────┐
        │            百会（攻击+10）           │
        │                ●                    │
        │                                     │
        │   印堂（生命+100）  气海（攻击+10）  │
        │        ●───────────────●             │
        │                                     │
        │            膻中（防御+5）           │
        │                ●                    │
        │                                     │
        │   关元（生命+100）  命门（防御+5）  │
        │        ●───────────────●             │
        └─────────────────────────────────────┘
        
        已开辟: 4/12  |  共鸣进度: 督脉 2/6
```

### 8.2 穴位状态

| 状态 | UI 表现 |
|------|---------|
| 未开辟 | 灰色空心圆，点击显示消耗预览 |
| 可开辟 | 发光效果，材料足够 |
| 已开辟 | 实心亮色圆，显示属性值 |
| 共鸣触发 | 连线发光，特殊特效 |

---

## 九、经济平衡考量

### 9.1 材料产出与消耗

| 穴位类型 | 总消耗（满穴） | 预计周期 |
|----------|----------------|----------|
| 侠客（12穴） | 气丹~100 + 碎片~150 | 2-4周 |
| 武功（6穴） | 碎片~80 | 1-2周 |

### 9.2 调整杠杆

| 变量 | 调整方向 |
|------|----------|
| 消耗数值 | 控制养成速度 |
| 属性加成 | 控制数值膨胀 |
| 共鸣奖励 | 控制里程碑吸引力 |

---

## 十、扩展计划

### 10.1 短期（v1.1）

- [ ] 穴位图 UI 面板实现
- [ ] 开辟动画和特效
- [ ] 共鸣触发提示

### 10.2 中期（v1.2）

- [ ] 穴位重置功能
- [ ] 穴位推荐系统
- [ ] 批量开辟功能

### 10.3 长期（v2.0）

- [ ] 特殊穴位（解锁被动技能）
- [ ] 经脉系统（跨侠客经脉加成）
- [ ] 穴位传承功能

---

## 十一、已知问题

| # | 问题描述 | 优先级 | 状态 |
|---|----------|--------|------|
| 1 | 消耗材料验证未实现，需服务端验证 | P1 | 待实现 |
| 2 | 穴位图 UI 面板未实现 | P1 | 待实现 |
| 3 | 经脉共鸣配置缺失（configs/hero_acupoints） | P2 | 待配置 |
| 4 | 武功悟道逻辑未实现 | P2 | 待实现 |

---

## 十二、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/card/AcupointSystem.ts` | 穴位系统核心逻辑 |
| `assets/scripts/data/HeroData.ts` | 侠客数据结构 |
| `assets/scripts/data/MartialData.ts` | 武功数据结构 |
| `assets/scripts/data/AcupointData.ts` | 穴位配置数据 |

---

*本文档基于代码实现分析生成，如有遗漏请补充更新。*
