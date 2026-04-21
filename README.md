# 武侠风云 Web 前端

基于 React + Phaser 的武侠回合制卡牌游戏 H5 前端。当前版本已经完成第一版战斗系统主链路联调，是本项目当前的主前端实现。

## 当前状态

- 当前主联调后端：`../wuxia-card-game/server`
- 当前战斗系统：PVE + PVP 第一版已打通
- 当前阵容体系：`default`、`pvp`、`pve`
- 当前战斗表现：血量、死亡、DOT 徽记、己方目标技能已接通

## 技术栈

- React 18 + TypeScript
- Phaser 3
- Zustand
- React Router
- Axios
- 原生 WebSocket
- Vite

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动开发环境

```bash
npm run dev
```

默认访问地址：`http://localhost:3000`

### 构建

```bash
npm run build
```

## 环境配置

复制 `.env.example` 为 `.env`：

```env
VITE_API_URL=http://localhost:18080/api/v1
VITE_WS_URL=ws://localhost:18081
```

默认规则：

- HTTP 请求走 `VITE_API_URL`
- WebSocket 会基于 `VITE_WS_URL` 拼接 `/ws`

## 当前战斗能力

- PVE 开战、逐回合、提交
- PVP 匹配、房间初始化、逐回合同步
- 三套阵容切换与保存
- DOT 状态徽记展示
- 己方目标技能选择
- 完整实例 ID 同步
- Phaser 战斗场景播放与回合 UI 控制

## 关键目录

```text
src/
├── game/
│   ├── BattleGame.ts
│   └── scenes/BattleScene.ts
├── net/
│   ├── api.ts
│   └── websocket.ts
├── store/
│   └── gameStore.ts
├── ui/panels/
│   ├── DeckPanel.tsx
│   ├── PvpPanel.tsx
│   ├── BattlePanel.tsx
│   └── 其他系统面板
└── config/
    ├── heroConfig.ts
    └── martialConfig.ts
```

## 联调约定

### 阵容接口

`/api/v1/deck` 当前只依赖以下结构：

- `active_deck_type`
- `default_deck`
- `pvp_deck`
- `pve_deck`

### PVE 开战

PVE 开战时前端会优先携带 `pve_deck` 快照：

- `stageId`
- `deckId`
- `deckType`
- `heroIds`
- `martialAssignment`

### PVP 匹配

PVP 匹配时前端会优先使用 `pvp_deck` 原始快照，而不是重新压缩成本地数字键。

### 目标选择规则

- `instant_damage` / `delayed_damage` / `debuff`：敌方目标
- `heal` / `buff`：己方目标

## 相关文档

- `docs/technical-design/BATTLE_SYSTEM_IMPLEMENTATION_V1.md`
- `docs/technical-design/BATTLE_PRESENTATION_V1_TASKS.md`
- `docs/product-design/BATTLE_SYSTEM_DESIGN.md`
- `docs/README.md`
