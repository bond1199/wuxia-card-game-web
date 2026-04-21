# 皮肤系统设计文档

> **版本**: v1.0  
> **更新日期**: 2026-04-08  
> **作者**: 游戏设计师 Agent  
> **状态**: 已实现 - 文档补全

---

## 📋 文档概述

本文档描述武侠风云的**侠客皮肤系统**，包括：
- 皮肤品质与获取途径
- 皮肤装备与展示
- 商城定价策略

### 关联文档
- `HERO_MARTIAL_EXPANSION.md` - 侠客设计
- `SHOP_ECONOMY_SYSTEM_DESIGN.md` - 商店经济

---

## 🎯 设计目标

### 核心价值
1. **个性化表达**：玩家可通过皮肤展示独特品味
2. **情感共鸣**：武侠题材皮肤强化角色魅力
3. **变现渠道**：高质量皮肤是重要的付费驱动力

### 设计原则
- 皮肤**不影响战斗数值**（纯外观）
- 每个侠客至少 1 个默认皮肤 + 2 个可获取皮肤
- 传说级皮肤配专属特效/动画

---

## 📦 皮肤品质体系

### 品质分级

| 品质 | 中文名 | 边框颜色 | 获取难度 | 定价区间 |
|------|--------|----------|----------|----------|
| NORMAL | 普通 | #D4D4D4（灰白） | 默认/免费 | 0 钻石 |
| FINE | 精致 | #60A5FA（蓝色） | 活动/商城 | 100-200 钻石 |
| LUXURY | 华贵 | #A78BFA（紫色） | 商城/赛季 | 300-500 钻石 |
| LEGEND | 传说 | #D4A843（金色） | 限时/成就 | 800-1500 钻石 |

### 品质差异

| 特性 | 普通 | 精致 | 华贵 | 传说 |
|------|------|------|------|------|
| 立绘变化 | ❌ | ✅ | ✅ | ✅ |
| 战斗立绘 | 同默认 | ✅ | ✅ | ✅ |
| 出场动画 | ❌ | ❌ | ✅ | ✅ |
| 专属特效 | ❌ | ❌ | ❌ | ✅ |
| 背景故事 | ❌ | ❌ | ✅ | ✅ |

---

## 🔓 获取途径

### 获取来源（SkinSource）

| 来源 | 说明 | 示例 |
|------|------|------|
| EVENT | 限时活动 | 节日活动、联动活动 |
| SHOP | 商城直购 | 皮肤商店常驻 |
| ACHIEVEMENT | 成就解锁 | 累计登录、侠客满级 |
| SEASON | 赛季奖励 | PVP 赛季结算、帮派战 MVP |

### 各品质主要来源

| 品质 | 主要来源 |
|------|----------|
| 普通 | 默认解锁 |
| 精致 | 商城直购、活动兑换 |
| 华贵 | 商城直购、赛季结算 |
| 传说 | 限时活动、成就解锁 |

---

## 🛒 商城定价

### 定价公式

**基础定价**：
```
价格（钻石） = 品质基础价 × 侠客稀有度系数
```

**品质基础价**：
| 品质 | 基础价 |
|------|--------|
| 精致 | 100 |
| 华贵 | 300 |
| 传说 | 800 |

**侠客稀有度系数**：
| 侠客品质 | 系数 |
|----------|------|
| 凡品 | 1.0 |
| 良品 | 1.2 |
| 上品 | 1.5 |
| 绝品 | 2.0 |
| 传说 | 3.0 |

**示例**：
- 绝品侠客华贵皮肤 = 300 × 2.0 = 600 钻石
- 传说侠客传说皮肤 = 800 × 3.0 = 2400 钻石

### 限时折扣

- 新皮肤首发 7 天：8 折
- 节日活动：5-7 折
- 限时上架（活动专属）：原价

---

## 🎨 皮肤内容

### 资源结构

```typescript
interface SkinConfig {
    id: string;                    // 皮肤 ID
    name: string;                  // 皮肤名称
    heroConfigId: string;          // 所属侠客配置 ID
    quality: SkinQuality;          // 品质
    source: SkinSource;            // 获取来源
    portraitPath: string;          // 立绘资源路径
    battlePortraitPath: string;    // 战斗立绘路径
    hasEntryAnimation: boolean;    // 是否有专属出场动画
    entryAnimationPath: string;    // 入场动画资源路径
    description: string;           // 描述文本
}
```

### 皮肤命名规范

- 默认皮肤：`{hero_id}_default`
- 品质皮肤：`{hero_id}_{主题}`

**示例**：
- `hero_001_default` - 默认皮肤
- `hero_001_jianghu` - 「江湖行」精致皮肤
- `hero_001_snow` - 「踏雪寻梅」华贵皮肤
- `hero_001_dragon` - 「苍龙出海」传说皮肤

### 主题设计

**武侠风格分类**：
1. **江湖流派**：丐帮、峨眉、武当等门派风格
2. **季节主题**：春花、夏荷、秋月、冬雪
3. **身份转换**：将军、书生、刺客、医仙
4. **神话传说**：龙、凤、麒麟等瑞兽元素

---

## 📱 皮肤实例

### 玩家数据

```typescript
interface SkinInstance {
    configId: string;     // 皮肤配置 ID
    obtainTime: number;   // 获取时间戳
}
```

**存储**：
- 存储在玩家数据中，通过 `SkinManager` 管理
- 仅存储已获得的皮肤，默认皮肤不存储

### 装备逻辑

**API**：
- `GET /api/v1/skin/list` - 获取已拥有皮肤列表
- `POST /api/v1/skin/equip` - 装备皮肤到侠客

**装备请求**：
```typescript
interface SkinEquipRequest {
    heroInstanceId: string;  // 侠客实例 ID
    skinId: string;          // 皮肤配置 ID
}
```

**装备规则**：
1. 每个侠客只能装备 1 个皮肤
2. 必须先拥有该皮肤
3. 装备后立即在所有场景生效

---

## 🔌 SkinManager API

### 核心方法

| 方法 | 说明 |
|------|------|
| `init(skins)` | 初始化已拥有皮肤 |
| `addSkin(configId)` | 添加新皮肤 |
| `isOwned(configId)` | 检查是否拥有 |
| `getHeroSkins(heroId)` | 获取侠客所有皮肤（含未拥有） |
| `getOwnedHeroSkins(heroId)` | 获取侠客已拥有皮肤 |
| `getShopItems(heroId?)` | 获取商城皮肤列表 |
| `getQualityColor(quality)` | 获取品质颜色 |
| `getQualityName(quality)` | 获取品质名称 |

### 使用示例

```typescript
// 检查是否拥有皮肤
const owned = SkinManager.instance.isOwned('hero_001_dragon');

// 获取侠客所有皮肤
const allSkins = SkinManager.instance.getHeroSkins('hero_001');
// 返回: [{ config: SkinConfig, owned: boolean }, ...]

// 获取商城列表
const shopItems = SkinManager.instance.getShopItems();
// 返回: [{ config, owned, price, limited }, ...]

// 添加新皮肤（活动奖励）
const newSkin = SkinManager.instance.addSkin('hero_001_snow');
```

---

## 🎯 已知问题与待办

### 当前问题

1. **价格硬编码**：`getShopItems` 中 price 固定为 0，需从商城配置读取
2. **皮肤配置缺失**：未找到 `configs/skins.json` 配置文件
3. **服务端缺失**：皮肤相关 API 未在服务端 Go 代码中找到

### 待扩展

1. **皮肤预览**：添加皮肤预览功能（3D 展示/动态立绘）
2. **皮肤碎片**：引入皮肤碎片系统，合成完整皮肤
3. **限时体验**：活动期间免费体验皮肤
4. **皮肤礼包**：侠客+皮肤组合礼包

---

## 📊 数据流

```
┌─────────────────────────────────────────────────────────┐
│                    皮肤系统数据流                         │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  配置层                                                  │
│  ┌─────────────┐                                        │
│  │ skins.json  │ → SkinConfig[]                        │
│  └─────────────┘                                        │
│         │                                               │
│         ▼                                               │
│  运行时                                                  │
│  ┌─────────────┐    ┌─────────────┐                    │
│  │ SkinManager │ ←→ │ SkinInstance │ (玩家数据)         │
│  └─────────────┘    └─────────────┘                    │
│         │                                               │
│         ▼                                               │
│  展示层                                                  │
│  ┌─────────────┐    ┌─────────────┐                    │
│  │ SkinShopPanel│   │ HeroDetailPanel│                 │
│  └─────────────┘    └─────────────┘                    │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## 🔗 引用关系

```
HERO_MARTIAL_EXPANSION.md (侠客设计)
└── SKIN_SYSTEM_DESIGN.md (本文档)
    └── SHOP_ECONOMY_SYSTEM_DESIGN.md (商店定价)
```

---

*文档结束*
