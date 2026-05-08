export interface CoopBattleUnitLike {
  id?: number | string
  instanceId?: number | string
  instance_id?: number | string
  hp?: number
  maxHp?: number
  atk?: number
  def?: number
  isPlayer?: boolean
}

export interface CoopBattleCardLike {
  type?: string
  value?: number
}

export interface CoopFallbackActionLike {
  round?: number
  type?: string
  actionType?: string
  actorHeroInstanceId?: string | number
  actor_id?: string | number
  actorId?: string | number
  martialInstanceId?: string
  martialId?: string
  martial_id?: string
  targetHeroInstanceId?: string | number
  target_id?: string | number
  targetId?: string | number
  damage?: number
  healing?: number
}

export interface CoopFallbackTurnPlaybackInput {
  round: number
  actions: CoopFallbackActionLike[]
  playerUnits: CoopBattleUnitLike[]
  enemyUnits: CoopBattleUnitLike[]
  bossMartialIds?: string[]
  bossMartials?: CoopBossMartialLike[]
}

export interface CoopBossMartialLike {
  id: string
  name?: string
}

export function getCoopBossHp(payload: any) {
  const sources = [
    payload,
    payload?.boss_state,
    payload?.bossState,
    payload?.room_state,
    payload?.roomState,
    payload?.room,
  ]

  for (const source of sources) {
    const hp = Number(
      source?.boss_current_hp ??
      source?.current_hp ??
      source?.bossCurrentHp ??
      source?.currentHp ??
      source?.bossHp ??
      source?.hp ??
      NaN,
    )
    if (Number.isFinite(hp)) {
      return hp
    }
  }

  return null
}

export function getCoopBossMaxHp(payload: any) {
  const sources = [
    payload,
    payload?.boss_state,
    payload?.bossState,
    payload?.room_state,
    payload?.roomState,
    payload?.room,
  ]

  for (const source of sources) {
    const hp = Number(
      source?.boss_max_hp ??
      source?.max_hp ??
      source?.bossMaxHp ??
      source?.maxHp ??
      NaN,
    )
    if (Number.isFinite(hp) && hp > 0) {
      return hp
    }
  }

  return null
}

export function estimateCoopActionImpact(
  action: any,
  selectedCard?: CoopBattleCardLike,
  actor?: CoopBattleUnitLike,
  target?: CoopBattleUnitLike,
) {
  const explicitDamage = Number(action?.damage ?? action?.damage_dealt ?? action?.damageDealt ?? NaN)
  const explicitHealing = Number(action?.healing ?? action?.heal ?? NaN)

  if (Number.isFinite(explicitDamage) || Number.isFinite(explicitHealing)) {
    return {
      damage: Math.max(0, Number.isFinite(explicitDamage) ? explicitDamage : 0),
      healing: Math.max(0, Number.isFinite(explicitHealing) ? explicitHealing : 0),
    }
  }

  const rawActionType = action?.actionType || action?.type || (action?.martialId ? 'use_martial' : 'meditate')
  const actionType = rawActionType === 'skip' ? 'meditate' : rawActionType
  if (actionType !== 'use_martial' && actionType !== 'auto') {
    return { damage: 0, healing: 0 }
  }

  if (!selectedCard || !actor || !target) {
    return { damage: 0, healing: 0 }
  }

  if (selectedCard.type === 'support') {
    const healing = Math.floor(Number(actor.atk || 0) * Math.max(0.3, Number(selectedCard.value || 0)))
    return { damage: 0, healing: Math.max(0, healing) }
  }

  const baseDamage = Number(actor.atk || 0) * Number(selectedCard.value || 1)
  const defense = Number(target.def || 0)
  const damage = Math.floor(baseDamage * (200 / (200 + Math.max(0, defense))))
  return { damage: Math.max(0, damage), healing: 0 }
}

function normalizeMartialId(value: unknown) {
  const id = String(value ?? '').trim()
  if (id.startsWith('martial_')) return id

  if (/^\d+$/.test(id)) {
    return `martial_${id.padStart(3, '0')}`
  }

  return ''
}

function normalizeCoopRoomId(value: unknown) {
  return String(value ?? '').trim()
}

function hasRichMartialManifest(heroes: any[]) {
  return heroes.some((hero) =>
    (Array.isArray(hero?.martials) && hero.martials.some((martial: any) => martial && typeof martial === 'object')) ||
    (Array.isArray(hero?.martial_manifest) && hero.martial_manifest.length > 0) ||
    (Array.isArray(hero?.martialManifest) && hero.martialManifest.length > 0),
  )
}

export function getCoopBattleHeroes(payload: any, side: 'player' | 'enemy') {
  const snapshot = payload?.battle_snapshot || payload?.battleSnapshot || {}
  const snakeKey = side === 'player' ? 'player_heroes' : 'enemy_heroes'
  const camelKey = side === 'player' ? 'playerHeroes' : 'enemyHeroes'
  const topLevelHeroes = Array.isArray(payload?.[snakeKey])
    ? payload[snakeKey]
    : Array.isArray(payload?.[camelKey])
      ? payload[camelKey]
      : []
  const snapshotHeroes = Array.isArray(snapshot?.[snakeKey])
    ? snapshot[snakeKey]
    : Array.isArray(snapshot?.[camelKey])
      ? snapshot[camelKey]
      : []

  if (snapshotHeroes.length > 0 && (hasRichMartialManifest(snapshotHeroes) || topLevelHeroes.length === 0)) {
    return snapshotHeroes
  }

  return topLevelHeroes.length > 0 ? topLevelHeroes : snapshotHeroes
}

export function isMatchingCoopBattleRoom(battleId: unknown, roomId: unknown) {
  const normalizedBattleId = normalizeCoopRoomId(battleId)
  const normalizedRoomId = normalizeCoopRoomId(roomId)

  if (!normalizedBattleId || !normalizedRoomId) {
    return true
  }

  return (
    normalizedBattleId === normalizedRoomId ||
    normalizedBattleId.includes(`:${normalizedRoomId}:`) ||
    normalizedBattleId.endsWith(`:${normalizedRoomId}`)
  )
}

function collectMartialsFromList(list: unknown): CoopBossMartialLike[] {
  if (!Array.isArray(list)) {
    return []
  }

  return list
    .map((entry) => {
      if (typeof entry === 'string') {
        const id = normalizeMartialId(entry)
        return id ? { id } : null
      }

      if (typeof entry === 'number') {
        const id = normalizeMartialId(entry)
        return id ? { id } : null
      }

      const id = normalizeMartialId(
        (entry as any)?.martial_id ??
          (entry as any)?.martialId ??
          (entry as any)?.config_id ??
          (entry as any)?.configId ??
          (entry as any)?.id,
      )

      return id
        ? {
            id,
            name: (entry as any)?.name || (entry as any)?.martial_name || (entry as any)?.martialName,
          }
        : null
    })
    .filter((martial): martial is CoopBossMartialLike => Boolean(martial))
}

export function getCoopBossMartials(...sources: any[]): CoopBossMartialLike[] {
  const rawSources = sources.length > 0 ? sources : [{}]

  for (const source of rawSources) {
    const nestedSources = [
      source,
      source?.boss_state,
      source?.bossState,
      source?.boss,
      source?.room,
    ]

    for (const nestedSource of nestedSources) {
      const martials = [
        ...collectMartialsFromList(nestedSource?.boss_martials),
        ...collectMartialsFromList(nestedSource?.bossMartials),
        ...collectMartialsFromList(nestedSource?.martial_ids),
        ...collectMartialsFromList(nestedSource?.martialIds),
        ...collectMartialsFromList(nestedSource?.martials),
        ...collectMartialsFromList(nestedSource?.martial_manifest),
        ...collectMartialsFromList(nestedSource?.martialManifest),
        ...collectMartialsFromList(nestedSource?.skills),
        ...collectMartialsFromList(nestedSource?.boss_skills),
        ...collectMartialsFromList(nestedSource?.bossSkills),
      ]

      if (martials.length > 0) {
        const deduped = new Map<string, CoopBossMartialLike>()
        martials.forEach((martial) => {
          if (!deduped.has(martial.id)) {
            deduped.set(martial.id, martial)
          }
        })
        return Array.from(deduped.values())
      }
    }
  }

  const stageId = String(
    rawSources.find(Boolean)?.stage_id ??
      rawSources.find(Boolean)?.stageId ??
      rawSources.find(Boolean)?.boss_config_id ??
      rawSources.find(Boolean)?.bossConfigId ??
      '',
  )

  if (stageId.includes('event')) return [{ id: 'martial_020' }]
  if (stageId.includes('martial')) return [{ id: 'martial_017' }]
  if (stageId.includes('fragment')) return [{ id: 'martial_009' }]
  return [{ id: 'martial_006' }]
}

export function getCoopBossMartialIds(...sources: any[]) {
  return getCoopBossMartials(...sources).map((martial) => martial.id)
}

function getCoopUnitPlaybackId(unit: CoopBattleUnitLike | undefined) {
  return String(unit?.instanceId ?? unit?.instance_id ?? unit?.id ?? '').trim()
}

function getActionPlaybackType(action: CoopFallbackActionLike) {
  const rawType = action.actionType || action.type || (action.martialInstanceId || action.martialId || action.martial_id ? 'use_martial' : 'meditate')
  return rawType === 'skip' ? 'meditate' : rawType
}

export function buildCoopFallbackTurnPlayback({
  round,
  actions,
  playerUnits,
  enemyUnits,
  bossMartialIds = ['martial_006'],
  bossMartials,
}: CoopFallbackTurnPlaybackInput) {
  const playbackActions: any[] = []
  const damages: any[] = []
  const hpChanges: any[] = []

  actions.forEach((action) => {
    const actionType = getActionPlaybackType(action)
    const martialId = action.martialInstanceId || action.martialId || action.martial_id
    const actorId = String(action.actorHeroInstanceId ?? action.actor_id ?? action.actorId ?? '').trim()
    const targetId = String(action.targetHeroInstanceId ?? action.target_id ?? action.targetId ?? '').trim()
    const damage = Number(action.damage ?? 0)
    const healing = Number(action.healing ?? 0)

    if (!actorId || actionType === 'meditate') {
      return
    }

    playbackActions.push({
      round,
      actor_id: actorId,
      hero_id: actorId,
      action_type: actionType,
      martial_id: actionType === 'use_martial' ? martialId : undefined,
      target_id: targetId || undefined,
    })

    if (targetId && damage > 0) {
      damages.push({
        actor_id: actorId,
        target_id: targetId,
        damage,
        martial_id: actionType === 'use_martial' ? martialId : undefined,
      })
      const target = [...playerUnits, ...enemyUnits].find((unit) => getCoopUnitPlaybackId(unit) === targetId)
      if (target) {
        hpChanges.push({
          hero_id: targetId,
          current_hp: Math.max(0, Number(target.hp ?? 0) - damage),
          max_hp: Number(target.maxHp ?? target.hp ?? 0),
          delta: -damage,
        })
      }
    }

    if (targetId && healing > 0) {
      damages.push({
        actor_id: actorId,
        target_id: targetId,
        damage: -healing,
        martial_id: actionType === 'use_martial' ? martialId : undefined,
      })
    }
  })

  const boss = enemyUnits.find((unit) => Number(unit.hp ?? 0) > 0) || enemyUnits[0]
  const playerTarget = playerUnits.find((unit) => Number(unit.hp ?? 0) > 0) || playerUnits[0]
  const bossId = getCoopUnitPlaybackId(boss)
  const playerTargetId = getCoopUnitPlaybackId(playerTarget)

  if (boss && playerTarget && bossId && playerTargetId) {
    const bossMartial = bossMartials?.[0] || (bossMartialIds[0] ? { id: bossMartialIds[0] } : undefined)
    const bossMartialId = bossMartial?.id || 'martial_006'
    const bossDamage = Math.max(1, Math.floor(Number(boss.atk || 0) * 1.15 * (200 / (200 + Math.max(0, Number(playerTarget.def || 0))))))

    playbackActions.push({
      round,
      actor_id: bossId,
      hero_id: bossId,
      action_type: 'use_martial',
      martial_id: bossMartialId,
      martial_name: bossMartial?.name,
      target_id: playerTargetId,
    })
    damages.push({
      actor_id: bossId,
      target_id: playerTargetId,
      damage: bossDamage,
      martial_id: bossMartialId,
      martial_name: bossMartial?.name,
    })
    hpChanges.push({
      hero_id: playerTargetId,
      current_hp: Math.max(0, Number(playerTarget.hp ?? 0) - bossDamage),
      max_hp: Number(playerTarget.maxHp ?? playerTarget.hp ?? 0),
      delta: -bossDamage,
    })
  }

  return {
    turn: round,
    actions: playbackActions,
    damages,
    hp_changes: hpChanges,
  }
}
