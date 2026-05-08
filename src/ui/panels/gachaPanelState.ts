const GACHA_CEREMONY_SEEN_KEY = 'wuxia:gacha:ceremony-seen'
const GACHA_SKIP_PREFERENCE_KEY = 'wuxia:gacha:skip-ceremony'

export type GachaRevealQuality = 'legendary' | 'epic' | 'rare' | 'common'

type StorageLike = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

type GachaRevealEntry = {
  quality: GachaRevealQuality
}

type GachaImageConfig = {
  id: string
  name?: string
  imagePath?: string
}

type GachaImageSources = {
  heroes?: GachaImageConfig[]
  martials?: GachaImageConfig[]
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null

  return window.localStorage
}

export function getHasSeenGachaCeremony(storage: StorageLike | null = getBrowserStorage()) {
  return storage?.getItem(GACHA_CEREMONY_SEEN_KEY) === '1'
}

export function markGachaCeremonySeen(storage: StorageLike | null = getBrowserStorage()) {
  storage?.setItem(GACHA_CEREMONY_SEEN_KEY, '1')
}

export function getGachaSkipPreference(storage: StorageLike | null = getBrowserStorage()) {
  return storage?.getItem(GACHA_SKIP_PREFERENCE_KEY) === '1'
}

export function setGachaSkipPreference(storage: StorageLike | null = getBrowserStorage(), enabled: boolean) {
  if (enabled) {
    storage?.setItem(GACHA_SKIP_PREFERENCE_KEY, '1')
    return
  }

  storage?.removeItem(GACHA_SKIP_PREFERENCE_KEY)
}

export function shouldPlayGachaCeremony({
  hasSeenCeremony,
  skipPreferred,
}: {
  hasSeenCeremony: boolean
  skipPreferred: boolean
}) {
  return !hasSeenCeremony || !skipPreferred
}

export function orderGachaResultsForReveal<T extends GachaRevealEntry>(results: T[]) {
  const qualityWeight: Record<GachaRevealQuality, number> = {
    common: 0,
    rare: 1,
    epic: 2,
    legendary: 3,
  }

  return [...results].sort((a, b) => qualityWeight[a.quality] - qualityWeight[b.quality])
}

function normalizeToken(value: unknown) {
  return String(value ?? '').trim()
}

function normalizeConfigId(value: unknown, type?: unknown) {
  const raw = normalizeToken(value)
  if (!raw) return ''
  if (raw.startsWith('hero_') || raw.startsWith('martial_')) return raw

  if (/^\d+$/.test(raw)) {
    const prefix = type === 'martial' ? 'martial' : type === 'hero' ? 'hero' : ''
    return prefix ? `${prefix}_${raw.padStart(3, '0')}` : raw
  }

  return raw
}

export function resolveGachaResultImagePath(raw: any, sources: GachaImageSources = {}) {
  const explicitPath = normalizeToken(
    raw?.image_path ||
      raw?.imagePath ||
      raw?.portrait_path ||
      raw?.portraitPath ||
      raw?.icon_path ||
      raw?.iconPath ||
      '',
  )
  if (explicitPath) return explicitPath.replace(/^\/?images\//, '')

  const type = normalizeToken(raw?.type || raw?.pool || raw?.item_type || raw?.itemType)
  const configId = normalizeConfigId(raw?.config_id || raw?.configId || raw?.id, type)
  const name = normalizeToken(raw?.name)
  const list = type === 'martial' ? sources.martials || [] : sources.heroes || []

  const matched = list.find((entry) => entry.id === configId) ||
    list.find((entry) => normalizeToken(entry.name) === name)

  return normalizeToken(matched?.imagePath)
}
