# 音频系统技术文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、架构概览

```
┌─────────────────────────────────────────────────────────────┐
│                      游戏业务层                              │
│         AudioManager.instance.playBgm() / playSfx()         │
├─────────────────────────────────────────────────────────────┤
│                      Cocos Creator 引擎                      │
│              AudioSource + AudioClip + resources            │
├─────────────────────────────────────────────────────────────┤
│                      资源文件                                │
│    resources/audio/bgm/  - 背景音乐                          │
│    resources/audio/sfx/  - 音效                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、核心功能

### 2.1 BGM 管理

| 功能 | 方法 | 说明 |
|------|------|------|
| 播放 BGM | `playBgm(path, fadeIn?)` | 循环播放，支持淡入 |
| 停止 BGM | `stopBgm(fadeOut?)` | 支持淡出 |
| 设置音量 | `setBgmVolume(vol)` | 0-1 |
| 静音 | `muteBgm(muted)` | - |

### 2.2 音效管理

| 功能 | 方法 | 说明 |
|------|------|------|
| 播放音效 | `playSfx(path)` | 一次性播放 |
| 设置音量 | `setSfxVolume(vol)` | 0-1 |
| 静音 | `muteSfx(muted)` | - |

### 2.3 特殊功能

**武功品质音效**
```typescript
playMartialSfx(quality: number): void {
    const sfxMap = {
        1: 'martial_common',   // 凡品
        2: 'martial_fine',     // 良品
        3: 'martial_rare',     // 上品
        4: 'martial_epic',     // 绝品
        5: 'martial_legend',   // 神品
    };
    this.playSfx(sfxMap[quality]);
}
```

---

## 三、音频资源规范

### 3.1 目录结构

```
resources/audio/
├── bgm/
│   ├── main_menu.mp3      # 主城背景音乐
│   ├── battle_normal.mp3  # 普通战斗
│   ├── battle_boss.mp3    # Boss 战斗
│   ├── victory.mp3        # 胜利结算
│   └── defeat.mp3         # 失败结算
└── sfx/
    ├── button_click.mp3   # 按钮点击
    ├── card_draw.mp3      # 抽卡
    ├── martial_common.mp3 # 普通武功
    ├── martial_fine.mp3   # 良品武功
    ├── martial_rare.mp3   # 上品武功
    ├── martial_epic.mp3   # 绝品武功
    ├── martial_legend.mp3 # 神品武功
    ├── buff_add.mp3       # 添加 Buff
    ├── buff_remove.mp3    # 移除 Buff
    ├── level_up.mp3       # 升级
    └── item_get.mp3       # 获得物品
```

### 3.2 格式建议

| 类型 | 格式 | 采样率 | 码率 |
|------|------|--------|------|
| BGM | MP3 | 44.1kHz | 128kbps |
| SFX | MP3 | 22.05kHz | 96kbps |

### 3.3 文件大小控制

| 类型 | 单文件上限 | 说明 |
|------|------------|------|
| BGM | 2MB | 背景音乐较长 |
| SFX | 100KB | 音效应短小精悍 |

---

## 四、缓存机制

```typescript
private _clipCache: Map<string, AudioClip> = new Map();

// 加载时检查缓存
if (this._clipCache.has(path)) {
    return this._clipCache.get(path);
}

// 加载后存入缓存
this._clipCache.set(path, clip);
```

---

## 五、默认配置

| 参数 | 默认值 | 说明 |
|------|--------|------|
| BGM 音量 | 0.5 | 背景音乐音量 |
| SFX 音量 | 0.8 | 音效音量 |
| BGM 静音 | false | 默认不静音 |
| SFX 静音 | false | 默认不静音 |

---

## 六、扩展建议

### 6.1 短期

- [ ] 音量设置 UI 面板
- [ ] 设置持久化到本地存储
- [ ] BGM 切换淡入淡出效果

### 6.2 中期

- [ ] 音频预加载机制
- [ ] 按场景自动切换 BGM
- [ ] 3D 空间音效（如果需要）

---

## 七、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/core/AudioManager.ts` | 音频管理器 |

---

*本文档基于代码实现分析生成。*
