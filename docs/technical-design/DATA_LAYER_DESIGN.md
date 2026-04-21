# 数据存储层技术文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、架构概览

```
┌─────────────────────────────────────────────────────────────┐
│                      游戏业务层                              │
│    PlayerDataManager / HeroManager / MartialManager 等      │
├─────────────────────────────────────────────────────────────┤
│                      数据类层（12个）                         │
│    PlayerData / HeroData / MartialData / BuffData / ...     │
├─────────────────────────────────────────────────────────────┤
│                      配置表层                                │
│    ConfigTables (JSON 配置加载与查询)                        │
├─────────────────────────────────────────────────────────────┤
│                      服务端同步                              │
│    HttpClient API 响应 → 更新本地数据类                      │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、数据类清单

| 文件 | 数据实体 | 说明 |
|------|----------|------|
| `PlayerData.ts` | PlayerData | 玩家基础信息（等级、货币、体力等） |
| `HeroData.ts` | HeroConfig / HeroInstance | 侠客配置与实例 |
| `MartialData.ts` | MartialConfig / MartialInstance | 武功配置与实例 |
| `SkinData.ts` | SkinConfig / SkinInstance | 皮肤配置与实例 |
| `BuffData.ts` | BuffConfig / BuffInstance | Buff 配置与实例 |
| `BattleData.ts` | BattleState | 战斗状态数据 |
| `DungeonData.ts` | DungeonConfig / DungeonState | 副本配置与状态 |
| `BossData.ts` | BossConfig / BossState | Boss 配置与状态 |
| `GuildData.ts` | GuildConfig / GuildState | 帮派配置与状态 |
| `GuildWar3v3Data.ts` | GuildWar3v3State | 帮派战 3v3 状态 |
| `CoopDungeonData.ts` | CoopDungeonState | 组队副本状态 |
| `AcupointData.ts` | AcupointMaterial / MeridianResonance | 穴位材料与共鸣 |

---

## 三、数据结构模式

### 3.1 Config vs Instance

**Config（配置）**：静态数据，从 JSON 配置表加载
```typescript
interface HeroConfig {
    id: string;              // 配置 ID
    name: string;            // 名称
    quality: number;         // 品质
    baseStats: HeroStats;    // 基础属性
    acupoints: HeroAcupointConfig[];  // 穴位配置
}
```

**Instance（实例）**：运行时数据，从服务端同步
```typescript
interface HeroInstance {
    instanceId: string;      // 实例唯一 ID
    configId: string;        // 关联配置 ID
    level: number;           // 等级
    star: number;            // 星级
    exp: number;             // 经验
    acupointOpened: Record<string, boolean>;  // 穴位开辟状态
    meridianResonance: string[];  // 经脉共鸣
}
```

### 3.2 属性计算

```typescript
function calcHeroStats(hero: HeroInstance, config: HeroConfig): HeroStats {
    // 基础属性
    let stats = { ...config.baseStats };
    
    // 等级加成
    stats = applyLevelBonus(stats, hero.level);
    
    // 星级加成
    stats = applyStarBonus(stats, hero.star);
    
    // 穴位加成
    for (const acupoint of config.acupoints) {
        if (hero.acupointOpened[acupoint.id]) {
            stats[acupoint.attrType] += acupoint.baseValue + acupoint.valuePerLevel * (hero.level - 1);
        }
    }
    
    return stats;
}
```

---

## 四、核心数据结构

### 4.1 PlayerData

```typescript
interface PlayerData {
    playerId: string;
    nickname: string;
    level: number;
    exp: number;
    
    // 货币
    gold: number;          // 金币
    silver: number;        // 银两
    copper: number;        // 铜钱
    gem: number;           // 元宝
    
    // 体力
    stamina: number;
    maxStamina: number;
    staminaRecoverAt: number;
    
    // PVP
    pvpScore: number;
    pvpRank: number;
    seasonWins: number;
    
    // 解锁
    unlockedFeatures: string[];
}
```

### 4.2 HeroInstance

```typescript
interface HeroInstance {
    instanceId: string;
    configId: string;
    level: number;
    star: number;          // 1-6 星
    exp: number;
    
    // 穴位
    acupointOpened: Record<string, boolean>;
    meridianResonance: string[];
    
    // 皮肤
    skinId: string;
}
```

### 4.3 MartialInstance

```typescript
interface MartialInstance {
    instanceId: string;
    configId: string;
    level: number;
    
    // 穴位
    acupointOpened: Record<string, boolean>;
    
    // 悟道
    enlightened: boolean;
}
```

---

## 五、配置表加载

### 5.1 ConfigTables

```typescript
class ConfigTables {
    private _configs: Map<string, any> = new Map();
    
    loadConfig(path: string): Promise<any> {
        return new Promise((resolve) => {
            resources.load(path, JsonAsset, (err, asset) => {
                if (err) {
                    console.error(`Failed to load config: ${path}`);
                    resolve(null);
                    return;
                }
                const data = asset.json;
                this._configs.set(path, data);
                resolve(data);
            });
        });
    }
    
    getConfig(path: string): any {
        return this._configs.get(path);
    }
    
    getHeroConfig(id: string): HeroConfig | null {
        const heroes = this.getConfig('configs/heroes');
        return heroes?.find(h => h.id === id);
    }
}
```

### 5.2 配置文件位置

```
resources/configs/
├── heroes.json        # 侠客配置
├── martials.json      # 武功配置
├── skins.json         # 皮肤配置
├── items.json         # 道具配置
├── dungeons.json      # 副本配置
├── bosses.json        # Boss 配置
└── hero_acupoints.json # 穴位与共鸣配置
```

---

## 六、服务端同步

### 6.1 登录同步

```typescript
// 登录后获取完整玩家数据
const res = await HttpClient.instance.get(API.GET_PLAYER_INFO);
PlayerDataManager.instance.initFromServer(res.data);
```

### 6.2 增量同步

```typescript
// 关键操作后同步
const res = await HttpClient.instance.post(API.UPGRADE_HERO, { heroId, level });
HeroManager.instance.updateHero(heroId, res.data.hero);
```

---

## 七、数据验证

### 7.1 服务端校验

所有关键数据变更由服务端验证：
- 等级上限
- 货币消耗
- 材料数量
- 副本次数

### 7.2 客户端校验

客户端仅做 UI 层校验：
- 显示是否足够
- 按钮是否可点击
- 进度条显示

---

## 八、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/data/PlayerData.ts` | 玩家数据 |
| `assets/scripts/data/HeroData.ts` | 侠客数据 |
| `assets/scripts/data/MartialData.ts` | 武功数据 |
| `assets/scripts/data/SkinData.ts` | 皮肤数据 |
| `assets/scripts/data/BuffData.ts` | Buff 数据 |
| `assets/scripts/data/BattleData.ts` | 战斗数据 |
| `assets/scripts/data/DungeonData.ts` | 副本数据 |
| `assets/scripts/data/BossData.ts` | Boss 数据 |
| `assets/scripts/data/GuildData.ts` | 帮派数据 |
| `assets/scripts/data/GuildWar3v3Data.ts` | 帮派战数据 |
| `assets/scripts/data/CoopDungeonData.ts` | 组队副本数据 |
| `assets/scripts/data/AcupointData.ts` | 穴位数据 |
| `assets/scripts/data/ConfigTables.ts` | 配置表管理 |

---

*本文档基于代码实现分析生成。*
