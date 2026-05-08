import {
  formatCoopRoomSubtitle,
  getCoopRoomBattleActionState,
  getCoopRoomCreatorLabel,
  getCoopRoomMemberReady,
  getCoopRoomListActionState,
  getCoopRoomMemberIds,
  isNonFatalCoopEnterBattleError,
  shouldShowCoopRoomDetailLoading,
  normalizeCoopPlayerId,
  type CoopRoomListActionInput,
} from './coopRoomState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

const ownCreatedRoom: CoopRoomListActionInput = {
  id: 'room-1',
  status: 'waiting',
  currentMembers: 1,
  maxMembers: 3,
  creatorId: 'player-001',
  creatorName: '房主未署名',
  memberIds: ['player-001'],
}

const ownerAction = getCoopRoomListActionState({
  room: ownCreatedRoom,
  currentPlayerId: 'player-001',
  isSelected: false,
  joiningRoomId: null,
})
assert(ownerAction.label !== '加入房间', 'own room should not show join button text')
assert(ownerAction.kind === 'owner', 'own created room should be classified as owner action')
assert(!ownerAction.canJoin, 'own created room should not be joinable')
assert(!ownerAction.disabled, 'own created room should still allow entering the room')

const selectedAction = getCoopRoomListActionState({
  room: { ...ownCreatedRoom, creatorId: 'other-player', memberIds: [] },
  currentPlayerId: 'player-001',
  isSelected: true,
  joiningRoomId: null,
})
assert(selectedAction.kind === 'selected', 'selected room should be classified as current room')
assert(selectedAction.label === '当前房间', 'selected room should show current-room text')
assert(!selectedAction.canJoin, 'selected room should not still expose join')

const joinableAction = getCoopRoomListActionState({
  room: { ...ownCreatedRoom, id: 'room-2', creatorId: 'other-player', memberIds: ['other-player'] },
  currentPlayerId: 'player-001',
  isSelected: false,
  joiningRoomId: null,
})
assert(joinableAction.kind === 'joinable', 'other waiting room with space should be joinable')
assert(joinableAction.label === '加入房间', 'joinable room should keep join text')
assert(joinableAction.canJoin, 'joinable room should call join API')

const locallyResolvedOwnerAction = getCoopRoomListActionState({
  room: {
    ...ownCreatedRoom,
    id: 'room-3',
    creatorId: 'player-001',
    creatorName: '黑鱼',
    memberIds: ['player-001'],
  },
  currentPlayerId: 'player-001',
  isSelected: false,
  joiningRoomId: null,
})
assert(locallyResolvedOwnerAction.kind === 'owner', 'locally resolved creatorName room should be owner action')
assert(locallyResolvedOwnerAction.label !== '加入房间', 'locally resolved owner room should not show join')

const soloBattleAction = getCoopRoomBattleActionState({
  room: ownCreatedRoom,
  currentPlayerId: 'player-001',
  selfReady: false,
  enteringRoomId: null,
  joiningRoomId: null,
})
assert(soloBattleAction.canChallenge, 'solo owner should be allowed to challenge boss')
assert(soloBattleAction.label === '整备并挑战', 'unready solo owner should get a clear prepare-and-challenge action')
assert(soloBattleAction.hint.includes('1 人也可以开战'), 'solo battle hint should explain one-player start')

const visitorBattleAction = getCoopRoomBattleActionState({
  room: { ...ownCreatedRoom, creatorId: 'other-player', memberIds: ['other-player'] },
  currentPlayerId: 'player-001',
  enteringRoomId: null,
  joiningRoomId: null,
})
assert(!visitorBattleAction.canChallenge, 'visitor should not challenge before joining')
assert(visitorBattleAction.canJoin, 'visitor should be able to join a waiting room with space')

const nestedMemberIds = getCoopRoomMemberIds({
  members: [{ player_id: 'player-001' }, { playerId: 2 }, { id: 'member-3' }],
})
assert(nestedMemberIds.includes('player-001'), 'member ids should support snake_case player_id')
assert(nestedMemberIds.includes('2'), 'member ids should support camelCase playerId')
assert(nestedMemberIds.includes('member-3'), 'member ids should support id fallback')

assert(normalizeCoopPlayerId(' player-001 ') === 'player-001', 'player id should be trimmed')
assert(getCoopRoomCreatorLabel(ownCreatedRoom, 'player-001') === '我', 'own room creator label should be 我')
assert(getCoopRoomMemberReady({ readyStatus: 'ready' }) === true, 'readyStatus should be recognized as ready')
assert(getCoopRoomMemberReady({ ready_status: 'not_ready' }) === false, 'ready_status should be recognized as not ready')
assert(
  formatCoopRoomSubtitle({ creatorId: 'player-001', creatorName: '黑鱼' }, 'player-001') === '房主 我',
  'room subtitle should only show owner label without room id',
)
assert(
  shouldShowCoopRoomDetailLoading({ hasActiveDisplayRoom: false, backgroundRefresh: false }) === true,
  'initial room detail load should show loading state',
)
assert(
  shouldShowCoopRoomDetailLoading({ hasActiveDisplayRoom: true, backgroundRefresh: true }) === false,
  'background refresh should keep existing room detail visible',
)
assert(
  isNonFatalCoopEnterBattleError({ code: 400, msg: '房间未在战斗中' }) === true,
  'room-not-in-battle enter response should be treated as a recoverable enter race',
)
assert(
  isNonFatalCoopEnterBattleError({ code: 400, msg: '房间不存在' }) === false,
  'missing room should remain a fatal enter response',
)
