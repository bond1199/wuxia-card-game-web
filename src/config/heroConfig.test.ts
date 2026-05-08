import { calculateHeroDisplayStats } from './heroConfig'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const baseConfig = {
  id: 'hero_001',
  name: '叶孤城',
  quality: 5,
  baseHp: 1200,
  baseAtk: 180,
  baseDef: 60,
  baseSpd: 110,
  imagePath: 'heroes/hero_001.png',
  exclusiveMartialId: 'martial_001',
  exclusiveMartialQuality: 5,
  story: '白云城主',
}

const oneStar = calculateHeroDisplayStats(baseConfig, { level: 10, star: 1 })
const twoStar = calculateHeroDisplayStats(baseConfig, { level: 10, star: 2 })

assert(twoStar.hp > oneStar.hp, 'star-up should increase hero hp')
assert(twoStar.atk > oneStar.atk, 'star-up should increase hero atk')
assert(twoStar.def > oneStar.def, 'star-up should increase hero def')

const backendStats = calculateHeroDisplayStats(baseConfig, {
  level: 10,
  star: 2,
  hp: 9999,
  atk: 888,
  def: 777,
  spd: 666,
})

assert(backendStats.hp === 9999, 'backend hp should take priority over fallback calculation')
assert(backendStats.atk === 888, 'backend atk should take priority over fallback calculation')
