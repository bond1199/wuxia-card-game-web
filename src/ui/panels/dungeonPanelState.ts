export type DungeonEntryDetailKeyLike = {
  battleStageId?: string | number
  id?: string | number
  section?: string
} | null | undefined

export function getDungeonEntryDetailRequestKey(entry: DungeonEntryDetailKeyLike) {
  if (!entry) return ''

  const stageId = String(entry.battleStageId || entry.id || '').trim()
  const section = String(entry.section || '').trim()
  return stageId ? `${section}:${stageId}` : ''
}
