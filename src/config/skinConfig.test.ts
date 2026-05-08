import type { Hero } from '../store/gameStore'
import {
  extractOwnedSkinIds,
  getHeroSkinOptions,
  resolveHeroImagePath,
  type SkinConfig,
} from './skinConfig'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const sampleSkins: SkinConfig[] = [
  {
    id: 'hero_001_signature',
    name: '月下飞仙',
    heroConfigId: 'hero_001',
    quality: 'LEGEND',
    source: 'EVENT',
    portraitPath: 'skins/hero_001/hero_001_signature.png',
    battlePortraitPath: 'skins/hero_001/hero_001_signature.png',
    hasEntryAnimation: false,
    entryAnimationPath: '',
    description: '白云城主踏月而来',
  },
]

const sampleHero: Hero = {
  id: 1,
  configId: 'hero_001',
  name: '叶孤城',
  quality: 'legendary',
  stars: 5,
  level: 1,
  exp: 0,
  martials: [],
  imagePath: 'heroes/hero_001.png',
}

const ownedIds = extractOwnedSkinIds({ data: [{ skin_id: 'hero_001_signature' }] }, sampleSkins)
assert(ownedIds.has('hero_001_signature'), 'owned skin ids should support snake_case API fields')

const options = getHeroSkinOptions(sampleHero, sampleSkins, ownedIds)
assert(options.length === 2, 'hero skin options should include default skin plus configured skins')
assert(options[0].owned, 'default skin should be implicitly owned')

const equippedOptions = getHeroSkinOptions(
  { ...sampleHero, equippedSkinId: 'hero_001_signature' },
  sampleSkins,
  new Set(),
)
const equippedSignature = equippedOptions.find((option) => option.id === 'hero_001_signature')
assert(equippedSignature?.equipped, 'configured skin should be marked equipped when hero uses it')
assert(equippedSignature?.owned, 'equipped skin should be treated as owned even when ownership list is stale')

const equippedImage = resolveHeroImagePath(
  { ...sampleHero, equippedSkinId: 'hero_001_signature' },
  sampleSkins,
)
assert(equippedImage === 'skins/hero_001/hero_001_signature.png', 'equipped skin should override hero imagePath')
