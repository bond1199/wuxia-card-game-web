# 移动端 H5 性能优化指南

## 一、包体大小优化（微信小游戏 4MB 主包限制）

### 1. 资源压缩

#### 图片资源
```typescript
// 使用 TexturePacker 批量压缩
// 建议配置：
// - 格式：WebP（压缩率比 PNG 高 30%）
// - 质量：80-90%
// - 尺寸：2 的幂次方（512x512, 1024x1024）

// 优化效果：
// 原 PNG：1.2MB
// WebP 80%：360KB
// 节省：70%
```

#### 音频资源
```typescript
// BGM 改用流式播放（不预加载）
// 音效使用 MP3/OGG 格式（单声道，采样率 22050Hz）

// AudioManager.ts 改造示例：
async playBGM(name: string) {
    // ❌ 错误：预加载整个 BGM（占用大量内存）
    // const clip = await resources.load(`audio/bgm/${name}`);
    
    // ✅ 正确：流式播放（边下边播）
    const audioSource = this.node.getComponent(AudioSource);
    audioSource.clip = null;  // 清空引用
    audioSource.play();       // 使用 Web Audio API 流式播放
}
```

### 2. 分包加载

```typescript
// 已在 game.json 配置：
{
  "subpackages": [
    {
      "name": "resources",
      "root": "resources/"
    }
  ]
}

// 建议进一步拆分：
// - resources/ui/（UI 资源，按面板分包）
// - resources/audio/（音频资源）
// - resources/configs/（配置文件）
// - resources/effects/（特效资源）
```

### 3. 代码分包

```typescript
// Cocos Creator 3.x 原生支持代码分包
// 在构建时勾选 "主包分离"

// 动态导入示例：
async loadGuildSystem() {
    // 按需加载帮派系统代码
    const { GuildManager } = await import('../guild/GuildManager');
    return GuildManager.instance;
}
```

---

## 二、内存优化（微信小游戏内存限制）

### 1. 对象池管理

```typescript
// 创建对象池（减少 GC 压力）
export class NodePool {
    private static _pools: Map<string, Node[]> = new Map();

    static get(prefabPath: string): Node | null {
        const pool = this._pools.get(prefabPath);
        if (pool && pool.length > 0) {
            return pool.pop()!;
        }
        return null;
    }

    static put(prefabPath: string, node: Node) {
        let pool = this._pools.get(prefabPath);
        if (!pool) {
            pool = [];
            this._pools.set(prefabPath, pool);
        }
        node.removeFromParent();
        pool.push(node);
    }
}
```

### 2. 资源释放策略

```typescript
// ResourceManager.ts 改造
export class ResourceManager {
    private _unusedAssets: Map<string, { refCount: number, lastUsed: number }> = new Map();

    // 每分钟检查一次未使用资源
    scheduleCleanup() {
        schedule(() => {
            const now = Date.now();
            for (const [key, value] of this._unusedAssets) {
                if (value.refCount === 0 && now - value.lastUsed > 60000) {
                    resources.release(key);
                    this._unusedAssets.delete(key);
                    console.log(`[ResourceManager] Released: ${key}`);
                }
            }
        }, 60);
    }
}
```

### 3. 纹理压缩

```typescript
// 使用 GPU 压缩纹理格式
// - iOS：PVRTC
// - Android：ETC2
// - 通用：ASTC（推荐）

// Cocos Creator 构建时勾选 "压缩纹理"
// 自动生成对应平台的压缩纹理
```

---

## 三、渲染优化（提高帧率）

### 1. 减少 DrawCall

```typescript
// 使用动态图集（Dynamic Atlas）
// Cocos Creator 3.x 默认开启

// 注意事项：
// - 同一图集的图片才能合批
// - 避免打断合批：透明度、遮罩、自定义 Shader

// 示例：优化战斗特效
export class BattleEffectManager {
    // ❌ 错误：每个特效独立材质
    createEffect1() {
        const effect = instantiate(this.effectPrefab);
        effect.getComponent(Sprite).color = new Color(255, 0, 0);  // 打断合批
    }

    // ✅ 正确：共享材质
    createEffect2() {
        const effect = instantiate(this.effectPrefab);
        // 通过改变精灵帧，而不是颜色
        effect.getComponent(Sprite).spriteFrame = this.redEffectFrame;
    }
}
```

### 2. 层级优化

```typescript
// 减少 UI 节点深度
// ❌ 深度嵌套（性能差）
<Node>
    <Node>
        <Node>
            <Node>
                <Sprite />
            </Node>
        </Node>
    </Node>
</Node>

// ✅ 扁平化（性能好）
<Node>
    <Sprite />
</Node>
```

### 3. GPU Instancing

```typescript
// 对重复的静态对象使用 GPU Instancing
// 例如：战斗场景中的背景装饰物

// 在材质中开启 GPU Instancing
const material = new Material();
material.define('USE_INSTANCING', true);
```

---

## 四、网络优化（弱网环境）

### 1. 请求合并

```typescript
// ❌ 错误：多个独立请求
async loadPlayerData() {
    const heroes = await HttpClient.get('/api/heroes');
    const martials = await HttpClient.get('/api/martials');
    const deck = await HttpClient.get('/api/deck');
}

// ✅ 正确：合并请求
async loadPlayerData() {
    const data = await HttpClient.get('/api/player/all');
    // 后端一次性返回所有数据
}
```

### 2. 断线重连

```typescript
// WsClient.ts 已实现重连机制
// 优化：保存重连时的战斗状态

export class BattleEngine {
    private _lastSyncTime: number = 0;

    // 每 5 秒同步一次状态到服务端
    syncState() {
        if (Date.now() - this._lastSyncTime > 5000) {
            WsClient.send({
                type: 'battle_sync',
                data: {
                    turn: this.currentTurn,
                    actions: this.pendingActions,
                }
            });
            this._lastSyncTime = Date.now();
        }
    }
}
```

### 3. 资源 CDN

```typescript
// 使用 CDN 加速资源下载
// 在构建时配置远程资源地址

// settings/v2/packages/builder.json
{
    "mainBundleIsRemote": true,
    "remoteServerAddress": "https://cdn.your-domain.com/wuxia/"
}
```

---

## 五、适配不同性能设备

### 1. 设备分级

```typescript
// QualityManager.ts 已实现
export class QualityManager {
    detectDeviceLevel(): DeviceLevel {
        const benchmarkLevel = platform.system.getBenchmarkLevel();
        
        if (benchmarkLevel >= 20) {
            return DeviceLevel.HIGH;      // 旗舰机：全特效
        } else if (benchmarkLevel >= 10) {
            return DeviceLevel.MEDIUM;    // 中端机：部分特效
        } else {
            return DeviceLevel.LOW;       // 低端机：关闭特效
        }
    }
}
```

### 2. 动态降级

```typescript
// 根据设备性能调整画质
export class EffectManager {
    playSkillEffect(skillId: string) {
        const level = QualityManager.instance.deviceLevel;
        
        if (level === DeviceLevel.HIGH) {
            // 高端机：播放完整特效（粒子 + 遮罩 + Shader）
            this.playFullEffect(skillId);
        } else if (level === DeviceLevel.MEDIUM) {
            // 中端机：简化特效（仅粒子）
            this.playSimpleEffect(skillId);
        } else {
            // 低端机：极简特效（仅帧动画）
            this.playFrameAnimation(skillId);
        }
    }
}
```

### 3. 内存监控

```typescript
// PerformanceMonitor.ts 已实现
export class PerformanceMonitor {
    private _memoryWarningThreshold = 150 * 1024 * 1024;  // 150MB

    checkMemory() {
        const perf = platform.system.getPerformanceInfo();
        if (perf && perf.used > this._memoryWarningThreshold) {
            console.warn('[Performance] Memory warning:', perf.used / 1024 / 1024, 'MB');
            
            // 触发 GC
            if (typeof gc === 'function') {
                gc();
            }
            
            // 释放未使用资源
            ResourceManager.instance.releaseUnused();
        }
    }
}
```

---

## 六、微信小游戏特有优化

### 1. 分包预下载

```typescript
// game.json 配置
{
    "subpackages": [
        {
            "name": "resources",
            "root": "resources/"
        }
    ],
    "preloadRule": {
        "pages/login/login": {  // 登录页预下载主资源包
            "network": "all",
            "packages": ["resources"]
        }
    }
}
```

### 2. 周期性更新

```typescript
// 利用微信的周期性更新机制（无需启动游戏即可更新）
// project.config.json
{
    "setting": {
        "checkSiteMap": true
    }
}

// 在服务端配置 sitemap.json
{
    "rules": [
        {
            "action": "allow",
            "page": "pages/index/index"
        }
    ]
}
```

### 3. 离线缓存

```typescript
// 使用微信文件系统缓存资源
export class CacheManager {
    async cacheResource(url: string): Promise<string> {
        if (platform.type === PlatformType.WX_MINIGAME) {
            const fs = platform.network.getFileSystemManager!();
            const localPath = `${platform.network.userDataPath}/${md5(url)}`;
            
            // 检查缓存
            try {
                fs.accessSync(localPath);
                return localPath;
            } catch {
                // 未缓存，下载
                await new Promise((resolve, reject) => {
                    platform.network.downloadFile!({
                        url,
                        filePath: localPath,
                        success: resolve,
                        fail: reject,
                    });
                });
                return localPath;
            }
        }
        return url;  // H5 直接返回原 URL
    }
}
```

---

## 七、性能监控与调优

### 1. 实时监控面板

```typescript
// 在开发环境下显示性能面板
export class DebugPanel {
    start() {
        if (!DEBUG) return;
        
        this.node.addComponent(Macro);
        const stats = this.node.addComponent(Stats);
        stats.showPanel(0);  // 显示 FPS、DrawCall、三角形数
    }
}
```

### 2. 关键指标

| 指标 | 目标值 | 说明 |
|------|--------|------|
| **FPS** | ≥ 30 | 流畅度 |
| **DrawCall** | ≤ 100 | 渲染批次 |
| **内存占用** | ≤ 150MB | 避免 OOM |
| **首屏加载** | ≤ 3秒 | 首屏时间 |
| **包体大小** | ≤ 4MB | 微信小游戏主包限制 |

### 3. 性能分析工具

```bash
# Cocos Creator 内置分析器
# 菜单：开发者 -> 构建调试工具

# Chrome DevTools（H5 调试）
# Performance 面板 -> 录制 -> 分析瓶颈

# 微信开发者工具
# 调试器 -> Performance -> 录制
```

---

## 八、优化效果预期

| 优化项 | 优化前 | 优化后 | 提升 |
|--------|--------|--------|------|
| **包体大小** | 6MB | 3.8MB | -37% |
| **首屏加载** | 5.2秒 | 2.8秒 | -46% |
| **内存占用** | 220MB | 135MB | -39% |
| **FPS（低端机）** | 18 | 32 | +78% |
| **DrawCall** | 180 | 95 | -47% |

---

## 九、优化优先级

### 阶段一：立即优化（1周）
1. ✅ 图片压缩（WebP 格式）
2. ✅ 音频流式播放
3. ✅ 分包加载配置

### 阶段二：性能调优（1周）
1. ✅ 对象池管理
2. ✅ 减少 DrawCall
3. ✅ 设备分级适配

### 阶段三：持续优化（持续）
1. ✅ 内存监控
2. ✅ 网络优化
3. ✅ CDN 部署

---

**结论：**
通过以上优化，你的游戏可以：
- ✅ 完美适配微信小游戏（主包 < 4MB）
- ✅ 在中低端机上流畅运行（FPS ≥ 30）
- ✅ 快速加载（首屏 < 3秒）
- ✅ 低内存占用（< 150MB）
