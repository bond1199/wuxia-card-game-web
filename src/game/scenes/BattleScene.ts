/**
 * 战斗场景 - Phaser 实现
 * 回合制卡牌对战核心渲染
 */
import Phaser from 'phaser'
import { getMartialConfig } from '../../config/martialConfig'

// 战斗单位数据
interface BattleUnit {
  id: number
  instanceId?: string
  configId?: string  // 侠客配置ID（如 "hero_001"）
  heroId?: number    // 侠客数字ID
  name: string
  hp: number
  maxHp: number
  mp: number         // 内力值
  maxMp: number      // 最大内力值
  atk: number
  def: number
  spd: number
  crit?: number
  quality: 'legendary' | 'epic' | 'rare' | 'common'
  isPlayer: boolean
  sprite?: Phaser.GameObjects.Container
  hpBar?: Phaser.GameObjects.Graphics
  hpTrailBar?: Phaser.GameObjects.Graphics
  hpText?: Phaser.GameObjects.Text
  nameText?: Phaser.GameObjects.Text
  originX?: number
  originY?: number
  displayedHpRatio?: number
  hpTrailEvent?: Phaser.Time.TimerEvent
  statusBadgeLayer?: Phaser.GameObjects.Container
  activeStatusEffects?: BattleStatusEffect[]
}

// 手牌数据
interface HandCard {
  id: number
  martialId: string  // 武功配置ID
  ownerHeroId?: string
  name: string
  cost: number
  desc: string
  quality: 'legendary' | 'epic' | 'rare' | 'common'
  type: 'attack' | 'defense' | 'support'
  targetSide?: 'ally' | 'enemy'
  value: number
}

// 品质颜色
const QUALITY_COLORS: Record<string, number> = {
  legendary: 0xFF8C00,  // 传说 - 橙色
  epic: 0x9932CC,       // 史诗 - 紫色
  rare: 0x4169E1,       // 稀有 - 蓝色
  common: 0x32CD32,     // 普通 - 绿色
  // 后端返回的品质映射
  SSR: 0xFF8C00,        // SSR - 橙色（对应 legendary）
  SR: 0x9932CC,         // SR - 紫色（对应 epic）
  R: 0x4169E1,          // R - 蓝色（对应 rare）
  N: 0x32CD32,          // N - 绿色（对应 common）
}

const QUALITY_CSS: Record<string, string> = {
  legendary: '#FF8C00',
  epic: '#9932CC',
  rare: '#4169E1',
  common: '#32CD32',
  // 后端返回的品质映射
  SSR: '#FF8C00',
  SR: '#9932CC',
  R: '#4169E1',
  N: '#32CD32',
}

const HP_BAR_WIDTH = 70
const HP_BAR_X = -35
const HP_BAR_Y = -58
const HP_BAR_HEIGHT = 6
const HP_TRAIL_DELAY_MS = 280
const HP_TRAIL_TWEEN_MS = 260
const HIT_STOP_MS = 70
const HEAVY_HIT_STOP_MS = 95
const MARTIAL_LABEL_SMALL_MS = 420
const MARTIAL_LABEL_LARGE_MS = 700

interface DamageNumberOptions {
  sourceLabel?: string
  sourceColor?: string
  resultLabel?: string
  resultColor?: string
  scale?: number
}

interface BattleStatusEffect {
  key: string
  label: string
  shortLabel: string
  color: string
  stacks?: number
  duration?: number
  isDot?: boolean
}

interface DamageSourceMeta {
  sourceLabel?: string
  sourceColor?: string
  resultLabel?: string
  resultColor?: string
}

interface AttackPresentationMeta {
  isHeavyHit: boolean
  resultLabel?: string
  resultColor?: string
}

type AttackVisualStyle = 'default' | 'sword' | 'palm' | 'finger' | 'poison'

interface BattleBuffChange {
  hero_id?: string
  heroId?: string
  buff_type?: string
  buffType?: string
  stacks?: number
  duration?: number
  added?: boolean
}

interface BattleComboHit {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  chain_name?: string
  chainName?: string
  display_text?: string
  displayText?: string
}

interface BattleWeaknessHit {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  weakness_type?: string
  weaknessType?: string
  display_text?: string
  displayText?: string
}

interface BattleTurnPresentation {
  buffChanges?: BattleBuffChange[]
  comboHits?: BattleComboHit[]
  weaknessHits?: BattleWeaknessHit[]
}

interface BattleActionPlayback {
  player_id?: string
  playerId?: string
  actor_id?: string
  actorId?: string
  hero_id?: string
  heroId?: string
  action_type?: string
  actionType?: string
  martial_id?: string
  martialId?: string
  target_id?: string
  targetId?: string
}

interface BattleDamagePlayback {
  actor_id?: string
  actorId?: string
  target_id?: string
  targetId?: string
  damage?: number
  martial_id?: string
  martialId?: string
  is_crit?: boolean
  isCrit?: boolean
}

interface BattleHpChange {
  hero_id?: string
  heroId?: string
  current_hp?: number
  currentHp?: number
}

type ServerBattleUnit = Partial<BattleUnit> & {
  id?: string | number
  instanceId?: string
  heroId?: string | number
  configId?: string
}

export class BattleScene extends Phaser.Scene {
  // 战斗状态
  private playerUnits: BattleUnit[] = []
  private enemyUnits: BattleUnit[] = []
  private handCards: HandCard[] = []
  private currentRound: number = 1
  private maxRounds: number = 10
  private turnTimer: number = 10
  private timerEvent?: Phaser.Time.TimerEvent  // 定时器引用
  private isPlayerTurn: boolean = true
  private battleEnded: boolean = false
  private selectedCardIndex: number = -1
  private selectedTargetIndex: number = -1
  private selectedTargetSide: 'ally' | 'enemy' = 'enemy'
  private battleType: 'pve' | 'pvp' = 'pve'  // 战斗类型：PVE 或 PVP

  // 操作状态（PVP 模式）
  private playerSubmitted: boolean = false  // 玩家是否已提交操作
  private enemySubmitted: boolean = false   // 对手是否已提交操作
  private playerTimedOut: boolean = false   // 玩家是否超时
  private enemyTimedOut: boolean = false   // 对手是否超时

  // UI 元素
  private roundText!: Phaser.GameObjects.Text
  private timerText!: Phaser.GameObjects.Text
  private timerBar!: Phaser.GameObjects.Graphics  // 倒计时进度条
  private handContainer!: Phaser.GameObjects.Container
  private cardContainers: Phaser.GameObjects.Container[] = []  // 存储手牌容器
  private actionButtons: Phaser.GameObjects.Container[] = []
  private hudMessage?: Phaser.GameObjects.Container
  private hudMessageTimer?: Phaser.Time.TimerEvent
  private _resultOverlay?: Phaser.GameObjects.Container

  // 操作状态指示器（PVP 模式）
  private playerStatusIcon?: Phaser.GameObjects.Text  // 玩家状态图标
  private enemyStatusIcon?: Phaser.GameObjects.Text   // 敌方状态图标

  // 回调
  private onBattleEnd?: (result: 'win' | 'lose' | 'draw') => void
  private onTurnSubmit?: (actions: any[]) => void
  // 需要预加载的侠客ID列表（从 init 数据中提取）
  private heroIdsToLoad: string[] = []

  constructor() {
    super({ key: 'BattleScene' })
  }

  /** 预加载资源 */
  preload() {
    // 使用从 init 中提取的侠客ID，只加载阵容中的侠客图片
    const heroIds = this.heroIdsToLoad.length > 0 
      ? this.heroIdsToLoad 
      : ['hero_001', 'hero_002', 'hero_003', 'hero_004', 'hero_005', 
         'hero_006', 'hero_007', 'hero_008', 'hero_009', 'hero_011',
         'hero_012', 'hero_013', 'hero_014', 'hero_015']  // 回退到默认测试数据
    
    heroIds.forEach(heroId => {
      // 使用与 DeckPanel 相同的路径格式：/images/heroes/hero_xxx.png
      this.load.image(heroId, `/images/heroes/${heroId}.png`)
    })
    
    // 忽略图片加载错误，避免控制台报错
    this.load.on('loaderror', (fileObj: any) => {
      console.log(`[Battle] 图片加载失败（正常现象）: ${fileObj.key}`)
    })
  }

  /** 从 playerUnits 和 enemyUnits 提取需要预加载的侠客ID */
  private extractHeroIds(): string[] {
    const heroIdSet = new Set<string>()
    
    // 辅助函数：将 configId 或 heroId 转换为图片文件名格式
    // configId 可能是: "hero_001", "1", "001"
    // heroId 是数字: 1, 2, 3
    const toHeroImageId = (configId: string | number | undefined, heroId: number | undefined): string | null => {
      if (configId !== undefined && configId !== null) {
        // 如果已经是 hero_xxx 格式，直接返回
        if (typeof configId === 'string' && configId.startsWith('hero_')) {
          return configId
        }
        // 如果是纯数字字符串或数字，转换为 hero_xxx 格式
        const num = typeof configId === 'string' ? parseInt(configId) : configId
        if (!isNaN(num)) {
          return `hero_${String(num).padStart(3, '0')}`
        }
      }
      // 备用：使用 heroId（数字）
      if (heroId !== undefined && heroId !== null) {
        return `hero_${String(heroId).padStart(3, '0')}`
      }
      return null
    }
    
    // 从玩家阵容提取
    this.playerUnits.forEach(unit => {
      const imageId = toHeroImageId(unit.configId, unit.heroId)
      if (imageId) {
        heroIdSet.add(imageId)
      }
    })
    
    // 从敌方阵容提取
    this.enemyUnits.forEach(unit => {
      const imageId = toHeroImageId(unit.configId, unit.heroId)
      if (imageId) {
        heroIdSet.add(imageId)
      }
    })
    
    return Array.from(heroIdSet)
  }

  init(data: any) {
    this.currentRound = data?.round || 1
    this.turnTimer = data?.turnTimeLeft ?? 10
    this.isPlayerTurn = true
    this.battleEnded = false
    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
    this.playerUnits = []
    this.enemyUnits = []
    this.handCards = []
    this.actionButtons = []
    this.hudMessage?.destroy()
    this.hudMessage = undefined
    this.hudMessageTimer?.remove(false)
    this.hudMessageTimer = undefined

    // 接收战斗类型参数
    this.battleType = data?.battleType || 'pve'

    // 接收最大回合数参数（从后端获取）
    this.maxRounds = data?.maxRounds || 30

    if (data?.onBattleEnd) this.onBattleEnd = data.onBattleEnd
    if (data?.onTurnSubmit) this.onTurnSubmit = data.onTurnSubmit

    // 优先使用外部传入的真实数据，否则使用测试数据
    if (data?.playerUnits && data?.playerUnits.length > 0) {
      this.playerUnits = data.playerUnits.map((u: any) => ({
        ...u,
        isPlayer: true,
        sprite: undefined,
        hpBar: undefined,
        hpTrailBar: undefined,
        hpText: undefined,
        nameText: undefined,
        originX: undefined,
        originY: undefined,
        displayedHpRatio: undefined,
        hpTrailEvent: undefined,
        statusBadgeLayer: undefined,
        activeStatusEffects: [],
      }))
    }
    if (data?.enemyUnits && data?.enemyUnits.length > 0) {
      this.enemyUnits = data.enemyUnits.map((u: any) => ({
        ...u,
        isPlayer: false,
        sprite: undefined,
        hpBar: undefined,
        hpTrailBar: undefined,
        hpText: undefined,
        nameText: undefined,
        originX: undefined,
        originY: undefined,
        displayedHpRatio: undefined,
        hpTrailEvent: undefined,
        statusBadgeLayer: undefined,
        activeStatusEffects: [],
      }))
    }
    if (data?.handCards && data?.handCards.length > 0) {
      this.handCards = data.handCards
    }

    // 如果没有外部数据，加载测试数据（开发模式）
    if (this.playerUnits.length === 0) {
      this.loadTestData()
    }

    // 提取需要预加载的侠客ID（从 playerUnits 和 enemyUnits 中提取 configId）
    this.heroIdsToLoad = this.extractHeroIds()
  }

  create() {
    const { width, height } = this.scale

    // 绘制背景
    this.drawBackground(width, height)

    // 绘制顶部信息栏
    this.drawTopBar(width)

    // 绘制战斗区域
    this.drawBattleArea(width, height)

    // 绘制手牌区
    this.drawHandCards(width, height)

    // 绘制操作按钮
    this.drawActionButtons(width, height)

    // 启动回合计时器
    this.startTurnTimer()
  }

  /** 加载测试战斗数据 */
  private loadTestData() {
    this.playerUnits = [
      { id: 1, name: '令狐冲', hp: 3200, maxHp: 3200, mp: 100, maxMp: 100, atk: 450, def: 180, spd: 120, quality: 'legendary', isPlayer: true },
      { id: 2, name: '任盈盈', hp: 2800, maxHp: 2800, mp: 100, maxMp: 100, atk: 380, def: 220, spd: 135, quality: 'epic', isPlayer: true },
      { id: 3, name: '东方不败', hp: 3500, maxHp: 3500, mp: 100, maxMp: 100, atk: 520, def: 150, spd: 145, quality: 'legendary', isPlayer: true },
    ]

    this.enemyUnits = [
      { id: 101, name: '金轮法王', hp: 3800, maxHp: 3800, mp: 100, maxMp: 100, atk: 480, def: 200, spd: 110, quality: 'legendary', isPlayer: false },
      { id: 102, name: '欧阳锋', hp: 3000, maxHp: 3000, mp: 100, maxMp: 100, atk: 420, def: 170, spd: 125, quality: 'epic', isPlayer: false },
      { id: 103, name: '梅超风', hp: 2500, maxHp: 2500, mp: 100, maxMp: 100, atk: 350, def: 160, spd: 140, quality: 'rare', isPlayer: false },
    ]

    this.handCards = [
      { id: 1, martialId: 'martial_001', name: '独孤九剑', cost: 3, desc: '对单体造成450%攻击伤害', quality: 'legendary', type: 'attack', targetSide: 'enemy', value: 4.5 },
      { id: 2, martialId: 'martial_002', name: '吸星大法', cost: 2, desc: '吸取敌人生命值', quality: 'epic', type: 'attack', targetSide: 'enemy', value: 2.0 },
      { id: 3, martialId: 'martial_003', name: '易筋经', cost: 2, desc: '恢复30%最大生命', quality: 'epic', type: 'support', targetSide: 'ally', value: 0.3 },
      { id: 4, martialId: 'martial_004', name: '铁布衫', cost: 1, desc: '提升50%防御2回合', quality: 'rare', type: 'defense', targetSide: 'ally', value: 0.5 },
      { id: 5, martialId: 'martial_005', name: '清风剑法', cost: 1, desc: '对全体造成120%攻击伤害', quality: 'common', type: 'attack', targetSide: 'enemy', value: 1.2 },
    ]
  }

  /** 绘制背景 */
  private drawBackground(width: number, height: number) {
    const bg = this.add.graphics()

    // 渐变背景
    bg.fillGradientStyle(0x0a0a1a, 0x0a0a1a, 0x151835, 0x1a1a2e, 1)
    bg.fillRect(0, 0, width, height)

    // 中央光晕
    bg.fillStyle(0x645090, 0.08)
    bg.fillCircle(width / 2, height * 0.35, 200)

    // 地面线
    bg.lineStyle(1, 0xD4A843, 0.15)
    bg.beginPath()
    bg.moveTo(0, height * 0.55)
    bg.lineTo(width, height * 0.55)
    bg.strokePath()
  }

  /** 绘制顶部信息栏 */
  private drawTopBar(width: number) {
    const barHeight = 58
    const bar = this.add.graphics()
    bar.fillStyle(0x050613, 0.8)
    bar.fillRect(0, 0, width, barHeight)
    bar.fillStyle(0xD4A843, 0.08)
    bar.fillRect(0, 0, width, 1)
    bar.lineStyle(1, 0xD4A843, 0.22)
    bar.beginPath()
    bar.moveTo(0, barHeight)
    bar.lineTo(width, barHeight)
    bar.strokePath()

    // 回合信息
    this.roundText = this.add.text(width / 2, 10, `第 ${this.currentRound}/${this.maxRounds} 回合`, {
      fontSize: '15px',
      color: '#D4A843',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5, 0)

    // 倒计时文字
    this.timerText = this.add.text(width / 2, 29, `⏱ ${this.turnTimer}s`, {
      fontSize: '16px',
      color: '#ff6464',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5, 0)

    // 倒计时进度条
    this.timerBar = this.add.graphics()
    this.updateTimerBar(width)

    // 我方/敌方标识
    this.add.text(16, 10, '我方', {
      fontSize: '12px',
      color: '#4CAF50',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    })

    this.add.text(width - 16, 10, '对手', {
      fontSize: '12px',
      color: '#ff6464',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(1, 0)

    // PVP 模式操作状态指示器（初始隐藏）
    if (this.battleType === 'pvp') {
      this.createStatusIndicators(width)
    }
  }

  /** 创建操作状态指示器（PVP模式） */
  private createStatusIndicators(width: number) {
    this.playerStatusIcon = this.add.text(16, 29, '', {
      fontSize: '13px',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0, 0)

    this.enemyStatusIcon = this.add.text(width - 16, 29, '', {
      fontSize: '13px',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(1, 0)

    // 初始状态更新
    this.updateStatusIndicators()
  }

  /** 更新操作状态指示器 */
  private updateStatusIndicators() {
    if (!this.playerStatusIcon || !this.enemyStatusIcon) return

    // 玩家状态
    if (this.playerTimedOut) {
      this.playerStatusIcon.setText('已超时')
      this.playerStatusIcon.setColor('#FF5722')  // 红色
    } else if (this.playerSubmitted) {
      this.playerStatusIcon.setText('已提交')
      this.playerStatusIcon.setColor('#4CAF50')  // 绿色
    } else {
      this.playerStatusIcon.setText('思考中')
      this.playerStatusIcon.setColor('#FFA000')  // 黄色
    }

    // 敌方状态
    if (this.enemyTimedOut) {
      this.enemyStatusIcon.setText('已超时')
      this.enemyStatusIcon.setColor('#FF5722')  // 红色
    } else if (this.enemySubmitted) {
      this.enemyStatusIcon.setText('已提交')
      this.enemyStatusIcon.setColor('#4CAF50')  // 绿色
    } else {
      this.enemyStatusIcon.setText('思考中')
      this.enemyStatusIcon.setColor('#FFA000')  // 黄色
    }

    // 添加状态变化动画
    this.animateStatusChange(this.playerStatusIcon)
    this.animateStatusChange(this.enemyStatusIcon)
  }

  /** 状态变化动画 */
  private animateStatusChange(statusIcon: Phaser.GameObjects.Text | undefined) {
    if (!statusIcon) return

    // 缩放动画
    this.tweens.add({
      targets: statusIcon,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 150,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: statusIcon,
          scaleX: 1,
          scaleY: 1,
          duration: 150,
          ease: 'Power2',
        })
      }
    })
  }

  /** 设置玩家操作状态 */
  public setPlayerSubmitted(submitted: boolean) {
    this.playerSubmitted = submitted
    this.updateStatusIndicators()
  }

  /** 设置对手操作状态 */
  public setEnemySubmitted(submitted: boolean) {
    this.enemySubmitted = submitted
    this.updateStatusIndicators()
  }

  /** 设置对手超时状态 */
  public setEnemyTimedOut(timedOut: boolean) {
    this.enemyTimedOut = timedOut
    this.updateStatusIndicators()
  }

  /** 重置操作状态（每回合开始时调用） */
  public resetTurnStatus() {
    this.playerSubmitted = false
    this.enemySubmitted = false
    this.playerTimedOut = false
    this.enemyTimedOut = false
    this.updateStatusIndicators()
  }

  /** 更新倒计时进度条 */
  private updateTimerBar(width: number) {
    if (!this.timerBar) return
    this.timerBar.clear()

    const barWidth = 108
    const barHeight = 5
    const x = width / 2 - barWidth / 2
    const y = 49

    // 更新倒计时文字位置
    if (this.timerText) {
      this.timerText.setX(width / 2)
    }

    // 进度条背景
    this.timerBar.fillStyle(0x333333, 0.8)
    this.timerBar.fillRoundedRect(x, y, barWidth, barHeight, 3)

    // 进度条填充（颜色渐变：绿→黄→红）
    const ratio = this.turnTimer / 10
    let barColor = 0x4CAF50  // 绿色（> 5s）
    if (ratio <= 0.5 && ratio > 0.25) {
      barColor = 0xFFA000  // 黄色（2.5s - 5s）
    } else if (ratio <= 0.25) {
      barColor = 0xF44336  // 红色（< 2.5s）
    }

    const fillWidth = barWidth * ratio
    this.timerBar.fillStyle(barColor, 1)
    this.timerBar.fillRoundedRect(x, y, fillWidth, barHeight, 3)
  }

  /** 更新倒计时文字颜色 */
  private updateTimerColor() {
    if (!this.timerText) return

    const ratio = this.turnTimer / 10
    let color = '#4CAF50'  // 绿色（> 5s）
    if (ratio <= 0.5 && ratio > 0.25) {
      color = '#FFA000'  // 黄色（2.5s - 5s）
    } else if (ratio <= 0.25) {
      color = '#F44336'  // 红色（< 2.5s）
    }

    this.timerText.setColor(color)
  }

  /** 绘制战斗区域 */
  private drawBattleArea(width: number, height: number) {
    const areaTop = 56
    const areaHeight = height * 0.45

    // 敌方单位（上方）
    const enemyStartX = width / 2 - (this.enemyUnits.length - 1) * 70
    this.enemyUnits.forEach((unit, i) => {
      const x = enemyStartX + i * 140
      const y = areaTop + 60
      this.createUnitSprite(unit, x, y)
    })

    // 玩家单位（下方）
    const playerStartX = width / 2 - (this.playerUnits.length - 1) * 70
    this.playerUnits.forEach((unit, i) => {
      const x = playerStartX + i * 140
      const y = areaTop + areaHeight - 60
      this.createUnitSprite(unit, x, y)
    })

    // VS 分隔
    this.add.text(width / 2, areaTop + areaHeight / 2, 'VS', {
      fontSize: '24px',
      color: '#D4A843',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5).setAlpha(0.4)
  }

  /** 创建战斗单位精灵 */
  private createUnitSprite(unit: BattleUnit, x: number, y: number) {
    const container = this.add.container(x, y)
    unit.originX = x
    unit.originY = y
    const qualityColor = QUALITY_COLORS[unit.quality] || QUALITY_COLORS.common
    const qualityCss = QUALITY_CSS[unit.quality] || QUALITY_CSS.common

    // 背景圆
    const bg = this.add.graphics()
    bg.fillStyle(qualityColor, 0.2)
    bg.fillCircle(0, 0, 42)
    bg.lineStyle(2, qualityColor, 0.6)
    bg.strokeCircle(0, 0, 42)
    container.add(bg)

    // 内圈
    const inner = this.add.graphics()
    inner.fillStyle(0x1a1a2e, 0.9)
    inner.fillCircle(0, 0, 36)
    container.add(inner)

    // 尝试加载侠客立绘图片
    let heroImage: Phaser.GameObjects.Image | null = null
    if (unit.configId) {
      const textureKey = unit.configId  // 直接使用 configId 作为 key（如 "hero_001"）
      if (this.textures.exists(textureKey)) {
        heroImage = this.add.image(0, 0, textureKey)
        heroImage.setDisplaySize(60, 60)  // 设置图片大小
        heroImage.setOrigin(0.5)
        container.add(heroImage)
      }
    }

    // 如果没有侠客图片，显示角色首字
    if (!heroImage) {
      const nameChar = unit.name.charAt(0)
      const charText = this.add.text(0, -4, nameChar, {
        fontSize: '24px',
        color: qualityCss,
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
      container.add(charText)
    }

    // 名称
    unit.nameText = this.add.text(0, 52, unit.name, {
      fontSize: '12px',
      color: '#ffffff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5)
    container.add(unit.nameText)

    // 血条背景
    const hpBg = this.add.graphics()
    hpBg.fillStyle(0x333333, 0.8)
    hpBg.fillRoundedRect(HP_BAR_X, HP_BAR_Y, HP_BAR_WIDTH, HP_BAR_HEIGHT, 3)
    container.add(hpBg)

    unit.hpTrailBar = this.add.graphics()
    container.add(unit.hpTrailBar)

    // 血条
    unit.hpBar = this.add.graphics()
    container.add(unit.hpBar)
    this.updateHpBar(unit, true)

    // 血量文字
    unit.hpText = this.add.text(0, -64, `${unit.hp}/${unit.maxHp}`, {
      fontSize: '10px',
      color: '#ffffff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5)
    container.add(unit.hpText)

    unit.statusBadgeLayer = this.add.container(28, -30)
    container.add(unit.statusBadgeLayer)
    this.refreshStatusBadges(unit)

    unit.sprite = container
    this.updateUnitVisualState(unit)

    // 可点击（选择目标）
    bg.setInteractive(new Phaser.Geom.Circle(0, 0, 42), Phaser.Geom.Circle.Contains)
    bg.on('pointerdown', () => {
      if (!this.isPlayerTurn || this.selectedCardIndex < 0) return

      const selectedCard = this.handCards[this.selectedCardIndex]
      const targetSide = selectedCard?.targetSide || 'enemy'
      const isSelectable =
        (targetSide === 'enemy' && !unit.isPlayer) ||
        (targetSide === 'ally' && unit.isPlayer)

      if (isSelectable) {
        const targetIndex = targetSide === 'enemy'
          ? this.enemyUnits.indexOf(unit)
          : this.playerUnits.indexOf(unit)
        this.onSelectTarget(unit, targetIndex, targetSide)
      }
    })
    bg.on('pointerover', () => {
      if (!this.isPlayerTurn || this.selectedCardIndex < 0) return

      const selectedCard = this.handCards[this.selectedCardIndex]
      const targetSide = selectedCard?.targetSide || 'enemy'
      const isSelectable =
        (targetSide === 'enemy' && !unit.isPlayer) ||
        (targetSide === 'ally' && unit.isPlayer)

      if (isSelectable) {
        this.tweens.add({
          targets: container,
          scaleX: 1.1,
          scaleY: 1.1,
          duration: 100,
        })
      }
    })
    bg.on('pointerout', () => {
      this.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: 100,
      })
    })
  }

  private resetUnitPosition(unit: BattleUnit) {
    if (!unit.sprite) return

    this.tweens.killTweensOf(unit.sprite)
    unit.sprite.setPosition(unit.originX ?? unit.sprite.x, unit.originY ?? unit.sprite.y)
  }

  private updateUnitVisualState(unit: BattleUnit) {
    if (!unit.sprite) return

    const isDead = unit.hp <= 0
    unit.sprite.setAlpha(isDead ? 0.45 : 1)

    unit.sprite.list.forEach((child) => {
      const tintable = child as Phaser.GameObjects.GameObject & {
        setTint?: (value: number) => Phaser.GameObjects.GameObject
        clearTint?: () => Phaser.GameObjects.GameObject
      }

      if (isDead) {
        tintable.setTint?.(0x666666)
      } else {
        tintable.clearTint?.()
      }
    })

    if (unit.nameText) {
      unit.nameText.setColor(isDead ? '#777777' : '#ffffff')
    }

    this.refreshStatusBadges(unit)
  }

  public resetAllUnitPositions() {
    ;[...this.playerUnits, ...this.enemyUnits].forEach(unit => this.resetUnitPosition(unit))
  }

  private findUnitByBattleId(unitId: string | number): BattleUnit | undefined {
    const normalizedId = String(unitId).replace(/^hero_/, '')
    return [...this.playerUnits, ...this.enemyUnits].find(unit => {
      const instanceId = String(unit.instanceId || '').replace(/^hero_/, '')
      const currentId = String(unit.id).replace(/^hero_/, '')
      const configId = String(unit.configId || '').replace(/^hero_/, '')
      const heroId = String(unit.heroId || '').replace(/^hero_/, '')
      return instanceId === normalizedId || currentId === normalizedId || configId === normalizedId || heroId === normalizedId
    })
  }

  public applyHpChanges(hpChanges: BattleHpChange[]) {
    hpChanges.forEach(change => {
      const heroId = change.hero_id || change.heroId
      const currentHp = change.current_hp ?? change.currentHp
      if (!heroId || currentHp == null) return

      const unit = this.findUnitByBattleId(heroId)
      if (!unit) return

      unit.hp = currentHp
      this.updateHpBar(unit)
      unit.hpText?.setText(`${unit.hp}/${unit.maxHp}`)
    })
  }

  public syncBattleState(
    playerUnits?: ServerBattleUnit[],
    enemyUnits?: ServerBattleUnit[],
    handCards?: HandCard[],
  ) {
    if (playerUnits?.length) {
      this.syncUnits(playerUnits)
    }

    if (enemyUnits?.length) {
      this.syncUnits(enemyUnits)
    }

    if (handCards) {
      this.handCards = handCards
      this.refreshHandCards()
    } else {
      this.updateHandCardStates()
    }
  }

  public waitForServerTurnResolution(message = '结算中...') {
    if (this.battleEnded) return

    this.isPlayerTurn = false
    this.clearCardSelection()
    this.pauseTurnTimer()
    this.showMessage(message)
  }

  /** 更新血条 */
  private updateHpBar(unit: BattleUnit, immediateTrail = false) {
    if (!unit.hpBar || !unit.hpTrailBar) return

    const ratio = Math.max(0, unit.hp / unit.maxHp)
    const previousRatio = unit.displayedHpRatio ?? ratio

    this.drawHpBarGraphic(unit.hpBar, ratio)
    unit.hpTrailEvent?.remove(false)

    if (immediateTrail || ratio >= previousRatio) {
      this.drawHpTrailBar(unit, ratio)
    } else {
      unit.hpTrailEvent = this.time.delayedCall(HP_TRAIL_DELAY_MS, () => {
        this.drawHpTrailBar(unit, ratio)
        unit.hpTrailEvent = undefined
      })
    }

    unit.displayedHpRatio = ratio
    this.updateUnitVisualState(unit)
    this.updateHandCardStates()
  }

  private drawHpBarGraphic(graphics: Phaser.GameObjects.Graphics, ratio: number) {
    graphics.clear()

    const barWidth = HP_BAR_WIDTH * ratio
    const barColor = ratio > 0.5 ? 0x4CAF50 : ratio > 0.25 ? 0xFFA000 : 0xF44336

    graphics.fillStyle(barColor, 1)
    graphics.fillRoundedRect(HP_BAR_X, HP_BAR_Y, barWidth, HP_BAR_HEIGHT, 3)
  }

  private drawHpTrailBar(unit: BattleUnit, ratio: number) {
    if (!unit.hpTrailBar) return

    const targetWidth = HP_BAR_WIDTH * ratio
    const currentWidth = unit.hpTrailBar.getData('width') ?? targetWidth

    this.tweens.killTweensOf(unit.hpTrailBar)
    unit.hpTrailBar.clear()
    unit.hpTrailBar.fillStyle(0xC94A3B, 0.72)
    unit.hpTrailBar.fillRoundedRect(HP_BAR_X, HP_BAR_Y, currentWidth, HP_BAR_HEIGHT, 3)
    unit.hpTrailBar.setData('width', currentWidth)

    if (Math.abs(currentWidth - targetWidth) < 0.5) {
      unit.hpTrailBar.clear()
      unit.hpTrailBar.fillStyle(0xC94A3B, 0.72)
      unit.hpTrailBar.fillRoundedRect(HP_BAR_X, HP_BAR_Y, targetWidth, HP_BAR_HEIGHT, 3)
      unit.hpTrailBar.setData('width', targetWidth)
      return
    }

    this.tweens.addCounter({
      from: currentWidth,
      to: targetWidth,
      duration: HP_TRAIL_TWEEN_MS,
      ease: 'Quad.easeOut',
      onUpdate: (tween) => {
        const value = tween.getValue() ?? targetWidth
        unit.hpTrailBar?.clear()
        unit.hpTrailBar?.fillStyle(0xC94A3B, 0.72)
        unit.hpTrailBar?.fillRoundedRect(HP_BAR_X, HP_BAR_Y, value, HP_BAR_HEIGHT, 3)
        unit.hpTrailBar?.setData('width', value)
      }
    })
  }

  private syncUnits(nextUnits: ServerBattleUnit[]) {
    nextUnits.forEach((nextUnit) => {
      const unitId = nextUnit.id ?? nextUnit.heroId ?? nextUnit.configId
      if (unitId == null) return

      const unit = this.findUnitByBattleId(unitId)
      if (!unit) return

      if (nextUnit.name) unit.name = nextUnit.name
      if (nextUnit.instanceId) unit.instanceId = nextUnit.instanceId
      if (nextUnit.configId) unit.configId = nextUnit.configId

      if (nextUnit.heroId != null) {
        const heroId = Number(String(nextUnit.heroId).replace(/^hero_/, ''))
        if (!Number.isNaN(heroId) && heroId > 0) {
          unit.heroId = heroId
        }
      }

      if (nextUnit.maxHp != null) unit.maxHp = nextUnit.maxHp
      if (nextUnit.hp != null) unit.hp = nextUnit.hp
      if (nextUnit.atk != null) unit.atk = nextUnit.atk
      if (nextUnit.def != null) unit.def = nextUnit.def
      if (nextUnit.spd != null) unit.spd = nextUnit.spd
      if (nextUnit.crit != null) unit.crit = nextUnit.crit
      if (nextUnit.quality) unit.quality = nextUnit.quality

      this.updateHpBar(unit, true)
      unit.hpText?.setText(`${unit.hp}/${unit.maxHp}`)
      unit.nameText?.setText(unit.name)
    })
  }

  private refreshHandCards() {
    if (!this.handContainer) return

    this.handContainer.destroy(true)
    this.cardContainers = []
    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
    this.drawHandCards(this.scale.width, this.scale.height)
  }

  private isCardDisabled(card: HandCard): boolean {
    if (!card.ownerHeroId) return false

    const owner = this.findUnitByBattleId(card.ownerHeroId)
    return !!owner && owner.hp <= 0
  }

  private updateHandCardStates() {
    this.handCards.forEach((card, index) => {
      const cardContainer = this.cardContainers[index]
      if (!cardContainer) return

      const disabled = this.isCardDisabled(card)
      cardContainer.setAlpha(disabled ? 0.35 : 1)

      cardContainer.list.forEach((child) => {
        const tintable = child as Phaser.GameObjects.GameObject & {
          setTint?: (value: number) => Phaser.GameObjects.GameObject
          clearTint?: () => Phaser.GameObjects.GameObject
        }

        if (disabled) {
          tintable.setTint?.(0x666666)
        } else {
          tintable.clearTint?.()
        }
      })

      if (disabled && this.selectedCardIndex === index) {
        this.clearCardSelection()
      }
    })
  }

  /** 绘制手牌区 */
  private drawHandCards(width: number, height: number) {
    const handY = height * 0.76
    const cardWidth = 84
    const cardHeight = 118
    const cardGap = 14
    const totalWidth = this.handCards.length * (cardWidth + cardGap) - cardGap
    const startX = (width - totalWidth) / 2 + cardWidth / 2

    this.handContainer = this.add.container(width / 2, handY)

    const trayWidth = Math.min(width - 36, Math.max(totalWidth + 72, width * 0.72))
    const trayHeight = 178
    const trayBg = this.add.graphics()
    trayBg.fillStyle(0x0a0d20, 0.9)
    trayBg.fillRoundedRect(-trayWidth / 2, -trayHeight / 2, trayWidth, trayHeight, 24)
    trayBg.lineStyle(1.5, 0xD4A843, 0.24)
    trayBg.strokeRoundedRect(-trayWidth / 2, -trayHeight / 2, trayWidth, trayHeight, 24)
    trayBg.fillStyle(0xD4A843, 0.08)
    trayBg.fillRoundedRect(-trayWidth / 2 + 1, -trayHeight / 2 + 1, trayWidth - 2, 28, 24)
    this.handContainer.add(trayBg)

    this.handContainer.add(
      this.add.text(-trayWidth / 2 + 18, -trayHeight / 2 + 14, '战术手牌', {
        fontSize: '12px',
        color: '#D4A843',
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0, 0.5)
    )

    // 添加拖拽功能（当手牌超出屏幕时）
    if (totalWidth > width - 40) {
      // 创建拖拽区域背景
      const dragBg = this.add.graphics()
      dragBg.fillStyle(0x000000, 0.001)
      dragBg.fillRoundedRect(-trayWidth / 2 + 10, -cardHeight / 2 - 18, trayWidth - 20, cardHeight + 34, 18)
      this.handContainer.add(dragBg)

      // 设置容器可拖拽
      this.handContainer.setInteractive(
        new Phaser.Geom.Rectangle(-trayWidth / 2 + 10, -cardHeight / 2 - 18, trayWidth - 20, cardHeight + 34),
        Phaser.Geom.Rectangle.Contains
      )
      this.input.setDraggable(this.handContainer)

      // 拖拽事件
      this.handContainer.on('drag', (pointer: any, dragX: number, dragY: number) => {
        // 只允许水平拖拽
        const minX = width / 2 - totalWidth - 20
        const maxX = width / 2 + 20
        const newX = Phaser.Math.Clamp(dragX, minX, maxX)
        this.handContainer.setX(newX)
      })
    }

    this.handCards.forEach((card, i) => {
      const cardContainer = this.add.container(startX - width / 2 + i * (cardWidth + cardGap), 0)
      const qualityColor = QUALITY_COLORS[card.quality] || QUALITY_COLORS.common
      const qualityCss = QUALITY_CSS[card.quality] || QUALITY_CSS.common

      // 卡牌背景
      const cardBg = this.add.graphics()
      cardBg.fillStyle(0x11162d, 0.97)
      cardBg.fillRoundedRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, 12)
      cardBg.fillStyle(qualityColor, 0.12)
      cardBg.fillRoundedRect(-cardWidth / 2 + 2, -cardHeight / 2 + 2, cardWidth - 4, 24, 10)
      cardBg.lineStyle(2, qualityColor, 0.8)
      cardBg.strokeRoundedRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, 12)
      cardContainer.add(cardBg)

      // 费用
      const costBg = this.add.graphics()
      costBg.fillStyle(0x2196F3, 1)
      costBg.fillCircle(-cardWidth / 2 + 14, -cardHeight / 2 + 14, 10)
      cardContainer.add(costBg)

      cardContainer.add(
        this.add.text(-cardWidth / 2 + 14, -cardHeight / 2 + 14, String(card.cost), {
          fontSize: '12px',
          color: '#ffffff',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        }).setOrigin(0.5)
      )

      // 卡名
      cardContainer.add(
        this.add.text(0, -14, card.name, {
          fontSize: '11px',
          color: qualityCss,
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
          wordWrap: { width: cardWidth - 16 },
          align: 'center',
        }).setOrigin(0.5)
      )

      // 描述
      cardContainer.add(
        this.add.text(0, 24, card.desc, {
          fontSize: '8px',
          color: '#aaaaaa',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
          wordWrap: { width: cardWidth - 16 },
          align: 'center',
        }).setOrigin(0.5)
      )

      // 交互
      cardBg.setInteractive(
        new Phaser.Geom.Rectangle(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight),
        Phaser.Geom.Rectangle.Contains
      )

      cardBg.on('pointerdown', () => {
        if (this.isCardDisabled(card)) {
          this.showMessage('对应侠客已阵亡，无法使用该武功')
          return
        }
        this.onSelectCard(i)
      })

      cardBg.on('pointerover', () => {
        if (this.isCardDisabled(card)) return
        this.tweens.add({
          targets: cardContainer,
          y: -16,
          duration: 100,
        })
      })

      cardBg.on('pointerout', () => {
        if (this.isCardDisabled(card)) return
        if (this.selectedCardIndex !== i) {
          this.tweens.add({
            targets: cardContainer,
            y: 0,
            duration: 100,
          })
        }
      })

      // 存储卡牌容器到数组
      this.cardContainers.push(cardContainer)
      this.handContainer.add(cardContainer)
    })

    this.updateHandCardStates()
  }

  /** 绘制操作按钮 */
  private drawActionButtons(width: number, height: number) {
    const btnY = height - 64
    const btnWidth = 106
    const btnHeight = 44
    const buttons = [
      { label: '确认出牌', color: 0xD4A843, action: () => this.onConfirmTurn() },
      { label: this.battleType === 'pvp' ? '超时托管' : '自动战斗', color: 0x4169E1, action: () => this.onAutoBattle() },
      { label: '跳过本回', color: 0x586174, action: () => this.onSkipTurn() },
    ]

    const totalBtnWidth = buttons.length * (btnWidth + 12) - 12
    const startX = (width - totalBtnWidth) / 2
    const dock = this.add.graphics()
    dock.fillStyle(0x090c1d, 0.92)
    dock.fillRoundedRect(startX - 18, btnY - 34, totalBtnWidth + 36, 68, 22)
    dock.lineStyle(1.5, 0xD4A843, 0.14)
    dock.strokeRoundedRect(startX - 18, btnY - 34, totalBtnWidth + 36, 68, 22)

    buttons.forEach((btn, i) => {
      const btnContainer = this.add.container(startX + i * (btnWidth + 12) + btnWidth / 2, btnY)

      const btnBg = this.add.graphics()
      btnBg.fillStyle(btn.color, i === 0 ? 0.92 : 0.78)
      btnBg.fillRoundedRect(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight, 12)
      btnBg.lineStyle(1.5, btn.color, 1)
      btnBg.strokeRoundedRect(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight, 12)
      btnContainer.add(btnBg)

      const btnGloss = this.add.graphics()
      btnGloss.fillStyle(0xffffff, i === 0 ? 0.1 : 0.06)
      btnGloss.fillRoundedRect(-btnWidth / 2 + 2, -btnHeight / 2 + 2, btnWidth - 4, 16, 10)
      btnContainer.add(btnGloss)

      btnContainer.add(
        this.add.text(0, 0, btn.label, {
          fontSize: '13px',
          color: '#ffffff',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        }).setOrigin(0.5)
      )

      btnBg.setInteractive(
        new Phaser.Geom.Rectangle(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight),
        Phaser.Geom.Rectangle.Contains
      )

      btnBg.on('pointerdown', btn.action)
      btnBg.on('pointerover', () => {
        this.tweens.add({ targets: btnContainer, scaleX: 1.03, scaleY: 1.03, y: btnY - 2, duration: 90 })
      })
      btnBg.on('pointerout', () => {
        this.tweens.add({ targets: btnContainer, scaleX: 1, scaleY: 1, y: btnY, duration: 90 })
      })

      this.actionButtons.push(btnContainer)
    })
  }

  /** 选择手牌 */
  private onSelectCard(index: number) {
    if (!this.isPlayerTurn || this.battleEnded) return

    const card = this.handCards[index]
    if (!card || this.isCardDisabled(card)) {
      this.showMessage('对应侠客已阵亡，无法使用该武功')
      return
    }

    // 清除之前选中的卡牌视觉效果
    if (this.selectedCardIndex >= 0 && this.selectedCardIndex < this.cardContainers.length) {
      const prevCard = this.cardContainers[this.selectedCardIndex]
      this.tweens.add({
        targets: prevCard,
        y: 0,
        duration: 100,
      })
    }

    // 设置新选中的卡牌
    this.selectedCardIndex = index
    this.selectedTargetIndex = -1
    this.selectedTargetSide = this.handCards[index]?.targetSide || 'enemy'

    // 将新选中的卡牌上移
    const newCard = this.cardContainers[index]
    this.tweens.add({
      targets: newCard,
      y: -20,
      duration: 100,
    })

    // 提示选择目标
    this.showMessage(this.selectedTargetSide === 'ally' ? '请选择己方目标' : '请选择敌方目标')
  }

  /** 选择目标 */
  private onSelectTarget(_unit: BattleUnit, index: number, targetSide: 'ally' | 'enemy') {
    if (!this.isPlayerTurn || this.battleEnded || this.selectedCardIndex < 0) return

    const targetUnits = targetSide === 'ally' ? this.playerUnits : this.enemyUnits

    // 检查目标是否已死亡
    if (index >= 0 && index < targetUnits.length) {
      const target = targetUnits[index]
      if (target.hp <= 0) {
        this.showMessage('该目标已死亡，请选择其他目标')
        return
      }
    }

    this.selectedTargetIndex = index
    this.selectedTargetSide = targetSide

    // 播放攻击动画
    this.playAttackAnimation(this.selectedCardIndex, index, targetSide)

    // 优化：点击目标后自动确认（无需再点击确认按钮）
    this.time.delayedCall(300, () => {
      this.onConfirmTurn()
    })
  }

  /** 播放攻击动画 */
  private playAttackAnimation(cardIndex: number, targetIndex: number, targetSide: 'ally' | 'enemy') {
    const card = this.handCards[cardIndex]
    const target = (targetSide === 'ally' ? this.playerUnits : this.enemyUnits)[targetIndex]

    if (!target || !card) return

    // 计算伤害
    const attacker = (card.ownerHeroId ? this.findUnitByBattleId(card.ownerHeroId) : undefined)
      || this.playerUnits.find(unit => unit.hp > 0)
      || this.playerUnits[0]
    if (!attacker) return
    const baseDamage = attacker.atk * card.value
    const defense = target.def
    const damage = Math.floor(baseDamage * (200 / (200 + defense)))
    const presentation = this.getAttackPresentationMeta(damage, target, card.quality, card.name)

    if (targetSide === 'ally') {
      if (card.type === 'support') {
        const healValue = Math.floor(attacker.atk * Math.max(0.3, card.value))
        this.playHealEffect(target, healValue, card.quality)
      } else {
        this.playBuffEffect(target, card.name)
      }
      return
    }

    // 根据武功类型播放特效
    this.playAttackEffect(attacker, target, damage, card.quality, card.name)
    if (target.sprite) {
      this.showDamageNumber(target.sprite.x, target.sprite.y - 80, damage, 0xFF8C00, {
        sourceLabel: card.name,
        sourceColor: QUALITY_CSS[card.quality] || '#FFD166',
        resultLabel: presentation.resultLabel,
        resultColor: presentation.resultColor,
      })
    }
  }

  /** 根据武功类型播放特效 */
  private playMartialEffect(
    card: HandCard,
    attacker: BattleUnit,
    target: BattleUnit,
    value: number
  ) {
    // 先播放武功名称特效
    this.playNamedEffect(card.name, attacker, target)

    // 根据类型播放基础特效
    switch (card.type) {
      case 'attack':
        this.playAttackEffect(attacker, target, value, card.quality)
        break
      case 'support':
        // 判断是治疗还是增益
        if (card.name.includes('治疗') || card.name.includes('回春') || card.name.includes('易筋经')) {
          this.playHealEffect(attacker, value, card.quality)
        } else {
          this.playBuffEffect(attacker, card.name)
        }
        break
      case 'defense':
        this.playDefenseEffect(attacker, card.quality)
        break
    }
  }

  /** 根据武功名称播放专属特效 */
  private playNamedEffect(name: string, attacker: BattleUnit, target: BattleUnit) {
    const { width, height } = this.scale
    const centerX = width / 2
    const centerY = height / 2

    // 武功名称特效映射
    const namedEffects: Record<string, () => void> = {
      '独孤九剑': () => {
        // 九道剑影特效
        for (let i = 0; i < 9; i++) {
          const angle = (i * 40 * Math.PI) / 180
          const graphics = this.add.graphics()
          graphics.lineStyle(3, 0xFFFFFF, 0.8)
          graphics.beginPath()
          graphics.moveTo(centerX, centerY - 100)
          graphics.lineTo(centerX + Math.cos(angle) * 150, centerY - 100 + Math.sin(angle) * 150)
          graphics.strokePath()
          graphics.setDepth(150)

          this.tweens.add({
            targets: graphics,
            alpha: 0,
            duration: 800,
            delay: i * 50,
            onComplete: () => graphics.destroy(),
          })
        }
      },
      '降龙十八掌': () => {
        // 金色龙形特效
        const dragon = this.add.graphics() as any
        dragon.lineStyle(4, 0xFFD700, 1)
        dragon.beginPath()
        dragon.moveTo(centerX - 80, centerY - 80)
        dragon.quadraticCurveTo(centerX - 40, centerY - 120, centerX, centerY - 80)
        dragon.quadraticCurveTo(centerX + 40, centerY - 40, centerX + 80, centerY - 80)
        dragon.strokePath()
        dragon.setDepth(150)

        this.tweens.add({
          targets: dragon,
          scaleX: 1.5,
          scaleY: 1.5,
          alpha: 0,
          duration: 600,
          onComplete: () => dragon.destroy(),
        })
      },
      '六脉神剑': () => {
        // 六道剑气齐发
        for (let i = 0; i < 6; i++) {
          const angle = (i * 60 * Math.PI) / 180
          const graphics = this.add.graphics()
          graphics.lineStyle(2, 0x00FFFF, 0.9)
          graphics.beginPath()
          graphics.moveTo(centerX, centerY - 100)
          graphics.lineTo(
            centerX + Math.cos(angle) * 200,
            centerY - 100 + Math.sin(angle) * 200
          )
          graphics.strokePath()
          graphics.setDepth(150)

          this.tweens.add({
            targets: graphics,
            alpha: 0,
            duration: 500,
            delay: i * 30,
            onComplete: () => graphics.destroy(),
          })
        }
      },
      '易筋经': () => {
        // 金色光环治疗特效
        const ring = this.add.graphics()
        ring.lineStyle(3, 0x00FF00, 0.8)
        ring.strokeCircle(centerX, centerY - 100, 30)
        ring.setDepth(150)

        this.tweens.add({
          targets: ring,
          scaleX: 2,
          scaleY: 2,
          alpha: 0,
          duration: 800,
          onComplete: () => ring.destroy(),
        })
      },
    }

    // 执行对应特效
    const effect = namedEffects[name]
    if (effect) {
      effect()
    }
  }

  /** 攻击类特效 */
  private playAttackEffect(
    attacker: BattleUnit,
    target: BattleUnit,
    damage: number,
    quality: string,
    martialName?: string
  ) {
    const qualityColor = QUALITY_COLORS[quality] || 0xFFFFFF
    const presentation = this.getAttackPresentationMeta(damage, target, quality, martialName)
    const isHeavyHit = presentation.isHeavyHit
    const style = this.getAttackVisualStyle(martialName)

    this.playActorFocus(attacker, quality)

    // 攻击者动画：短促前压，避免抢走命中反馈
    if (attacker.sprite) {
      const originalX = attacker.originX ?? attacker.sprite.x
      const originalY = attacker.originY ?? attacker.sprite.y
      this.resetUnitPosition(attacker)
      this.tweens.add({
        targets: attacker.sprite,
        y: originalY - 18,
        scaleX: 1.04,
        scaleY: 1.04,
        duration: 120,
        ease: 'Power2',
        onComplete: () => {
          if (!attacker.sprite) return
          this.tweens.add({
            targets: attacker.sprite,
            x: originalX,
            y: originalY,
            scaleX: 1,
            scaleY: 1,
            duration: 140,
            ease: 'Power2',
            onComplete: () => {
              attacker.sprite?.setPosition(originalX, originalY)
            }
          })
        }
      })
    }

    // 显示武功名称特效
    if (martialName) {
      this.playMartialNameEffect(martialName, attacker, target, quality)
    }

    this.playHitStop(isHeavyHit ? HEAVY_HIT_STOP_MS : HIT_STOP_MS)
    this.playCameraShake(isHeavyHit ? 'heavy' : 'light')
    this.playHitReaction(target, isHeavyHit ? 'heavy' : 'normal')

    if (target.sprite) {
      this.playAttackImpactVisual(style, attacker, target, qualityColor, isHeavyHit)
    }
  }

  private playActorFocus(unit: BattleUnit, quality: string) {
    if (!unit.sprite) return

    const qualityColor = QUALITY_COLORS[quality] || 0xD4A843
    const halo = this.add.graphics()
    halo.lineStyle(2, qualityColor, 0.65)
    halo.strokeCircle(unit.sprite.x, unit.sprite.y, 48)
    halo.setDepth(146)

    this.tweens.add({
      targets: halo,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => halo.destroy(),
    })
  }

  private playStatusAccent(unit: BattleUnit, kind: 'shield' | 'buff', color: number) {
    if (!unit.sprite) return

    const baseY = unit.sprite.y + 34

    if (kind === 'shield') {
      const arc = this.add.graphics()
      arc.lineStyle(3, color, 0.68)
      arc.beginPath()
      arc.arc(unit.sprite.x, baseY, 24, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340))
      arc.strokePath()
      arc.setDepth(145)

      this.tweens.add({
        targets: arc,
        alpha: 0,
        scaleX: 1.2,
        scaleY: 1.2,
        duration: 900,
        ease: 'Quad.easeOut',
        onComplete: () => arc.destroy(),
      })
      return
    }

    for (let i = 0; i < 3; i++) {
      const mote = this.add.graphics()
      mote.fillStyle(color, 0.56)
      mote.fillCircle(unit.sprite.x + (i - 1) * 14, baseY, 4)
      mote.setDepth(145)

      this.tweens.add({
        targets: mote,
        y: baseY - 14 - i * 6,
        alpha: 0,
        duration: 840 + i * 60,
        ease: 'Quad.easeOut',
        onComplete: () => mote.destroy(),
      })
    }
  }

  private showBattleCallout(x: number, y: number, label: string, color: string) {
    const text = this.add.text(x, y, label, {
      fontSize: '18px',
      color,
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(157).setAlpha(0).setScale(0.82)

    this.tweens.add({
      targets: text,
      alpha: 1,
      scale: 1,
      y: y - 10,
      duration: 150,
      ease: 'Back.easeOut',
    })

    this.tweens.add({
      targets: text,
      alpha: 0,
      y: y - 34,
      duration: 520,
      delay: 180,
      ease: 'Quad.easeOut',
      onComplete: () => text.destroy(),
    })
  }

  private getAttackPresentationMeta(
    damage: number,
    target: BattleUnit,
    quality: string,
    martialName?: string,
    isCrit = false,
  ): AttackPresentationMeta {
    const isHeavyHit = quality === 'legendary' || quality === 'epic' || damage >= Math.max(220, target.maxHp * 0.18)
    const style = this.getAttackVisualStyle(martialName)

    if (isCrit) {
      return {
        isHeavyHit: true,
        resultLabel: '暴击',
        resultColor: '#FFD166',
      }
    }

    if (style === 'poison') {
      return {
        isHeavyHit,
        resultLabel: isHeavyHit ? '侵蚀' : '毒伤',
        resultColor: '#9FE870',
      }
    }

    if (style === 'finger' && isHeavyHit) {
      return {
        isHeavyHit,
        resultLabel: '点穴',
        resultColor: '#BFE8FF',
      }
    }

    if (style === 'palm' && isHeavyHit) {
      return {
        isHeavyHit,
        resultLabel: '掌劲',
        resultColor: '#FFB347',
      }
    }

    if (quality === 'legendary') {
      return {
        isHeavyHit,
        resultLabel: '绝技',
        resultColor: '#FFD166',
      }
    }

    if (isHeavyHit) {
      return {
        isHeavyHit,
        resultLabel: '重击',
        resultColor: '#FFB347',
      }
    }

    return { isHeavyHit }
  }

  private getAttackVisualStyle(martialName?: string): AttackVisualStyle {
    if (!martialName) return 'default'

    if (martialName.includes('剑')) return 'sword'
    if (martialName.includes('掌')) return 'palm'
    if (martialName.includes('指') || martialName.includes('针')) return 'finger'
    if (martialName.includes('毒') || martialName.includes('蛊')) return 'poison'

    return 'default'
  }

  private getMartialQualityKey(martialId?: string) {
    if (!martialId) return 'common'
    const config = getMartialConfig(martialId)
    if (!config) return 'common'

    if (config.quality >= 5) return 'legendary'
    if (config.quality === 4) return 'epic'
    if (config.quality === 3) return 'rare'
    return 'common'
  }

  private getBuffDisplayLabel(buffType: string) {
    if (buffType.includes('shield') || buffType.includes('def')) return '护体'
    if (buffType.includes('poison')) return '中毒'
    if (buffType.includes('burn')) return '灼烧'
    if (buffType.includes('bleed')) return '流血'
    if (buffType.includes('atk')) return '增攻'
    if (buffType.includes('spd')) return '加速'
    return '增益'
  }

  private getStatusEffectMeta(buffType: string): BattleStatusEffect {
    if (buffType.includes('poison')) {
      return { key: 'poison', label: '中毒', shortLabel: '毒', color: '#9FE870', isDot: true }
    }
    if (buffType.includes('burn')) {
      return { key: 'burn', label: '灼烧', shortLabel: '灼', color: '#FF9B54', isDot: true }
    }
    if (buffType.includes('bleed')) {
      return { key: 'bleed', label: '流血', shortLabel: '血', color: '#FF6B6B', isDot: true }
    }
    if (buffType.includes('shield') || buffType.includes('def')) {
      return { key: 'shield', label: '护体', shortLabel: '盾', color: '#8FD3FF' }
    }
    if (buffType.includes('atk')) {
      return { key: 'attack', label: '增攻', shortLabel: '攻', color: '#FFD166' }
    }
    if (buffType.includes('spd')) {
      return { key: 'speed', label: '加速', shortLabel: '速', color: '#7FDBFF' }
    }
    if (buffType.includes('regen')) {
      return { key: 'regen', label: '回春', shortLabel: '愈', color: '#7EE081' }
    }

    return { key: buffType, label: this.getBuffDisplayLabel(buffType), shortLabel: '益', color: '#C7B8FF' }
  }

  private refreshStatusBadges(unit: BattleUnit) {
    if (!unit.statusBadgeLayer) return

    unit.statusBadgeLayer.removeAll(true)

    const activeEffects = (unit.activeStatusEffects || []).filter((effect) => {
      if (effect.duration == null) return true
      return effect.duration > 0
    }).slice(0, 3)

    activeEffects.forEach((effect, index) => {
      const badge = this.add.container(index * -24, 0)
      const badgeBg = this.add.graphics()
      const badgeColor = Phaser.Display.Color.HexStringToColor(effect.color).color

      badgeBg.fillStyle(0x06111d, 0.96)
      badgeBg.fillRoundedRect(-12, -12, 24, 24, 9)
      badgeBg.lineStyle(2, badgeColor, 0.95)
      badgeBg.strokeRoundedRect(-12, -12, 24, 24, 9)
      badge.add(badgeBg)

      const shortLabel = this.add.text(0, -1, effect.shortLabel, {
        fontSize: '13px',
        color: effect.color,
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
      badge.add(shortLabel)

      if (effect.duration != null) {
        const duration = this.add.text(8, 8, String(effect.duration), {
          fontSize: '9px',
          color: '#ffffff',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
          stroke: '#000000',
          strokeThickness: 3,
        }).setOrigin(0.5)
        badge.add(duration)
      }

      if ((effect.stacks || 0) > 1) {
        const stacks = this.add.text(-8, 8, `x${effect.stacks}`, {
          fontSize: '8px',
          color: effect.color,
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
          stroke: '#000000',
          strokeThickness: 3,
        }).setOrigin(0.5)
        badge.add(stacks)
      }

      badge.setAlpha(unit.hp <= 0 ? 0.4 : 1)
      unit.statusBadgeLayer?.add(badge)
    })
  }

  private updateUnitStatusEffect(unit: BattleUnit, buffType: string, added: boolean, stacks?: number, duration?: number) {
    const meta = this.getStatusEffectMeta(buffType)
    const currentEffects = [...(unit.activeStatusEffects || [])]
    const existingIndex = currentEffects.findIndex(effect => effect.key === meta.key)

    if (!added) {
      if (existingIndex >= 0) {
        currentEffects.splice(existingIndex, 1)
      }
      unit.activeStatusEffects = currentEffects
      this.refreshStatusBadges(unit)
      return
    }

    const nextEffect: BattleStatusEffect = {
      ...meta,
      stacks,
      duration,
    }

    if (existingIndex >= 0) {
      currentEffects[existingIndex] = {
        ...currentEffects[existingIndex],
        ...nextEffect,
      }
    } else {
      currentEffects.push(nextEffect)
    }

    unit.activeStatusEffects = currentEffects
    this.refreshStatusBadges(unit)
  }

  private getDominantDotStatus(unit: BattleUnit): BattleStatusEffect | undefined {
    const dotEffects = (unit.activeStatusEffects || []).filter(effect => effect.isDot)
    if (dotEffects.length === 0) return undefined

    return [...dotEffects].sort((a, b) => {
      const aDuration = a.duration ?? 0
      const bDuration = b.duration ?? 0
      return bDuration - aDuration
    })[0]
  }

  private getDamageSourceMeta(
    martialId: string | undefined,
    martialName: string,
    actionType: string | undefined,
    target: BattleUnit,
    fallbackMeta: AttackPresentationMeta,
  ): DamageSourceMeta {
    const config = martialId ? getMartialConfig(martialId) : undefined
    const dotStatus = this.getDominantDotStatus(target)

    if (config?.type === 'delayed_damage' && config.dotConfig?.type) {
      const dotMeta = this.getStatusEffectMeta(config.dotConfig.type)
      return {
        sourceLabel: dotMeta.label,
        sourceColor: dotMeta.color,
        resultLabel: '延迟伤害',
        resultColor: dotMeta.color,
      }
    }

    if (!martialId && dotStatus) {
      return {
        sourceLabel: dotStatus.label,
        sourceColor: dotStatus.color,
        resultLabel: '延迟伤害',
        resultColor: dotStatus.color,
      }
    }

    if (actionType === 'use_martial' || (!actionType && martialId)) {
      return {
        sourceLabel: martialName,
        sourceColor: QUALITY_CSS[this.getMartialQualityKey(martialId)] || '#FFD166',
        resultLabel: fallbackMeta.resultLabel,
        resultColor: fallbackMeta.resultColor,
      }
    }

    return {
      sourceLabel: '普攻',
      sourceColor: '#FFD166',
      resultLabel: fallbackMeta.resultLabel,
      resultColor: fallbackMeta.resultColor,
    }
  }

  private playBuffChangeVisual(change: BattleBuffChange) {
    const heroId = change.heroId || change.hero_id
    const buffType = change.buffType || change.buff_type
    if (!heroId || !buffType) return

    const unit = this.findUnitByBattleId(heroId)
    if (!unit?.sprite) return

    const isAdded = change.added !== false
    const effectMeta = this.getStatusEffectMeta(buffType)
    const label = `${isAdded ? '+' : '-'}${effectMeta.label}`
    const color = effectMeta.color

    this.updateUnitStatusEffect(unit, buffType, isAdded, change.stacks, change.duration)
    this.playStatusAccent(unit, buffType.includes('shield') || buffType.includes('def') ? 'shield' : 'buff', Phaser.Display.Color.HexStringToColor(color).color)
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 92, label, color)
  }

  private playComboHitVisual(hit: BattleComboHit) {
    const targetId = hit.targetId || hit.target_id || hit.actorId || hit.actor_id
    if (!targetId) return

    const unit = this.findUnitByBattleId(targetId)
    if (!unit?.sprite) return

    const label = hit.displayText || hit.display_text || hit.chainName || hit.chain_name || '连击'
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 108, label, '#FFD166')
  }

  private playWeaknessHitVisual(hit: BattleWeaknessHit) {
    const targetId = hit.targetId || hit.target_id
    if (!targetId) return

    const unit = this.findUnitByBattleId(targetId)
    if (!unit?.sprite) return

    const label = hit.displayText || hit.display_text || '克制'
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 120, label, '#BFE8FF')
  }

  private playAttackImpactVisual(
    style: AttackVisualStyle,
    attacker: BattleUnit,
    target: BattleUnit,
    qualityColor: number,
    isHeavyHit: boolean,
  ) {
    if (!target.sprite) return

    switch (style) {
      case 'sword':
        this.playSwordImpact(target, qualityColor, isHeavyHit)
        return
      case 'palm':
        this.playPalmImpact(target, qualityColor, isHeavyHit)
        return
      case 'finger':
        this.playFingerImpact(attacker, target, qualityColor, isHeavyHit)
        return
      case 'poison':
        this.playPoisonImpact(target, qualityColor, isHeavyHit)
        return
      default:
        this.playDefaultImpact(target, qualityColor, isHeavyHit)
    }
  }

  private playDefaultImpact(target: BattleUnit, color: number, isHeavyHit: boolean) {
    if (!target.sprite) return

    const slash = this.add.graphics()
    slash.lineStyle(isHeavyHit ? 5 : 4, color, 0.92)
    slash.beginPath()
    slash.moveTo(target.sprite.x - 38, target.sprite.y - 26)
    slash.lineTo(target.sprite.x + 36, target.sprite.y + 24)
    slash.strokePath()
    slash.setDepth(148)

    this.tweens.add({
      targets: slash,
      alpha: 0,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 180,
      ease: 'Power2',
      onComplete: () => slash.destroy(),
    })

    const burst = this.add.graphics()
    burst.fillStyle(color, 0.28)
    burst.fillCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 38 : 28)
    burst.setDepth(147)

    this.tweens.add({
      targets: burst,
      alpha: 0,
      scaleX: isHeavyHit ? 1.8 : 1.45,
      scaleY: isHeavyHit ? 1.8 : 1.45,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => burst.destroy(),
    })
  }

  private playSwordImpact(target: BattleUnit, color: number, isHeavyHit: boolean) {
    if (!target.sprite) return

    const slashA = this.add.graphics()
    slashA.lineStyle(isHeavyHit ? 5 : 4, color, 0.94)
    slashA.beginPath()
    slashA.moveTo(target.sprite.x - 42, target.sprite.y - 30)
    slashA.lineTo(target.sprite.x + 40, target.sprite.y + 22)
    slashA.strokePath()
    slashA.setDepth(148)

    const slashB = this.add.graphics()
    slashB.lineStyle(3, 0xFFFFFF, 0.72)
    slashB.beginPath()
    slashB.moveTo(target.sprite.x - 16, target.sprite.y + 28)
    slashB.lineTo(target.sprite.x + 18, target.sprite.y - 30)
    slashB.strokePath()
    slashB.setDepth(149)

    ;[slashA, slashB].forEach((graphics, index) => {
      this.tweens.add({
        targets: graphics,
        alpha: 0,
        scaleX: 1.06,
        scaleY: 1.06,
        duration: 160,
        delay: index * 30,
        ease: 'Power2',
        onComplete: () => graphics.destroy(),
      })
    })
  }

  private playPalmImpact(target: BattleUnit, color: number, isHeavyHit: boolean) {
    if (!target.sprite) return

    const ring = this.add.graphics()
    ring.lineStyle(4, color, 0.8)
    ring.strokeCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 20 : 14)
    ring.setDepth(148)

    const wave = this.add.graphics()
    wave.fillStyle(color, 0.2)
    wave.fillCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 18 : 12)
    wave.setDepth(147)

    this.tweens.add({
      targets: ring,
      scaleX: isHeavyHit ? 2.8 : 2.2,
      scaleY: isHeavyHit ? 2.8 : 2.2,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    })

    this.tweens.add({
      targets: wave,
      scaleX: isHeavyHit ? 2.2 : 1.8,
      scaleY: isHeavyHit ? 2.2 : 1.8,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => wave.destroy(),
    })
  }

  private playFingerImpact(attacker: BattleUnit, target: BattleUnit, color: number, isHeavyHit: boolean) {
    if (!attacker.sprite || !target.sprite) {
      this.playDefaultImpact(target, color, isHeavyHit)
      return
    }

    const beam = this.add.graphics()
    beam.lineStyle(isHeavyHit ? 4 : 3, color, 0.95)
    beam.beginPath()
    beam.moveTo(attacker.sprite.x, attacker.sprite.y - 6)
    beam.lineTo(target.sprite.x, target.sprite.y)
    beam.strokePath()
    beam.setDepth(148)

    const impact = this.add.graphics()
    impact.fillStyle(0xE3F6FF, 0.72)
    impact.fillCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 14 : 10)
    impact.setDepth(149)

    this.tweens.add({
      targets: beam,
      alpha: 0,
      duration: 120,
      ease: 'Power2',
      onComplete: () => beam.destroy(),
    })

    this.tweens.add({
      targets: impact,
      scaleX: 1.9,
      scaleY: 1.9,
      alpha: 0,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => impact.destroy(),
    })
  }

  private playPoisonImpact(target: BattleUnit, color: number, isHeavyHit: boolean) {
    if (!target.sprite) return

    for (let i = 0; i < 4; i++) {
      const smoke = this.add.graphics()
      smoke.fillStyle(0x73D13D, 0.28)
      smoke.fillCircle(target.sprite.x + Phaser.Math.Between(-14, 14), target.sprite.y + Phaser.Math.Between(-10, 10), 12)
      smoke.setDepth(147)

      this.tweens.add({
        targets: smoke,
        y: smoke.y - Phaser.Math.Between(12, 24),
        x: smoke.x + Phaser.Math.Between(-8, 8),
        scaleX: isHeavyHit ? 1.8 : 1.45,
        scaleY: isHeavyHit ? 1.8 : 1.45,
        alpha: 0,
        duration: 260 + i * 30,
        ease: 'Quad.easeOut',
        onComplete: () => smoke.destroy(),
      })
    }

    const mark = this.add.graphics()
    mark.lineStyle(3, color, 0.8)
    mark.strokeCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 22 : 16)
    mark.setDepth(148)

    this.tweens.add({
      targets: mark,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => mark.destroy(),
    })
  }

  /** 显示武功名称特效 */
  private playMartialNameEffect(martialName: string, attacker: BattleUnit, target: BattleUnit, quality: string) {
    if (this.shouldUseLargeMartialLabel(martialName, quality)) {
      this.playLargeMartialLabel(martialName)
      return
    }

    const anchorX = attacker.sprite?.x ?? target.sprite?.x ?? this.scale.width / 2
    const anchorY = (attacker.sprite?.y ?? target.sprite?.y ?? this.scale.height / 2) - 92
    this.playSmallMartialLabel(martialName, anchorX, anchorY, quality)
  }

  private shouldUseLargeMartialLabel(martialName: string, quality: string) {
    if (quality === 'legendary' || quality === 'epic') return true

    const signatureMartials = new Set(['独孤九剑', '降龙十八掌', '六脉神剑', '易筋经'])
    return signatureMartials.has(martialName)
  }

  private playSmallMartialLabel(martialName: string, x: number, y: number, quality: string) {
    const label = this.add.text(x, y, martialName, {
      fontSize: '16px',
      color: QUALITY_CSS[quality] || '#FFD700',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#120B06',
      strokeThickness: 4,
      backgroundColor: '#120B0677',
      padding: { x: 10, y: 4 },
    }).setOrigin(0.5).setDepth(151).setAlpha(0).setScale(0.92)

    this.tweens.add({
      targets: label,
      alpha: 1,
      scale: 1.04,
      y: y - 10,
      duration: 140,
      ease: 'Back.easeOut',
    })

    this.tweens.add({
      targets: label,
      alpha: 0,
      scale: 0.98,
      y: y - 24,
      duration: MARTIAL_LABEL_SMALL_MS,
      delay: 120,
      ease: 'Quad.easeOut',
      onComplete: () => label.destroy(),
    })
  }

  private playLargeMartialLabel(martialName: string) {
    const { width, height } = this.scale
    const centerX = width / 2
    const centerY = height / 2

    const shadow = this.add.rectangle(centerX, centerY - 126, 220, 48, 0x090609, 0.22)
      .setDepth(149)
      .setAlpha(0)

    const label = this.add.text(centerX, centerY - 126, martialName, {
      fontSize: '28px',
      color: '#FFD700',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(151).setAlpha(0).setScale(0.85)

    this.tweens.add({
      targets: [shadow, label],
      alpha: 1,
      duration: 140,
      ease: 'Power2',
    })

    this.tweens.add({
      targets: label,
      scale: 1.08,
      duration: 180,
      ease: 'Back.easeOut',
    })

    this.tweens.add({
      targets: [shadow, label],
      alpha: 0,
      y: centerY - 142,
      duration: MARTIAL_LABEL_LARGE_MS,
      delay: 220,
      ease: 'Quad.easeOut',
      onComplete: () => {
        shadow.destroy()
        label.destroy()
      }
    })
  }

  private playHealEffect(target: BattleUnit, healAmount: number, quality: string) {
    if (!target.sprite) return

    const x = target.sprite.x
    const y = target.sprite.y

    this.playActorFocus(target, quality)

    // 绿色光环上升
    const ring = this.add.graphics()
    ring.lineStyle(3, 0x79E27D, 0.84)
    ring.strokeCircle(x, y, 30)
    ring.setDepth(150)

    this.tweens.add({
      targets: ring,
      y: y - 72,
      scaleX: 1.8,
      scaleY: 1.8,
      alpha: 0,
      duration: 720,
      onComplete: () => ring.destroy(),
    })

    // 治愈光点
    for (let i = 0; i < 8; i++) {
      const particle = this.add.graphics()
      particle.fillStyle(0xD7F58A, 0.82)
      particle.fillCircle(0, 0, 4)
      particle.setPosition(x + Phaser.Math.Between(-40, 40), y + Phaser.Math.Between(-40, 40))
      particle.setDepth(150)

      this.tweens.add({
        targets: particle,
        y: y - 64,
        alpha: 0,
        duration: 560,
        delay: i * 50,
        onComplete: () => particle.destroy(),
      })
    }

    this.showDamageNumber(x, y - 80, -healAmount, 0x00FF00, {
      resultLabel: '治疗',
      resultColor: '#DFFFB2',
      scale: 0.9,
    })

    // 恢复生命
    target.hp = Math.min(target.maxHp, target.hp + healAmount)
    this.updateHpBar(target)
    if (target.hpText) {
      target.hpText.setText(`${target.hp}/${target.maxHp}`)
    }
  }

  /** 根据武功ID获取武功名称 */
  private getMartialName(martialId: string): string {
    // 从武功配置中获取名称
    const martialConfig = getMartialConfig(martialId)
    return martialConfig?.name || '武功'
  }

  /** 防御类特效 */
  private playDefenseEffect(target: BattleUnit, quality: string) {
    if (!target.sprite) return

    const x = target.sprite.x
    const y = target.sprite.y

    this.playActorFocus(target, quality)

    // 蓝色护盾
    const shield = this.add.graphics()
    const qualityColor = QUALITY_COLORS[quality] || 0x2196F3
    shield.lineStyle(4, qualityColor, 0.8)
    shield.strokeCircle(x, y, 50)
    shield.fillStyle(qualityColor, 0.18)
    shield.fillCircle(x, y, 50)
    shield.setDepth(150)

    // 护盾闪烁
    this.tweens.add({
      targets: shield,
      alpha: 0.3,
      duration: 200,
      yoyo: true,
      repeat: 2,
      onComplete: () => shield.destroy(),
    })

    this.playStatusAccent(target, 'shield', qualityColor)

    // 防御提升图标
    const icon = this.add.text(x, y - 80, '护体', {
      fontSize: '16px',
      color: QUALITY_CSS[quality] || '#2196F3',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#091321',
      strokeThickness: 4,
    }).setOrigin(0.5)

    this.tweens.add({
      targets: icon,
      y: y - 120,
      alpha: 0,
      duration: 760,
      ease: 'Power2',
      onComplete: () => icon.destroy(),
    })
  }

  /** 增益类特效 */
  private playBuffEffect(target: BattleUnit, skillName: string) {
    if (!target.sprite) return

    const x = target.sprite.x
    const y = target.sprite.y

    this.playActorFocus(target, 'legendary')

    // 金色光芒扩散
    const glow = this.add.graphics()
    glow.fillStyle(0xFFD700, 0.3)
    glow.fillCircle(x, y, 20)
    glow.setDepth(150)

    this.tweens.add({
      targets: glow,
      scaleX: 3,
      scaleY: 3,
      alpha: 0,
      duration: 560,
      onComplete: () => glow.destroy(),
    })

    this.playStatusAccent(target, 'buff', 0xFFD700)

    // 增益图标
    const icon = this.add.text(x, y - 80, `✨ ${skillName}`, {
      fontSize: '14px',
      color: '#FFD700',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#201308',
      strokeThickness: 4,
    }).setOrigin(0.5)

    this.tweens.add({
      targets: icon,
      y: y - 120,
      alpha: 0,
      duration: 760,
      ease: 'Power2',
      onComplete: () => icon.destroy(),
    })
  }

  /** 显示伤害数字 */
  private showDamageNumber(x: number, y: number, damage: number, _color: number, options?: DamageNumberOptions) {
    const isHeal = damage < 0
    const absDamage = Math.abs(damage)
    const prefix = isHeal ? '+' : '-'
    const color = isHeal ? '#4CAF50' : '#ff4444'
    const baseScale = options?.scale ?? 1

    const text = this.add.text(x, y, `${prefix}${absDamage}`, {
      fontSize: '32px',
      color: color,
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScale(0.42 * baseScale).setAlpha(0).setDepth(155)

    const sourceText = options?.sourceLabel
      ? this.add.text(x, y - 50, options.sourceLabel, {
        fontSize: '14px',
        color: options.sourceColor || (isHeal ? '#DFFFB2' : '#BFE8FF'),
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        stroke: '#000000',
        strokeThickness: 4,
      }).setOrigin(0.5).setAlpha(0).setScale(0.72).setDepth(156)
      : undefined

    const resultText = options?.resultLabel
      ? this.add.text(x, y - 28, options.resultLabel, {
        fontSize: '16px',
        color: options.resultColor || (isHeal ? '#DFFFB2' : '#FFD166'),
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        stroke: '#000000',
        strokeThickness: 4,
      }).setOrigin(0.5).setAlpha(0).setScale(0.7).setDepth(156)
      : undefined

    // 淡入和放大效果
    this.tweens.add({
      targets: text,
      scale: 1.12 * baseScale,
      alpha: 1,
      duration: 150,
      ease: 'Back.easeOut',
    })

    if (sourceText) {
      this.tweens.add({
        targets: sourceText,
        y: y - 64,
        alpha: 1,
        scale: 1,
        duration: 140,
        ease: 'Back.easeOut',
      })
    }

    if (resultText) {
      this.tweens.add({
        targets: resultText,
        y: y - 46,
        alpha: 1,
        scale: 1,
        duration: 140,
        ease: 'Back.easeOut',
      })
    }

    // 向上飘动并淡出
    this.tweens.add({
      targets: text,
      y: y - 80,
      scale: 0.94 * baseScale,
      alpha: 0,
      duration: 800,
      delay: 150,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    })

    if (sourceText) {
      this.tweens.add({
        targets: sourceText,
        y: y - 94,
        alpha: 0,
        duration: 520,
        delay: 180,
        ease: 'Quad.easeOut',
        onComplete: () => sourceText.destroy(),
      })
    }

    if (resultText) {
      this.tweens.add({
        targets: resultText,
        y: y - 72,
        alpha: 0,
        duration: 520,
        delay: 180,
        ease: 'Quad.easeOut',
        onComplete: () => resultText.destroy(),
      })
    }
  }

  private playHitStop(duration: number) {
    this.anims.pauseAll()
    this.tweens.timeScale = 0.08

    this.time.delayedCall(duration, () => {
      this.tweens.timeScale = 1
      this.anims.resumeAll()
    })
  }

  private playCameraShake(level: 'light' | 'heavy') {
    const duration = level === 'heavy' ? 150 : 90
    const intensity = level === 'heavy' ? 0.006 : 0.003
    this.cameras.main.shake(duration, intensity)
  }

  private playHitReaction(target: BattleUnit, strength: 'normal' | 'heavy') {
    if (!target.sprite) return

    const originalX = target.originX ?? target.sprite.x
    const offset = target.isPlayer ? 1 : -1
    const pushDistance = strength === 'heavy' ? 16 : 9

    this.tweens.killTweensOf(target.sprite)
    this.tweens.add({
      targets: target.sprite,
      x: originalX + pushDistance * offset,
      angle: strength === 'heavy' ? 5 * offset : 3 * offset,
      duration: 70,
      yoyo: true,
      repeat: 0,
      ease: 'Quad.easeOut',
      onComplete: () => {
        target.sprite?.setPosition(originalX, target.originY ?? target.sprite.y)
        target.sprite?.setAngle(0)
      }
    })
  }

  /** 显示消息 */
  private showMessage(msg: string) {
    const { width, height } = this.scale
    const lowerMsg = msg.toLowerCase()
    const isDanger = msg.includes('超时') || msg.includes('失败') || lowerMsg.includes('error')
    const isSuccess = msg.includes('已提交') || msg.includes('恢复') || msg.includes('完成')
    const bgColor = isDanger ? 0x6a1f12 : isSuccess ? 0x15452c : 0x1a1f3a
    const borderColor = isDanger ? 0xFF9F68 : isSuccess ? 0x62D98B : 0xD4A843
    const textColor = isDanger ? '#FFE0D1' : isSuccess ? '#E6FFE9' : '#F6DEB4'
    const messageY = height * 0.64

    this.hudMessageTimer?.remove(false)
    this.hudMessageTimer = undefined

    if (this.hudMessage) {
      this.tweens.killTweensOf(this.hudMessage)
      this.hudMessage.destroy()
      this.hudMessage = undefined
    }

    const container = this.add.container(width / 2, messageY).setDepth(104).setAlpha(0)
    const metrics = this.add.text(0, 0, msg, {
      fontSize: '14px',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5)
    const bubbleWidth = Math.min(width * 0.62, Math.max(168, metrics.width + 30))
    metrics.destroy()

    const bg = this.add.graphics()
    bg.fillStyle(bgColor, 0.92)
    bg.fillRoundedRect(-bubbleWidth / 2, -18, bubbleWidth, 36, 18)
    bg.lineStyle(1.5, borderColor, 0.75)
    bg.strokeRoundedRect(-bubbleWidth / 2, -18, bubbleWidth, 36, 18)
    container.add(bg)

    container.add(
      this.add.text(0, 0, msg, {
        fontSize: '14px',
        color: textColor,
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    this.hudMessage = container

    this.tweens.add({
      targets: container,
      alpha: 1,
      y: messageY - 6,
      duration: 180,
      ease: 'Quad.easeOut',
    })

    this.hudMessageTimer = this.time.delayedCall(1150, () => {
      this.tweens.add({
        targets: container,
        alpha: 0,
        y: messageY - 16,
        duration: 240,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (this.hudMessage === container) {
            this.hudMessage = undefined
          }
          container.destroy()
        },
      })
      this.hudMessageTimer = undefined
    })
  }

  /** 显示回合切换动画 */
  private showTurnIndicator(isPlayerTurn: boolean) {
    const { width, height } = this.scale
    const text = isPlayerTurn ? '我方回合' : '敌方回合'
    const color = isPlayerTurn ? '#4CAF50' : '#F44336'

    // 创建半透明遮罩
    const overlay = this.add.graphics()
    overlay.fillStyle(0x000000, 0.5)
    overlay.fillRect(0, 0, width, height)
    overlay.setDepth(150)

    // 创建回合提示文字
    const turnText = this.add.text(width / 2, height / 2, text, {
      fontSize: '48px',
      color: color,
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(151).setScale(0.5).setAlpha(0)

    // 动画：缩放 + 淡入淡出
    this.tweens.add({
      targets: turnText,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        // 停留 800ms 后淡出
        this.time.delayedCall(800, () => {
          this.tweens.add({
            targets: [turnText, overlay],
            alpha: 0,
            duration: 300,
            onComplete: () => {
              turnText.destroy()
              overlay.destroy()
            },
          })
        })
      },
    })
  }

  /** 清除手牌选择 */
  private clearCardSelection() {
    // 清除之前选中的卡牌视觉效果
    if (this.selectedCardIndex >= 0 && this.selectedCardIndex < this.cardContainers.length) {
      const prevCard = this.cardContainers[this.selectedCardIndex]
      this.tweens.add({
        targets: prevCard,
        y: 0,
        duration: 200,
        ease: 'Power2',
      })
    }

    // 重置选择状态
    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
  }

  /** 确认出牌 */
  private onConfirmTurn() {
    if (!this.isPlayerTurn || this.battleEnded) return

    if (this.selectedCardIndex < 0) {
      this.showMessage('请先选择手牌')
      return
    }

    if (this.selectedTargetIndex < 0) {
      this.showMessage(this.selectedTargetSide === 'ally' ? '请选择己方目标' : '请选择敌方目标')
      return
    }

    // 提交回合操作
    if (this.onTurnSubmit) {
      const selectedCard = this.handCards[this.selectedCardIndex]
      const targetUnits = this.selectedTargetSide === 'ally' ? this.playerUnits : this.enemyUnits
      const targetUnit = targetUnits[this.selectedTargetIndex]
      if (!targetUnit) {
        this.showMessage('目标无效，请重新选择')
        return
      }
      this.onTurnSubmit([{
        cardId: selectedCard.id,
        martialId: selectedCard.martialId,  // 传递武功真实ID
        targetId: targetUnit.id,
      }])
    }

    // 清除选中的手牌和目标
    this.clearCardSelection()

    // PVP 模式：只提交操作，不自动执行敌方回合（等待 WebSocket 的 battle_turn_result）
    if (this.battleType === 'pvp') {
      this.isPlayerTurn = false
      this.setPlayerSubmitted(true)  // 标记玩家已提交
      this.showMessage('✓ 已提交，等待对手...')
      return
    }

    if (!this.onTurnSubmit) {
      this.isPlayerTurn = false
      this.time.delayedCall(1000, () => {
        this.enemyTurn()
      })
      return
    }

    // PVE 模式：等待服务端结算
    this.waitForServerTurnResolution('结算中...')
  }

  /** 自动战斗 */
  private onAutoBattle() {
    // 检查战斗是否已结束
    if (this.battleEnded) {
      console.log('[BattleScene] 战斗已结束，不执行自动战斗')
      return
    }

    // PVP 模式：发送自动战斗请求到服务端，由服务端决定操作
    if (this.battleType === 'pvp') {
      // 再次检查战斗是否已结束
      if (this.battleEnded) {
        console.log('[BattleScene] 战斗已结束，不发送自动战斗请求')
        return
      }

      this.showMessage('⚠️ 超时自动操作')
      this.isPlayerTurn = false
      this.playerTimedOut = true  // 标记玩家超时
      this.setPlayerSubmitted(true)  // 标记玩家已提交
      this.updateStatusIndicators()  // 更新状态指示器

      // 调用 onTurnSubmit 发送自动战斗请求
      if (this.onTurnSubmit && !this.battleEnded) {
        this.onTurnSubmit([{
          cardId: 0,
          targetId: 0,
          actionType: 'auto'  // 标记为自动战斗
        }])
      }
      return
    }

    const aliveEnemy = this.enemyUnits.filter(u => u.hp > 0)
    const availableCards = this.handCards.filter(card => !this.isCardDisabled(card))

    if (aliveEnemy.length === 0 || availableCards.length === 0 || !this.onTurnSubmit) {
      this.onSkipTurn()
      return
    }

    const selectedCard = availableCards[Math.floor(Math.random() * availableCards.length)]
    const target = aliveEnemy[Math.floor(Math.random() * aliveEnemy.length)]

    this.onTurnSubmit([{
      cardId: selectedCard.id,
      martialId: selectedCard.martialId,
      targetId: target.id,
      actionType: 'auto',
    }])
    this.waitForServerTurnResolution('自动出招中...')
  }

  /** 跳过回合 */
  private onSkipTurn() {
    if (!this.isPlayerTurn || this.battleEnded) return

    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
    this.isPlayerTurn = false

    this.showMessage('跳过本回合')

    // PVP 模式：标记玩家已提交
    if (this.battleType === 'pvp') {
      this.setPlayerSubmitted(true)
      this.showMessage('✓ 已提交跳过，等待对手...')
      if (this.onTurnSubmit) {
        this.onTurnSubmit([{
          cardId: 0,
          targetId: 0,
          actionType: 'skip'
        }])
      }
      return
    }

    if (this.onTurnSubmit) {
      this.onTurnSubmit([{
        cardId: 0,
        targetId: 0,
        actionType: 'skip'
      }])
    } else {
      this.time.delayedCall(800, () => {
        this.enemyTurn()
      })
      return
    }

    this.waitForServerTurnResolution('已跳过，等待结算...')
  }

  /** 敌方回合 */
  private enemyTurn() {
    const aliveEnemy = this.enemyUnits.filter(u => u.hp > 0)
    const alivePlayer = this.playerUnits.filter(u => u.hp > 0)

    if (aliveEnemy.length === 0 || alivePlayer.length === 0) {
      this.checkBattleEnd()
      return
    }

    // 显示敌方回合提示
    this.showTurnIndicator(false)

    // PVE 模式下敌方直接释放技能，无等待时间
    // PVP 模式下敌方有 10 秒准备时间（已在 startTurnTimer 中处理）

    // 延迟 500ms 后执行攻击（等待回合提示动画）
    this.time.delayedCall(500, () => {
      // 随机攻击
      const attacker = aliveEnemy[Math.floor(Math.random() * aliveEnemy.length)]
      const target = alivePlayer[Math.floor(Math.random() * alivePlayer.length)]
      const damage = Math.floor(attacker.atk * (0.8 + Math.random() * 0.4) * (200 / (200 + target.def)))
      const presentation = this.getAttackPresentationMeta(damage, target, 'common', '普通攻击')

      this.showMessage(`${attacker.name} 发动攻击！`)
      this.playAttackEffect(attacker, target, damage, 'common', '普通攻击')

      target.hp = Math.max(0, target.hp - damage)
      this.updateHpBar(target)
      if (target.hpText) {
        target.hpText.setText(`${target.hp}/${target.maxHp}`)
      }
      if (target.sprite) {
        this.showDamageNumber(target.sprite.x, target.sprite.y - 80, damage, 0xFF4444, presentation)
      }

      // PVE 模式：敌方直接进入下一回合（无额外延迟）
      // PVP 模式：敌方回合后有 1 秒延迟再进入下一回合
      const delay = this.battleType === 'pve' ? 300 : 1000
      this.time.delayedCall(delay, () => {
        this.nextRound()
      })
    })
  }

  /** 下一回合 */
  private nextRound() {
    if (this.battleEnded) return

    this.currentRound++
    if (this.currentRound > this.maxRounds) {
      this.endBattle('draw')
      return
    }

    this.roundText.setText(`第 ${this.currentRound}/${this.maxRounds} 回合`)
    this.turnTimer = 10
    this.isPlayerTurn = true

    // 重置操作状态
    this.resetTurnStatus()

    // 更新计时器显示
    this.timerText.setText(`⏱ ${this.turnTimer}s`)
    this.updateTimerBar(this.scale.width)

    // 显示我方回合提示
    this.showTurnIndicator(true)

    this.checkBattleEnd()
  }

  /** 切换到玩家回合（PVP 模式下由外部调用） */
  switchToPlayerTurn() {
    if (this.battleEnded) return

    this.resetAllUnitPositions()

    this.currentRound++
    if (this.currentRound > this.maxRounds) {
      this.endBattle('draw')
      return
    }

    this.roundText.setText(`第 ${this.currentRound}/${this.maxRounds} 回合`)
    this.turnTimer = 10
    this.isPlayerTurn = true

    // 重置操作状态（只重置对手状态，保持玩家状态）
    this.playerSubmitted = false
    this.playerTimedOut = false
    this.enemySubmitted = false
    this.enemyTimedOut = false
    this.updateStatusIndicators()

    // 更新计时器显示
    this.timerText.setText(`⏱ ${this.turnTimer}s`)
    this.updateTimerBar(this.scale.width)

    // 显示我方回合提示
    this.showTurnIndicator(true)

    this.checkBattleEnd()
  }

  /** 按服务端返回的回合号切回玩家回合（PVE 联调） */
  public startAuthoritativePlayerTurn(round: number, turnTimeLeft = 10) {
    if (this.battleEnded) return

    this.resetAllUnitPositions()
    this.currentRound = round
    this.roundText.setText(`第 ${this.currentRound}/${this.maxRounds} 回合`)
    this.turnTimer = turnTimeLeft
    this.isPlayerTurn = true

    this.resetTurnStatus()
    this.timerText.setText(`⏱ ${this.turnTimer}s`)
    this.updateTimerBar(this.scale.width)
    this.startTurnTimer()
    this.showTurnIndicator(true)
    this.checkBattleEnd()
  }

  /** 播放对手的操作动画（PVP 模式） */
  playOpponentActions(
    actions: BattleActionPlayback[],
    damages: BattleDamagePlayback[],
    presentation?: BattleTurnPresentation,
  ): Promise<void> {
    if (this.battleEnded) return Promise.resolve()

    console.log('[BattleScene] 播放双方操作动画, actions:', actions, 'damages:', damages)

    // 标记对手已提交操作
    this.setEnemySubmitted(true)

    this.resetAllUnitPositions()

    // 并行播放所有伤害动画
    const animationPromises: Promise<void>[] = []
    const finalizePresentation = () => {
      presentation?.buffChanges?.forEach((change, index) => {
        this.time.delayedCall(index * 90, () => this.playBuffChangeVisual(change))
      })
      this.resetAllUnitPositions()
      console.log('[BattleScene] 所有动画播放完成')
    }

    damages.forEach((damageInfo, index) => {
      const actorId = damageInfo.actor_id || damageInfo.actorId
      const targetId = damageInfo.target_id || damageInfo.targetId
      const damage = damageInfo.damage ?? 0
      if (!actorId || !targetId) return

      // 查找攻击者和目标单位（支持字符串和数字ID）
      const attacker = this.findUnitByBattleId(actorId)
      const target = this.findUnitByBattleId(targetId)

      if (attacker && target) {
        // 创建动画Promise
        const animationPromise = new Promise<void>((resolve) => {
          // 延迟播放，避免动画重叠
          this.time.delayedCall(index * 200, () => {
            // 判断是攻击还是治疗
            if (damage > 0) {
              // 优先使用伤害结果自带的 martial_id，其次回退到 action 里的字段
              const action = actions.find((item) => {
                const actionActorId = item.actor_id || item.actorId || item.hero_id || item.heroId || item.player_id || item.playerId
                return actionActorId === actorId
              })
              let martialName = '普通攻击'
              let quality: string = 'common'
              const martialId = damageInfo.martial_id || damageInfo.martialId || action?.martial_id || action?.martialId
              const actionType = action?.action_type || action?.actionType
              if (martialId && actionType !== 'skip') {
                martialName = actionType === 'use_martial' || !actionType
                  ? this.getMartialName(martialId) : '普通攻击'
                quality = actionType === 'use_martial' || !actionType
                  ? this.getMartialQualityKey(martialId)
                  : 'common'
              }
              const impactMeta = this.getAttackPresentationMeta(
                damage,
                target,
                quality,
                martialName,
                Boolean(damageInfo.is_crit || damageInfo.isCrit),
              )
              const damageMeta = this.getDamageSourceMeta(
                martialId,
                martialName,
                actionType,
                target,
                impactMeta,
              )

              // 攻击特效
              this.playAttackEffect(attacker, target, damage, quality, martialName)
              // 显示伤害数字
              if (target.sprite) {
                this.showDamageNumber(target.sprite.x, target.sprite.y - 80, damage, 0xFF8C00, {
                  sourceLabel: damageMeta.sourceLabel,
                  sourceColor: damageMeta.sourceColor,
                  resultLabel: damageMeta.resultLabel,
                  resultColor: damageMeta.resultColor,
                })
              }

              const comboHit = presentation?.comboHits?.find((hit) => {
                const actor = hit.actorId || hit.actor_id
                const targetRef = hit.targetId || hit.target_id
                return actor === actorId && targetRef === targetId
              })
              if (comboHit) {
                this.playComboHitVisual(comboHit)
              }

              const weaknessHit = presentation?.weaknessHits?.find((hit) => {
                const actor = hit.actorId || hit.actor_id
                const targetRef = hit.targetId || hit.target_id
                return actor === actorId && targetRef === targetId
              })
              if (weaknessHit) {
                this.playWeaknessHitVisual(weaknessHit)
              }
            } else if (damage < 0) {
              // 治疗特效
              this.playHealEffect(target, Math.abs(damage), 'common')
            }
            // 动画播放完成后resolve
            this.time.delayedCall(420, () => resolve())
          })
        })
        animationPromises.push(animationPromise)
      }
    })

    if (animationPromises.length === 0) {
      finalizePresentation()
      return Promise.resolve()
    }

    // 等待所有动画播放完成
    return Promise.all(animationPromises).then(() => {
      finalizePresentation()
    })
  }

  /** 恢复战斗状态（断线重连后调用） */
  restoreBattleState(data: any) {
    if (this.battleEnded) return

    this.resetAllUnitPositions()

    // 恢复回合信息
    if (data.turn) {
      this.currentRound = data.turn
      this.roundText.setText(`第 ${this.currentRound}/${this.maxRounds} 回合`)
    }

    // 恢复房间状态
    if (data.room_state) {
      const state = data.room_state
      
      // 恢复玩家A（我方）侠客血量
      if (state.player_a?.heroes) {
        state.player_a.heroes.forEach((hero: any, idx: number) => {
          if (this.playerUnits[idx] && hero.current_hp !== undefined) {
            this.playerUnits[idx].hp = hero.current_hp
            // 更新血条显示
            const hpBar = this.playerUnits[idx].hpBar
            if (hpBar) {
              const hpPercent = hero.current_hp / this.playerUnits[idx].maxHp
              hpBar.setScale(hpPercent, 1)
            }
          }
        })
      }

      // 恢复玩家B（敌方）侠客血量
      if (state.player_b?.heroes) {
        state.player_b.heroes.forEach((hero: any, idx: number) => {
          if (this.enemyUnits[idx] && hero.current_hp !== undefined) {
            this.enemyUnits[idx].hp = hero.current_hp
            // 更新血条显示
            const hpBar = this.enemyUnits[idx].hpBar
            if (hpBar) {
              const hpPercent = hero.current_hp / this.enemyUnits[idx].maxHp
              hpBar.setScale(hpPercent, 1)
            }
          }
        })
      }

      // 判断当前是谁的回合
      if (state.turn_settled) {
        // 双方都已操作，切换到下一回合
        this.isPlayerTurn = true
        this.showTurnIndicator(true)
      } else {
        // 还有人没操作，保持当前状态
        this.isPlayerTurn = true
        this.showTurnIndicator(true)
      }
    }

    // 重置倒计时
    this.resetTurnTimer()

    console.log('战斗状态已恢复，当前回合:', this.currentRound)
  }

  /** 外部通知：战斗已由服务端结算，立即停止本地倒计时与输入 */
  public syncBattleEnded() {
    if (this.battleEnded) return

    this.battleEnded = true
    this.isPlayerTurn = false

    if (this.timerEvent) {
      this.timerEvent.destroy()
      this.timerEvent = undefined
    }

    this.timerText?.setText('战斗已结束')
  }

  /** 启动回合计时器 */
  private startTurnTimer() {
    // 首次显示我方回合提示
    this.showTurnIndicator(true)

    // 清理旧定时器
    if (this.timerEvent) {
      this.timerEvent.destroy()
      this.timerEvent = undefined
    }

    this.timerEvent = this.time.addEvent({
      delay: 1000,
      callback: () => {
        // 战斗已结束，停止计时器
        if (this.battleEnded) {
          console.log('[BattleScene] 战斗已结束，停止计时器')
          if (this.timerEvent) {
            this.timerEvent.destroy()
            this.timerEvent = undefined
          }
          return
        }

        // PVE 模式下敌方回合不启动计时器
        if (!this.isPlayerTurn && this.battleType === 'pve') return

        // 减少倒计时（PVP模式下倒计时不因提交而停止）
        this.turnTimer--

        // 防止负数倒计时
        if (this.turnTimer < 0) {
          this.turnTimer = 0
        }

        // 根据剩余时间设置倒计时颜色
        this.updateTimerColor()

        this.timerText.setText(`⏱ ${this.turnTimer}s`)
        this.updateTimerBar(this.scale.width)

        if (this.turnTimer <= 0) {
          // PVP 模式：超时自动战斗
          if (this.battleType === 'pvp') {
            this.onAutoBattle()
          } else {
            // PVE 模式：超时自动跳过
            this.onSkipTurn()
          }
        }
      },
      loop: true,
    })
  }

  /** 暂停倒计时 */
  private pauseTurnTimer() {
    // 停止定时器
    if (this.timerEvent) {
      this.timerEvent.destroy()
      this.timerEvent = undefined
    }
    this.timerText.setText('等待对手...')
  }

  /** 恢复倒计时 */
  private resumeTurnTimer() {
    // 先清理旧定时器
    this.pauseTurnTimer()
    
    // 重置并启动
    this.turnTimer = 10
    this.timerText.setText(`⏱ ${this.turnTimer}s`)
    this.updateTimerBar(this.scale.width)
    this.startTurnTimer()
  }

  /** 重置倒计时 */
  private resetTurnTimer() {
    this.turnTimer = 10
    this.timerText.setText(`⏱ ${this.turnTimer}s`)
    this.updateTimerBar(this.scale.width)
  }

  /** 检查战斗结束 */
  private checkBattleEnd() {
    // PVP模式下，战斗结束由后端控制，前端不独立判断
    if (this.battleType === 'pvp') {
      return
    }

    const playerAlive = this.playerUnits.some(u => u.hp > 0)
    const enemyAlive = this.enemyUnits.some(u => u.hp > 0)

    if (!playerAlive) {
      this.endBattle('lose')
    } else if (!enemyAlive) {
      this.endBattle('win')
    }
  }

  /** 结束战斗 */
  private endBattle(result: 'win' | 'lose' | 'draw') {
    console.log('[BattleScene] 结束战斗，结果:', result)
    this.battleEnded = true

    // 停止计时器
    if (this.timerEvent) {
      console.log('[BattleScene] 停止计时器')
      this.timerEvent.destroy()
      this.timerEvent = undefined
    }

    const { width, height } = this.scale
    const overlay = this.add.container(0, 0).setDepth(200)

    // 遮罩
    const mask = this.add.graphics()
    mask.fillStyle(0x000000, 0.7)
    mask.fillRect(0, 0, width, height)
    overlay.add(mask)

    // 结果文字
    const resultText = result === 'win' ? '胜利' : result === 'lose' ? '败北' : '平局'
    const resultColor = result === 'win' ? '#D4A843' : result === 'lose' ? '#F44336' : '#9E9E9E'
    const resultDesc = result === 'win'
      ? '你已压制对手，拿下此战。'
      : result === 'lose'
        ? '此战失利，收束阵脚后再来。'
        : '双方势均力敌，暂未分出高下。'

    overlay.add(
      this.add.text(width / 2, height / 2 - 40, resultText, {
        fontSize: '48px',
        color: resultColor,
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    overlay.add(
      this.add.text(width / 2, height / 2 + 16, resultDesc, {
        fontSize: '16px',
        color: '#aaaaaa',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    // 返回按钮
    const btnBg = this.add.graphics()
    btnBg.fillStyle(0xD4A843, 1)
    btnBg.fillRoundedRect(width / 2 - 60, height / 2 + 60, 120, 40, 8)
    overlay.add(btnBg)

    overlay.add(
      this.add.text(width / 2, height / 2 + 80, '返回', {
        fontSize: '16px',
        color: '#ffffff',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    btnBg.setInteractive(
      new Phaser.Geom.Rectangle(width / 2 - 60, height / 2 + 60, 120, 40),
      Phaser.Geom.Rectangle.Contains
    )
    btnBg.on('pointerdown', () => {
      if (this.onBattleEnd) {
        this.onBattleEnd(result)
      }
    })

    this._resultOverlay = overlay
  }

  /** 外部调用：设置战斗数据 */
  setBattleData(playerUnits: BattleUnit[], enemyUnits: BattleUnit[]) {
    this.playerUnits = playerUnits
    this.enemyUnits = enemyUnits
  }

  /** 外部调用：设置手牌 */
  setHandCards(cards: HandCard[]) {
    this.handCards = cards
  }
}
