# Import 路径修复总结

## 问题原因

**错误认知**：之前认为 BasePanel 是独立的 `BasePanel.ts` 文件

**实际情况**：BasePanel 定义在 `UIManager.ts` 中，作为导出类

```typescript
// UIManager.ts
export class BasePanel extends Component {
    // ...
}
```

---

## 错误的 Import 方式

### ❌ 错误示例

```typescript
// 错误1：引用不存在的 BasePanel.ts 文件
import { BasePanel } from './BasePanel';
import { BasePanel } from './BasePanel.ts';

// 错误2：路径层级错误
import { UIManager } from './UIManager.ts';  // 应该是 ../UIManager
```

### ✅ 正确方式

```typescript
// 正确：从 UIManager.ts 导入 BasePanel
import { BasePanel } from '../UIManager';
import { BasePanel, UIManager, PanelLayer } from '../UIManager';
```

---

## 修复的文件列表

| 文件 | 错误 Import | 正确 Import |
|------|------------|------------|
| BossPanel.ts | `from './BasePanel.ts'` | `from '../UIManager'` |
| GuildPanel.ts | `from './BasePanel.ts'` | `from '../UIManager'` |
| GuildWar3v3Panel.ts | `from './BasePanel.ts'` | `from '../UIManager'` |
| GuildWarPanel.ts | `from './BasePanel'` | `from '../UIManager'` |
| CoopLobbyPanel.ts | `from './BasePanel'` | `from '../UIManager'` |
| CoopBattlePanel.ts | `from './BasePanel'` | `from '../UIManager'` |

---

## 目录结构

```
assets/scripts/
├── ui/
│   ├── UIManager.ts          ← BasePanel 定义在这里
│   └── panels/
│       ├── LoginPanel.ts      ← import { BasePanel } from '../UIManager'
│       ├── MainPanel.ts       ← import { BasePanel } from '../UIManager'
│       ├── BossPanel.ts       ← 已修复
│       ├── GuildPanel.ts      ← 已修复
│       └── ...
├── core/
│   ├── EventManager.ts        ← import from '../core/EventManager'
│   └── ...
└── data/
    ├── ConfigTables.ts        ← import from '../../data/ConfigTables'
    └── ...
```

---

## 路径层级规则

### **从 panels/ 目录引用其他模块**

| 目标目录 | 路径示例 |
|---------|---------|
| `ui/UIManager.ts` | `import { BasePanel } from '../UIManager'` |
| `core/EventManager.ts` | `import { EventManager } from '../../core/EventManager'` |
| `data/ConfigTables.ts` | `import { ConfigTables } from '../../data/ConfigTables'` |
| `net/HttpClient.ts` | `import { HttpClient } from '../../net/HttpClient'` |
| `manager/GuildManager.ts` | `import { GuildManager } from '../manager/GuildManager'` |
| `battle/GuildWarController.ts` | `import { GuildWarController } from '../battle/GuildWarController'` |

---

## Cocos Creator 3.8.8 Import 规则

### **规则1：相对路径不带扩展名（推荐）**

```typescript
// ✅ 推荐：不带扩展名
import { BasePanel } from '../UIManager';
import { EventManager } from '../../core/EventManager';

// ⚠️ 可选：带 .ts 扩展名（也可以工作）
import { BasePanel } from '../UIManager.ts';
import { EventManager } from '../../core/EventManager.ts';
```

### **规则2：绝对路径使用 'cc' 模块**

```typescript
// ✅ 正确：Cocos Creator 内置模块
import { _decorator, Component, Node } from 'cc';

// ❌ 错误：不要使用相对路径引用内置模块
import { Component } from '../../../cocos/engine';
```

### **规则3：同级目录引用使用 `./`**

```typescript
// ✅ 正确：同级目录
import { HeroData } from './HeroData';

// ❌ 错误：不要使用完整路径
import { HeroData } from '/Users/.../assets/scripts/data/HeroData';
```

---

## 验证方法

### **1. 检查编译日志**

在 Cocos Creator 编辑器中：
- 打开 `控制台` 面板
- 查看是否有模块找不到的错误
- 确认所有 import 都正常解析

### **2. 使用 grep 检查**

```bash
# 检查所有错误的 BasePanel 引用
grep -r "from.*BasePanel" assets/scripts/ui/panels/ | grep -v "from.*UIManager"

# 检查所有 import 语句
grep -r "^import" assets/scripts/ui/panels/ | grep -E "\.\/BasePanel"
```

### **3. TypeScript 编译检查**

```bash
# 在项目根目录执行
tsc --noEmit
```

---

## 常见错误

### **错误1：找不到模块**

```
Error: 以 file:///.../BossPanel.ts 为起点找不到模块 "./BasePanel"
```

**原因**：引用了不存在的文件

**解决**：检查文件是否存在，修正路径

---

### **错误2：路径层级错误**

```
import { UIManager } from './UIManager';  // ❌ 错误：应该是 ../UIManager
```

**原因**：`./` 表示当前目录，`../` 表示上级目录

**解决**：根据文件实际位置调整路径层级

---

### **错误3：扩展名问题**

```typescript
import { BasePanel } from '../UIManager.ts';  // ⚠️ 可以工作
import { BasePanel } from '../UIManager';     // ✅ 更推荐
```

**说明**：
- Cocos Creator 3.8.8 两种方式都支持
- 不带扩展名更简洁，推荐使用

---

## Import 路径检查清单

- [x] BasePanel 从 `../UIManager` 导入
- [x] UIManager 从 `../UIManager` 导入
- [x] EventManager 从 `../../core/EventManager` 导入
- [x] ConfigTables 从 `../../data/ConfigTables` 导入
- [x] HttpClient 从 `../../net/HttpClient` 导入
- [x] 不引用不存在的 `./BasePanel` 文件
- [x] 相对路径层级正确

---

**修复完成时间**：2026-04-08 13:30  
**修复文件数**：6 个  
**验证状态**：✅ 所有 import 路径已修复  
