# 武侠风云 Web — 战斗系统实现文档 V1

> 版本：v1.0  
> 更新时间：2026-04-21  
> 状态：已落地，可联调  
> 关联：`../product-design/BATTLE_SYSTEM_DESIGN.md`、`../product-design/PVP_SYSTEM_DESIGN.md`

---

## 1. 文档目标

本文档描述当前 H5 前端版本的战斗系统实现状态，重点说明 React + Phaser 这一套前端如何与 Go 后端联调、如何消费 PVE/PVP 协议、以及当前第一版战斗系统的边界。

---

## 2. 当前实现范围

H5 版本当前已经接通以下能力：

1. PVE 开战、逐回合请求、结果刷新、战斗提交
2. PVP 匹配、房间准备、战斗初始化、回合提交、结果播放
3. 三套阵容配置：默认阵容、PVP 阵容、PVE 阵容
4. 武功类型识别：伤害、DOT、治疗、增益、减益
5. DOT 状态徽记展示，包括层数、持续回合、置灰联动
6. 己方目标技能选择：治疗类、增益类牌可选己方侠客

---

## 3. 前端战斗架构

```text
src/
├── ui/panels/
│   ├── DeckPanel.tsx
│   ├── PvpPanel.tsx
│   └── BattlePanel.tsx
├── game/
│   ├── BattleGame.ts
│   └── scenes/BattleScene.ts
├── net/
│   ├── api.ts
│   └── websocket.ts
└── store/
    └── gameStore.ts
```

核心职责划分：

- `DeckPanel`：维护三套阵容并保存到后端
- `PvpPanel`：读取 `pvp_deck`，发起 PVP 匹配
- `BattlePanel`：战斗页状态机、PVE/PVP 请求编排、回合提交与同步
- `BattleScene`：Phaser 战斗渲染、目标选择、表现播放、状态徽记
- `gameStore`：战斗实例 ID、单位快照、手牌与全局状态
- `api.ts` / `websocket.ts`：封装 HTTP 与 WS 协议

---

## 4. 阵容与开战规则

### 4.1 三套阵容

`/api/v1/deck` 当前返回：

- `active_deck_type`
- `default_deck`
- `pvp_deck`
- `pve_deck`

前端保存时必须带 `deck_type`，并按当前标签页写入对应阵容。

### 4.2 PVE 开战

PVE 开战时，前端会优先从 `/deck` 读取 `pve_deck`，并在请求中携带：

- `stageId`
- `deckId`
- `deckType`
- `heroIds`
- `martialAssignment`

若 `pve_deck` 为空，再回退默认阵容。

### 4.3 PVP 匹配

PVP 匹配时，前端优先使用 `/deck` 返回的 `pvp_deck` 原始快照，不再把侠客或武功压成简化数字 ID。

---

## 5. 战斗数据模型

### 5.1 单位标识

H5 当前必须保留完整实例 ID，例如：

- 玩家侠客：`dev_wechat_test_001:hero_005`
- 敌方单位：`enemy_001_1`

不要再把这些实例 ID 压缩成 `5`、`001` 之类的本地数字键，否则会导致：

- 掉血串位
- 死亡状态串位
- 目标选择错误

### 5.2 手牌模型

前端手牌当前会保存以下关键语义：

- `instanceId`
- `configId`
- `type`
- `targetSide`

其中 `targetSide` 规则如下：

| 武功类型 | `targetSide` |
|----------|--------------|
| `instant_damage` | `enemy` |
| `delayed_damage` | `enemy` |
| `debuff` | `enemy` |
| `heal` | `ally` |
| `buff` | `ally` |

### 5.3 DOT 状态

前端当前对以下 DOT 做统一展示：

- 毒
- 灼
- 血

每个状态徽记展示：

- 状态颜色
- 剩余回合
- 当前层数

并且要和单位的移动、死亡置灰、回合更新保持同步。

---

## 6. PVE 联调实现

### 6.1 初始化

1. 前端调用 `/battle/pve/start`
2. 后端返回 battle snapshot、双方单位、初始手牌
3. `BattlePanel` 归一化数据
4. `BattleScene` 渲染双方阵容与初始 UI

### 6.2 回合执行

1. 玩家选择手牌
2. 根据 `targetSide` 选择敌方或己方目标
3. 前端构造 `actions`
4. 调用 `/battle/turn`
5. 后端回包后刷新：
   - 双方单位血量
   - 死亡状态
   - DOT 状态
   - 新回合手牌
   - 表现数据

### 6.3 结束

PVE 判定胜负后，前端提交 `/battle/pve/submit`，并进入结算界面。

---

## 7. PVP 联调实现

### 7.1 初始化

1. `PvpPanel` 发起匹配
2. 收到 `room_ready`
3. 进入战斗页
4. 收到 `room_info`
5. 用 `normalizeBattleUnit` 统一构建双方单位

### 7.2 回合

1. 玩家选牌与选目标
2. 通过 WebSocket 上报动作
3. 等待服务端广播 `turn_result`
4. `BattlePanel` 解析结果
5. `BattleScene` 播放表现并推进下一回合

### 7.3 权威原则

PVP 前端当前只负责：

- 展示
- 输入
- 动画播放

不负责自行推演真实数值结果。

---

## 8. 己方目标技能支持

当前前后端已经统一支持以下规则：

- `heal`：可选己方目标
- `buff`：可选己方目标

实现方式：

1. 手牌生成时写入 `targetSide`
2. `BattleScene` 根据 `targetSide` 限制可点击目标
3. 提交动作时带上正确的己方目标实例 ID
4. 后端根据武功类型解析目标池

若未选择目标：

- `heal` / `buff` 默认作用于施法者自己

---

## 9. DOT 表现同步

H5 当前已经接通后端返回的 DOT 增量信息，支持：

- 新增状态
- 刷新层数
- 跳伤后剩余回合更新
- 状态移除

前端表现目标：

- 徽记跟随单位
- 死亡后同步置灰
- 回合推进时数值即时刷新

---

## 10. 当前实现边界

当前第一版仍有以下边界：

1. 动画资源仍以通用模板为主
2. 复杂控制、护盾、反击等体系尚未完全展开
3. 战斗录像与回放能力未正式落地
4. AI 仍偏基础策略，不是完整博弈 AI

---

## 11. 联调检查清单

每次改动后建议至少检查：

1. `/deck` 是否正确返回三套阵容
2. PVE 开战是否携带 `pve_deck` 快照
3. PVP 匹配是否携带 `pvp_deck` 快照
4. 选中治疗 / 增益牌时是否只能点己方
5. DOT 徽记是否正确显示层数与回合
6. 单位死亡后是否不会在下一回合错误复活

---

## 12. 关联文档

- `../product-design/BATTLE_SYSTEM_DESIGN.md`
- `../product-design/PVP_SYSTEM_DESIGN.md`
- `./BATTLE_PRESENTATION_V1_TASKS.md`
- `./API_REFERENCE.md`
