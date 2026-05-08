import {
  getGachaSkipPreference,
  getHasSeenGachaCeremony,
  markGachaCeremonySeen,
  orderGachaResultsForReveal,
  resolveGachaResultImagePath,
  setGachaSkipPreference,
  shouldPlayGachaCeremony,
  type GachaRevealQuality,
} from './gachaPanelState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

function createMemoryStorage() {
  const records = new Map<string, string>()

  return {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  }
}

const storage = createMemoryStorage()

assert(getHasSeenGachaCeremony(storage) === false, 'new players should not have seen the ceremony')
assert(getGachaSkipPreference(storage) === false, 'skip animation should default to disabled')
assert(shouldPlayGachaCeremony({ hasSeenCeremony: false, skipPreferred: true }), 'first pull must play ceremony even when skip is preferred')
assert(!shouldPlayGachaCeremony({ hasSeenCeremony: true, skipPreferred: true }), 'seen players may skip ceremony')
assert(shouldPlayGachaCeremony({ hasSeenCeremony: true, skipPreferred: false }), 'seen players still play ceremony when skip is off')

markGachaCeremonySeen(storage)
setGachaSkipPreference(storage, true)
assert(getHasSeenGachaCeremony(storage) === true, 'ceremony seen flag should persist')
assert(getGachaSkipPreference(storage) === true, 'skip preference should persist')

setGachaSkipPreference(storage, false)
assert(getGachaSkipPreference(storage) === false, 'skip preference should be removable')

const ordered = orderGachaResultsForReveal([
  { name: '传说侠客', quality: 'legendary' as GachaRevealQuality },
  { name: '普通侠客', quality: 'common' as GachaRevealQuality },
  { name: '史诗侠客', quality: 'epic' as GachaRevealQuality },
  { name: '稀有侠客', quality: 'rare' as GachaRevealQuality },
])

assert(
  ordered.map((entry) => entry.name).join(',') === '普通侠客,稀有侠客,史诗侠客,传说侠客',
  'results should reveal lower qualities first and save high-rarity pulls for the end',
)

assert(
  resolveGachaResultImagePath(
    { config_id: 'hero_001', type: 'hero' },
    {
      heroes: [{ id: 'hero_001', name: '叶孤城', imagePath: 'heroes/hero_001.png' }],
      martials: [],
    },
  ) === 'heroes/hero_001.png',
  'hero gacha results should resolve images from hero config ids',
)

assert(
  resolveGachaResultImagePath(
    { id: 'martial_009', type: 'martial' },
    {
      heroes: [],
      martials: [{ id: 'martial_009', name: '独孤九剑', imagePath: 'martials/martial_009.png' }],
    },
  ) === 'martials/martial_009.png',
  'martial gacha results should resolve images from martial config ids',
)

assert(
  resolveGachaResultImagePath(
    { name: '令狐冲', type: 'hero' },
    {
      heroes: [{ id: 'hero_002', name: '令狐冲', imagePath: 'heroes/hero_002.png' }],
      martials: [],
    },
  ) === 'heroes/hero_002.png',
  'gacha results without config ids should resolve images by name',
)

assert(
  resolveGachaResultImagePath(
    { image_path: 'heroes/custom.png', config_id: 'hero_001', type: 'hero' },
    {
      heroes: [{ id: 'hero_001', name: '叶孤城', imagePath: 'heroes/hero_001.png' }],
      martials: [],
    },
  ) === 'heroes/custom.png',
  'explicit result image paths should take priority over config paths',
)
