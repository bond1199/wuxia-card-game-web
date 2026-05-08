import { getDungeonEntryDetailRequestKey } from './dungeonPanelState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const firstRenderEntry = {
  id: 'elite-1',
  section: 'elite',
  battleStageId: 'stage_elite_1',
  remainingText: '0 时 12 分',
}

const nextClockEntry = {
  ...firstRenderEntry,
  remainingText: '0 时 11 分',
}

assert(
  getDungeonEntryDetailRequestKey(firstRenderEntry) === getDungeonEntryDetailRequestKey(nextClockEntry),
  'detail request key should stay stable when only countdown copy changes',
)

assert(
  getDungeonEntryDetailRequestKey({ ...firstRenderEntry, battleStageId: 'stage_elite_2' }) !== getDungeonEntryDetailRequestKey(firstRenderEntry),
  'detail request key should change when selected stage changes',
)

assert(getDungeonEntryDetailRequestKey(null) === '', 'empty selection should not produce a request key')
