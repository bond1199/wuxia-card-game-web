# 叙事集成指南 - 技术实现与团队协作

## 🚀 概述

本文档为程序团队、美术团队和策划团队提供**叙事系统的技术实现方案**，确保叙事设计能够正确落地到游戏中。

---

## 📋 叙事文件清单

| 文件名 | 类型 | 用途 | 加载时机 |
|--------|------|------|----------|
| `WORLD_BIBLE.md` | Markdown | 世界观参考文档 | 开发期间 |
| `DIALOGUE_SYSTEM.md` | Markdown | 对话系统设计规范 | 开发期间 |
| `MARTIAL_ARTS.md` | Markdown | 武功叙事设定 | 开发期间 |
| `CHAPTER_1_STORY_SCRIPTS.md` | Markdown | 第一章完整剧情脚本 | 运行时参考 |
| `CHARACTER_VOICE_LINES.json` | JSON | 角色台词数据库 | 运行时加载 |
| `ENVIRONMENTAL_STORYTELLING.md` | Markdown | 环境叙事设计 | 开发期间 |

---

## 🛠️ 技术实现方案

### 1. 对话系统实现

#### 数据结构（TypeScript）

```typescript
// 对话节点类型
interface DialogueNode {
  id: string;                    // 节点ID，如 "stage_1_1_intro"
  speaker?: string;              // 说话人ID，如 "yegucheng"，空为旁白
  text: string;                  // 对话文本
  choices?: DialogueChoice[];    // 玩家选择分支
  next?: string;                 // 下一个节点ID
  effects?: DialogueEffect[];    // 对话触发效果
  condition?: DialogueCondition; // 显示条件
}

// 玩家选择
interface DialogueChoice {
  text: string;                  // 选项文本
  tag: string;                   // 选项标签（如"谦逊"、"挑战"）
  next: string;                  // 跳转节点ID
  effects?: DialogueEffect[];    // 选择触发效果
}

// 对话效果
interface DialogueEffect {
  type: 'add_item' | 'add_hero' | 'add_martial' | 'unlock_feature' | 'set_flag';
  params: Record<string, any>;   // 效果参数
}

// 对话条件
interface DialogueCondition {
  type: 'has_item' | 'has_hero' | 'flag_set' | 'level_above';
  params: Record<string, any>;
}
```

#### 对话管理器实现

```typescript
// assets/scripts/narrative/DialogueManager.ts

import { _decorator, Component } from 'cc';
import { EventManager } from '../core/EventManager.ts';
import { HttpClient } from '../net/HttpClient.ts';

export class DialogueManager extends Component {
  private static _instance: DialogueManager;
  public static get instance(): DialogueManager {
    return this._instance;
  }

  private dialogueData: Map<string, DialogueNode> = new Map();
  private currentDialogueId: string = '';
  private currentNodeId: string = '';

  // 初始化：从服务端加载对话数据
  async init() {
    const response = await HttpClient.get('/api/v1/narrative/dialogues');
    if (response.success) {
      response.data.forEach((node: DialogueNode) => {
        this.dialogueData.set(node.id, node);
      });
    }
  }

  // 开始对话
  startDialogue(dialogueId: string) {
    this.currentDialogueId = dialogueId;
    this.currentNodeId = dialogueId;
    this.processNode();
  }

  // 处理当前节点
  private processNode() {
    const node = this.dialogueData.get(this.currentNodeId);
    if (!node) {
      console.error(`Dialogue node not found: ${this.currentNodeId}`);
      this.endDialogue();
      return;
    }

    // 检查条件
    if (node.condition && !this.checkCondition(node.condition)) {
      // 条件不满足，跳过此节点
      if (node.next) {
        this.currentNodeId = node.next;
        this.processNode();
      } else {
        this.endDialogue();
      }
      return;
    }

    // 触发效果
    if (node.effects) {
      this.triggerEffects(node.effects);
    }

    // 发送对话显示事件
    EventManager.emit('dialogue_show', {
      speaker: node.speaker,
      text: node.text,
      choices: node.choices
    });
  }

  // 玩家选择分支
  selectChoice(choiceIndex: number) {
    const node = this.dialogueData.get(this.currentNodeId);
    if (!node || !node.choices || choiceIndex >= node.choices.length) {
      return;
    }

    const choice = node.choices[choiceIndex];
    
    // 触发选择效果
    if (choice.effects) {
      this.triggerEffects(choice.effects);
    }

    // 跳转到下一个节点
    this.currentNodeId = choice.next;
    this.processNode();
  }

  // 继续对话（无分支）
  continueDialogue() {
    const node = this.dialogueData.get(this.currentNodeId);
    if (!node) return;

    if (node.next) {
      this.currentNodeId = node.next;
      this.processNode();
    } else {
      this.endDialogue();
    }
  }

  // 结束对话
  private endDialogue() {
    EventManager.emit('dialogue_end');
    this.currentDialogueId = '';
    this.currentNodeId = '';
  }

  // 检查条件
  private checkCondition(condition: DialogueCondition): boolean {
    // 实现条件检查逻辑
    return true;
  }

  // 触发效果
  private triggerEffects(effects: DialogueEffect[]) {
    effects.forEach(effect => {
      switch (effect.type) {
        case 'add_item':
          // 添加物品
          EventManager.emit('item_add', effect.params);
          break;
        case 'add_hero':
          // 添加侠客
          EventManager.emit('hero_add', effect.params);
          break;
        case 'unlock_feature':
          // 解锁功能
          EventManager.emit('feature_unlock', effect.params);
          break;
        case 'set_flag':
          // 设置标志
          EventManager.emit('flag_set', effect.params);
          break;
      }
    });
  }
}
```

#### UI 集成示例

```typescript
// assets/scripts/ui/panels/DialoguePanel.ts

import { _decorator, Component, Label, Node, Button } from 'cc';
import { EventManager } from '../../core/EventManager.ts';
import { DialogueManager } from '../../narrative/DialogueManager.ts';

export class DialoguePanel extends Component {
  @property(Label)
  speakerLabel: Label | null = null;

  @property(Label)
  textLabel: Label | null = null;

  @property(Node)
  choicesContainer: Node | null = null;

  @property(Button)
  continueButton: Button | null = null;

  onLoad() {
    EventManager.on('dialogue_show', this.onDialogueShow, this);
    EventManager.on('dialogue_end', this.onDialogueEnd, this);
  }

  private onDialogueShow(data: any) {
    // 显示说话人
    if (this.speakerLabel) {
      this.speakerLabel.string = data.speaker || '旁白';
    }

    // 显示对话文本
    if (this.textLabel) {
      this.textLabel.string = data.text;
    }

    // 显示选择分支
    if (this.choicesContainer && data.choices) {
      this.choicesContainer.active = true;
      this.continueButton!.node.active = false;
      
      // 清空旧选择
      this.choicesContainer.removeAllChildren();
      
      // 创建新选择按钮
      data.choices.forEach((choice: any, index: number) => {
        const btnNode = this.createChoiceButton(choice.text, index);
        this.choicesContainer.addChild(btnNode);
      });
    } else {
      this.choicesContainer!.active = false;
      this.continueButton!.node.active = true;
    }
  }

  private createChoiceButton(text: string, index: number): Node {
    const btnNode = new Node(`Choice_${index}`);
    const btn = btnNode.addComponent(Button);
    const label = btnNode.addComponent(Label);
    
    label.string = text;
    label.fontSize = 24;
    
    btn.node.on(Button.EventType.CLICK, () => {
      DialogueManager.instance.selectChoice(index);
    }, this);
    
    return btnNode;
  }

  private onDialogueEnd() {
    // 关闭对话面板
    this.node.active = false;
  }
}
```

---

### 2. 角色台词系统实现

#### 台词数据加载

```typescript
// assets/scripts/narrative/CharacterDialogueManager.ts

export class CharacterDialogueManager {
  private static _instance: CharacterDialogueManager;
  private dialogueData: any = {};

  async init() {
    // 从服务端加载角色台词数据
    const response = await HttpClient.get('/api/v1/narrative/character-dialogues');
    if (response.success) {
      this.dialogueData = response.data;
    }
  }

  // 获取角色特定场景台词
  getDialogue(characterId: string, scene: string, context?: string): string {
    const character = this.dialogueData.characters[characterId];
    if (!character) return '';

    const dialogues = character.dialogues[scene];
    if (!dialogues) return '';

    // 如果是数组，随机返回一句
    if (Array.isArray(dialogues)) {
      return dialogues[Math.floor(Math.random() * dialogues.length)];
    }

    // 如果是对象，根据context返回
    if (context && dialogues[context]) {
      if (Array.isArray(dialogues[context])) {
        return dialogues[context][Math.floor(Math.random() * dialogues[context].length)];
      }
      return dialogues[context];
    }

    return '';
  }

  // 获取武功释放台词
  getSkillDialogue(characterId: string, skillId: string, phase: string): string {
    const character = this.dialogueData.characters[characterId];
    if (!character) return '';

    const skill = character.dialogues.skill_cast?.[skillId];
    if (!skill) return '';

    return skill[phase] || '';
  }

  // 获取好感度问候台词
  getGreetingDialogue(characterId: string, favorLevel: number): string {
    const character = this.dialogueData.characters[characterId];
    if (!character) return '';

    const greetings = character.dialogues.greeting;
    if (!greetings) return '';

    if (favorLevel < 30) {
      return greetings.low_favor;
    } else if (favorLevel < 70) {
      return greetings.medium_favor;
    } else {
      return greetings.high_favor;
    }
  }
}
```

#### 战斗中台词触发

```typescript
// assets/scripts/battle/BattleEngine.ts

// 在战斗开始时触发
startBattle() {
  // 获取上场侠客的战斗开始台词
  this.playerHeroes.forEach(hero => {
    const dialogue = CharacterDialogueManager.instance.getDialogue(
      hero.configId,
      'battle_start'
    );
    if (dialogue) {
      this.showBattleDialogue(hero, dialogue);
    }
  });
}

// 在武功释放时触发
useSkill(hero: HeroData, skill: MartialData) {
  // 获取释放前台词
  const beforeDialogue = CharacterDialogueManager.instance.getSkillDialogue(
    hero.configId,
    skill.configId,
    'before'
  );
  if (beforeDialogue) {
    this.showBattleDialogue(hero, beforeDialogue);
  }

  // 执行武功逻辑...

  // 获取施放时台词
  const castingDialogue = CharacterDialogueManager.instance.getSkillDialogue(
    hero.configId,
    skill.configId,
    'casting'
  );
  if (castingDialogue) {
    this.showBattleDialogue(hero, castingDialogue);
  }
}

// 在击杀敌人时触发
onEnemyKilled(killer: HeroData, victim: HeroData) {
  const killDialogue = CharacterDialogueManager.instance.getSkillDialogue(
    killer.configId,
    killer.lastUsedSkill,
    'kill'
  );
  if (killDialogue) {
    this.showBattleDialogue(killer, killDialogue);
  }
}
```

---

### 3. 环境叙事实现

#### 环境叙事触发器

```typescript
// assets/scripts/narrative/EnvironmentalNarrative.ts

interface EnvironmentalTrigger {
  id: string;
  type: 'position' | 'time' | 'item' | 'hero' | 'favor';
  condition: Record<string, any>;
  narrativeId: string;
  triggered: boolean;
}

export class EnvironmentalNarrativeManager {
  private triggers: EnvironmentalTrigger[] = [];

  // 初始化环境叙事触发器
  init() {
    this.loadTriggers();
  }

  // 从配置加载触发器
  private loadTriggers() {
    // 从JSON配置加载
    const config = require('../../../configs/environmental_narrative.json');
    this.triggers = config.triggers;
  }

  // 每帧检查触发条件
  update(dt: number) {
    this.triggers.forEach(trigger => {
      if (trigger.triggered) return;

      if (this.checkTrigger(trigger)) {
        this.triggerNarrative(trigger);
        trigger.triggered = true;
      }
    });
  }

  // 检查触发条件
  private checkTrigger(trigger: EnvironmentalTrigger): boolean {
    switch (trigger.type) {
      case 'position':
        return this.checkPositionTrigger(trigger.condition);
      case 'time':
        return this.checkTimeTrigger(trigger.condition);
      case 'item':
        return this.checkItemTrigger(trigger.condition);
      case 'hero':
        return this.checkHeroTrigger(trigger.condition);
      case 'favor':
        return this.checkFavorTrigger(trigger.condition);
      default:
        return false;
    }
  }

  // 位置触发检查
  private checkPositionTrigger(condition: any): boolean {
    const playerPos = GameManager.instance.playerPosition;
    const targetPos = condition.position;
    const distance = Math.sqrt(
      Math.pow(playerPos.x - targetPos.x, 2) +
      Math.pow(playerPos.y - targetPos.y, 2)
    );
    return distance <= condition.radius;
  }

  // 时间触发检查
  private checkTimeTrigger(condition: any): boolean {
    const currentHour = new Date().getHours();
    return currentHour >= condition.startHour && currentHour <= condition.endHour;
  }

  // 道具触发检查
  private checkItemTrigger(condition: any): boolean {
    return GameManager.instance.hasItem(condition.itemId);
  }

  // 侠客触发检查
  private checkHeroTrigger(condition: any): boolean {
    return GameManager.instance.hasHeroInTeam(condition.heroId);
  }

  // 好感度触发检查
  private checkFavorTrigger(condition: any): boolean {
    const favor = GameManager.instance.getHeroFavor(condition.heroId);
    return favor >= condition.minFavor;
  }

  // 触发环境叙事
  private triggerNarrative(trigger: EnvironmentalTrigger) {
    EventManager.emit('environmental_narrative_trigger', {
      narrativeId: trigger.narrativeId
    });
  }
}
```

---

## 🎨 美术团队协作

### 需求文档格式

**场景氛围描述表**:

| 场景名称 | 时间段 | 主色调 | 氛围关键词 | 参考图 |
|----------|--------|--------|-----------|--------|
| 白云城 | 白天 | 白、淡蓝、金 | 仙境、孤寂、剑意 | [参考图链接] |
| 白云城 | 夜晚 | 深蓝、金色微光 | 寂静、孤独 | [参考图链接] |
| 华山派 | 白天 | 灰、暗红、破败 | 险峻、残垣、沧桑 | [参考图链接] |

**侠客立绘需求表**:

| 侠客ID | 场景 | 表情 | 动作 | 特效要求 |
|--------|------|------|------|----------|
| yegucheng | 白云城剑阁 | 冷淡、专注 | 练剑、凝视远方 | 剑光、云雾 |
| linghuchong | 茶馆 | 豪爽、洒脱 | 喝酒、大笑 | 酒气、剑影 |

---

## 🧪 测试清单

### 对话系统测试

- [ ] 所有对话节点可正常触发
- [ ] 分支选择正确跳转
- [ ] 对话效果正确执行（获得物品/侠客）
- [ ] 条件判断正确（有道具/无道具显示不同对话）
- [ ] 对话可正常跳过
- [ ] 对话记录正确保存（已读对话可跳过）

### 角色台词测试

- [ ] 战斗台词随机播放不重复
- [ ] 好感度台词根据好感度正确显示
- [ ] 武功台词与武功配置正确对应
- [ ] 台词语音正常播放（如有配音）
- [ ] 台词本地化文本正确显示

### 环境叙事测试

- [ ] 位置触发器正确检测玩家位置
- [ ] 时间触发器在不同时间段正确触发
- [ ] 道具/侠客触发器正确检测
- [ ] 环境叙事显示方式正确（UI提示/角色台词/画面特写）
- [ ] 触发器不会重复触发

---

## 📝 后续扩展

### 本地化支持

```typescript
// 对话文本本地化
interface LocalizedDialogueNode {
  id: string;
  text: {
    'zh-CN': string;
    'en-US': string;
    'ja-JP': string;
  };
  choices?: {
    text: {
      'zh-CN': string;
      'en-US': string;
      'ja-JP': string;
    };
    next: string;
  }[];
}

// 获取本地化文本
function getLocalizedText(node: LocalizedDialogueNode): string {
  const lang = GameManager.instance.currentLanguage;
  return node.text[lang] || node.text['zh-CN'];
}
```

### 剧情热更新

- 所有对话数据存储在服务端数据库
- 客户端启动时检查版本号
- 如有更新，下载最新对话数据并缓存
- 支持增量更新（仅下载修改的对话节点）

---

**文档版本**: v1.0  
**创建日期**: 2026-04-08  
**负责人**: 叙事设计师 Kent  
**适用团队**: 程序、美术、策划
