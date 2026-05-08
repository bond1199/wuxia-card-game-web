/**
 * 战斗场景 - Phaser 实现
 * 回合制卡牌对战核心渲染
 */
import Phaser from 'phaser'
import { getMartialConfig } from '../../config/martialConfig'
import { WUXIA_UI_TEXT, getBattleResultCopy } from '../../config/wuxiaUiText'

// 战斗单位数据
interface BattleUnit {
  id: number
  instanceId?: string
  configId?: string  // 侠客配置ID（如 "hero_001"）
  imagePath?: string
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
  heroImage?: Phaser.GameObjects.Image  // 角色立绘图像引用
}

// 手牌数据
interface HandCard {
  id: number
  martialId: string  // 武功配置ID
  ownerHeroId?: string
  imagePath?: string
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
const BATTLE_LAYER_UNIT_BASE = 200
const BATTLE_LAYER_HAND = 420
const BATTLE_LAYER_ACTION = 440
const BATTLE_LAYER_MESSAGE = 900
const BATTLE_LAYER_EFFECT = 980
const BATTLE_LAYER_CALLOUT = 1020
const BATTLE_LAYER_OVERLAY = 1200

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
  martial_name?: string
  martialName?: string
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
  martial_name?: string
  martialName?: string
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
  private playerCurrentNeili: number = 5
  private playerMaxNeili: number = 10
  private enemyCurrentNeili: number = 5
  private enemyMaxNeili: number = 10
  private selectedCardIndex: number = -1
  private selectedTargetIndex: number = -1
  private selectedTargetSide: 'ally' | 'enemy' = 'enemy'
  private battleType: 'pve' | 'pvp' | 'coop' = 'pve'  // 战斗类型：PVE / PVP / Coop

  // 操作状态（PVP 模式）
  private playerSubmitted: boolean = false  // 玩家是否已提交操作
  private enemySubmitted: boolean = false   // 对手是否已提交操作
  private playerTimedOut: boolean = false   // 玩家是否超时
  private enemyTimedOut: boolean = false   // 对手是否超时

  // UI 元素
  private roundText!: Phaser.GameObjects.Text
  private timerText!: Phaser.GameObjects.Text
  private neiliText!: Phaser.GameObjects.Text
  private enemyNeiliText!: Phaser.GameObjects.Text
  private timerBar!: Phaser.GameObjects.Graphics  // 倒计时进度条
  private playerNeiliBar!: Phaser.GameObjects.Graphics
  private enemyNeiliBar!: Phaser.GameObjects.Graphics
  private topHudLayer?: Phaser.GameObjects.Container
  private handContainer!: Phaser.GameObjects.Container
  private cardContainers: Phaser.GameObjects.Container[] = []  // 存储手牌容器
  private actionButtons: Phaser.GameObjects.Container[] = []
  private hudMessage?: Phaser.GameObjects.Container
  private hudMessageTimer?: Phaser.Time.TimerEvent
  private _resultOverlay?: Phaser.GameObjects.Container

  // 操作状态指示器（PVP 模式）
  private playerStatusIcon?: Phaser.GameObjects.Text  // 玩家状态图标
  private enemyStatusIcon?: Phaser.GameObjects.Text   // 敌方状态图标
  private unitRadius: number = 42
  private unitInnerRadius: number = 36
  private unitPortraitSize: number = 60
  private unitNameOffsetY: number = 52
  private unitHpTextOffsetY: number = -64
  private unitStatusOffsetX: number = 28
  private unitStatusOffsetY: number = -30
  private unitNameFontSize: string = '12px'
  private unitHpFontSize: string = '10px'
  private unitCharFontSize: string = '24px'
  private unitHpBarWidth: number = HP_BAR_WIDTH
  private unitHpBarHeight: number = HP_BAR_HEIGHT
  private unitHpBarX: number = HP_BAR_X
  private unitHpBarY: number = HP_BAR_Y
  private fieldDividerY: number = 0
  private handLayoutY: number = 0
  private actionDockY: number = 0
  private unitCardWidth: number = 82
  private unitCardHeight: number = 132
  private unitPortraitHeight: number = 92
  private unitStatusRowY: number = 0
  private handCardWidth: number = 84
  private handCardHeight: number = 118
  private handCardGap: number = 14
  private handCardHoverLift: number = 16
  private actionButtonWidth: number = 106
  private actionButtonHeight: number = 44
  private actionButtonGap: number = 12
  private battleBackdrop?: Phaser.GameObjects.Graphics
  private battleVsText?: Phaser.GameObjects.Text

  // 回调
  private onBattleEnd?: (result: 'win' | 'lose' | 'draw') => void
  private onTurnSubmit?: (actions: any[]) => void
  // 需要预加载的侠客ID列表（从 init 数据中提取）
  private heroIdsToLoad: string[] = []
  private heroPortraitAssets: Array<{ key: string; url: string }> = []
  private martialPortraitAssets: Array<{ key: string; url: string }> = []

  private toHeroTextureMeta(
    configId: string | number | undefined,
    heroId: number | undefined,
    imagePath?: string,
  ): { key: string; url: string } | null {
    if (imagePath) {
      const normalizedPath = imagePath.startsWith('/images/') ? imagePath : `/images/${imagePath.replace(/^\/+/, '')}`
      const normalizedKey = imagePath.replace(/^\/+/, '').replace(/[/.]/g, '_')
      return {
        key: `hero_asset_${normalizedKey}`,
        url: normalizedPath,
      }
    }

    if (configId !== undefined && configId !== null) {
      if (typeof configId === 'string' && configId.startsWith('hero_')) {
        return {
          key: configId,
          url: `/images/heroes/${configId}.png`,
        }
      }

      const num = typeof configId === 'string' ? parseInt(configId, 10) : configId
      if (!Number.isNaN(num) && num > 0) {
        const normalizedId = `hero_${String(num).padStart(3, '0')}`
        return {
          key: normalizedId,
          url: `/images/heroes/${normalizedId}.png`,
        }
      }
    }

    if (heroId !== undefined && heroId !== null && heroId > 0) {
      const normalizedId = `hero_${String(heroId).padStart(3, '0')}`
      return {
        key: normalizedId,
        url: `/images/heroes/${normalizedId}.png`,
      }
    }

    return null
  }

  private toMartialTextureMeta(
    martialId: string | undefined,
    imagePath?: string,
  ): { key: string; url: string } | null {
    const normalizedImagePath = imagePath?.trim()
    if (normalizedImagePath) {
      const normalizedPath = normalizedImagePath.startsWith('/images/')
        ? normalizedImagePath
        : `/images/${normalizedImagePath.replace(/^\/+/, '')}`
      const normalizedKey = normalizedImagePath.replace(/^\/+/, '').replace(/[/.]/g, '_')
      return {
        key: `martial_asset_${normalizedKey}`,
        url: normalizedPath,
      }
    }

    const config = martialId ? getMartialConfig(martialId) : undefined
    if (config?.imagePath) {
      const normalizedPath = config.imagePath.startsWith('/images/')
        ? config.imagePath
        : `/images/${config.imagePath.replace(/^\/+/, '')}`
      const normalizedKey = config.imagePath.replace(/^\/+/, '').replace(/[/.]/g, '_')
      return {
        key: `martial_asset_${normalizedKey}`,
        url: normalizedPath,
      }
    }

    return null
  }

  private fitImageWithinBox(
    image: Phaser.GameObjects.Image,
    textureKey: string,
    boxWidth: number,
    boxHeight: number,
    scaleBoost = 1,
  ) {
    const source = this.textures.get(textureKey)?.getSourceImage() as { width?: number; height?: number } | undefined
    const sourceWidth = Number(source?.width || 0)
    const sourceHeight = Number(source?.height || 0)

    if (!sourceWidth || !sourceHeight) {
      image.setDisplaySize(boxWidth, boxHeight)
      return
    }

    const scale = Math.min(boxWidth / sourceWidth, boxHeight / sourceHeight) * scaleBoost
    image.setDisplaySize(sourceWidth * scale, sourceHeight * scale)
  }

  private fitImageCoverWithinBox(
    image: Phaser.GameObjects.Image,
    textureKey: string,
    boxWidth: number,
    boxHeight: number,
    scaleBoost = 1,
  ) {
    const source = this.textures.get(textureKey)?.getSourceImage() as { width?: number; height?: number } | undefined
    const sourceWidth = Number(source?.width || 0)
    const sourceHeight = Number(source?.height || 0)

    if (!sourceWidth || !sourceHeight) {
      image.setDisplaySize(boxWidth, boxHeight)
      return
    }

    const scale = Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight) * scaleBoost
    image.setDisplaySize(sourceWidth * scale, sourceHeight * scale)
  }

  private getMartialCardGlyph(card: HandCard) {
    if (card.name.includes('剑')) return '剑'
    if (card.name.includes('刀')) return '刀'
    if (card.name.includes('枪')) return '枪'
    if (card.name.includes('掌')) return '掌'
    if (card.name.includes('拳')) return '拳'
    if (card.name.includes('针')) return '针'
    if (card.name.includes('毒')) return '毒'
    if (card.name.includes('功')) return '功'
    if (card.type === 'defense') return '守'
    if (card.type === 'support') return '辅'
    return '攻'
  }

  private getMartialCardTypeLabel(card: HandCard) {
    switch (card.type) {
      case 'defense':
        return '守式'
      case 'support':
        return '奇式'
      default:
        return '攻式'
    }
  }

  private getMartialAccentText(card: HandCard) {
    if (card.type === 'support') return '回气养势'
    if (card.type === 'defense') return '守中藏锋'
    if (card.name.includes('毒')) return '侵脉'
    if (card.name.includes('剑')) return '剑意'
    if (card.name.includes('掌')) return '掌劲'
    return '出手'
  }

  private getUnitCampLabel(unit: BattleUnit) {
    return unit.isPlayer ? '我方' : '敌阵'
  }

  private getUnitCampColor(unit: BattleUnit) {
    return unit.isPlayer ? 0x5D8BFF : 0xD96A5E
  }

  private drawMartialCardArt(
    cardContainer: Phaser.GameObjects.Container,
    card: HandCard,
    qualityColor: number,
    qualityCss: string,
    cardWidth: number,
    cardHeight: number,
  ) {
    const artY = -cardHeight / 2 + 26
    const artHeight = Math.round(cardHeight * 0.46)
    const artWidth = cardWidth - 12
    const glyph = this.getMartialCardGlyph(card)
    const typeLabel = this.getMartialCardTypeLabel(card)
    const martialTextureMeta = this.toMartialTextureMeta(card.martialId, card.imagePath)
    const martialTextureKey = martialTextureMeta?.key
    const artX = -cardWidth / 2 + 6

    const artPanel = this.add.graphics()
    artPanel.fillStyle(0x141b2a, 0.95)
    artPanel.fillRoundedRect(artX, artY, artWidth, artHeight, 10)
    artPanel.lineStyle(1, qualityColor, 0.24)
    artPanel.strokeRoundedRect(artX, artY, artWidth, artHeight, 10)
    cardContainer.add(artPanel)

    if (martialTextureKey && this.textures.exists(martialTextureKey)) {
      const martialImage = this.add.image(0, artY + artHeight / 2, martialTextureKey)
      this.fitImageWithinBox(martialImage, martialTextureKey, artWidth, artHeight, 1)
      cardContainer.add(martialImage)

      const artShade = this.add.graphics()
      artShade.fillStyle(qualityColor, 0.08)
      artShade.fillRoundedRect(artX, artY, artWidth, 18, 10)
      artShade.fillStyle(0x05070d, 0.18)
      artShade.fillRoundedRect(artX, artY, artWidth, artHeight, 10)
      artShade.fillStyle(0xffffff, 0.05)
      artShade.fillRoundedRect(artX + 8, artY + 8, artWidth - 16, artHeight * 0.28, 12)
      artShade.fillStyle(0x05070d, 0.42)
      artShade.fillRoundedRect(artX, artY + artHeight - 34, artWidth, 34, 0)
      artShade.lineStyle(1, qualityColor, 0.28)
      artShade.strokeRoundedRect(artX + 1, artY + 1, artWidth - 2, artHeight - 2, 10)
      cardContainer.add(artShade)
    } else {
      const motif = this.add.graphics()
      motif.lineStyle(2, qualityColor, 0.24)
      if (card.type === 'attack') {
        motif.beginPath()
        motif.moveTo(-cardWidth / 2 + 18, artY + artHeight - 14)
        motif.lineTo(cardWidth / 2 - 18, artY + 18)
        motif.strokePath()
        motif.beginPath()
        motif.moveTo(-cardWidth / 2 + 26, artY + artHeight - 2)
        motif.lineTo(cardWidth / 2 - 10, artY + 30)
        motif.strokePath()
      } else if (card.type === 'defense') {
        motif.strokeRoundedRect(-18, artY + 18, 36, artHeight - 34, 12)
        motif.beginPath()
        motif.moveTo(-16, artY + 30)
        motif.lineTo(0, artY + 18)
        motif.lineTo(16, artY + 30)
        motif.strokePath()
      } else {
        motif.strokeCircle(0, artY + artHeight / 2, 22)
        motif.strokeCircle(0, artY + artHeight / 2, 10)
      }
      cardContainer.add(motif)

      const aura = this.add.graphics()
      aura.fillStyle(qualityColor, 0.1)
      aura.fillEllipse(0, artY + artHeight / 2 + 6, artWidth * 0.7, artHeight * 0.68)
      cardContainer.add(aura)

      const glyphText = this.add.text(0, artY + artHeight / 2 - 4, glyph, {
        fontSize: `${Phaser.Math.Clamp(cardWidth * 0.42, 26, 36)}px`,
        color: qualityCss,
        fontStyle: 'bold',
        fontFamily: 'KaiTi, STKaiti, PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5).setAlpha(0.9)
      cardContainer.add(glyphText)
    }

    const typePill = this.add.graphics()
    typePill.fillStyle(0x09101a, 0.94)
    typePill.fillRoundedRect(-cardWidth / 2 + 12, artY + artHeight - 20, 38, 14, 7)
    typePill.lineStyle(1, qualityColor, 0.32)
    typePill.strokeRoundedRect(-cardWidth / 2 + 12, artY + artHeight - 20, 38, 14, 7)
    cardContainer.add(typePill)

    cardContainer.add(
      this.add.text(-cardWidth / 2 + 31, artY + artHeight - 13, typeLabel, {
        fontSize: `${Phaser.Math.Clamp(cardWidth * 0.1, 8, 9)}px`,
        color: '#f0ddb1',
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )
  }

  constructor() {
    super({ key: 'BattleScene' })
  }

  /** 预加载资源 */
  preload() {
    const heroAssets = this.heroPortraitAssets.length > 0
      ? this.heroPortraitAssets
      : [
          'hero_001', 'hero_002', 'hero_003', 'hero_004', 'hero_005',
          'hero_006', 'hero_007', 'hero_008', 'hero_009', 'hero_011',
          'hero_012', 'hero_013', 'hero_014', 'hero_015',
        ].map((heroId) => ({
          key: heroId,
          url: `/images/heroes/${heroId}.png`,
        }))

    heroAssets.forEach(({ key, url }) => {
      if (!this.textures.exists(key)) {
        this.load.image(key, url)
      }
    })

    this.martialPortraitAssets.forEach(({ key, url }) => {
      if (!this.textures.exists(key)) {
        this.load.image(key, url)
      }
    })
    
    // 忽略图片加载错误，避免控制台报错
    this.load.on('loaderror', (fileObj: any) => {
      console.log(`[Battle] 图片加载失败（正常现象）: ${fileObj.key}`)
    })
  }

  /** 从 playerUnits 和 enemyUnits 提取需要预加载的侠客ID */
  private extractHeroIds(): string[] {
    const heroIdSet = new Set<string>()
    const heroAssets = new Map<string, string>()

    // 从玩家阵容提取
    this.playerUnits.forEach(unit => {
      const asset = this.toHeroTextureMeta(unit.configId, unit.heroId, unit.imagePath)
      if (asset) {
        heroIdSet.add(asset.key)
        heroAssets.set(asset.key, asset.url)
      }
    })
    
    // 从敌方阵容提取
    this.enemyUnits.forEach(unit => {
      const asset = this.toHeroTextureMeta(unit.configId, unit.heroId, unit.imagePath)
      if (asset) {
        heroIdSet.add(asset.key)
        heroAssets.set(asset.key, asset.url)
      }
    })

    this.heroPortraitAssets = Array.from(heroAssets.entries()).map(([key, url]) => ({ key, url }))
    
    return Array.from(heroIdSet)
  }

  private extractMartialAssets() {
    const martialAssets = new Map<string, string>()

    this.handCards.forEach((card) => {
      const asset = this.toMartialTextureMeta(card.martialId, card.imagePath)
      if (asset) {
        martialAssets.set(asset.key, asset.url)
      }
    })

    this.martialPortraitAssets = Array.from(martialAssets.entries()).map(([key, url]) => ({ key, url }))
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
    this.playerCurrentNeili = Number(data?.playerCurrentNeili ?? this.playerCurrentNeili)
    this.playerMaxNeili = Number(data?.playerMaxNeili ?? this.playerMaxNeili)
    this.enemyCurrentNeili = Number(data?.enemyCurrentNeili ?? this.enemyCurrentNeili)
    this.enemyMaxNeili = Number(data?.enemyMaxNeili ?? this.enemyMaxNeili)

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
    this.extractMartialAssets()
  }

  create() {
    const { width, height } = this.scale

    this.roundText = this.add.text(-9999, -9999, '', {
      fontSize: '1px',
      color: '#ffffff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setVisible(false)
    this.timerText = this.add.text(-9999, -9999, '', {
      fontSize: '1px',
      color: '#ffffff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setVisible(false)
    this.neiliText = this.add.text(-9999, -9999, '', {
      fontSize: '1px',
      color: '#9fe9ff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setVisible(false)
    this.enemyNeiliText = this.add.text(-9999, -9999, '', {
      fontSize: '1px',
      color: '#ffb38a',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setVisible(false)
    this.timerBar = this.add.graphics().setVisible(false)
    this.playerNeiliBar = this.add.graphics().setVisible(false)
    this.enemyNeiliBar = this.add.graphics().setVisible(false)

    this.applyResponsiveLayout(width, height)

    // 绘制背景
    this.drawBackground(width, height)
    this.drawTopBar(width)

    // 绘制战斗区域
    this.drawBattleArea(width, height)

    // 绘制手牌区
    this.drawHandCards(width, height)

    // 绘制操作按钮
    this.drawActionButtons(width, height)

    this.scale.on('resize', this.handleResize, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.handleResize, this)
    })

    // 启动回合计时器
    this.startTurnTimer()
  }

  private applyResponsiveLayout(width: number, height: number) {
    const shortSide = Math.min(width, height)
    const isShortScreen = height < 760
    const visibleHandCount = Phaser.Math.Clamp(this.handCards.length || 6, 3, 6)
    this.unitRadius = Phaser.Math.Clamp(shortSide * 0.058, 34, 48)
    this.unitInnerRadius = Math.round(this.unitRadius * 0.86)
    this.unitCardWidth = Math.round(Phaser.Math.Clamp(shortSide * 0.19, 78, 98))
    this.unitCardHeight = Math.round(this.unitCardWidth * 1.65)
    this.unitPortraitSize = Math.round(this.unitCardWidth - 14)
    this.unitPortraitHeight = Math.round(this.unitCardHeight - 34)
    this.unitNameOffsetY = Math.round(this.unitCardHeight * 0.33)
    this.unitHpTextOffsetY = Math.round(this.unitCardHeight * 0.18)
    this.unitStatusOffsetX = 0
    this.unitStatusOffsetY = Math.round(this.unitCardHeight / 2 + 14)
    this.unitStatusRowY = Math.round(this.unitCardHeight / 2 + 14)
    this.unitNameFontSize = `${Phaser.Math.Clamp(shortSide * 0.016, 11, 14)}px`
    this.unitHpFontSize = `${Phaser.Math.Clamp(shortSide * 0.013, 9, 11)}px`
    this.unitCharFontSize = `${Phaser.Math.Clamp(shortSide * 0.04, 20, 26)}px`
    this.unitHpBarWidth = Math.round(this.unitCardWidth - 18)
    this.unitHpBarHeight = Phaser.Math.Clamp(Math.round(this.unitRadius * 0.16), 5, 8)
    this.unitHpBarX = -Math.round(this.unitHpBarWidth / 2)
    this.unitHpBarY = Math.round(this.unitCardHeight * 0.26)
    this.fieldDividerY = height * (isShortScreen ? 0.5 : 0.54)
    this.handCardWidth = Math.round(
      Phaser.Math.Clamp((width - 72) / (visibleHandCount + 0.7), 62, 92)
    )
    this.handCardHeight = Math.round(this.handCardWidth * 1.52)
    this.handCardGap = Math.round(Phaser.Math.Clamp(this.handCardWidth * 0.1, 6, 12))
    this.handCardHoverLift = Math.round(Phaser.Math.Clamp(this.handCardHeight * 0.12, 12, 18))
    this.actionButtonGap = Math.round(Phaser.Math.Clamp(width * 0.024, 8, 12))
    this.actionButtonWidth = Math.round(
      Phaser.Math.Clamp((width - 32 - this.actionButtonGap * 2) / 3, 78, 112)
    )
    this.actionButtonHeight = Math.round(Phaser.Math.Clamp(height * 0.055, 38, 46))
    const dockBottomMargin = Phaser.Math.Clamp(height * 0.02, 16, 22)
    this.actionDockY = height - dockBottomMargin - this.actionButtonHeight / 2
    const trayEstimatedHeight = this.handCardHeight + Phaser.Math.Clamp(height * 0.05, 36, 46)
    this.handLayoutY = this.actionDockY - this.actionButtonHeight / 2 - 14 - trayEstimatedHeight / 2
  }

  private handleResize(gameSize: Phaser.Structs.Size) {
    this.rebuildResponsiveLayout(gameSize.width, gameSize.height)
  }

  private rebuildResponsiveLayout(width: number, height: number) {
    this.applyResponsiveLayout(width, height)

    this.hudMessageTimer?.remove(false)
    this.hudMessageTimer = undefined
    this.hudMessage?.destroy()
    this.hudMessage = undefined

    this.battleBackdrop?.destroy()
    this.battleBackdrop = undefined
    this.battleVsText?.destroy()
    this.battleVsText = undefined

    this.handContainer?.destroy(true)
    this.cardContainers = []

    this.actionButtons.forEach((button) => button.destroy())
    this.actionButtons = []

    ;[...this.playerUnits, ...this.enemyUnits].forEach((unit) => {
      unit.sprite?.destroy()
      unit.sprite = undefined
      unit.hpBar = undefined
      unit.hpTrailBar = undefined
      unit.hpText = undefined
      unit.nameText = undefined
      unit.statusBadgeLayer = undefined
      unit.originX = undefined
      unit.originY = undefined
    })

    this.drawBackground(width, height)
    this.drawTopBar(width)
    this.drawBattleArea(width, height)
    this.drawHandCards(width, height)
    this.drawActionButtons(width, height)

    if (this.selectedCardIndex >= 0 && this.cardContainers[this.selectedCardIndex]) {
      this.cardContainers[this.selectedCardIndex].setY(-this.handCardHoverLift)
    }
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
    this.battleBackdrop = bg

    // 渐变背景
    bg.fillGradientStyle(0x0a0a1a, 0x0a0a1a, 0x151835, 0x1a1a2e, 1)
    bg.fillRect(0, 0, width, height)

    // 中央光晕
    bg.fillStyle(0x645090, 0.08)
    bg.fillCircle(width / 2, height * 0.46, Math.min(width, height) * 0.22)

    // 地面线
    bg.lineStyle(1, 0xD4A843, 0.15)
    bg.beginPath()
    bg.moveTo(0, this.fieldDividerY)
    bg.lineTo(width, this.fieldDividerY)
    bg.strokePath()
  }

  /** 绘制顶部信息栏 */
  private drawTopBar(width: number) {
    this.topHudLayer?.destroy(true)
    this.playerStatusIcon?.destroy()
    this.playerStatusIcon = undefined
    this.enemyStatusIcon?.destroy()
    this.enemyStatusIcon = undefined

    const layer = this.add.container(0, 0).setDepth(BATTLE_LAYER_MESSAGE - 40)
    this.topHudLayer = layer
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
    layer.add(bar)

    // 回合信息
    this.roundText = this.add.text(width / 2, 10, `第 ${this.currentRound}/${this.maxRounds} 回合`, {
      fontSize: '15px',
      color: '#D4A843',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5, 0)
    layer.add(this.roundText)

    // 倒计时文字
    this.timerText = this.add.text(width / 2, 29, `⏱ ${this.turnTimer}s`, {
      fontSize: '16px',
      color: '#ff6464',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5, 0)
    layer.add(this.timerText)

    // 倒计时进度条
    this.timerBar = this.add.graphics()
    layer.add(this.timerBar)
    this.updateTimerBar(width)

    // 我方/敌方标识
    layer.add(this.add.text(16, 10, '我方', {
      fontSize: '12px',
      color: '#4CAF50',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }))

    layer.add(this.add.text(width - 16, 10, '对手', {
      fontSize: '12px',
      color: '#ff6464',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(1, 0))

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
      this.playerStatusIcon.setText('时限已尽')
      this.playerStatusIcon.setColor('#FF5722')  // 红色
    } else if (this.playerSubmitted) {
      this.playerStatusIcon.setText('已落子')
      this.playerStatusIcon.setColor('#4CAF50')  // 绿色
    } else {
      this.playerStatusIcon.setText('思索中')
      this.playerStatusIcon.setColor('#FFA000')  // 黄色
    }

    // 敌方状态
    if (this.enemyTimedOut) {
      this.enemyStatusIcon.setText('时限已尽')
      this.enemyStatusIcon.setColor('#FF5722')  // 红色
    } else if (this.enemySubmitted) {
      this.enemyStatusIcon.setText('已落子')
      this.enemyStatusIcon.setColor('#4CAF50')  // 绿色
    } else {
      this.enemyStatusIcon.setText('思索中')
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

  public triggerAutoBattle() {
    this.onAutoBattle()
  }

  public triggerSkipTurn() {
    this.onSkipTurn()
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

  private getCardNeiliRecover(card?: HandCard) {
    if (!card?.martialId) return 0

    const config = getMartialConfig(card.martialId)
    const recover = Number(config?.neiliRecover ?? (config as any)?.neili_recover ?? 0)
    return Number.isFinite(recover) && recover > 0 ? recover : 0
  }

  private getSelectedCardNeiliPreview() {
    if (this.selectedCardIndex < 0 || this.selectedCardIndex >= this.handCards.length) {
      return null
    }

    const card = this.handCards[this.selectedCardIndex]
    if (!card) return null

    const before = this.playerCurrentNeili
    const recover = this.getCardNeiliRecover(card)
    const after = Phaser.Math.Clamp(before - card.cost + recover, 0, this.playerMaxNeili)
    return {
      before,
      after,
      cost: card.cost,
      recover,
    }
  }

  private drawNeiliGauge(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    current: number,
    max: number,
    fillColor: number,
    preview?: { before: number; after: number; recover: number },
  ) {
    graphics.clear()

    const safeMax = Math.max(1, Math.min(max || 0, 12))
    const gap = 3
    const innerPadding = 5
    const slotWidth = (width - innerPadding * 2 - gap * (safeMax - 1)) / safeMax
    const slotHeight = height - innerPadding * 2

    graphics.fillStyle(0x0a1020, 0.95)
    graphics.fillRoundedRect(x, y, width, height, 12)
    graphics.lineStyle(1.2, fillColor, 0.3)
    graphics.strokeRoundedRect(x, y, width, height, 12)

    for (let i = 0; i < safeMax; i++) {
      const slotX = x + innerPadding + i * (slotWidth + gap)
      const slotY = y + innerPadding
      graphics.fillStyle(0x172033, 0.9)
      graphics.fillRoundedRect(slotX, slotY, slotWidth, slotHeight, 4)

      if (i < current) {
        graphics.fillStyle(fillColor, 0.95)
        graphics.fillRoundedRect(slotX, slotY, slotWidth, slotHeight, 4)
        graphics.fillStyle(0xffffff, 0.08)
        graphics.fillRoundedRect(slotX, slotY, slotWidth, Math.max(3, slotHeight * 0.38), 4)
      }
    }

    if (preview && preview.after !== preview.before) {
      const start = Math.min(preview.before, preview.after)
      const end = Math.max(preview.before, preview.after)
      const isRecover = preview.after > preview.before

      for (let i = start; i < end; i++) {
        if (i >= safeMax) break
        const slotX = x + innerPadding + i * (slotWidth + gap)
        const slotY = y + innerPadding
        const color = isRecover ? 0x79e28f : 0xf0b75f
        const alpha = isRecover ? 0.68 : 0.4

        graphics.fillStyle(color, alpha)
        graphics.fillRoundedRect(slotX, slotY, slotWidth, slotHeight, 4)
        graphics.lineStyle(1, isRecover ? 0xdff9e6 : 0xf8e6b5, 0.78)
        graphics.strokeRoundedRect(slotX, slotY, slotWidth, slotHeight, 4)
      }
    }
  }

  private updateNeiliText() {
    if (!this.neiliText || !this.enemyNeiliText || !this.playerNeiliBar || !this.enemyNeiliBar) return

    const width = this.scale.width
    const gaugeWidth = Math.round(Phaser.Math.Clamp(width * 0.24, 86, 120))
    const gaugeHeight = 16
    const gaugeGap = Math.round(Phaser.Math.Clamp(width * 0.08, 20, 34))
    const totalWidth = gaugeWidth * 2 + gaugeGap
    const startX = Math.max(14, Math.round((width - totalWidth) / 2))
    const playerGaugeX = startX
    const enemyGaugeX = width - startX - gaugeWidth
    const gaugeY = 30
    const preview = this.getSelectedCardNeiliPreview()

    this.neiliText
      .setPosition(playerGaugeX, 12)
      .setText(
        preview
          ? `我方内劲 ${preview.before}/${this.playerMaxNeili} → ${preview.after}/${this.playerMaxNeili}`
          : `我方内劲 ${this.playerCurrentNeili}/${this.playerMaxNeili}`
      )

    this.enemyNeiliText
      .setPosition(enemyGaugeX + gaugeWidth, 12)
      .setText(`对手内劲 ${this.enemyCurrentNeili}/${this.enemyMaxNeili}`)

    this.drawNeiliGauge(
      this.playerNeiliBar,
      playerGaugeX,
      gaugeY,
      gaugeWidth,
      gaugeHeight,
      this.playerCurrentNeili,
      this.playerMaxNeili,
      0x61d5ff,
      preview ?? undefined,
    )

    this.drawNeiliGauge(
      this.enemyNeiliBar,
      enemyGaugeX,
      gaugeY,
      gaugeWidth,
      gaugeHeight,
      this.enemyCurrentNeili,
      this.enemyMaxNeili,
      0xd98e5a,
    )
  }

  private getFormationPositions(width: number, baseY: number, count: number, _isPlayer: boolean) {
    if (count <= 0) return []
    if (count === 1) return [{ x: width / 2, y: baseY }]

    const fieldWidth = Math.min(width - 72, width * 0.72)
    const spacing = Math.min(fieldWidth / Math.max(1, count - 1), this.unitCardWidth * 1.28)
    const startX = width / 2 - spacing * (count - 1) / 2
    const yOffsets = new Array(count).fill(0)

    return Array.from({ length: count }, (_, index) => ({
      x: startX + index * spacing,
      y: baseY + (yOffsets[index] || 0),
    }))
  }

  /** 绘制战斗区域 */
  private drawBattleArea(width: number, height: number) {
    const topInset = Phaser.Math.Clamp(height * 0.085, 42, 86)
    const enemyY = Phaser.Math.Clamp(
      height * (height < 760 ? 0.22 : 0.24),
      topInset + this.unitCardHeight / 2,
      this.fieldDividerY - this.unitCardHeight * 0.9,
    )
    const playerY = Phaser.Math.Clamp(
      height * (height < 760 ? 0.47 : 0.5),
      enemyY + this.unitCardHeight * 1.18,
      this.handLayoutY - this.unitCardHeight * 0.95,
    )

    this.getFormationPositions(width, enemyY, this.enemyUnits.length, false).forEach(({ x, y }, index) => {
      this.createUnitSprite(this.enemyUnits[index], x, y)
    })

    this.getFormationPositions(width, playerY, this.playerUnits.length, true).forEach(({ x, y }, index) => {
      this.createUnitSprite(this.playerUnits[index], x, y)
    })

    this.battleVsText = this.add.text(width / 2, (enemyY + playerY) / 2, 'VS', {
      fontSize: `${Phaser.Math.Clamp(Math.min(width, height) * 0.036, 18, 28)}px`,
      color: '#D4A843',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5).setAlpha(0.28)
  }

  /** 创建战斗单位精灵 */
  private createUnitSprite(unit: BattleUnit, x: number, y: number) {
    const container = this.add.container(x, y)
    container.setDepth(BATTLE_LAYER_UNIT_BASE + y)
    unit.originX = x
    unit.originY = y
    const qualityColor = QUALITY_COLORS[unit.quality] || QUALITY_COLORS.common
    const qualityCss = QUALITY_CSS[unit.quality] || QUALITY_CSS.common

    const cardX = -this.unitCardWidth / 2
    const cardY = -this.unitCardHeight / 2
    const cardRadius = 14

    const shadow = this.add.graphics()
    shadow.fillStyle(0x000000, 0.26)
    shadow.fillRoundedRect(cardX + 4, cardY + 6, this.unitCardWidth, this.unitCardHeight, cardRadius)
    container.add(shadow)

    const pedestal = this.add.graphics()
    pedestal.fillStyle(this.getUnitCampColor(unit), 0.12)
    pedestal.fillEllipse(0, cardY + this.unitCardHeight - 6, this.unitCardWidth * 0.92, 18)
    container.add(pedestal)

    const frame = this.add.graphics()
    frame.fillStyle(0x0d1321, 0.96)
    frame.fillRoundedRect(cardX, cardY, this.unitCardWidth, this.unitCardHeight, cardRadius)
    frame.fillStyle(qualityColor, 0.15)
    frame.fillRoundedRect(cardX + 2, cardY + 2, this.unitCardWidth - 4, 24, cardRadius - 4)
    frame.lineStyle(2, qualityColor, 0.82)
    frame.strokeRoundedRect(cardX, cardY, this.unitCardWidth, this.unitCardHeight, cardRadius)
    container.add(frame)

    const sideAccent = this.add.graphics()
    sideAccent.fillStyle(qualityColor, 0.3)
    sideAccent.fillRoundedRect(cardX + 4, cardY + 26, 5, this.unitCardHeight - 58, 4)
    container.add(sideAccent)

    const targetHint = this.add.graphics().setAlpha(0)
    container.add(targetHint)
    container.setData('targetHint', targetHint)

    const castHint = this.add.graphics().setAlpha(0)
    container.add(castHint)
    container.setData('castHint', castHint)

    const lockHint = this.add.graphics().setAlpha(0)
    container.add(lockHint)
    container.setData('lockHint', lockHint)

    const campColor = this.getUnitCampColor(unit)
    const campBadge = this.add.graphics()
    campBadge.fillStyle(0x09111b, 0.96)
    campBadge.fillRoundedRect(cardX + 8, cardY + 8, 30, 16, 8)
    campBadge.lineStyle(1, campColor, 0.72)
    campBadge.strokeRoundedRect(cardX + 8, cardY + 8, 30, 16, 8)
    container.add(campBadge)

    container.add(
      this.add.text(cardX + 23, cardY + 16, this.getUnitCampLabel(unit), {
        fontSize: '9px',
        color: unit.isPlayer ? '#DCE7FF' : '#FFE0D9',
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    const qualityBadge = this.add.graphics()
    qualityBadge.fillStyle(0x09111b, 0.9)
    qualityBadge.fillRoundedRect(cardX + this.unitCardWidth - 28, cardY + 8, 20, 16, 8)
    qualityBadge.lineStyle(1, qualityColor, 0.72)
    qualityBadge.strokeRoundedRect(cardX + this.unitCardWidth - 28, cardY + 8, 20, 16, 8)
    container.add(qualityBadge)

    container.add(
      this.add.text(cardX + this.unitCardWidth - 18, cardY + 16, unit.quality === 'legendary' ? '绝' : unit.quality === 'epic' ? '奇' : unit.quality === 'rare' ? '精' : '凡', {
        fontSize: '9px',
        color: qualityCss,
        fontStyle: 'bold',
        fontFamily: 'STKaiti, KaiTi, PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
    )

    // 尝试加载侠客立绘图片
    let heroImage: Phaser.GameObjects.Image | null = null
    const textureMeta = this.toHeroTextureMeta(unit.configId, unit.heroId, unit.imagePath)
    const textureKey = textureMeta?.key
    if (textureKey && this.textures.exists(textureKey)) {
      // 设置纹理为线性过滤模式，提升缩放后的清晰度
      const texture = this.textures.get(textureKey)
      if (texture) {
        texture.setFilter(Phaser.Textures.FilterMode.LINEAR)
      }
      heroImage = this.add.image(0, cardY + this.unitPortraitHeight / 2 + 6, textureKey)
      this.fitImageWithinBox(heroImage, textureKey, this.unitCardWidth - 10, this.unitPortraitHeight - 4, 1)
      heroImage.setOrigin(0.5, 0.5)
      container.add(heroImage)

      // ===== 角色动画系统 =====
      // 1. 呼吸待机动画 - 轻微的 Y 轴浮动 + 透明度呼吸
      this.tweens.add({
        targets: heroImage,
        y: heroImage.y - 3,
        alpha: 0.92,
        duration: 1500,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      })

      // 2. 保存动画引用到 unit 对象，供攻击/受击时使用
      unit.heroImage = heroImage
    }

    // 如果没有侠客图片，显示角色首字
    if (!heroImage) {
      const portraitFallback = this.add.graphics()
      portraitFallback.fillStyle(0x162032, 1)
      portraitFallback.fillRoundedRect(cardX + 4, cardY + 4, this.unitCardWidth - 8, this.unitPortraitHeight, cardRadius - 5)
      portraitFallback.lineStyle(1, qualityColor, 0.35)
      portraitFallback.strokeRoundedRect(cardX + 4, cardY + 4, this.unitCardWidth - 8, this.unitPortraitHeight, cardRadius - 5)
      container.add(portraitFallback)

      const nameChar = unit.name.charAt(0)
      const charText = this.add.text(0, cardY + this.unitPortraitHeight / 2, nameChar, {
        fontSize: this.unitCharFontSize,
        color: qualityCss,
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0.5)
      container.add(charText)
    }

    const portraitShade = this.add.graphics()
    portraitShade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0)
    portraitShade.fillStyle(0x04070d, 0.34)
    portraitShade.fillRoundedRect(cardX + 4, cardY + this.unitPortraitHeight - 24, this.unitCardWidth - 8, 28, 0)
    container.add(portraitShade)

    const namePlate = this.add.graphics()
    namePlate.fillStyle(0x0b111e, 0.96)
    namePlate.fillRoundedRect(cardX + 4, cardY + this.unitCardHeight - 36, this.unitCardWidth - 8, 30, 10)
    namePlate.lineStyle(1, qualityColor, 0.42)
    namePlate.strokeRoundedRect(cardX + 4, cardY + this.unitCardHeight - 36, this.unitCardWidth - 8, 30, 10)
    container.add(namePlate)

    unit.nameText = this.add.text(0, cardY + this.unitCardHeight - 21, unit.name, {
      fontSize: this.unitNameFontSize,
      color: '#ffffff',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      wordWrap: { width: this.unitCardWidth - 18 },
      align: 'center',
    }).setOrigin(0.5)
    container.add(unit.nameText)

    // 血条背景
    const hpBg = this.add.graphics()
    hpBg.fillStyle(0x333333, 0.8)
    hpBg.fillRoundedRect(this.unitHpBarX, this.unitHpBarY, this.unitHpBarWidth, this.unitHpBarHeight, 3)
    container.add(hpBg)

    unit.hpTrailBar = this.add.graphics()
    container.add(unit.hpTrailBar)

    // 血条
    unit.hpBar = this.add.graphics()
    container.add(unit.hpBar)
    this.updateHpBar(unit, true)

    const hpGlow = this.add.graphics()
    hpGlow.fillStyle(qualityColor, 0.1)
    hpGlow.fillRoundedRect(this.unitHpBarX - 4, this.unitHpBarY - 4, this.unitHpBarWidth + 8, this.unitHpBarHeight + 8, 8)
    container.add(hpGlow)

    unit.hpText = this.add.text(0, this.unitHpTextOffsetY, `${unit.hp}/${unit.maxHp}`, {
      fontSize: this.unitHpFontSize,
      color: '#ffffff',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
    }).setOrigin(0.5)
    container.add(unit.hpText)

    unit.statusBadgeLayer = this.add.container(this.unitStatusOffsetX, this.unitStatusOffsetY)
    container.add(unit.statusBadgeLayer)
    this.refreshStatusBadges(unit)

    unit.sprite = container
    this.updateUnitVisualState(unit)

    // 可点击（选择目标）
    frame.setInteractive(
      new Phaser.Geom.Rectangle(cardX, cardY, this.unitCardWidth, this.unitCardHeight),
      Phaser.Geom.Rectangle.Contains,
    )
    frame.on('pointerdown', () => {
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
    frame.on('pointerover', () => {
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
    frame.on('pointerout', () => {
      this.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: 100,
      })
    })
  }

  private getFloatingSafeTop() {
    return Phaser.Math.Clamp(this.scale.height * 0.26, 188, 236)
  }

  private refreshTargetHighlights() {
    const hasActiveSelection = this.isPlayerTurn && !this.battleEnded && this.selectedCardIndex >= 0
    const highlightSide = this.selectedTargetSide

    ;[...this.playerUnits, ...this.enemyUnits].forEach((unit) => {
      const hint = unit.sprite?.getData('targetHint') as Phaser.GameObjects.Graphics | undefined
      if (!hint) return

      this.tweens.killTweensOf(hint)
      hint.clear()
      hint.setAlpha(0)

      if (!hasActiveSelection || unit.hp <= 0) return

      const isSelectable =
        (highlightSide === 'enemy' && !unit.isPlayer) ||
        (highlightSide === 'ally' && unit.isPlayer)
      if (!isSelectable) return

      const qualityColor = QUALITY_COLORS[unit.quality] || QUALITY_COLORS.common
      const cardX = -this.unitCardWidth / 2
      const cardY = -this.unitCardHeight / 2
      const isSelectedTarget =
        this.selectedTargetIndex >= 0 &&
        this.selectedTargetSide === highlightSide &&
        ((highlightSide === 'enemy' ? this.enemyUnits[this.selectedTargetIndex] : this.playerUnits[this.selectedTargetIndex]) === unit)

      hint.fillStyle(qualityColor, isSelectedTarget ? 0.14 : 0.08)
      hint.fillRoundedRect(cardX - 5, cardY - 5, this.unitCardWidth + 10, this.unitCardHeight + 10, 18)
      hint.lineStyle(isSelectedTarget ? 3 : 2, isSelectedTarget ? 0xf6e3b7 : qualityColor, isSelectedTarget ? 0.95 : 0.58)
      hint.strokeRoundedRect(cardX - 5, cardY - 5, this.unitCardWidth + 10, this.unitCardHeight + 10, 18)
      hint.setAlpha(isSelectedTarget ? 1 : 0.78)

      if (!isSelectedTarget) {
        this.tweens.add({
          targets: hint,
          alpha: 0.32,
          duration: 480,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        })
      }
    })
  }

  private resolveCardOwnerUnit(card: HandCard) {
    const ownerKey = String(card.ownerHeroId || '').trim()
    if (ownerKey) {
      const exactInstance = this.playerUnits.find((unit) => String(unit.instanceId || '').trim() === ownerKey)
      if (exactInstance) return exactInstance

      const exactId = this.playerUnits.find((unit) => String(unit.id) === ownerKey)
      if (exactId) return exactId

      const exactConfig = this.playerUnits.find((unit) => String(unit.configId || '').trim() === ownerKey)
      if (exactConfig) return exactConfig

      const fuzzyMatch = this.findUnitByBattleId(ownerKey)
      if (fuzzyMatch?.isPlayer) return fuzzyMatch
    }

    return this.playerUnits.find(unit => unit.hp > 0) || this.playerUnits[0]
  }

  private playCastMarker(unit: BattleUnit, color: number) {
    const marker = unit.sprite?.getData('castHint') as Phaser.GameObjects.Graphics | undefined
    if (!marker) return

    const cardX = -this.unitCardWidth / 2
    const cardY = -this.unitCardHeight / 2
    this.tweens.killTweensOf(marker)
    marker.clear()
    marker.lineStyle(2, 0xf6e3b7, 0.9)
    marker.strokeRoundedRect(cardX - 3, cardY - 3, this.unitCardWidth + 6, this.unitCardHeight + 6, 16)
    marker.fillStyle(color, 0.16)
    marker.fillEllipse(0, cardY + this.unitCardHeight - 6, this.unitCardWidth * 0.96, 20)
    marker.fillStyle(0xf6e3b7, 0.2)
    marker.fillRoundedRect(cardX + 10, cardY + 8, this.unitCardWidth - 20, 12, 8)
    marker.setAlpha(0)

    this.tweens.add({
      targets: marker,
      alpha: 1,
      duration: 90,
      yoyo: true,
      hold: 120,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        marker.clear()
        marker.setAlpha(0)
      },
    })
  }

  private playLockMarker(unit: BattleUnit, color: number) {
    const marker = unit.sprite?.getData('lockHint') as Phaser.GameObjects.Graphics | undefined
    if (!marker) return

    const cardX = -this.unitCardWidth / 2
    const cardY = -this.unitCardHeight / 2
    const corner = 14
    this.tweens.killTweensOf(marker)
    marker.clear()
    marker.lineStyle(2.5, color, 0.95)

    marker.beginPath()
    marker.moveTo(cardX - 4, cardY + 14)
    marker.lineTo(cardX - 4, cardY - 4)
    marker.lineTo(cardX + 14, cardY - 4)
    marker.moveTo(cardX + this.unitCardWidth - 14, cardY - 4)
    marker.lineTo(cardX + this.unitCardWidth + 4, cardY - 4)
    marker.lineTo(cardX + this.unitCardWidth + 4, cardY + 14)
    marker.moveTo(cardX - 4, cardY + this.unitCardHeight - 14)
    marker.lineTo(cardX - 4, cardY + this.unitCardHeight + 4)
    marker.lineTo(cardX + 14, cardY + this.unitCardHeight + 4)
    marker.moveTo(cardX + this.unitCardWidth - 14, cardY + this.unitCardHeight + 4)
    marker.lineTo(cardX + this.unitCardWidth + 4, cardY + this.unitCardHeight + 4)
    marker.lineTo(cardX + this.unitCardWidth + 4, cardY + this.unitCardHeight - 14)
    marker.strokePath()

    marker.lineStyle(1.5, 0xf6e3b7, 0.72)
    marker.strokeCircle(0, 0, Math.min(this.unitCardWidth, this.unitCardHeight) * 0.18)
    marker.setAlpha(0)

    this.tweens.add({
      targets: marker,
      alpha: 1,
      scaleX: 1.05,
      scaleY: 1.05,
      duration: 110,
      yoyo: true,
      hold: 140,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        marker.clear()
        marker.setAlpha(0)
        marker.setScale(1, 1)
      },
    })
  }

  private resetUnitPosition(unit: BattleUnit) {
    if (!unit.sprite) return

    this.tweens.killTweensOf(unit.sprite)
    unit.sprite.setPosition(unit.originX ?? unit.sprite.x, unit.originY ?? unit.sprite.y)
    unit.sprite.setScale(1, 1)
    unit.sprite.setAngle(0)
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
    neiliState?: {
      playerCurrentNeili?: number
      playerMaxNeili?: number
      enemyCurrentNeili?: number
      enemyMaxNeili?: number
    },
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

    if (neiliState) {
      this.syncNeiliState(neiliState)
    }
  }

  public syncNeiliState(neiliState: {
    playerCurrentNeili?: number
    playerMaxNeili?: number
    enemyCurrentNeili?: number
    enemyMaxNeili?: number
  }) {
    this.playerCurrentNeili = Number(neiliState.playerCurrentNeili ?? this.playerCurrentNeili)
    this.playerMaxNeili = Number(neiliState.playerMaxNeili ?? this.playerMaxNeili)
    this.enemyCurrentNeili = Number(neiliState.enemyCurrentNeili ?? this.enemyCurrentNeili)
    this.enemyMaxNeili = Number(neiliState.enemyMaxNeili ?? this.enemyMaxNeili)
    this.updateNeiliText()
    this.updateHandCardStates()
  }

  public waitForServerTurnResolution(message: string = WUXIA_UI_TEXT.battle.status.resolving) {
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

    const barWidth = this.unitHpBarWidth * ratio
    const barColor = ratio > 0.5 ? 0x4CAF50 : ratio > 0.25 ? 0xFFA000 : 0xF44336

    graphics.fillStyle(barColor, 1)
    graphics.fillRoundedRect(this.unitHpBarX, this.unitHpBarY, barWidth, this.unitHpBarHeight, 3)
  }

  private drawHpTrailBar(unit: BattleUnit, ratio: number) {
    if (!unit.hpTrailBar) return

    const targetWidth = this.unitHpBarWidth * ratio
    const currentWidth = unit.hpTrailBar.getData('width') ?? targetWidth

    this.tweens.killTweensOf(unit.hpTrailBar)
    unit.hpTrailBar.clear()
    unit.hpTrailBar.fillStyle(0xC94A3B, 0.72)
    unit.hpTrailBar.fillRoundedRect(this.unitHpBarX, this.unitHpBarY, currentWidth, this.unitHpBarHeight, 3)
    unit.hpTrailBar.setData('width', currentWidth)

    if (Math.abs(currentWidth - targetWidth) < 0.5) {
      unit.hpTrailBar.clear()
      unit.hpTrailBar.fillStyle(0xC94A3B, 0.72)
      unit.hpTrailBar.fillRoundedRect(this.unitHpBarX, this.unitHpBarY, targetWidth, this.unitHpBarHeight, 3)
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
        unit.hpTrailBar?.fillRoundedRect(this.unitHpBarX, this.unitHpBarY, value, this.unitHpBarHeight, 3)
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
    this.refreshTargetHighlights()
  }

  private isCardDisabled(card: HandCard): boolean {
    if (!card.ownerHeroId) return false

    const owner = this.findUnitByBattleId(card.ownerHeroId)
    if (owner && owner.hp <= 0) {
      return true
    }

    return card.cost > this.playerCurrentNeili
  }

  private updateHandCardStates() {
    this.handCards.forEach((card, index) => {
      const cardContainer = this.cardContainers[index]
      if (!cardContainer) return

      const disabled = this.isCardDisabled(card)
      const selectionGlow = cardContainer.getData('selectionGlow') as Phaser.GameObjects.Graphics | undefined
      const selectionSpark = cardContainer.getData('selectionSpark') as Phaser.GameObjects.Graphics | undefined
      cardContainer.setAlpha(disabled ? 0.35 : 1)
      if (disabled) {
        selectionGlow?.setAlpha(0)
        selectionSpark?.setAlpha(0)
      }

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
    const handY = this.handLayoutY
    const cardWidth = this.handCardWidth
    const cardHeight = this.handCardHeight
    const cardGap = this.handCardGap
    const totalWidth = this.handCards.length * (cardWidth + cardGap) - cardGap
    const startX = (width - totalWidth) / 2 + cardWidth / 2

    this.handContainer = this.add.container(width / 2, handY).setDepth(BATTLE_LAYER_HAND)

    const trayWidth = Math.min(width - 24, Math.max(totalWidth + 44, width * 0.8))
    const trayHeight = cardHeight + Phaser.Math.Clamp(height * 0.06, 42, 54)
    const trayBg = this.add.graphics()
    trayBg.fillStyle(0x0a0d20, 0.9)
    trayBg.fillRoundedRect(-trayWidth / 2, -trayHeight / 2, trayWidth, trayHeight, 24)
    trayBg.lineStyle(1.5, 0xD4A843, 0.24)
    trayBg.strokeRoundedRect(-trayWidth / 2, -trayHeight / 2, trayWidth, trayHeight, 24)
    trayBg.fillStyle(0xD4A843, 0.08)
    trayBg.fillRoundedRect(-trayWidth / 2 + 1, -trayHeight / 2 + 1, trayWidth - 2, 28, 24)
    this.handContainer.add(trayBg)

    this.handContainer.add(
      this.add.text(-trayWidth / 2 + 18, -trayHeight / 2 + 14, WUXIA_UI_TEXT.battle.labels.hand, {
        fontSize: `${Phaser.Math.Clamp(cardWidth * 0.16, 11, 13)}px`,
        color: '#D4A843',
        fontStyle: 'bold',
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      }).setOrigin(0, 0.5)
    )

    // 添加拖拽功能（当手牌超出屏幕时）
    if (totalWidth > width - 40) {
      // 仅让托盘背景承接拖拽，避免整层透明命中区吞掉卡牌点击。
      trayBg.setInteractive(
        new Phaser.Geom.Rectangle(-trayWidth / 2, -trayHeight / 2, trayWidth, trayHeight),
        Phaser.Geom.Rectangle.Contains
      )
      this.input.setDraggable(trayBg)

      trayBg.on('drag', (_pointer: any, dragX: number) => {
        // 只允许水平拖拽，并保持托盘始终覆盖住可见手牌区域。
        const minX = width / 2 - totalWidth + trayWidth / 2 - 22
        const maxX = width / 2 + totalWidth - trayWidth / 2 + 22
        const newX = Phaser.Math.Clamp(dragX, minX, maxX)
        this.handContainer.setX(newX)
      })
    }

    this.handCards.forEach((card, i) => {
      const cardContainer = this.add.container(startX - width / 2 + i * (cardWidth + cardGap), 0)
      const qualityColor = QUALITY_COLORS[card.quality] || QUALITY_COLORS.common
      const qualityCss = QUALITY_CSS[card.quality] || QUALITY_CSS.common
      const ownerHero = card.ownerHeroId ? this.findUnitByBattleId(card.ownerHeroId) : undefined
      const ownerName = ownerHero?.name || '江湖客'
      const footerY = cardHeight / 2 - 18
      const accentText = this.getMartialAccentText(card)

      const cardGlow = this.add.graphics()
      cardGlow.fillStyle(qualityColor, 0.14)
      cardGlow.fillRoundedRect(-cardWidth / 2 - 4, -cardHeight / 2 - 4, cardWidth + 8, cardHeight + 8, 18)
      cardContainer.add(cardGlow)

      const selectionGlow = this.add.graphics()
      selectionGlow.fillStyle(qualityColor, 0.18)
      selectionGlow.fillRoundedRect(-cardWidth / 2 - 8, -cardHeight / 2 - 8, cardWidth + 16, cardHeight + 16, 20)
      selectionGlow.lineStyle(2, 0xf6e3b7, 0.82)
      selectionGlow.strokeRoundedRect(-cardWidth / 2 - 6, -cardHeight / 2 - 6, cardWidth + 12, cardHeight + 12, 18)
      selectionGlow.setAlpha(0)
      cardContainer.add(selectionGlow)
      cardContainer.setData('selectionGlow', selectionGlow)

      const selectionSpark = this.add.graphics()
      selectionSpark.fillStyle(0xf8e6b2, 0.12)
      selectionSpark.fillRoundedRect(-cardWidth / 2 + 4, -cardHeight / 2 + 4, cardWidth - 8, 18, 12)
      selectionSpark.setAlpha(0)
      cardContainer.add(selectionSpark)
      cardContainer.setData('selectionSpark', selectionSpark)

      // 卡牌背景
      const cardBg = this.add.graphics()
      cardBg.fillStyle(0x11162d, 0.97)
      cardBg.fillRoundedRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, 14)
      cardBg.fillStyle(qualityColor, 0.16)
      cardBg.fillRoundedRect(-cardWidth / 2 + 2, -cardHeight / 2 + 2, cardWidth - 4, Math.round(cardHeight * 0.22), 12)
      cardBg.lineStyle(2, qualityColor, 0.8)
      cardBg.strokeRoundedRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, 14)
      cardContainer.add(cardBg)

      const sideStripe = this.add.graphics()
      sideStripe.fillStyle(qualityColor, 0.28)
      sideStripe.fillRoundedRect(-cardWidth / 2 + 4, -cardHeight / 2 + 26, 5, cardHeight - 56, 4)
      cardContainer.add(sideStripe)

      this.drawMartialCardArt(cardContainer, card, qualityColor, qualityCss, cardWidth, cardHeight)

      // 费用
      const costBg = this.add.graphics()
      costBg.fillStyle(0x1f75d8, 1)
      costBg.fillCircle(-cardWidth / 2 + 15, -cardHeight / 2 + 15, 10)
      costBg.lineStyle(2, 0xe5f2ff, 0.75)
      costBg.strokeCircle(-cardWidth / 2 + 15, -cardHeight / 2 + 15, 10)
      cardContainer.add(costBg)

      cardContainer.add(
        this.add.text(-cardWidth / 2 + 15, -cardHeight / 2 + 15, String(card.cost), {
          fontSize: `${Phaser.Math.Clamp(cardWidth * 0.17, 11, 13)}px`,
          color: '#ffffff',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        }).setOrigin(0.5)
      )

      // 卡名
      cardContainer.add(
        this.add.text(0, -cardHeight / 2 + 14, card.name, {
          fontSize: `${Phaser.Math.Clamp(cardWidth * 0.15, 10, 12)}px`,
          color: qualityCss,
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
          wordWrap: { width: cardWidth - 16 },
          align: 'center',
        }).setOrigin(0.5)
      )

      const accentPlate = this.add.graphics()
      accentPlate.fillStyle(0x0b111d, 0.9)
      accentPlate.fillRoundedRect(-cardWidth / 2 + 10, footerY - 42, cardWidth - 20, 18, 8)
      accentPlate.lineStyle(1, qualityColor, 0.22)
      accentPlate.strokeRoundedRect(-cardWidth / 2 + 10, footerY - 42, cardWidth - 20, 18, 8)
      cardContainer.add(accentPlate)

      cardContainer.add(
        this.add.text(0, footerY - 33, accentText, {
          fontSize: `${Phaser.Math.Clamp(cardWidth * 0.1, 8, 9)}px`,
          color: '#f0ddb1',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        }).setOrigin(0.5)
      )

      const footerBg = this.add.graphics()
      footerBg.fillStyle(0x090d17, 0.96)
      footerBg.fillRoundedRect(-cardWidth / 2 + 6, footerY - 12, cardWidth - 12, 24, 10)
      footerBg.lineStyle(1, qualityColor, 0.3)
      footerBg.strokeRoundedRect(-cardWidth / 2 + 6, footerY - 12, cardWidth - 12, 24, 10)
      cardContainer.add(footerBg)

      cardContainer.add(
        this.add.text(0, footerY, ownerName, {
          fontSize: `${Phaser.Math.Clamp(cardWidth * 0.12, 8, 10)}px`,
          color: '#f0ddb1',
          fontStyle: 'bold',
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        }).setOrigin(0.5)
      )

      // 交互
      cardBg.setInteractive(
        new Phaser.Geom.Rectangle(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight),
        Phaser.Geom.Rectangle.Contains
      )

      cardBg.on('pointerdown', () => {
        if (this.isCardDisabled(card)) {
          this.showMessage(card.cost > this.playerCurrentNeili ? '内力不足，无法施展此式' : WUXIA_UI_TEXT.battle.status.disabledCard)
          return
        }
        this.onSelectCard(i)
      })

      cardBg.on('pointerover', () => {
        if (this.isCardDisabled(card)) return
        selectionGlow.setAlpha(0.7)
        selectionSpark.setAlpha(0.82)
        this.tweens.add({
          targets: cardContainer,
          y: -this.handCardHoverLift,
          scaleX: 1.035,
          scaleY: 1.035,
          duration: 100,
        })
      })

      cardBg.on('pointerout', () => {
        if (this.isCardDisabled(card)) return
        if (this.selectedCardIndex !== i) {
          selectionGlow.setAlpha(0)
          selectionSpark.setAlpha(0)
          this.tweens.add({
            targets: cardContainer,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 100,
          })
        }
      })

      // 存储卡牌容器到数组
      this.cardContainers.push(cardContainer)
      this.handContainer.add(cardContainer)
    })

    this.updateHandCardStates()
    this.refreshTargetHighlights()
  }

  /** 绘制操作按钮 */
  private drawActionButtons(width: number, height: number) {
    const btnY = this.actionDockY
    const btnWidth = this.actionButtonWidth
    const btnHeight = this.actionButtonHeight
    const buttons = [
      { label: WUXIA_UI_TEXT.battle.labels.confirm, color: 0xD4A843, action: () => this.onConfirmTurn() },
      { label: this.battleType === 'pvp' ? WUXIA_UI_TEXT.battle.labels.pvpAuto : WUXIA_UI_TEXT.battle.labels.autoBattle, color: 0x4169E1, action: () => this.onAutoBattle() },
      { label: WUXIA_UI_TEXT.battle.labels.skip, color: 0x586174, action: () => this.onSkipTurn() },
    ]

    const totalBtnWidth = buttons.length * (btnWidth + this.actionButtonGap) - this.actionButtonGap
    const startX = (width - totalBtnWidth) / 2
    const dock = this.add.graphics()
    const dockHeight = btnHeight + 24
    dock.fillStyle(0x090c1d, 0.92)
    dock.fillRoundedRect(startX - 14, btnY - dockHeight / 2, totalBtnWidth + 28, dockHeight, 22)
    dock.lineStyle(1.5, 0xD4A843, 0.14)
    dock.strokeRoundedRect(startX - 14, btnY - dockHeight / 2, totalBtnWidth + 28, dockHeight, 22)
    dock.setDepth(BATTLE_LAYER_ACTION)

    buttons.forEach((btn, i) => {
      const btnContainer = this.add.container(startX + i * (btnWidth + this.actionButtonGap) + btnWidth / 2, btnY)
      btnContainer.setDepth(BATTLE_LAYER_ACTION + 1)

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
          fontSize: `${Phaser.Math.Clamp(btnWidth * 0.14, 11, 13)}px`,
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
      this.showMessage(card?.cost > this.playerCurrentNeili ? '内力不足，无法施展此式' : WUXIA_UI_TEXT.battle.status.disabledCard)
      return
    }

    // 清除之前选中的卡牌视觉效果
    if (this.selectedCardIndex >= 0 && this.selectedCardIndex < this.cardContainers.length) {
      const prevCard = this.cardContainers[this.selectedCardIndex]
      const prevGlow = prevCard.getData('selectionGlow') as Phaser.GameObjects.Graphics | undefined
      const prevSpark = prevCard.getData('selectionSpark') as Phaser.GameObjects.Graphics | undefined
      prevGlow?.setAlpha(0)
      prevSpark?.setAlpha(0)
      this.tweens.add({
        targets: prevCard,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        duration: 100,
      })
    }

    // 设置新选中的卡牌
    this.selectedCardIndex = index
    this.selectedTargetIndex = -1
    this.selectedTargetSide = this.handCards[index]?.targetSide || 'enemy'

    // 将新选中的卡牌上移
    const newCard = this.cardContainers[index]
    const nextGlow = newCard.getData('selectionGlow') as Phaser.GameObjects.Graphics | undefined
    const nextSpark = newCard.getData('selectionSpark') as Phaser.GameObjects.Graphics | undefined
    nextGlow?.setAlpha(1)
    nextSpark?.setAlpha(1)
    this.tweens.add({
      targets: newCard,
      y: -this.handCardHoverLift,
      scaleX: 1.04,
      scaleY: 1.04,
      duration: 100,
    })

    this.updateNeiliText()
    this.refreshTargetHighlights()

    // 提示选择目标
    this.showMessage(this.selectedTargetSide === 'ally' ? WUXIA_UI_TEXT.battle.status.allyTarget : WUXIA_UI_TEXT.battle.status.enemyTarget)
  }

  /** 选择目标 */
  private onSelectTarget(_unit: BattleUnit, index: number, targetSide: 'ally' | 'enemy') {
    if (!this.isPlayerTurn || this.battleEnded || this.selectedCardIndex < 0) return

    const targetUnits = targetSide === 'ally' ? this.playerUnits : this.enemyUnits

    // 检查目标是否已死亡
    if (index >= 0 && index < targetUnits.length) {
      const target = targetUnits[index]
      if (target.hp <= 0) {
        this.showMessage(WUXIA_UI_TEXT.battle.status.invalidTarget)
        return
      }
    }

    this.selectedTargetIndex = index
    this.selectedTargetSide = targetSide
    this.refreshTargetHighlights()

    // 权威战斗模式下等待服务端回包后再播放正式演出，避免本地预播和正式结算重复。
    if (!this.onTurnSubmit) {
      this.playAttackAnimation(this.selectedCardIndex, index, targetSide)
    }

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
    const attacker = this.resolveCardOwnerUnit(card)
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
    const centerX = attacker.sprite?.x ?? target.sprite?.x ?? this.scale.width / 2
    const centerY = (attacker.sprite?.y ?? target.sprite?.y ?? this.scale.height / 2) - 24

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
          graphics.setDepth(BATTLE_LAYER_EFFECT + 5)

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
        // 金色龙形气劲，用折线模拟龙躯，避免 Graphics 路径 API 兼容问题
        const dragon = this.add.graphics()
        dragon.lineStyle(4, 0xFFD700, 0.92)
        dragon.beginPath()
        dragon.moveTo(centerX - 90, centerY - 68)
        dragon.lineTo(centerX - 48, centerY - 104)
        dragon.lineTo(centerX - 8, centerY - 86)
        dragon.lineTo(centerX + 26, centerY - 48)
        dragon.lineTo(centerX + 72, centerY - 78)
        dragon.strokePath()
        dragon.setDepth(BATTLE_LAYER_EFFECT + 5)

        const dragonGlow = this.add.graphics()
        dragonGlow.fillStyle(0xFFD25E, 0.16)
        dragonGlow.fillEllipse(centerX, centerY - 72, 164, 58)
        dragonGlow.setDepth(BATTLE_LAYER_EFFECT + 4)

        this.tweens.add({
          targets: [dragon, dragonGlow],
          scaleX: 1.28,
          scaleY: 1.28,
          alpha: 0,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => {
            dragon.destroy()
            dragonGlow.destroy()
          },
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
          graphics.setDepth(BATTLE_LAYER_EFFECT + 5)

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
        ring.setDepth(BATTLE_LAYER_EFFECT + 5)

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

  private playMartialCastEffect(
    style: AttackVisualStyle,
    attacker: BattleUnit,
    color: number,
    isHeavyHit: boolean,
  ) {
    if (!attacker.sprite) return

    const x = attacker.sprite.x
    const y = attacker.sprite.y - 10

    switch (style) {
      case 'sword': {
        for (let i = 0; i < 3; i++) {
          const slash = this.add.graphics()
          slash.lineStyle(isHeavyHit ? 3 : 2, 0xFFF0CC, 0.82)
          slash.beginPath()
          slash.moveTo(x - 20 + i * 8, y + 18 - i * 5)
          slash.lineTo(x + 20 + i * 8, y - 18 - i * 5)
          slash.strokePath()
          slash.setDepth(BATTLE_LAYER_EFFECT + 3)

          this.tweens.add({
            targets: slash,
            x: slash.x + 12,
            alpha: 0,
            duration: 160 + i * 20,
            ease: 'Quad.easeOut',
            onComplete: () => slash.destroy(),
          })
        }
        break
      }
      case 'palm': {
        const wave = this.add.graphics()
        wave.lineStyle(4, color, 0.78)
        wave.strokeCircle(x, y, 18)
        wave.setDepth(BATTLE_LAYER_EFFECT + 3)

        const burst = this.add.graphics()
        burst.fillStyle(color, 0.18)
        burst.fillCircle(x, y, 14)
        burst.setDepth(BATTLE_LAYER_EFFECT + 2)

        this.tweens.add({
          targets: wave,
          scaleX: isHeavyHit ? 2.3 : 1.9,
          scaleY: isHeavyHit ? 2.3 : 1.9,
          alpha: 0,
          duration: 220,
          ease: 'Quad.easeOut',
          onComplete: () => wave.destroy(),
        })
        this.tweens.add({
          targets: burst,
          scaleX: isHeavyHit ? 1.9 : 1.5,
          scaleY: isHeavyHit ? 1.9 : 1.5,
          alpha: 0,
          duration: 180,
          ease: 'Quad.easeOut',
          onComplete: () => burst.destroy(),
        })
        break
      }
      case 'finger': {
        const glint = this.add.graphics()
        glint.lineStyle(isHeavyHit ? 4 : 3, 0xD7F2FF, 0.92)
        glint.beginPath()
        glint.moveTo(x - 8, y + 10)
        glint.lineTo(x + 18, y - 16)
        glint.strokePath()
        glint.setDepth(BATTLE_LAYER_EFFECT + 3)

        this.tweens.add({
          targets: glint,
          alpha: 0,
          scaleX: 1.25,
          scaleY: 1.25,
          duration: 140,
          ease: 'Power2',
          onComplete: () => glint.destroy(),
        })
        break
      }
      case 'poison': {
        for (let i = 0; i < 4; i++) {
          const smoke = this.add.graphics()
          smoke.fillStyle(0x8AE66C, 0.24)
          smoke.fillCircle(x + Phaser.Math.Between(-10, 10), y + Phaser.Math.Between(-6, 10), 8)
          smoke.setDepth(BATTLE_LAYER_EFFECT + 2)

          this.tweens.add({
            targets: smoke,
            y: smoke.y - Phaser.Math.Between(10, 20),
            x: smoke.x + Phaser.Math.Between(-8, 8),
            scaleX: 1.4,
            scaleY: 1.4,
            alpha: 0,
            duration: 220 + i * 30,
            ease: 'Quad.easeOut',
            onComplete: () => smoke.destroy(),
          })
        }
        break
      }
      default: {
        const flare = this.add.graphics()
        flare.fillStyle(color, 0.18)
        flare.fillCircle(x, y, 12)
        flare.setDepth(BATTLE_LAYER_EFFECT + 2)

        this.tweens.add({
          targets: flare,
          scaleX: 1.6,
          scaleY: 1.6,
          alpha: 0,
          duration: 170,
          ease: 'Quad.easeOut',
          onComplete: () => flare.destroy(),
        })
      }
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
    this.playCastMarker(attacker, qualityColor)
    this.playLockMarker(target, qualityColor)

    // ===== 攻击前摇：角色立绘蓄力动画 =====
    if (attacker.heroImage) {
      const direction = target.sprite && attacker.sprite && target.sprite.x >= attacker.sprite.x ? 1 : -1
      // 获取当前缩放值，基于当前值进行相对缩放
      const currentScaleX = attacker.heroImage.scaleX
      const currentScaleY = attacker.heroImage.scaleY
      this.tweens.add({
        targets: attacker.heroImage,
        scaleX: currentScaleX * 1.08,  // 在当前缩放基础上增加 8%
        scaleY: currentScaleY * 1.08,
        angle: -5 * direction,  // 向后倾斜
        duration: 100,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!attacker.heroImage) return
          // 蓄力后快速前冲
          this.tweens.add({
            targets: attacker.heroImage,
            scaleX: currentScaleX,  // 恢复原始缩放值
            scaleY: currentScaleY,
            angle: 0,
            duration: 80,
            ease: 'Power2',
          })
        }
      })
    }

    // 攻击者动画：沿目标方向短促前压，和受击后仰区分开
    if (attacker.sprite) {
      const originalX = attacker.originX ?? attacker.sprite.x
      const originalY = attacker.originY ?? attacker.sprite.y
      const direction = target.sprite && target.sprite.x >= originalX ? 1 : -1
      const lungeX = originalX + (isHeavyHit ? 16 : 10) * direction
      const lungeY = originalY - (isHeavyHit ? 14 : 10)
      const lungeAngle = (isHeavyHit ? 5 : 3) * direction
      this.resetUnitPosition(attacker)
      this.tweens.add({
        targets: attacker.sprite,
        x: lungeX,
        y: lungeY,
        angle: lungeAngle,
        scaleX: isHeavyHit ? 1.06 : 1.04,
        scaleY: isHeavyHit ? 1.06 : 1.04,
        duration: 120,
        ease: 'Power2',
        onComplete: () => {
          if (!attacker.sprite) return
          this.tweens.add({
            targets: attacker.sprite,
            x: originalX,
            y: originalY,
            angle: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 140,
            ease: 'Power2',
            onComplete: () => {
              attacker.sprite?.setPosition(originalX, originalY)
              attacker.sprite?.setAngle(0)
            }
          })
        }
      })
    }

    if (martialName) {
      this.playNamedEffect(martialName, attacker, target)
    }

    this.playMartialCastEffect(style, attacker, qualityColor, isHeavyHit)
    this.playAttackTrail(attacker, target, qualityColor, isHeavyHit, style)

    this.playHitStop(isHeavyHit ? HEAVY_HIT_STOP_MS : HIT_STOP_MS)
    this.playCameraShake(isHeavyHit ? 'heavy' : 'light')
    this.playHitReaction(target, attacker, isHeavyHit ? 'heavy' : 'normal')

    if (target.sprite) {
      this.playAttackImpactVisual(style, attacker, target, qualityColor, isHeavyHit)
    }
  }

  private playAttackTrail(
    attacker: BattleUnit,
    target: BattleUnit,
    color: number,
    isHeavyHit: boolean,
    style: AttackVisualStyle,
  ) {
    if (!attacker.sprite || !target.sprite) return

    const fromX = attacker.sprite.x
    const fromY = attacker.sprite.y - 10
    const toX = target.sprite.x
    const toY = target.sprite.y - 4

    const trail = this.add.graphics()
    trail.lineStyle(isHeavyHit ? 5 : 3, color, 0.5)
    trail.beginPath()
    trail.moveTo(fromX, fromY)
    trail.lineTo(toX, toY)
    trail.strokePath()
    trail.setDepth(BATTLE_LAYER_EFFECT)

    const core = this.add.graphics()
    core.lineStyle(isHeavyHit ? 3 : 2, style === 'sword' ? 0xFFF3D4 : 0xFFFFFF, 0.78)
    core.beginPath()
    core.moveTo(fromX, fromY)
    core.lineTo(toX, toY)
    core.strokePath()
    core.setDepth(BATTLE_LAYER_EFFECT + 1)

    this.tweens.add({
      targets: [trail, core],
      alpha: 0,
      duration: isHeavyHit ? 180 : 130,
      ease: 'Quad.easeOut',
      onComplete: () => {
        trail.destroy()
        core.destroy()
      },
    })
  }

  private playActorFocus(unit: BattleUnit, quality: string) {
    if (!unit.sprite) return

    const qualityColor = QUALITY_COLORS[quality] || 0xD4A843
    const halo = this.add.graphics()
    halo.lineStyle(2, qualityColor, 0.65)
    halo.strokeCircle(unit.sprite.x, unit.sprite.y, 48)
    halo.setDepth(BATTLE_LAYER_EFFECT + 1)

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
      arc.setDepth(BATTLE_LAYER_EFFECT)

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
      mote.setDepth(BATTLE_LAYER_EFFECT)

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
    const ribbonColor = Phaser.Display.Color.HexStringToColor(color).color
    const safeY = Math.max(y, this.getFloatingSafeTop())
    const container = this.add.container(x, safeY).setDepth(BATTLE_LAYER_CALLOUT).setAlpha(0).setScale(0.82)

    const ribbon = this.add.graphics()
    ribbon.fillStyle(0x090d17, 0.86)
    ribbon.fillRoundedRect(-42, -16, 84, 30, 14)
    ribbon.lineStyle(1.5, ribbonColor, 0.4)
    ribbon.strokeRoundedRect(-42, -16, 84, 30, 14)
    ribbon.fillStyle(ribbonColor, 0.18)
    ribbon.fillRoundedRect(-40, -14, 80, 10, 10)
    container.add(ribbon)

    const text = this.add.text(0, -1, label, {
      fontSize: '18px',
      color,
      fontStyle: 'bold',
      fontFamily: 'STKaiti, KaiTi, PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5)
    container.add(text)

    this.tweens.add({
      targets: container,
      alpha: 1,
      scale: 1,
      y: safeY - 4,
      duration: 150,
      ease: 'Back.easeOut',
    })

    this.tweens.add({
      targets: container,
      alpha: 0,
      y: safeY - 10,
      duration: 520,
      delay: 180,
      ease: 'Quad.easeOut',
      onComplete: () => container.destroy(),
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

    const badgeGap = 24

    activeEffects.forEach((effect, index) => {
      const offsetX = (index - (activeEffects.length - 1) / 2) * badgeGap
      const badge = this.add.container(offsetX, 0)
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
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 52, label, color)
  }

  private playComboHitVisual(hit: BattleComboHit) {
    const targetId = hit.targetId || hit.target_id || hit.actorId || hit.actor_id
    if (!targetId) return

    const unit = this.findUnitByBattleId(targetId)
    if (!unit?.sprite) return

    const label = hit.displayText || hit.display_text || hit.chainName || hit.chain_name || '连携'
    const flash = this.add.graphics()
    flash.fillStyle(0xFFD166, 0.18)
    flash.fillEllipse(unit.sprite.x, unit.sprite.y - 104, 126, 42)
    flash.setDepth(BATTLE_LAYER_CALLOUT)
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 1.12,
      scaleY: 1.12,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    })
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 60, label, '#FFD166')
  }

  private playWeaknessHitVisual(hit: BattleWeaknessHit) {
    const targetId = hit.targetId || hit.target_id
    if (!targetId) return

    const unit = this.findUnitByBattleId(targetId)
    if (!unit?.sprite) return

    const label = hit.displayText || hit.display_text || '破绽'
    const flash = this.add.graphics()
    flash.lineStyle(2, 0xBFE8FF, 0.65)
    flash.strokeEllipse(unit.sprite.x, unit.sprite.y - 116, 116, 34)
    flash.setDepth(BATTLE_LAYER_CALLOUT)
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 1.1,
      scaleY: 1.1,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    })
    this.showBattleCallout(unit.sprite.x, unit.sprite.y - 64, label, '#BFE8FF')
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
    slash.setDepth(BATTLE_LAYER_EFFECT + 2)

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
    burst.setDepth(BATTLE_LAYER_EFFECT + 1)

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
    slashA.setDepth(BATTLE_LAYER_EFFECT + 2)

    const slashB = this.add.graphics()
    slashB.lineStyle(3, 0xFFFFFF, 0.72)
    slashB.beginPath()
    slashB.moveTo(target.sprite.x - 16, target.sprite.y + 28)
    slashB.lineTo(target.sprite.x + 18, target.sprite.y - 30)
    slashB.strokePath()
    slashB.setDepth(BATTLE_LAYER_EFFECT + 3)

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
    ring.setDepth(BATTLE_LAYER_EFFECT + 2)

    const wave = this.add.graphics()
    wave.fillStyle(color, 0.2)
    wave.fillCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 18 : 12)
    wave.setDepth(BATTLE_LAYER_EFFECT + 1)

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
    beam.setDepth(BATTLE_LAYER_EFFECT + 2)

    const impact = this.add.graphics()
    impact.fillStyle(0xE3F6FF, 0.72)
    impact.fillCircle(target.sprite.x, target.sprite.y, isHeavyHit ? 14 : 10)
    impact.setDepth(BATTLE_LAYER_EFFECT + 3)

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
      smoke.setDepth(BATTLE_LAYER_EFFECT + 1)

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
    mark.setDepth(BATTLE_LAYER_EFFECT + 2)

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
    }).setOrigin(0.5).setDepth(BATTLE_LAYER_EFFECT + 6).setAlpha(0).setScale(0.92)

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
      .setDepth(BATTLE_LAYER_EFFECT + 4)
      .setAlpha(0)

    const label = this.add.text(centerX, centerY - 126, martialName, {
      fontSize: '28px',
      color: '#FFD700',
      fontStyle: 'bold',
      fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(BATTLE_LAYER_EFFECT + 6).setAlpha(0).setScale(0.85)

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
    ring.setDepth(BATTLE_LAYER_EFFECT + 4)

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
      particle.setDepth(BATTLE_LAYER_EFFECT + 4)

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
    shield.setDepth(BATTLE_LAYER_EFFECT + 4)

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
    }).setOrigin(0.5).setDepth(BATTLE_LAYER_CALLOUT + 2)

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
    glow.setDepth(BATTLE_LAYER_EFFECT + 4)

    this.tweens.add({
      targets: glow,
      scaleX: 3,
      scaleY: 3,
      alpha: 0,
      duration: 560,
      onComplete: () => glow.destroy(),
    })

    this.playStatusAccent(target, 'buff', 0xFFD700)

    const sigil = this.add.graphics()
    sigil.lineStyle(2.5, 0xF7E7A1, 0.82)
    sigil.strokeCircle(x, y - 6, 18)
    sigil.beginPath()
    sigil.moveTo(x - 10, y - 6)
    sigil.lineTo(x, y - 18)
    sigil.lineTo(x + 10, y - 6)
    sigil.lineTo(x, y + 6)
    sigil.closePath()
    sigil.strokePath()
    sigil.setDepth(BATTLE_LAYER_EFFECT + 4)

    this.tweens.add({
      targets: sigil,
      scaleX: 1.65,
      scaleY: 1.65,
      alpha: 0,
      duration: 620,
      ease: 'Quad.easeOut',
      onComplete: () => sigil.destroy(),
    })

    for (let i = 0; i < 5; i++) {
      const shard = this.add.graphics()
      shard.fillStyle(0xFFE38A, 0.72)
      shard.fillCircle(x + Phaser.Math.Between(-10, 10), y - 10 + Phaser.Math.Between(-8, 8), 3)
      shard.setDepth(BATTLE_LAYER_EFFECT + 4)

      this.tweens.add({
        targets: shard,
        y: shard.y - Phaser.Math.Between(14, 26),
        x: shard.x + Phaser.Math.Between(-10, 10),
        alpha: 0,
        scaleX: 1.4,
        scaleY: 1.4,
        duration: 420 + i * 30,
        ease: 'Quad.easeOut',
        onComplete: () => shard.destroy(),
      })
    }
  }

  /** 显示伤害数字 */
  private showDamageNumber(x: number, y: number, damage: number, _color: number, options?: DamageNumberOptions) {
    const isHeal = damage < 0
    const absDamage = Math.abs(damage)
    const prefix = isHeal ? '+' : '-'
    const color = isHeal ? '#4CAF50' : '#ff4444'
    const baseScale = options?.scale ?? 1
    const safeY = Math.max(y, this.getFloatingSafeTop() + 10)

    const text = this.add.text(x, safeY, `${prefix}${absDamage}`, {
      fontSize: '32px',
      color: color,
      fontStyle: 'bold',
      fontFamily: 'STKaiti, KaiTi, PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScale(0.42 * baseScale).setAlpha(0).setDepth(BATTLE_LAYER_CALLOUT + 2)

    // 淡入和放大效果
    this.tweens.add({
      targets: text,
      scale: 1.12 * baseScale,
      alpha: 1,
      duration: 150,
      ease: 'Back.easeOut',
    })

    // 向上飘动并淡出
    this.tweens.add({
      targets: text,
      y: safeY - 26,
      scale: 0.94 * baseScale,
      alpha: 0,
      duration: 800,
      delay: 150,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    })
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

  private playHitReaction(target: BattleUnit, attacker: BattleUnit | undefined, strength: 'normal' | 'heavy') {
    if (!target.sprite) return

    const originalX = target.originX ?? target.sprite.x
    const originalY = target.originY ?? target.sprite.y
    const attackX = attacker?.sprite?.x
    const offset = attackX != null ? (target.sprite.x >= attackX ? 1 : -1) : (target.isPlayer ? 1 : -1)
    const pushDistance = strength === 'heavy' ? 18 : 10
    const lift = strength === 'heavy' ? 4 : 2

    // ===== 受击反馈：角色立绘闪烁红色 =====
    if (target.heroImage) {
      const originalTint = (target.heroImage as any).tintTopLeft ?? 0xFFFFFF
      const flashColor = strength === 'heavy' ? 0xFF4444 : 0xFF8888
      this.tweens.add({
        targets: target.heroImage,
        tintTop: flashColor,
        tintBottom: flashColor,
        tintLeft: flashColor,
        tintRight: flashColor,
        duration: 60,
        yoyo: true,
        repeat: strength === 'heavy' ? 2 : 1,
        ease: 'Linear',
        onComplete: () => {
          if (!target.heroImage) return
          target.heroImage.setTint(originalTint || 0xFFFFFF)
        }
      })
    }

    this.tweens.killTweensOf(target.sprite)
    this.tweens.add({
      targets: target.sprite,
      x: originalX + pushDistance * offset,
      y: originalY - lift,
      angle: strength === 'heavy' ? 7 * offset : 4 * offset,
      scaleX: strength === 'heavy' ? 0.97 : 0.985,
      scaleY: strength === 'heavy' ? 0.97 : 0.985,
      duration: 70,
      yoyo: true,
      repeat: 0,
      ease: 'Quad.easeOut',
      onComplete: () => {
        target.sprite?.setPosition(originalX, originalY)
        target.sprite?.setAngle(0)
        target.sprite?.setScale(1, 1)
      }
    })
  }

  /** 显示消息 */
  private showMessage(msg: string) {
    const { width, height } = this.scale
    const lowerMsg = msg.toLowerCase()
    const isDanger = msg.includes('超时') || msg.includes('失败') || lowerMsg.includes('error')
    const isSuccess = msg.includes('已提交') || msg.includes('已落子') || msg.includes('已收势') || msg.includes('已调息') || msg.includes('恢复') || msg.includes('完成')
    const bgColor = isDanger ? 0x6a1f12 : isSuccess ? 0x15452c : 0x1a1f3a
    const borderColor = isDanger ? 0xFF9F68 : isSuccess ? 0x62D98B : 0xD4A843
    const textColor = isDanger ? '#FFE0D1' : isSuccess ? '#E6FFE9' : '#F6DEB4'
    const messageY = Math.min(height * 0.64, this.handLayoutY - this.handCardHeight * 0.6)

    this.hudMessageTimer?.remove(false)
    this.hudMessageTimer = undefined

    if (this.hudMessage) {
      this.tweens.killTweensOf(this.hudMessage)
      this.hudMessage.destroy()
      this.hudMessage = undefined
    }

    const container = this.add.container(width / 2, messageY).setDepth(BATTLE_LAYER_MESSAGE).setAlpha(0)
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

    const panelWidth = Math.min(width * 0.42, 240)
    const panelHeight = Math.min(height * 0.1, 62)
    const overlay = this.add.graphics()
    overlay.fillStyle(0x090d17, 0.72)
    overlay.fillRoundedRect(width / 2 - panelWidth / 2, height * 0.42 - panelHeight / 2, panelWidth, panelHeight, 24)
    overlay.lineStyle(1.5, isPlayerTurn ? 0x4CAF50 : 0xF44336, 0.38)
    overlay.strokeRoundedRect(width / 2 - panelWidth / 2, height * 0.42 - panelHeight / 2, panelWidth, panelHeight, 24)
    overlay.setDepth(BATTLE_LAYER_OVERLAY).setAlpha(0)

    const turnText = this.add.text(width / 2, height * 0.42, text, {
      fontSize: `${Math.round(Phaser.Math.Clamp(Math.min(width, height) * 0.05, 24, 36))}px`,
      color: color,
      fontStyle: 'bold',
      fontFamily: 'STKaiti, KaiTi, PingFang SC, Microsoft YaHei, sans-serif',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(BATTLE_LAYER_OVERLAY + 1).setScale(0.82).setAlpha(0)

    this.tweens.add({
      targets: [turnText, overlay],
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 220,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(460, () => {
          this.tweens.add({
            targets: [turnText, overlay],
            alpha: 0,
            y: '-=8',
            duration: 240,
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
      const prevGlow = prevCard.getData('selectionGlow') as Phaser.GameObjects.Graphics | undefined
      const prevSpark = prevCard.getData('selectionSpark') as Phaser.GameObjects.Graphics | undefined
      prevGlow?.setAlpha(0)
      prevSpark?.setAlpha(0)
      this.tweens.add({
        targets: prevCard,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        duration: 200,
        ease: 'Power2',
      })
    }

    // 重置选择状态
    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
    this.updateNeiliText()
    this.refreshTargetHighlights()
  }

  /** 确认出牌 */
  private onConfirmTurn() {
    if (!this.isPlayerTurn || this.battleEnded) return

    if (this.selectedCardIndex < 0) {
      this.showMessage('请先选定招式')
      return
    }

    if (this.selectedTargetIndex < 0) {
      this.showMessage(this.selectedTargetSide === 'ally' ? WUXIA_UI_TEXT.battle.status.allyTarget : WUXIA_UI_TEXT.battle.status.enemyTarget)
      return
    }

    // 提交回合操作
    if (this.onTurnSubmit) {
      const selectedCard = this.handCards[this.selectedCardIndex]
      const targetUnits = this.selectedTargetSide === 'ally' ? this.playerUnits : this.enemyUnits
      const targetUnit = targetUnits[this.selectedTargetIndex]
      if (!targetUnit) {
        this.showMessage(WUXIA_UI_TEXT.battle.status.invalidTarget)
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
      this.showMessage(WUXIA_UI_TEXT.battle.status.submitted)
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
    this.waitForServerTurnResolution()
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

      this.showMessage(WUXIA_UI_TEXT.battle.status.timeoutAuto)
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
    this.waitForServerTurnResolution('阵中自行应招...')
  }

  /** 跳过回合 */
  private onSkipTurn() {
    if (!this.isPlayerTurn || this.battleEnded) return

    this.selectedCardIndex = -1
    this.selectedTargetIndex = -1
    this.selectedTargetSide = 'enemy'
    this.isPlayerTurn = false

    this.showMessage(WUXIA_UI_TEXT.battle.status.skipTurn)

    // PVP 模式：标记玩家已提交
    if (this.battleType === 'pvp') {
      this.setPlayerSubmitted(true)
      this.showMessage(WUXIA_UI_TEXT.battle.status.skipped)
      if (this.onTurnSubmit) {
        this.onTurnSubmit([{
          cardId: 0,
          targetId: 0,
          actionType: 'meditate'
        }])
      }
      return
    }

    if (this.onTurnSubmit) {
      this.onTurnSubmit([{
        cardId: 0,
        targetId: 0,
        actionType: 'meditate'
      }])
    } else {
      this.time.delayedCall(800, () => {
        this.enemyTurn()
      })
      return
    }

    this.waitForServerTurnResolution('已调息，等待结算...')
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

      this.showMessage(`${attacker.name}${WUXIA_UI_TEXT.battle.status.attackSuffix}`)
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
              const payloadMartialName = damageInfo.martial_name || damageInfo.martialName || action?.martial_name || action?.martialName
              let martialName = payloadMartialName || '普通攻击'
              let quality: string = 'common'
              const martialId = damageInfo.martial_id || damageInfo.martialId || action?.martial_id || action?.martialId
              const actionType = action?.action_type || action?.actionType
              if (martialId && actionType !== 'skip' && actionType !== 'meditate') {
                martialName = actionType === 'use_martial' || !actionType
                  ? (payloadMartialName || this.getMartialName(martialId)) : '普通攻击'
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
            this.updateHpBar(this.playerUnits[idx], true)
            this.playerUnits[idx].hpText?.setText(`${this.playerUnits[idx].hp}/${this.playerUnits[idx].maxHp}`)
          }
        })
      }

      // 恢复玩家B（敌方）侠客血量
      if (state.player_b?.heroes) {
        state.player_b.heroes.forEach((hero: any, idx: number) => {
          if (this.enemyUnits[idx] && hero.current_hp !== undefined) {
            this.enemyUnits[idx].hp = hero.current_hp
            this.updateHpBar(this.enemyUnits[idx], true)
            this.enemyUnits[idx].hpText?.setText(`${this.enemyUnits[idx].hp}/${this.enemyUnits[idx].maxHp}`)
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
    const overlay = this.add.container(0, 0).setDepth(BATTLE_LAYER_OVERLAY + 20)

    // 遮罩
    const mask = this.add.graphics()
    mask.fillStyle(0x000000, 0.7)
    mask.fillRect(0, 0, width, height)
    overlay.add(mask)

    // 结果文字
    const resultCopy = getBattleResultCopy(result)
    const resultText = resultCopy.title
    const resultColor = result === 'win' ? '#D4A843' : result === 'lose' ? '#F44336' : '#9E9E9E'
    const resultDesc = resultCopy.desc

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
      this.add.text(width / 2, height / 2 + 80, WUXIA_UI_TEXT.battle.buttons.back, {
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
