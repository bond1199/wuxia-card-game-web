import type { Hero, Player } from '../../store/gameStore'
import {
  getHeroGrowthPreview,
  getStarUpFallbackCost,
} from './heroGrowthCost'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const player: Player = {
  id: 1,
  name: '少侠',
  level: 12,
  exp: 0,
  vip: 0,
  diamond: 80,
  gold: 1200,
  stamina: 80,
  maxStamina: 120,
}

const baseHero: Hero = {
  id: 'hero-instance-1',
  configId: 'hero_001',
  name: '叶孤城',
  quality: 'legendary',
  qualityNum: 5,
  qualityName: '传说',
  qualityColor: '#D4A843',
  stars: 1,
  level: 10,
  exp: 0,
  fragments: 18,
  martials: [],
}

const unknownUpgrade = getHeroGrowthPreview(baseHero, player)
assert(unknownUpgrade.levelUp.status === 'unknown', 'level-up cost should stay unknown without backend cost data')
assert(unknownUpgrade.levelUp.hint === '消耗待后端同步', 'unknown level-up cost should use explicit sync hint')

const backendUpgrade = getHeroGrowthPreview(
  {
    ...baseHero,
    levelUpCost: {
      gold: 800,
      hero_exp: { count: 2, owned: 5, name: '经验卷轴' },
    },
  },
  player,
)
assert(backendUpgrade.levelUp.status === 'ready', 'level-up cost should be ready when backend costs are affordable')
assert(backendUpgrade.levelUp.items.length === 2, 'level-up should normalize object-shaped backend costs')
assert(backendUpgrade.levelUp.items[0].name === '铜钱', 'gold backend key should use readable resource name')
assert(backendUpgrade.levelUp.items[0].owned === 1200, 'gold owned amount should come from player data')
assert(backendUpgrade.levelUp.items[1].name === '经验卷轴', 'backend item name should be preserved')

const costlyUpgrade = getHeroGrowthPreview(
  {
    ...baseHero,
    upgrade_cost: [{ item_id: 'gold', count: 2000 }],
  },
  player,
)
assert(costlyUpgrade.levelUp.status === 'insufficient', 'level-up should mark insufficient when owned currency is lower than cost')

assert(getStarUpFallbackCost(1) === 30, '1 to 2 star fallback cost should be 30 fragments')
assert(getStarUpFallbackCost(5) === 480, '5 to 6 star fallback cost should be 480 fragments')
assert(getStarUpFallbackCost(6) === null, 'max star should not expose fallback cost')

const fallbackStar = getHeroGrowthPreview(baseHero, player)
assert(fallbackStar.starUp.status === 'insufficient', 'star-up fallback should compare hero fragments with required fragments')
assert(fallbackStar.starUp.items[0].amount === 30, 'star-up fallback should require 30 fragments from 1 to 2 stars')
assert(fallbackStar.starUp.items[0].owned === 18, 'star-up fallback should use hero fragment count as owned amount')

const backendStar = getHeroGrowthPreview(
  {
    ...baseHero,
    fragments: 99,
    star_up_cost: { hero_fragment: { count: 60, owned: 80, name: '叶孤城碎片' } },
  },
  player,
)
assert(backendStar.starUp.status === 'ready', 'backend star-up cost should override fallback star table')
assert(backendStar.starUp.items[0].amount === 60, 'backend star-up amount should be preserved')
