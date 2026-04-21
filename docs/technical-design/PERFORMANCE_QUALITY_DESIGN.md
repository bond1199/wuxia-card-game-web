# 性能与画质系统技术文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、架构概览

```
┌─────────────────────────────────────────────────────────────┐
│                      游戏业务层                              │
│    QualityManager.instance.applyQuality() / downgrade()     │
├─────────────────────────────────────────────────────────────┤
│                    PerformanceMonitor                        │
│         实时监控 FPS / 内存 / 设备基准分                      │
├─────────────────────────────────────────────────────────────┤
│                    Cocos Creator 引擎                        │
│              macro.QUALITY_SCALE / ENABLE_ANTIALIASING      │
├─────────────────────────────────────────────────────────────┤
│                    Platform 抽象层                           │
│         wx.getPerformanceInfo / performance.memory          │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、画质档位

### 2.1 三档预设

| 参数 | 高清 | 流畅 | 节能 |
|------|------|------|------|
| 阴影 | ✓ | ✗ | ✗ |
| 粒子比例 | 100% | 50% | 20% |
| 纹理质量 | 100% | 70% | 50% |
| 抗锯齿 | ✓ | ✗ | ✗ |
| 特效等级 | FULL | HALF | MINIMAL |
| 后处理 | ✓ | ✗ | ✗ |
| 最大光源 | 4 | 2 | 1 |

### 2.2 枚举定义

```typescript
enum QualityLevel {
    HIGH = 'high',
    MEDIUM = 'medium',
    LOW = 'low',
}

enum EffectLevel {
    FULL = 'full',         // 全特效
    HALF = 'half',         // 半特效
    MINIMAL = 'minimal',   // 最少特效
}
```

---

## 三、自动画质选择

### 3.1 设备基准分

```typescript
// 微信小游戏
const benchmark = wx.getSystemInfoSync()?.benchmarkLevel || 0;

// H5（默认中高端）
const benchmark = 15;
```

### 3.2 推荐画质

| 基准分 | 推荐画质 |
|--------|----------|
| >= 20 | HIGH |
| >= 10 | MEDIUM |
| < 10 | LOW |

---

## 四、运行时降级

### 4.1 性能告警响应

```typescript
// 性能监控检测到低 FPS 时
QualityManager.instance.downgrade();
```

### 4.2 降级逻辑

```
HIGH → MEDIUM → LOW（最低档不可再降）
```

---

## 五、核心 API

### 5.1 画质控制

| 方法 | 说明 |
|------|------|
| `init()` | 初始化，自动选择画质 |
| `applyQuality(level)` | 应用画质设置 |
| `setQuality(level)` | 切换画质 |
| `downgrade()` | 降低一档 |
| `getQualityLevel()` | 获取当前画质 |
| `getCurrentPreset()` | 获取当前预设 |
| `getParticleRate()` | 获取粒子比例 |
| `getEffectLevel()` | 获取特效等级 |
| `hasShadows()` | 是否开启阴影 |

### 5.2 特效时长调整

```typescript
// 根据画质调整特效播放时长
getAdjustedEffectDuration(baseDuration: number): number {
    switch (this._currentLevel) {
        case QualityLevel.HIGH:   return baseDuration;
        case QualityLevel.MEDIUM: return baseDuration * 0.85;
        case QualityLevel.LOW:    return baseDuration * 0.65;
    }
}
```

---

## 六、设置持久化

```typescript
// 保存
platform.storage.setItem('quality_setting', level);

// 读取
const saved = platform.storage.getItem('quality_setting');
```

---

## 七、事件系统

| 事件 | 数据 | 说明 |
|------|------|------|
| `PERF_QUALITY_CHANGE` | `(level, preset)` | 画质变更 |

---

## 八、扩展建议

### 8.1 短期

- [ ] 画质设置 UI 面板
- [ ] FPS 实时显示（调试模式）
- [ ] 内存使用监控

### 8.2 中期

- [ ] 动态粒子数量调整
- [ ] LOD（Level of Detail）系统
- [ ] 资源按画质分级加载

---

## 九、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/performance/QualityManager.ts` | 画质管理器 |
| `assets/scripts/performance/PerformanceMonitor.ts` | 性能监控 |
| `assets/scripts/platform/Platform.ts` | 平台抽象层 |

---

*本文档基于代码实现分析生成。*
