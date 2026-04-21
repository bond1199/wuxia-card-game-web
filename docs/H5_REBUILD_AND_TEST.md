# H5 重新构建和测试指南

## 问题描述

**修复的问题**：登录页面点击任意位置都能进入游戏

**修复方案**：
1. 移除 ButtonContainer 的事件监听
2. 添加 `UIOpacity.clickThrough` 让容器不拦截事件
3. 移除 LoginPanel 根节点的调试事件监听

---

## 重新构建 H5 版本

### **方法1：使用 Cocos Creator 编辑器（推荐）**

1. **打开 Cocos Creator 3.8.8**
   ```bash
   # 打开项目
   open -a "CocosCreator" /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game
   ```

2. **构建 Web Mobile 版本**
   - 菜单：`项目` → `构建发布`
   - 选择平台：`Web Mobile`
   - 起始场景：`LaunchScene.scene`
   - 压缩纹理：✅
   - MD5 缓存：✅
   - 点击：`构建`

3. **等待构建完成**
   - 构建时间：约 1-2 分钟
   - 构建输出：`build/web-mobile/`

---

### **方法2：使用命令行（如果可用）**

```bash
# 检查 Cocos Creator 命令行工具
/Applications/CocosCreator/Contents/MacOS/CocosCreator --help

# 构建 Web Mobile 版本
/Applications/CocosCreator/Contents/MacOS/CocosCreator \
  --project /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game \
  --build "platform=web-mobile;buildPath=build;debug=false"
```

---

## 启动测试服务器

### **1. 确保后端服务运行**

```bash
# 检查后端状态
curl http://localhost:18080/health

# 如果未运行，启动后端
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/server
go run ./cmd/server/ -config ./
```

### **2. 启动 H5 测试服务器**

```bash
# 进入构建目录
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/build/web-mobile

# 启动 HTTP 服务器（端口 8000）
python3 -m http.server 8000
```

### **3. 访问游戏**

```
http://localhost:8000
```

---

## 测试验证

### **测试1：点击按钮区域**

| 操作 | 预期结果 | 实际结果 |
|------|---------|---------|
| 点击"进入江湖"按钮 | ✅ 触发登录 | ✅ / ❌ |
| 点击按钮文字 | ✅ 触发登录 | ✅ / ❌ |
| 点击按钮边缘 | ✅ 触发登录 | ✅ / ❌ |

**验证方式**：
- 打开浏览器控制台（F12）
- 查看 Network 标签页
- 应该看到 `POST /api/v1/player/login` 请求

---

### **测试2：点击非按钮区域**

| 操作 | 预期结果 | 实际结果 |
|------|---------|---------|
| 点击标题"武侠风云" | ❌ 不触发登录 | ✅ / ❌ |
| 点击背景区域 | ❌ 不触发登录 | ✅ / ❌ |
| 点击版本号 | ❌ 不触发登录 | ✅ / ❌ |
| 点击底部诗句 | ❌ 不触发登录 | ✅ / ❌ |
| 点击空白区域 | ❌ 不触发登录 | ✅ / ❌ |

**验证方式**：
- 点击后不应该看到登录请求
- 控制台不应该有 `_onLoginClick called!` 日志

---

### **测试3：控制台日志验证**

打开浏览器控制台（F12），测试点击按钮和非按钮区域：

#### **点击按钮时应该看到的日志：**
```
[LoginPanel][Debug] TOUCH_START on LoginButton node
[LoginPanel][Debug] TOUCH_END on LoginButton node
[LoginPanel] _onLoginClick called!
[LoginPanel] Button state: { interactable: true, enabled: true, nodeActive: true }
[HttpClient] POST /api/v1/player/login
```

#### **点击非按钮区域时不应该看到的日志：**
```
❌ 不应该出现：[LoginPanel] _onLoginClick called!
❌ 不应该出现：[HttpClient] POST /api/v1/player/login
```

---

## 性能测试

### **1. 内存占用**

```javascript
// 浏览器控制台执行
performance.memory
// 目标：< 150MB
```

### **2. 帧率测试**

- 主界面目标：60fps
- 动画流畅度：无卡顿

### **3. 加载时间**

- 首屏加载：≤ 3 秒
- 资源加载：所有图片、音频正常加载

---

## 常见问题

### **问题1：构建失败**

**可能原因**：
- TypeScript 编译错误
- 资源引用错误
- 缓存问题

**解决方案**：
```bash
# 清理缓存
rm -rf /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/temp
rm -rf /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/library

# 重新构建
```

### **问题2：浏览器缓存**

**症状**：修改代码后，浏览器仍显示旧版本

**解决方案**：
- 强制刷新：`Ctrl + Shift + R`（Windows）或 `Cmd + Shift + R`（Mac）
- 清除缓存：浏览器设置 → 清除浏览数据

### **问题3：WebSocket 连接失败**

**症状**：控制台报错 `WebSocket connection failed`

**解决方案**：
```bash
# 检查 WebSocket 端口
lsof -i:18081

# 重启后端
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/server
go run ./cmd/server/ -config ./
```

---

## 测试清单

完成以下测试后，可以确认修复成功：

### **基础功能**
- [ ] 点击按钮 → 触发登录 ✅
- [ ] 点击非按钮区域 → 不触发登录 ✅
- [ ] 登录成功 → 进入主界面 ✅
- [ ] 控制台日志正确 ✅

### **性能指标**
- [ ] 首屏加载 < 3秒 ✅
- [ ] 主界面 FPS ≥ 60 ✅
- [ ] 内存占用 < 150MB ✅

### **兼容性**
- [ ] Chrome 浏览器正常 ✅
- [ ] Safari 浏览器正常 ✅
- [ ] 移动端浏览器正常 ✅

---

## 下一步

测试验证完成后：

1. **继续游戏测试**
   - 测试主界面功能
   - 测试侠客系统
   - 测试卡组系统
   - 测试战斗系统

2. **性能优化**
   - 图片压缩（PNG → WebP）
   - 音频优化（BGM 流式播放）
   - 代码分包（减少首屏加载）

3. **微信小游戏适配**
   - 使用 `build-templates/wechatgame/` 配置
   - 构建微信小游戏版本
   - 微信开发者工具测试

---

**修复完成时间**：2026-04-08 13:25  
**待测试验证**：重新构建后测试  
**预期测试时间**：5-10 分钟
