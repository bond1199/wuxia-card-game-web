# 🎲 抽卡（Gacha）系统设计文档

> 版本：v1.0
> 创建日期：2026-04-07
> 状态：**已实施**
> 关联代码：
> - 客户端：`GachaSystem.ts` + `GachaPanel.ts`
> - 服务端：`gacha_service.go` + `gacha.go`(handler)
> - 配置表：`gacha_hero.json` / `gacha_martial.json`

---

## 一、系统概述

抽卡系统是武侠风云的**核心资源获取途径**，玩家通过消耗专用货币从两个独立卡池中随机获取侠客和武功。系统采用经典的「双池+双保底」机制，确保长期可玩性和付费动力。

### 核心设计原则

1. **双池分离** — 侠客池与武功池独立计算保底，避免互相干扰
2. **软硬双保底** — 软保底递增概率缓解焦虑，硬保底兜底确保公平
3. **十连福利** — 十连必出上品以上，鼓励批量抽取
4. **配置驱动** — 所有概率参数外置到 JSON，支持热更新调优

---

## 二、卡池体系

### 2.1 侠客招募池 (hero)

| 参数 | 值 | 说明 |
|------|-----|------|
| 消耗货币 | 侠客令 (hero_token) | 单抽×1 / 十连×10 |
| 软保底起始 | 第 90 抽开始递增 | |
| 硬保底（大保底） | **第 180 抽**必出传说 | 保底后计数归零 |

### 2.2 武功秘籍池 (martial)

| 参数 | 值 | 说明 |
|------|-----|------|
| 消耗货币 | 武功令 (martial_token) | 单抽×1 / 十连×10 |
| 软保底起始 | 第 90 抽开始递增 | |
| 硬保底（大保底） | **第 180 抽**必出神品 | 保底后计数归零 |

### 2.3 两池品质对应关系

```
侠客池 (HeroQuality)          武功池 (MartialQuality)
─────────────────────         ────────────────────────
5 = 传说 (CHUAN)    ←最高     5 = 神品 (SHEN)       ←最高
4 = 绝品 (JUE)                 4 = 绝品 (JUE)
3 = 上品 (SHANG)               3 = 优品 (YOU)
2 = 良品 (LIANG)               2 = 良品 (LIANG)
1 = 凡品 (FAN)       ←最低     1 = 普品 (PU)          ←最低
```

> ⚠️ 注意：两池虽然都是 5 档品质，但命名不同。侠客用「凡→传」，武功用「普→神」。服务端内部统一使用字符串标识：侠客 `"legendary"` / 武功 `"divine"`。

---

## 三、概率模型

### 3.1 基础概率表（无保底状态）

#### 侠客池基础概率

| 品质 | 名称 | 基础概率 | 预期占比 |
|------|------|----------|----------|
| 5 传说 | 传说 | **0.5%** | ~1/200 |
| 4 绝品 | 绝品 | **3.0%** | ~1/33 |
| 3 上品 | 上品 | **12.0%** | ~1/8 |
| 2 良品 | 良品 | **35.0%** | ~1/3 |
| 1 凡品 | 凡品 | **49.5%** | 约 1/2 |

#### 武功池基础概率

| 品质 | 名称 | 基础概率 | 预期占比 |
|------|------|----------|----------|
| 5 神品 | 神品 | **0.5%** | ~1/200 |
| 4 绝品 | 绝品 | **3.0%** | ~1/33 |
| 3 优品 | 优品 | **15.0%** | ~1/7 |
| 2 良品 | 良品 | **35.0%** | ~1/3 |
| 1 普品 | 普品 | **46.5%** | 约 1/2 |

> **差异点**：武功池上品(优品)概率比侠客高 3 个百分点（15% vs 12%），凡/普品相应降低。这是为了让武功获取略容易一些——武功是消耗性装备（可重复获得用于突破），而侠客是唯一性资产。

### 3.2 软保底递增机制

当单池累计抽数达到 **≥73 抽** 后，最高品质（传说/神品）的概率开始阶梯式递增：

```
累计抽数 (pity)           最高品质额外概率        总期望概率
─────────────────────    ─────────────────     ───────────
  1 ~ 72                  +0%                    0.50%
 73 ~ 79                  +6%/抽                ≈6.5%~45%
 80 ~ 84                 +12%/抽                ≈51%~89%
 85 ~ 87                 +25%/抽                ≈91%~164%（封顶100%）
 88 ~ 89                 +50%/抽                100%（强制）
 90 (softPity)            同上                   100%（实际等同于硬保底前奏）
 ≥180 (hardPity)          强制触发               100% 必出最高品质
```

#### 递增公式

```typescript
// GachaSystem._rollQuality() 中的核心逻辑
if (currentPity >= config.softPityStart) {   // softPityStart = 70（客户端）/ 90（JSON）
    const steps = currentPity - config.softPityStart + 1;
    rates[maxQuality] += steps * softPityIncrement;  // Increment = 0.06
}
// 归一化后按权重随机
```

> ⚠️ **实现差异注意**：
> - JSON 配置中 `softPity: 90` 是软保底起始标记位
> - 但 `softPityBonus` 数组从 `startPity: 73` 开始有分段加成
> - 客户端 Constants 中定义了 `GACHA_SOFT_PITY: 90, GACHA_HARD_PITY: 180`
> - 实际递增逻辑在代码中使用 `config.softPityStart`（= 70 in gacha_service.go 默认值）
> - **建议统一为 73 作为软保底起始点**（与 JSON 配置对齐）

### 3.3 硬保底（大保底）规则

| 规则 | 描述 |
|------|------|
| **触发条件** | 单池累计抽数 ≥ 180（且未提前出最高品质） |
| **保证结果** | 100% 出该池最高品质（侠客=传说 / 武功=神品） |
| **重置时机** | 抽到任意最高品质 或 触发硬保底后 → 计数归零 |
| **跨会话持久化** | Redis 缓存（24h TTL） + 数据库 Player 表 (`hero_gacha_pity` / `martial_gacha_pity`) |

### 3.4 十连保底规则

| 池类型 | 保证条件 | 保底品质 |
|--------|----------|----------|
| 侠客池 | 十连结果中无上品(quality≥3)时 | 强制将最后一个替换为上品 |
| 武功池 | 十连结果中无优品(quality≥3)时 | 强制将最后一个替换为优品 |

**实现逻辑**：
```typescript
// GachaSystem.pull() 中十连检查
if (count === 10 && !hasMinQuality) {
    // 将最后一个物品替换为 tenPullMinQuality 品质的重新抽取
    const lastItem = items[items.length - 1];
    lastItem.quality = config.tenPullMinQuality;  // 侠客=3(上品), 武功=3(优品)
}
```

---

## 四、物品权重（品质内分布）

确定品质后，在该品质的可选物品列表中按权重随机选取具体物品。

### 4.1 侠客池物品权重

| ConfigID | 品质 | 权重 | 权重占比 |
|----------|------|------|----------|
| hero_001 | 5 传说 | 1 | 2.9% |
| hero_002 | 4 绝品 | 8 | 23.5% |
| hero_004 | 4 绝品 | 8 | 23.5% |
| hero_003 | 3 上品 | 20 | 58.8% |
| hero_005 | 2 良品 | 40 | （同品质内唯一） |

> 注：凡品(1)未出现在 items 列表中——说明凡品可能走默认生成逻辑。

### 4.2 武功池物品权重

| ConfigID | 品质 | 权重 | 权重占比 |
|----------|------|------|----------|
| martial_010 | 5 神品 | 1 | 3.3% |
| martial_008 | 4 绝品 | 5 | 16.7% |
| martial_009 | 4 绝品 | 5 | 16.7% |
| martial_004~007 | 3 优品 | 各12 | 各16%（合计4个） |
| martial_002~003 | 2 良品 | 各30 | 各50%（合计2个） |
| martial_001 | 1 普品 | 50 | （同品质内唯一） |

---

## 五、完整抽卡流程

### 5.1 单次/十连抽流程图

```
[玩家点击] → [前端校验货币]
      ↓
[HTTP POST /api/v1/gacha/pull]  ← { pool: "hero"|"martial", count: 1|10 }
      ↓
[GachaService.Pull()]
  ├─ 1. 加载池配置（Redis缓存 → 默认）
  ├─ 2. 读取当前 pity 计数（Redis → DB）
  ├─ 3. 循环 count 次:
  │     ├─ pity++
  │     ├─ rollQuality(cfg, pity)  → 品质判定
  │     │    ├─ pity ≥ hardPity?  → 强制最高品质 ✅
  │     │    ├─ pity ≥ softPity?   → 最高品质概率 += steps × increment
  │     │    └─ 归一化后 weightedRandom
  │     └─ rollItem(cfg, quality) → 具体物品
  ├─ 4. [仅十连] 无 minQuality? → 替换最后一个
  ├─ 5. 更新 pity → Redis(24h) + DB(Player表)
  ├─ 6. 写入资产表 (HeroInstance / MartialInstance)
  ├─ 7. 写入抽卡日志 (GachaRecord)
  └─ 8. 返回 { results[], new_pity, max_quality_pulled }
      ↓
[客户端接收] → GachaResult 展示动画
      ↓
[更新 UI] → 保底进度条刷新 → 新物品标记 NEW
```

### 5.2 保底状态机

```
状态: PITY = 0
  │
  ├── pull(1) → PITY++
  ├── pull(10) → PITY += 10
  │
  ├── 抽到最高品质? ──YES──→ PITY = 0（归零）
  │                      │
  │                     NO
  │                      │
  ├── PITY < 73? → 正常概率区间
  │
  ├── 73 ≤ PITY ≤ 89? → 软保底递增区（阶梯加成）
  │
  └── PITY ≥ 180? → 硬保底强制最高品质 → PITY = 0（归零）
```

---

## 六、API 接口

### 6.1 执行抽卡

```
POST /api/v1/gacha/pull
Authorization: Bearer <jwt_token>

Request Body:
{
    "pool": "hero",        // 必填: "hero" | "martial"
    "count": 10            // 必填: 1 | 10
}

Response (200 OK):
{
    "code": 0,
    "data": {
        "results": [
            {
                "config_id": "hero_002",
                "quality": "legendary",
                "name": "绝世剑圣",
                "is_new": true
            }
            // ... count 个结果项
        ],
        "new_pity": 42,
        "max_quality_pulled": true
    }
}
```

### 6.2 查询保底进度

```
GET /api/v1/gacha/pity
Authorization: Bearer <jwt_token>

Response (200 OK):
{
    "code": 0,
    "data": {
        "hero_pity": 42,       // 当前侠客池累计抽数
        "hero_hard": 180,       // 侠客池硬保底线
        "martial_pity": 15,     // 当前武功池累计抽数
        "martial_hard": 180     // 武功池硬保底线
    }
}
```

---

## 七、UI 界面说明

### 7.1 GachaPanel 布局结构

```
┌──────────────────────────────────┐
│  [返回]     侠客招募     侠客令:120│  ← 顶部标题栏
├──────────────────────────────────┤
│  [ 侠客池 ]  [ 武功池 ]           │  ← Tab 切换（双池）
├──────────────────────────────────┤
│                                  │
│    ╔═══════════════════╗         │
│    ║                   ║         │
│    ║  点击下方按钮招募  ║         │  ← 动画横幅区域（500px高）
│    ║     侠客           ║         │
│    ╚═══════════════════╝         │
│                                  │
├──────────────────────────────────┤
│ 保底进度: 42 / 180  已进入小保底  │  ← 进度条区域
├──────────────────────────────────┤
│     消耗: 侠客令 x1 / x10        │
│                                   │
│  [单次召唤 x1]   [十连召唤 x10]   │  ← 操作按钮
└──────────────────────────────────┘

=== 结果弹窗（抽卡后弹出遮罩层）===
┌──────────────────────────────────┐
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │  ← 半透明黑色遮罩
│  ┌────────────────────────────┐  │
│  │      召唤结果               │  │
│  │                             │  │
│  │  ┌────────┐ ┌────────┐     │  │  ← 十连2列排列
│  │  │hero_002│ │hero_003│     │  │     单抽居中大卡片
│  │  │绝品    │ │上品    │     │  │
│  │  │[NEW]   │ │        │     │  │
│  │  └────────┘ └────────┘     │  │
│  │                             │  │
│  │        [确认]               │  │
│  └────────────────────────────┘  │
└──────────────────────────────────┘
```

### 7.2 保底进度提示文字逻辑

| pity 范围 | 提示文字 | 文字颜色 |
|-----------|---------|----------|
| 0 ~ 49 | "距小保底还远" | 灰色 #969696 |
| 50 ~ 69 | "保底计数已过半" | 浅黄 #C8C896 |
| 70 ~ 89 | "已进入小保底递增区" | 橙色 #FFB464 |
| ≥ 90 | 接近硬保底 | 红色（建议增加） |

### 7.3 品质颜色映射

| 品质 | 显示颜色 | Hex |
|------|---------|-----|
| 传说/神品 | 金色 | #FFAA32 |
| 绝品 | 紫色 | #B464FF |
| 上品/优品 | 蓝色 | #50A0FF |
| 良品 | 绿色 | #64DCB4 |
| 凡品/普品 | 灰色 | #B4B4B4 |

---

## 八、数据模型

### 8.1 客户端数据结构

```typescript
interface GachaPoolConfig {
    rates: Record<number, number>;       // 品质 → 基础概率
    hardPity: number;                     // 硬保底次数
    softPityStart: number;                // 软保底起始次数
    softPityIncrement: number;            // 每次递增幅度
    tenPullMinQuality: number;            // 十连保底最低品质
    weights: Array<{ id: string; weight: number }>;  // 物品权重
}

interface GachaResultItem {
    type: 'hero' | 'martial';
    configId: string;
    instanceId: string;    // 新创建的唯一实例ID
    quality: number;       // 品质等级 1-5
    isNew: boolean;        // 是否首次获得
}

interface GachaResult {
    pool: 'hero' | 'martial';
    count: number;              // 1 or 10
    items: GachaResultItem[];
    triggeredPity: boolean;     // 是否触发了硬保底
    pityCount: number;          // 更新后的保底计数
}
```

### 8.2 服务端数据模型

```go
type GachaConfig struct {
    PoolType      string           `json:"pool_type"`
    QualityRates  map[string]float64 `json:"quality_rates"`
    HardPity      int              `json:"hard_pity"`
    SoftPityStart int              `json:"soft_pity_start"`
    SoftPityInc   float64          `json:"soft_pity_inc"`
    MinQuality10  string           `json:"min_quality_10"`
    Weights       map[string]int   `json:"weights"`
}

type GachaPullResult struct {
    Results          []GachaItemResult `json:"results"`
    NewPity          int               `json:"new_pity"`
    MaxQualityPulled bool              `json:"max_quality_pulled"`
}

type GachaItemResult struct {
    ConfigID string `json:"config_id"`
    Quality  string `json:"quality"`
    Name     string `json:"name"`
    IsNew    bool   `json:"is_new"`
}
```

### 8.3 数据库存储

**Player 表字段**：
- `hero_gacha_pity` INT — 侠客池当前保底计数
- `martial_gacha_pity` INT — 武功池当前保底计数

**GachaRecord 日志表**：
- `id` VARCHAR — 记录ID
- `openid` VARCHAR — 玩家ID
- `pool` VARCHAR — 卡池类型 (hero/martial)
- `count` INT — 抽取数量 (1/10)
- `results` JSON — 结果ConfigID列表
- `qualities` JSON — 对应品质列表

**HeroInstance / MartialInstance 表**（每次抽卡写入）：
- `id` VARCHAR — 主键 (openid:configId:random6)
- `openid` VARCHAR — 所属玩家
- `configId` VARCHAR — 配置ID
- `level` INT — 初始等级 = 1
- `star` INT — 初始星级 = 1
- `exp` INT — 初始经验 = 0
- `expToNext` INT — 升级所需经验 = 100
- `acupointOpened` JSON — 已开启穴位（空Map）

---

## 九、事件系统

抽卡过程通过 EventManager 发送以下事件，供其他模块监听：

| 事件名 | 数据 | 用途 |
|--------|------|------|
| `GACHA_RESULT` | `GachaResult` | 结果展示、统计追踪 |
| `GACHA_PITY_UPDATE` | `{ pool, pityCount, hardPity }` | UI进度条刷新、红点提醒 |

---

## 十、数值参考

### 10.1 期望抽数（E[N]）

基于基础概率（忽略软保底影响），获得各品质的期望抽数：

| 品质 | 侠客池 E[N] | 武功池 E[N] |
|------|------------|------------|
| 最高品（传/神） | **200 抽** | **200 抽** |
| 绝品 | **33 抽** | **33 抽** |
| 上品/优品 | **8 抽** | **7 抽** |
| 良品 | **3 抽** | **3 抽** |
| 凡品/普品 | **2 抽** | **2 抽** |

### 10.2 软保底下的有效期望（估算）

考虑 73 抽开始的软保底递增后，实际期望大幅降低：

| 品质 | 侠客池 有效 E[N] | 武功池 有效 E[N] |
|------|------------------|------------------|
| 最高品（传/神） | **~65-80 抽**（含保底） | **~65-80 抽** |
| 最差情况 | **180 抽**（硬保底兜底） | **180 抽** |

### 10.3 十连价值分析

| 方案 | 消耗 | 保证 |
|------|------|------|
| 单抽 × 10 | 10 令 | 无保证（理论可能全凡品） |
| 十连 × 1 | 10 令 | **至少 1 个上品/优品** |

> 十连与单抽等价成本但提供品质下限保证，因此**十连始终优于等量单抽**。

---

## 十一、已知问题与优化方向

### 🔴 需修复

| # | 问题 | 影响 | 建议 |
|---|------|------|------|
| 1 | **软保底起始值不一致**：Constants=90, JSON=90, service.go默认=70, bonus数组从73开始 | 不同环境行为不一致 | 统一为 73 |
| 2 | **服务端 randomFloat 使用时间戳伪随机** (`time.Now().UnixNano()%10000`) | 可预测、安全性不足 | 改用 `crypto/rand` 或 `math/rand/v2` |
| 3 | **_rollItem 未真正按品质筛选**：注释写"简化处理"，直接返回 true | 可能跨品质返回错误物品 | 接入完整配置表筛选逻辑 |
| 4 | **物品权重列表不完整**：凡品/普品缺失、绝品以上只有少量 | 权重不等于实际掉落分布 | 补全所有已实装物品的权重 |

### 🟡 建议优化

| # | 优化方向 | 说明 |
|---|---------|------|
| 5 | **添加限时UP池** | 特定侠客/武功 UP 概率 ×2，配合活动运营 |
| 6 | **抽卡动画** | 当前只有静态结果弹窗，缺少卡牌翻转/光效动画提升体验 |
| 7 | **抽卡历史记录** | GachaRecord 表已有数据，前端可增加"最近100抽"回顾功能 |
| 8 | **保底继承** | 同账号多设备登录时保底计数同步（目前靠 Redis 24h TTL） |
| 9 | **折扣/免费次数** | 每日首次免费单抽、每月免费十连×1 等，降低新手门槛 |
| 10 | **碎片合成** | 多次获得相同侠客时转为碎片，N 个碎片合成升星材料 |

---

## 十二、配置文件参考

完整配置位于：
- 客户端：`assets/resources/configs/gacha_hero.json` / `gacha_martial.json`
- 服务端默认值：`server/internal/service/gacha_service.go:getGachaConfig()` (L246-278)
- 全局参数：`server/internal/config/config.go` GameConfig.HeroPityHard / MartialPityHard

---

*本文档基于代码逆向工程生成，覆盖客户端 GachaSystem(279行) + GachaPanel(647行)、服务端 gacha_service.go(343行) + gacha.go handler(83行) 的完整实现。*
