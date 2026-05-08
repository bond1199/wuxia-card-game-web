export type CoopRoomStatus = 'waiting' | 'in_progress' | 'cleared' | 'expired'

export interface CoopRoomListActionInput {
  id: number | string
  status: CoopRoomStatus
  currentMembers: number
  maxMembers: number
  creatorId?: string
  creatorName?: string
  memberIds?: string[]
}

export type CoopRoomListActionKind =
  | 'selected'
  | 'owner'
  | 'member'
  | 'joining'
  | 'full'
  | 'closed'
  | 'joinable'

export interface CoopRoomListActionState {
  kind: CoopRoomListActionKind
  label: string
  canJoin: boolean
  disabled: boolean
}

export interface CoopRoomBattleActionState {
  label: string
  hint: string
  canChallenge: boolean
  canJoin: boolean
  disabled: boolean
}

export function normalizeCoopPlayerId(value: unknown) {
  return String(value ?? '').trim()
}

export function getCoopRoomCreatorId(data: any) {
  const directCreatorId = normalizeCoopPlayerId(
    data?.creator_id ??
      data?.creatorId ??
      data?.owner_id ??
      data?.ownerId ??
      data?.host_id ??
      data?.hostId ??
      data?.created_by ??
      data?.createdBy,
  )

  if (directCreatorId) {
    return directCreatorId
  }

  const ownerMember = [data?.members, data?.list]
    .filter(Array.isArray)
    .flat()
    .find((member: any) => Boolean(member?.is_owner ?? member?.is_creator ?? member?.host))

  return ownerMember ? getMemberId(ownerMember) : ''
}

function getMemberId(data: any) {
  return normalizeCoopPlayerId(
    data?.player_id ??
      data?.playerId ??
      data?.user_id ??
      data?.userId ??
      data?.openid ??
      data?.open_id ??
      data?.id ??
      data,
  )
}

export function getCoopRoomMemberIds(data: any) {
  const rawLists = [
    data?.member_ids,
    data?.memberIds,
    data?.player_ids,
    data?.playerIds,
    data?.members,
    data?.list,
  ]

  const ids = new Set<string>()
  rawLists.forEach((rawList) => {
    if (!Array.isArray(rawList)) {
      return
    }

    rawList.forEach((entry) => {
      const id = getMemberId(entry)
      if (id) {
        ids.add(id)
      }
    })
  })

  const creatorId = getCoopRoomCreatorId(data)
  if (creatorId) {
    ids.add(creatorId)
  }

  return Array.from(ids)
}

export function isCoopRoomOwner(room: Pick<CoopRoomListActionInput, 'creatorId'>, currentPlayerId: unknown) {
  const playerId = normalizeCoopPlayerId(currentPlayerId)
  return Boolean(playerId && normalizeCoopPlayerId(room.creatorId) === playerId)
}

export function isCoopRoomMember(room: Pick<CoopRoomListActionInput, 'creatorId' | 'memberIds'>, currentPlayerId: unknown) {
  const playerId = normalizeCoopPlayerId(currentPlayerId)
  if (!playerId) {
    return false
  }

  return isCoopRoomOwner(room, playerId) || Boolean(room.memberIds?.some((memberId) => normalizeCoopPlayerId(memberId) === playerId))
}

export function getCoopRoomCreatorLabel(
  room: Pick<CoopRoomListActionInput, 'creatorId' | 'creatorName'>,
  currentPlayerId: unknown,
) {
  if (isCoopRoomOwner(room, currentPlayerId)) {
    return '我'
  }

  return room.creatorName || '房主未署名'
}

export function formatCoopRoomSubtitle(
  room: Pick<CoopRoomListActionInput, 'creatorId' | 'creatorName'>,
  currentPlayerId: unknown,
) {
  return `房主 ${getCoopRoomCreatorLabel(room, currentPlayerId)}`
}

export function getCoopRoomMemberReady(data: any) {
  if (typeof data?.ready === 'boolean') {
    return data.ready
  }

  if (typeof data?.is_ready === 'boolean') {
    return data.is_ready
  }

  const readyStatus = normalizeCoopPlayerId(data?.readyStatus ?? data?.ready_status)
  if (readyStatus) {
    return readyStatus === 'ready'
  }

  return normalizeCoopPlayerId(data?.status) === 'ready'
}

export function shouldShowCoopRoomDetailLoading({
  hasActiveDisplayRoom,
  backgroundRefresh,
}: {
  hasActiveDisplayRoom: boolean
  backgroundRefresh: boolean
}) {
  return !backgroundRefresh || !hasActiveDisplayRoom
}

export function isNonFatalCoopEnterBattleError(response: any) {
  const message = normalizeCoopPlayerId(response?.msg ?? response?.message ?? response?.error)
  if (!message) {
    return false
  }

  return (
    message.includes('房间未在战斗中') ||
    message.includes('not in battle') ||
    message.includes('not in progress')
  )
}

export function getCoopRoomListActionState({
  room,
  currentPlayerId,
  isSelected,
  joiningRoomId,
}: {
  room: CoopRoomListActionInput
  currentPlayerId: unknown
  isSelected: boolean
  joiningRoomId: number | string | null
}): CoopRoomListActionState {
  if (isSelected) {
    return { kind: 'selected', label: '当前房间', canJoin: false, disabled: true }
  }

  if (isCoopRoomOwner(room, currentPlayerId)) {
    return { kind: 'owner', label: '进入房间', canJoin: false, disabled: false }
  }

  if (isCoopRoomMember(room, currentPlayerId)) {
    return { kind: 'member', label: '进入房间', canJoin: false, disabled: false }
  }

  if (normalizeCoopPlayerId(joiningRoomId) === normalizeCoopPlayerId(room.id)) {
    return { kind: 'joining', label: '加入中...', canJoin: false, disabled: true }
  }

  if (room.status === 'cleared' || room.status === 'expired') {
    return { kind: 'closed', label: room.status === 'cleared' ? '已击破' : '已结束', canJoin: false, disabled: true }
  }

  if (room.currentMembers >= room.maxMembers) {
    return { kind: 'full', label: '已满员', canJoin: false, disabled: true }
  }

  return { kind: 'joinable', label: '加入房间', canJoin: true, disabled: false }
}

export function getCoopRoomBattleActionState({
  room,
  currentPlayerId,
  selfReady,
  enteringRoomId,
  joiningRoomId,
}: {
  room: CoopRoomListActionInput
  currentPlayerId: unknown
  selfReady?: boolean
  enteringRoomId: number | string | null
  joiningRoomId: number | string | null
}): CoopRoomBattleActionState {
  if (room.status === 'cleared' || room.status === 'expired') {
    return {
      label: room.status === 'cleared' ? '首领已击破' : '房间已结束',
      hint: room.status === 'cleared' ? '本轮讨伐已经结算，可查看贡献排行。' : '房间已过期，无法继续挑战。',
      canChallenge: false,
      canJoin: false,
      disabled: true,
    }
  }

  const playerInRoom = isCoopRoomMember(room, currentPlayerId)
  const isEntering = normalizeCoopPlayerId(enteringRoomId) === normalizeCoopPlayerId(room.id)
  const isJoining = normalizeCoopPlayerId(joiningRoomId) === normalizeCoopPlayerId(room.id)

  if (!playerInRoom) {
    const canJoin = room.status === 'waiting' && room.currentMembers < room.maxMembers

    return {
      label: isJoining ? '加入中...' : canJoin ? '加入房间' : '暂不可加入',
      hint: canJoin ? '先加入房间，随后即可单人或协同挑战首领。' : '房间已进入战斗或人数已满，可查看战况。',
      canChallenge: false,
      canJoin,
      disabled: isJoining || !canJoin,
    }
  }

  if (isEntering) {
    return {
      label: '进入中...',
      hint: '正在踏入攻坚战场。',
      canChallenge: false,
      canJoin: false,
      disabled: true,
    }
  }

  if (room.status === 'in_progress') {
    return {
      label: '继续挑战',
      hint: 'Boss 血量共享，进入后会接着当前战况继续攻坚。',
      canChallenge: true,
      canJoin: false,
      disabled: false,
    }
  }

  return {
    label: selfReady === false ? '整备并挑战' : '挑战首领',
    hint:
      room.currentMembers <= 1
        ? '1 人也可以开战；同伴稍后加入时会继续共享 Boss 血量与贡献结算。'
        : '成员无需满员即可开战，所有人共享 Boss 血量与贡献结算。',
    canChallenge: true,
    canJoin: false,
    disabled: false,
  }
}
