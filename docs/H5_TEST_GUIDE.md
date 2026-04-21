# H5 测试指南

## 快速开始

### 方法一：自动化脚本（推荐）

```bash
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game
./test-h5-auto.sh
```

**自动完成：**
1. ✅ 检查 H5 构建
2. ✅ 启动 MySQL 和 Redis
3. ✅ 启动后端服务（端口 18080）
4. ✅ 测试后端 API
5. ✅ 启动 H5 服务器（端口 8080）

---

### 方法二：手动启动

#### 1. 启动依赖服务

```bash
# 启动 MySQL
brew services start mysql

# 启动 Redis
brew services start redis
```

#### 2. 启动后端服务

```bash
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/server
go run ./cmd/server/ -config ./
```

**验证后端：**
```bash
curl http://localhost:18080/health
# 应返回: {"status":"ok"}
```

#### 3. 启动 H5 服务器

```bash
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/build/web-mobile
python3 -m http.server 8080
```

**访问游戏：**
```
http://localhost:8080
```

---

## 测试流程

### 1. 基础功能测试

#### 登录测试
- ✅ 游客登录（自动生成设备 ID）
- ✅ 获取 JWT Token
- ✅ 加载玩家数据

**检查点：**
- 浏览器控制台无错误
- 网络请求成功（200 OK）
- JWT Token 正常存储

#### 主界面测试
- ✅ 显示玩家信息（名称、等级、货币）
- ✅ 显示主菜单按钮
- ✅ 背景音乐播放

**检查点：**
- UI 正常渲染
- 按钮可点击
- 无卡顿

---

### 2. 核心功能测试

#### 侠客系统（HeroPanel）
```
点击 "侠客" 按钮
```

**测试项：**
- ✅ 侠客列表显示
- ✅ 品质颜色正确（传说/史诗/稀有/普通）
- ✅ 属性数值显示
- ✅ 侠客详情切换

**检查配置加载：**
```javascript
// 浏览器控制台执行
console.log(ConfigTables.instance.heroes)
```

#### 卡组系统（DeckPanel）
```
点击 "阵容" 按钮
```

**测试项：**
- ✅ 当前阵容显示
- ✅ 侠客选择列表
- ✅ 拖拽上阵/下阵
- ✅ 武功装备

#### 抽卡系统（GachaPanel）
```
点击 "抽卡" 按钮
```

**测试项：**
- ✅ 抽卡池切换（侠客池/武功池）
- ✅ 单抽/十连抽
- ✅ 保底进度显示
- ✅ 抽卡结果展示

**检查后端 API：**
```bash
# 测试抽卡
curl -X POST http://localhost:18080/api/v1/gacha/pull \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"pool":"hero","count":10}'
```

#### 战斗系统（BattlePanel）
```
点击 "闯关" → 选择关卡 → 开始战斗
```

**测试项：**
- ✅ 战斗场景加载
- ✅ 回合制战斗流程
- ✅ 技能释放特效
- ✅ 伤害计算正确
- ✅ 战斗结算

**关键测试点：**
- 回合倒计时（10秒）
- 技能冷却（CD）
- Buff 效果（中毒/眩晕/护盾）
- 连击链触发

---

### 3. 高级功能测试

#### PVP 对战
```
点击 "竞技" → 开始匹配
```

**测试项：**
- ✅ WebSocket 连接成功
- ✅ 匹配队列进入
- ✅ 对手匹配成功
- ✅ 回合同步
- ✅ 战斗结算

**检查 WebSocket：**
```javascript
// 浏览器控制台执行
console.log(WsClient.instance.state)
// 应输出: "connected"
```

#### 帮派系统（GuildPanel）
```
点击 "帮派" 按钮
```

**测试项：**
- ✅ 创建帮派
- ✅ 搜索帮派
- ✅ 申请加入
- ✅ 成员列表
- ✅ 权限管理

#### 帮派战（GuildWarPanel）
```
帮派界面 → 帮派战
```

**测试项：**
- ✅ 赛季信息显示
- ✅ 报名参赛
- ✅ 匹配结果
- ✅ 布阵设置
- ✅ 进攻战斗

#### 组队副本（CoopLobbyPanel）
```
点击 "副本" → 组队副本
```

**测试项：**
- ✅ 创建房间
- ✅ 加入房间
- ✅ 准备状态
- ✅ Boss 战斗
- ✅ 伤害统计

---

### 4. 性能测试

#### 内存占用
```javascript
// 浏览器控制台执行
performance.memory
// 应输出: { usedJSHeapSize, jsHeapSizeLimit }
```

**目标：**
- 初始内存 < 100MB
- 战斗内存 < 150MB

#### 帧率测试
```javascript
// 浏览器控制台执行
const stats = new Stats();
document.body.appendChild(stats.dom);
```

**目标：**
- 主界面 FPS ≥ 60
- 战斗场景 FPS ≥ 30

#### 网络延迟
```javascript
// 浏览器控制台执行
console.time('api');
await HttpClient.get('/api/v1/player/info');
console.timeEnd('api');
// 应 < 200ms
```

---

## 常见问题

### 问题1：后端服务启动失败

**症状：**
```
❌ 后端服务启动失败
```

**解决方案：**
```bash
# 1. 检查 MySQL 连接
mysql -u root -pabc123456 -e "SELECT 1;"

# 2. 检查 Redis 连接
redis-cli ping
# 应返回: PONG

# 3. 查看后端日志
tail -f /tmp/wuxia-server.log

# 4. 检查端口占用
lsof -i:18080
```

---

### 问题2：H5 构建不存在

**症状：**
```
❌ H5 构建不存在
```

**解决方案：**
```bash
# 方法1：在 Cocos Creator 编辑器中构建
# 菜单: 项目 → 构建发布 → web-mobile → 构建

# 方法2：命令行构建（需要 Cocos Creator 已安装）
# /Applications/CocosCreator.app/Contents/MacOS/CocosCreator --project /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game --build "platform=web-mobile"
```

---

### 问题3：浏览器控制台报错 "WebSocket connection failed"

**原因：**
后端 WebSocket 服务未启动（端口 18081）

**解决方案：**
```bash
# 检查 WebSocket 端口
lsof -i:18081

# 如果未运行，重启后端服务
cd /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/server
go run ./cmd/server/ -config ./
```

---

### 问题4：配置文件加载失败

**症状：**
```
Error: Failed to load config: heroes.json
```

**原因：**
配置文件路径错误或文件不存在

**解决方案：**
```bash
# 检查配置文件
ls -la /Users/zhangdawei/WorkBuddy/20260402104050/wuxia-card-game/assets/resources/configs/

# 应包含以下文件：
# heroes.json      - 侠客配置
# martials.json    - 武功配置
# enemies.json     - 敌人配置
# chapters.json    - 章节配置
# stage_rewards.json - 关卡奖励
# combos.json      - 连击配置
```

---

### 问题5：战斗卡死或黑屏

**可能原因：**
1. 资源加载失败
2. 配置数据缺失
3. JavaScript 错误

**调试步骤：**
```javascript
// 1. 检查资源加载
console.log(resources.getLoadedAssets())

// 2. 检查配置数据
console.log(ConfigTables.instance.heroes)
console.log(ConfigTables.instance.martials)

// 3. 检查战斗引擎状态
console.log(BattleEngine.instance.currentTurn)
```

---

## 移动端测试

### Chrome DevTools 模拟移动设备

1. 打开 Chrome DevTools (F12)
2. 点击设备工具栏图标（手机图标）
3. 选择设备：iPhone 12 Pro / Pixel 5
4. 刷新页面

### 真机测试（局域网）

#### 1. 查看本机 IP

```bash
ifconfig | grep "inet " | grep -v 127.0.0.1
# 例如: 192.168.1.100
```

#### 2. 修改服务器配置

编辑 `GameManager.ts`：
```typescript
private static readonly SERVER_CONFIG = {
    useSSL: false,
    host: '192.168.1.100',  // 替换为你的本机 IP
    httpPort: 18080,
    wsPort: 18081,
};
```

#### 3. 重新构建 H5

在 Cocos Creator 中重新构建 web-mobile

#### 4. 手机访问

```
http://192.168.1.100:8080
```

**注意：**
- 手机和电脑必须连接同一 Wi-Fi
- macOS 防火墙需允许传入连接

---

## 性能优化建议

### 当前包体大小：13MB

**优化目标：< 5MB**

#### 1. 图片压缩（预计减少 60%）
```bash
# 使用 TexturePacker 批量转换为 WebP
# 当前 PNG: 8MB
# 目标 WebP: 3MB
```

#### 2. 音频优化（预计减少 70%）
```bash
# BGM 改用流式播放（不打包进主包）
# 音效压缩为 MP3（单声道，22050Hz）
# 当前音频: 2MB
# 目标: 0.6MB
```

#### 3. 代码压缩（预计减少 40%）
```bash
# 在构建时勾选 "压缩代码" 和 "混淆"
# 当前代码: 2MB
# 目标: 1.2MB
```

---

## 测试报告模板

```markdown
# H5 测试报告

**测试时间：** 2026-04-08
**测试人员：** [你的名字]
**测试环境：** Chrome 120 / macOS 14

## 功能测试结果

| 功能模块 | 测试项 | 结果 | 备注 |
|---------|--------|------|------|
| 登录系统 | 游客登录 | ✅ | 自动生成设备 ID |
| 主界面 | UI 显示 | ✅ | 帧率 60fps |
| 侠客系统 | 列表显示 | ✅ | 品质颜色正确 |
| 卡组系统 | 上阵操作 | ✅ | 拖拽流畅 |
| 抽卡系统 | 十连抽 | ✅ | 保底机制正常 |
| 战斗系统 | 回合制战斗 | ⚠️ | 特效待优化 |
| PVP 对战 | 匹配战斗 | ❌ | WebSocket 断线 |
| 帮派系统 | 创建帮派 | ✅ | 正常 |
| 组队副本 | Boss 战斗 | ⚠️ | 伤害统计延迟 |

## 性能测试结果

- 初始内存：85MB
- 战斗内存：130MB
- 首屏加载：2.3秒
- 主界面 FPS：60fps
- 战斗 FPS：35fps

## 问题列表

1. **PVP 断线问题**（优先级：高）
   - 症状：匹配成功后 WebSocket 断开
   - 原因：待排查
   - 建议：检查心跳机制

2. **战斗特效卡顿**（优先级：中）
   - 症状：技能释放时 FPS 降至 25fps
   - 建议：优化粒子特效

## 下一步计划

1. 修复 PVP 断线问题
2. 优化战斗特效性能
3. 压缩图片资源（WebP）
4. 减小包体至 5MB 以内
```

---

## 测试完成清单

- [ ] 基础功能测试（登录/主界面）
- [ ] 核心功能测试（侠客/卡组/抽卡/战斗）
- [ ] 高级功能测试（PVP/帮派/组队副本）
- [ ] 性能测试（内存/帧率/加载时间）
- [ ] 移动端模拟测试
- [ ] 真机测试（可选）
- [ ] 性能优化
- [ ] 编写测试报告

---

**祝你测试顺利！有问题随时问我。** 🎮
