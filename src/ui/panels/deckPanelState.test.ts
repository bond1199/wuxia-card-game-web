import type { Hero } from '../../store/gameStore'
import {
  equipMartialForHero,
  getAvailableMartialsForHero,
  placeHeroInSlots,
  removeHeroFromDeck,
  removeMartialFromHero,
} from './deckPanelState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

function hero(id: number, name: string): Hero {
  return {
    id,
    configId: `hero_${String(id).padStart(3, '0')}`,
    name,
    level: 1,
    quality: 'rare',
    qualityNum: 3,
    qualityName: '上品',
    qualityColor: '#4169E1',
    stars: 1,
    hp: 1000,
    atk: 100,
    def: 80,
    spd: 50,
    exp: 0,
    martials: [],
  }
}

const heroes = [hero(1, '叶孤城'), hero(2, '阿飞'), hero(3, '药师')]

const firstPlace = placeHeroInSlots([null, null, null], heroes[0], null)
assert(firstPlace.slots[0]?.id === 1, 'placing without a selected slot should fill the first empty slot')
assert(firstPlace.selectedSlot === null, 'placing into the first empty slot should leave no selected slot')

const selectedPlace = placeHeroInSlots(firstPlace.slots, heroes[1], 2)
assert(selectedPlace.slots[2]?.id === 2, 'placing with a selected slot should fill that slot')
assert(selectedPlace.selectedSlot === null, 'placing into a selected slot should clear selection')

const withMartials = {
  '1': ['martial_001', 'martial_002'],
  '2': ['martial_003'],
}
const removed = removeHeroFromDeck([heroes[0], heroes[1], null], withMartials, 0)
assert(removed.slots[0] === null, 'removing a hero should clear the target slot')
assert(!removed.heroMartials['1'], 'removing a hero should clear that hero martial assignment')
assert(removed.heroMartials['2']?.[0] === 'martial_003', 'removing a hero should preserve other hero martial assignment')

const equipped = equipMartialForHero([heroes[0], null, null], {}, { heroIndex: 0, slotIndex: 1 }, { id: 99, configId: 'martial_099' })
assert(equipped.heroMartials['1']?.[1] === 'martial_099', 'equipping martial should write to the requested slot')
assert(equipped.selectedMartialSlot === null, 'equipping martial should close the martial picker')

const unequipped = removeMartialFromHero([heroes[0], null, null], equipped.heroMartials, 0, 1)
assert(unequipped['1']?.[1] === '', 'removing martial should clear only the requested martial slot')

const available = getAvailableMartialsForHero(
  [heroes[0], heroes[1], null],
  { '1': ['martial_001'], '2': ['200'] },
  0,
  [
    { id: 100, configId: 'martial_001' },
    { id: 200, configId: 'martial_002' },
    { id: 300, configId: 'martial_003' },
  ],
)

assert(available.length === 1 && available[0].configId === 'martial_003', 'available martial list should exclude equipped ids by both instance id and config id')
