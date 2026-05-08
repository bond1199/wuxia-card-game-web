import type { Hero } from '../../store/gameStore'

export type MartialSlotSelection = {
  heroIndex: number
  slotIndex: number
}

type MartialLike = {
  id?: string | number
  configId?: string | number
}

export function placeHeroInSlots(slots: Array<Hero | null>, hero: Hero, selectedSlot: number | null) {
  const nextSlots = [...slots]
  const targetSlot = selectedSlot ?? nextSlots.findIndex((slot) => slot === null)

  if (targetSlot >= 0) {
    nextSlots[targetSlot] = hero
  }

  return {
    slots: nextSlots,
    selectedSlot: null as number | null,
  }
}

export function removeHeroFromDeck(
  slots: Array<Hero | null>,
  heroMartials: Record<string, string[]>,
  index: number,
) {
  const nextSlots = [...slots]
  const heroId = nextSlots[index]?.id
  nextSlots[index] = null

  const nextHeroMartials = { ...heroMartials }
  if (heroId !== undefined && heroId !== null) {
    delete nextHeroMartials[String(heroId)]
  }

  return {
    slots: nextSlots,
    heroMartials: nextHeroMartials,
  }
}

export function getMartialIdentity(martial: MartialLike) {
  return String(martial.configId || martial.id || '')
}

export function equipMartialForHero(
  slots: Array<Hero | null>,
  heroMartials: Record<string, string[]>,
  selectedMartialSlot: MartialSlotSelection | null,
  martial: MartialLike,
) {
  if (!selectedMartialSlot) {
    return {
      heroMartials,
      selectedMartialSlot,
    }
  }

  const hero = slots[selectedMartialSlot.heroIndex]
  if (!hero) {
    return {
      heroMartials,
      selectedMartialSlot: null,
    }
  }

  const heroId = String(hero.id)
  const nextMartials = [...(heroMartials[heroId] || [])]
  nextMartials[selectedMartialSlot.slotIndex] = getMartialIdentity(martial)

  return {
    heroMartials: {
      ...heroMartials,
      [heroId]: nextMartials,
    },
    selectedMartialSlot: null as MartialSlotSelection | null,
  }
}

export function removeMartialFromHero(
  slots: Array<Hero | null>,
  heroMartials: Record<string, string[]>,
  heroIndex: number,
  slotIndex: number,
) {
  const hero = slots[heroIndex]
  if (!hero) {
    return heroMartials
  }

  const heroId = String(hero.id)
  const nextMartials = [...(heroMartials[heroId] || [])]
  nextMartials[slotIndex] = ''

  return {
    ...heroMartials,
    [heroId]: nextMartials,
  }
}

function getEquippedMartialIds(heroMartials: Record<string, string[]>) {
  return new Set(Object.values(heroMartials).flat().filter(Boolean).map(String))
}

export function getAvailableMartialsForHero<TMartial extends MartialLike>(
  slots: Array<Hero | null>,
  heroMartials: Record<string, string[]>,
  heroIndex: number,
  martials: TMartial[],
) {
  if (!slots[heroIndex]) {
    return []
  }

  const equippedIds = getEquippedMartialIds(heroMartials)
  return martials.filter((martial) => {
    const id = martial.id !== undefined && martial.id !== null ? String(martial.id) : ''
    const configId = martial.configId !== undefined && martial.configId !== null ? String(martial.configId) : ''
    return !equippedIds.has(id) && !equippedIds.has(configId)
  })
}
