# 移动端竖屏适配指南

## 📱 概述

本项目是移动端竖屏游戏，已创建统一适配层 `responsive.css`，提供完整的屏幕尺寸适配方案。

## 🎯 设计原则

1. **移动端竖屏优先**：主要适配 375px - 428px 宽度
2. **安全区域适配**：自动处理刘海屏、挖孔屏
3. **响应式断点**：统一的断点系统
4. **字体和间距缩放**：使用 CSS clamp() 实现平滑缩放

## 📐 断点系统

### 宽度断点
- **XS**: `≤ 374px` (iPhone SE)
- **SM**: `375px - 427px` (iPhone 12/13/14 标准版)
- **MD**: `428px - 767px` (iPhone Pro Max)
- **LG**: `≥ 768px` (iPad Mini, 平板)
- **XL**: `≥ 1024px` (iPad Pro, 大平板)

### 高度断点
- **XS**: `≤ 666px` (iPhone SE)
- **SM**: `667px - 735px` (iPhone 8 Plus)
- **MD**: `736px - 811px` (iPhone X - 14)
- **LG**: `812px - 895px` (iPhone 11 - 14 Plus)
- **XL**: `≥ 896px` (iPhone 14 Pro Max)

## 🛠️ 使用方法

### 1. 页面容器适配

```tsx
// 方式1：使用工具类（推荐）
<div className="page-container page-with-header-footer">
  {/* 页面内容 */}
</div>

// 方式2：使用 CSS 变量
<div style={{
  paddingTop: 'calc(var(--safe-top) + var(--header-h))',
  paddingBottom: 'calc(var(--safe-bottom) + var(--footer-h))'
}}>
  {/* 页面内容 */}
</div>
```

### 2. 安全区域适配

```tsx
// 顶部安全区域
<div className="safe-top-md">...</div>

// 底部安全区域
<div className="safe-bottom-lg">...</div>

// 全方向安全区域
<div className="safe-all">...</div>
```

### 3. 固定元素定位

```tsx
// 固定头部
<header className="fixed-header">
  {/* 导航栏内容 */}
</header>

// 固定底部
<footer className="fixed-footer">
  {/* 底部导航栏 */}
</footer>

// 底部操作栏（带安全区域）
<div className="bottom-action-bar">
  <button>确定</button>
</div>
```

### 4. 响应式文字

```tsx
// 使用工具类
<h1 className="text-responsive-3xl">标题</h1>
<p className="text-responsive-base">正文内容</p>

// 使用 CSS 变量
<h1 style={{ fontSize: 'var(--text-3xl)' }}>标题</h1>
```

### 5. 响应式间距

```tsx
// 使用工具类
<div className="p-responsive-md gap-responsive-sm">
  {/* 内容 */}
</div>

// 使用 CSS 变量
<div style={{ 
  padding: 'var(--space-md)',
  gap: 'var(--space-sm)'
}}>
  {/* 内容 */}
</div>
```

### 6. 响应式网格

```tsx
// 自适应网格（推荐卡片列表）
<div className="grid-responsive">
  {/* 卡片会自动适应屏幕宽度 */}
  <Card />
  <Card />
</div>

// 固定2列网格
<div className="grid-responsive-2">
  <Card />
  <Card />
</div>

// 固定3列网格（小屏自动变2列）
<div className="grid-responsive-3">
  <Card />
  <Card />
  <Card />
</div>
```

### 7. 响应式隐藏

```tsx
// 在特定尺寸下隐藏
<div className="xs-hide">超小屏不显示</div>
<div className="lg-hide">平板不显示</div>
<div className="landscape-hide">横屏不显示</div>
```

### 8. 弹窗适配

```tsx
<div className="modal-container">
  <div className="modal-content">
    {/* 弹窗内容，自动适配安全区域 */}
  </div>
</div>
```

## 📝 页面适配检查清单

### ✅ 已完成适配的页面
- [x] MainPanel - 主界面（完整适配）
- [x] BattlePanel - 战斗界面（完整适配）
- [x] LoginPanel - 登录界面（完整适配）
- [x] DungeonPanel - 副本界面（完整适配）
- [x] GuildPanel - 帮派界面（完整适配）
- [x] CoopPanel - 组队界面（完整适配）
- [x] DeckPanel - 卡组界面（完整适配）
- [x] PvpPanel - PVP界面（完整适配）
- [x] MartialPanel - 武功界面（完整适配）
- [x] ActivityPanel - 活动界面（完整适配）
- [x] GachaPanel - 抽卡界面（部分适配）
- [x] ShopPanel - 商店界面（部分适配）
- [x] RankPanel - 排行榜界面（部分适配）

### 🔧 需要补充适配的页面
- [ ] HeroPanel - 侠客界面（需要添加底部安全区域）
- [ ] PlaceholderPanel - 占位界面（需要完整适配）

## 🎨 CSS 变量参考

### 安全区域变量
```css
--safe-top: env(safe-area-inset-top, 0px);
--safe-bottom: env(safe-area-inset-bottom, 0px);
--safe-left: env(safe-area-inset-left, 0px);
--safe-right: env(safe-area-inset-right, 0px);
```

### 尺寸变量
```css
--header-h: clamp(56px, 8vh, 72px);     /* 头部高度 */
--footer-h: clamp(60px, 9vh, 80px);    /* 底部高度 */
--tab-h: clamp(44px, 6vh, 52px);       /* 标签页高度 */
--card-h: clamp(120px, 18vh, 160px);   /* 卡片高度 */
```

### 字体变量
```css
--text-xs: clamp(10px, 2.5vw, 12px);
--text-sm: clamp(12px, 3vw, 14px);
--text-base: clamp(14px, 3.5vw, 16px);
--text-lg: clamp(16px, 4vw, 18px);
--text-xl: clamp(18px, 4.5vw, 22px);
--text-2xl: clamp(22px, 5.5vw, 28px);
--text-3xl: clamp(28px, 7vw, 36px);
```

### 间距变量
```css
--space-xs: clamp(4px, 1vw, 6px);
--space-sm: clamp(8px, 2vw, 12px);
--space-md: clamp(12px, 3vw, 16px);
--space-lg: clamp(16px, 4vw, 24px);
--space-xl: clamp(24px, 6vw, 32px);
--space-2xl: clamp(32px, 8vw, 48px);
```

### 圆角变量
```css
--radius-sm: clamp(6px, 1.5vw, 8px);
--radius-md: clamp(10px, 2.5vw, 14px);
--radius-lg: clamp(14px, 3.5vw, 20px);
--radius-xl: clamp(20px, 5vw, 28px);
--radius-full: 999px;
```

## 🚀 快速迁移指南

### 从旧代码迁移到适配层

**旧代码：**
```css
.panel-header {
  padding: 12px 16px;
  padding-top: calc(env(safe-area-inset-top, 0px) + 12px);
}

.panel-footer {
  padding: 12px 16px;
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 12px);
}

@media (max-width: 380px) {
  .panel-header { padding: 10px 12px; }
}
```

**新代码：**
```tsx
// 方式1：使用工具类
<header className="fixed-header safe-top-md p-responsive-md">
  {/* 内容 */}
</header>

<footer className="fixed-footer safe-bottom-md p-responsive-md">
  {/* 内容 */}
</footer>

// 方式2：使用 CSS 变量（更灵活）
<header style={{
  paddingTop: 'calc(var(--safe-top) + var(--space-md))',
  padding: 'var(--space-md)'
}}>
  {/* 内容 */}
</header>
```

## 💡 最佳实践

### 1. 使用 CSS 变量而非硬编码
```css
/* ❌ 不推荐 */
.header { height: 64px; }

/* ✅ 推荐 */
.header { height: var(--header-h); }
```

### 2. 使用 clamp() 实现平滑缩放
```css
/* ❌ 不推荐 */
@media (max-width: 380px) {
  .title { font-size: 16px; }
}
@media (min-width: 381px) {
  .title { font-size: 20px; }
}

/* ✅ 推荐 */
.title { font-size: var(--text-xl); }
```

### 3. 使用工具类减少重复代码
```tsx
/* ❌ 不推荐 */
<div style={{ padding: '12px 16px', gap: '8px' }}>

/* ✅ 推荐 */
<div className="p-responsive-md gap-responsive-sm">
```

### 4. 固定元素记得添加安全区域
```tsx
/* ❌ 不推荐 */
<div style={{ position: 'fixed', bottom: 0 }}>

/* ✅ 推荐 */
<div className="fixed-bottom">
```

### 5. 滚动容器使用优化类
```tsx
/* ❌ 不推荐 */
<div style={{ overflow: 'auto' }}>

/* ✅ 推荐 */
<div className="scroll-container hide-scrollbar">
```

## 🔍 调试技巧

### 1. 检查安全区域
在浏览器开发者工具中模拟 iPhone X：
- 打开 Chrome DevTools
- 切换到设备模式
- 选择 iPhone X 或自定义设备
- 勾选 "Show device frame"

### 2. 测试不同尺寸
使用 Chrome DevTools 的响应式设计模式：
- 拖动边框调整屏幕尺寸
- 测试横竖屏切换
- 测试不同设备预设

### 3. 检查 CSS 变量值
在控制台运行：
```javascript
getComputedStyle(document.documentElement).getPropertyValue('--safe-top')
getComputedStyle(document.documentElement).getPropertyValue('--header-h')
```

## 📚 相关文件

- `/src/styles/responsive.css` - 统一适配层
- `/src/styles/global.css` - 全局样式（需引入 responsive.css）
- 各页面 CSS 文件 - 使用适配变量和工具类

## 🎯 适配目标

- ✅ 支持 375px - 428px 宽度（主流手机）
- ✅ 支持 667px - 932px 高度（含刘海屏）
- ✅ 自动处理安全区域（刘海、底部指示器）
- ✅ 支持横屏模式（特殊优化）
- ✅ 支持平板设备（居中布局）
- ✅ 平滑缩放，无断点跳跃
