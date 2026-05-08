/**
 * Phaser 战斗游戏入口
 * 管理 Phaser 实例的创建和销毁
 */
import Phaser from 'phaser'
import { BattleScene } from './scenes/BattleScene'

// 战斗单位数据（与 gameStore 保持一致）
interface BattleUnit {
  id: number
  configId?: string  // 侠客配置ID（如 "hero_001"）
  imagePath?: string
  heroId: number
  name: string
  hp: number
  maxHp: number
  atk: number
  def: number
  spd: number
  crit: number
  quality: 'legendary' | 'epic' | 'rare' | 'common'
  isPlayer: boolean
}

// 手牌数据
interface BattleHandCard {
  id: number
  martialId: string  // 武功真实ID（如 "martial_001"）
  imagePath?: string
  name: string
  cost: number
  desc: string
  quality: 'legendary' | 'epic' | 'rare' | 'common'
  type: 'attack' | 'defense' | 'support'
  value: number
}

export interface BattleData {
  battleType?: 'pve' | 'pvp' | 'coop'
  onBattleEnd?: (result: 'win' | 'lose' | 'draw') => void
  onTurnSubmit?: (actions: any[]) => void
  playerUnits?: BattleUnit[]
  enemyUnits?: BattleUnit[]
  handCards?: BattleHandCard[]
  maxRounds?: number
  round?: number
  turnTimeLeft?: number
  playerCurrentNeili?: number
  playerMaxNeili?: number
  enemyCurrentNeili?: number
  enemyMaxNeili?: number
}

export class BattleGame {
  private game: Phaser.Game | null = null
  private containerId: string
  private resizeObserver: ResizeObserver | null = null

  constructor(containerId: string) {
    this.containerId = containerId
  }

  /** 创建 Phaser 实例 */
  create(battleData?: BattleData) {
    const container = document.getElementById(this.containerId)
    if (!container) {
      console.error('Battle container not found:', this.containerId)
      return
    }

    // 获取容器尺寸，如果为 0 则使用默认尺寸（防止 WebGL 错误）
    let width = container.clientWidth
    let height = container.clientHeight
    
    if (width === 0 || height === 0) {
      console.warn('Container size is 0, using default size')
      width = 800
      height = 600
    }

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      width,
      height,
      parent: this.containerId,
      backgroundColor: '#0a0a1a',
      transparent: true,
      scene: [BattleScene],
      scale: {
        mode: Phaser.Scale.RESIZE,
        width,
        height,
      },
      // 关闭右键菜单
      disableContextMenu: true,
    })

    // 传递战斗数据到场景（包括 battleType 和真实战斗单位）
    if (battleData) {
      this.game.scene.start('BattleScene', battleData)
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const nextEntry = entries[0]
        if (!nextEntry || !this.game) return

        const nextWidth = Math.max(1, Math.round(nextEntry.contentRect.width))
        const nextHeight = Math.max(1, Math.round(nextEntry.contentRect.height))

        if (
          nextWidth === this.game.scale.width &&
          nextHeight === this.game.scale.height
        ) {
          return
        }

        this.game.scale.resize(nextWidth, nextHeight)
      })

      this.resizeObserver.observe(container)
    }

    return this.game
  }

  /** 销毁 Phaser 实例 */
  destroy() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = null
    }

    if (this.game) {
      this.game.destroy(true)
      this.game = null
    }
  }

  /** 获取战斗场景实例 */
  getBattleScene(): BattleScene | null {
    if (!this.game) return null
    return this.game.scene.getScene('BattleScene') as BattleScene
  }

  /** 获取 Phaser Game 实例 */
  getGame(): Phaser.Game | null {
    return this.game
  }
}
