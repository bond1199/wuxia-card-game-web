# 武侠卡牌 - 微信小游戏

一款面向微信小游戏平台的**武侠类回合制对战卡牌网络游戏**，以侠客收集与武功搭配为核心策略。

## 技术栈

- **客户端**：Cocos Creator 3.x (TypeScript)
- **后端**：Go (Golang) + Gin + GORM
- **数据库**：MySQL + Redis
- **部署**：微信云托管（Docker）
- **通信**：HTTP RESTful + WebSocket (PVP)

## 项目结构

```
├── assets/scripts/          # 客户端 TypeScript 代码
│   ├── core/                # 核心框架（GameManager, EventManager 等）
│   ├── data/                # 数据定义与配置表
│   ├── net/                 # 网络通信层（HTTP + WebSocket）
│   ├── battle/              # 战斗系统（引擎、PVP控制器、特效）
│   ├── card/                # 卡牌系统（侠客、武功、抽卡）
│   ├── activity/            # 活动系统（每日、限时、成长任务）
│   ├── performance/         # 性能监控与画质自适应
│   ├── ui/panels/           # UI 面板
│   └── common/              # 通用工具
├── assets/resources/configs/ # JSON 配置表
├── server/                  # Go 后端服务
│   ├── cmd/server/          # 服务入口
│   ├── internal/
│   │   ├── config/          # 配置加载
│   │   ├── middleware/      # 中间件（JWT/限流/日志）
│   │   ├── model/           # 数据模型
│   │   ├── handler/         # HTTP API 处理器
│   │   ├── service/         # 业务逻辑层
│   │   ├── pvp/             # PVP WebSocket 模块
│   │   └── pkg/             # 内部工具包
│   ├── Dockerfile           # 云托管镜像配置
│   └── config.yaml          # 默认配置
├── openDataContext/         # 微信开放数据域（好友排行）
└── subpackages/             # 分包目录
```

## 快速开始

### 客户端

1. 安装 Cocos Creator 3.x
2. 用 Cocos Creator 打开项目根目录
3. 预览运行（浏览器或微信开发者工具）

### 后端

```bash
# 进入 server 目录
cd server

# 安装依赖
go mod tidy

# 复制并编辑配置
cp config.yaml config.local.yaml
# 编辑 config.local.yaml 中的数据库、Redis、微信 AppID 等配置

# 运行
go run ./cmd/server/ -config ./config.local.yaml
```

### Docker 部署

```bash
# 构建
docker build -t wuxia-card-game .

# 运行
docker run -p 8080:8080 -p 8081:8081 \
  -e WUXIA_DATABASE_PASSWORD=your_password \
  -e WUXIA_REDIS_PASSWORD=your_password \
  -e WUXIA_WECHAT_APP_ID=your_appid \
  -e WUXIA_WECHAT_APP_SECRET=your_secret \
  wuxia-card-game
```

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/v1/player/login | 微信登录 |
| GET  | /api/v1/player/info | 获取玩家信息 |
| GET  | /api/v1/hero/list | 获取侠客列表 |
| POST | /api/v1/hero/upgrade | 侠客升级 |
| POST | /api/v1/hero/star-up | 侠客升星 |
| GET  | /api/v1/martial/list | 获取武功列表 |
| POST | /api/v1/martial/upgrade | 武功升级 |
| POST | /api/v1/gacha/pull | 抽卡 |
| GET  | /api/v1/gacha/pity | 保底进度 |
| POST | /api/v1/battle/pve/submit | PVE 战斗提交 |
| POST | /api/v1/acupoint/open | 穴位开辟 |
| GET  | /api/v1/rank/list | 排行榜 |
| POST | /api/v1/activity/signin | 每日签到 |
| WS   | /ws/pvp | PVP 实时对战 |

## 核心系统

- **侠客系统**：凡品/良品/上品/绝品/传说 5 个品质，12 个穴位开辟
- **武功系统**：普/良/优/绝/神 5 个品质，即时/延迟伤害，穴位开辟与悟道
- **抽卡系统**：侠客池 + 武功池双池，大小保底机制
- **战斗系统**：回合制 PVE + 实时 PVP（10 秒操作时间）
- **等级解锁**：Lv.1-35+ 渐进式功能解锁
- **活动系统**：每日签到、每日副本、限时 UP、赛季竞技

## 设计风格

国风武侠风格，水墨意境 + 现代游戏 UI。色调以墨色、赤红、金色为主。
