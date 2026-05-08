/**
 * 组队副本大厅
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LIMITED_DUNGEONS } from '../../config/dungeonConfig'
import { coopApi } from '../../net/api'
import { useGameStore } from '../../store/gameStore'
import { formatRewardDisplay, resolveRewardText } from '../../utils/rewardDisplay'
import {
  formatCoopRoomSubtitle,
  getCoopRoomBattleActionState,
  getCoopRoomCreatorId,
  getCoopRoomMemberReady,
  getCoopRoomListActionState,
  getCoopRoomMemberIds,
  isNonFatalCoopEnterBattleError,
  isCoopRoomMember,
  normalizeCoopPlayerId,
  shouldShowCoopRoomDetailLoading,
  type CoopRoomStatus,
} from './coopRoomState'
import './CoopPanel.css'

interface CoopRouteState {
  roomId?: number | string
  stageId?: number | string
}

interface CoopBossOption {
  stageId: number | string
  name: string
  subtitle: string
  desc: string
  unlockLevel: number
  recommendedPower: number
  rewardHint: string
}

interface CoopRoomMember {
  id: number | string
  name: string
  avatar: string
  damage: number
  ready: boolean
  status: string
  isOwner: boolean
  isSelf: boolean
}

interface CoopDamageEntry {
  id: number | string
  name: string
  damage: number
  contribution?: number
  rank: number
}

interface CoopRoomSummary {
  id: number | string
  stageId: number | string
  bossName: string
  status: CoopRoomStatus
  currentMembers: number
  maxMembers: number
  bossCurrentHp: number
  bossMaxHp: number
  creatorId: string
  creatorName: string
  memberIds: string[]
  remainingText: string
}

interface CoopRoomDetail extends CoopRoomSummary {
  bossPhase: number
  bossShield: number
  members: CoopRoomMember[]
  rewardHint: string
  resultHint: string
}

type CoopLobbyTab = 'rooms' | 'create'

const LOCAL_COOP_ROOM_IDS_KEY = 'wuxia-local-coop-room-ids'

function readLocalCoopRoomIds() {
  try {
    const raw = window.localStorage.getItem(LOCAL_COOP_ROOM_IDS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.map(normalizeCoopPlayerId).filter(Boolean) : []
  } catch {
    return []
  }
}

function writeLocalCoopRoomIds(roomIds: string[]) {
  window.localStorage.setItem(LOCAL_COOP_ROOM_IDS_KEY, JSON.stringify(Array.from(new Set(roomIds))))
}

function forgetLocalCoopRoom(roomId: number | string) {
  const normalizedRoomId = normalizeCoopPlayerId(roomId)
  if (!normalizedRoomId) {
    return []
  }

  const nextRoomIds = readLocalCoopRoomIds().filter((id) => id !== normalizedRoomId)
  writeLocalCoopRoomIds(nextRoomIds)
  return nextRoomIds
}

const FALLBACK_BOSS_OPTIONS: CoopBossOption[] = LIMITED_DUNGEONS.map((dungeon) => ({
  stageId: dungeon.battleStageId,
  name: dungeon.title,
  subtitle: dungeon.subtitle,
  desc: dungeon.desc,
  unlockLevel: dungeon.unlockLevel,
  recommendedPower: dungeon.recommendedPower,
  rewardHint: dungeon.rewards.map((reward) => resolveRewardText(reward.value)).join(' · ') || '副本奖励待揭晓',
}))

function normalizeRoomStatus(value: unknown): CoopRoomStatus {
  const status = String(value || '').toLowerCase()

  if (status === 'in_progress' || status === 'fighting' || status === 'active') {
    return 'in_progress'
  }

  if (status === 'cleared' || status === 'completed' || status === 'success') {
    return 'cleared'
  }

  if (status === 'expired' || status === 'failed' || status === 'closed') {
    return 'expired'
  }

  return 'waiting'
}

function formatRemainingText(value: unknown) {
  if (typeof value === 'string' && value.trim()) {
    return value
  }

  const numeric = Number(value ?? NaN)
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return '时限未定'
  }

  const targetMs = numeric > 1e12 ? numeric : numeric * 1000
  const diff = Math.max(0, targetMs - Date.now())

  if (diff === 0) {
    return '即将结算'
  }

  const hours = Math.floor(diff / (60 * 60 * 1000))
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000))

  if (hours > 24) {
    const days = Math.floor(hours / 24)
    return `${days} 天 ${hours % 24} 时`
  }

  return `${hours} 时 ${minutes} 分`
}

function formatRewardHint(raw: any, fallback: string) {
  if (Array.isArray(raw)) {
    const labels = raw.map((entry) => formatRewardDisplay(entry)).filter(Boolean)
    return labels.length > 0 ? labels.join(' · ') : fallback
  }

  if (raw && typeof raw === 'object') {
    return formatRewardDisplay(raw) || fallback
  }

  return resolveRewardText(String(raw || fallback))
}

function normalizeBossOption(data: any, index: number): CoopBossOption | null {
  const stageId = data?.stage_id ?? data?.stageId ?? data?.boss_config_id ?? data?.bossConfigId ?? data?.id ?? data?.config_id

  if (stageId === undefined || stageId === null || stageId === '') {
    return null
  }

  return {
    stageId,
    name: data?.name || data?.boss_name || data?.title || `组队首领 ${index + 1}`,
    subtitle: data?.subtitle || data?.chapter || data?.tagline || '同破强敌 · 群侠合击',
    desc: data?.desc || data?.description || '多名侠客各自出战，共同消磨首领血量。',
    unlockLevel: Number(data?.unlock_level ?? data?.unlockLevel ?? data?.required_level ?? data?.requiredLevel ?? 1),
    recommendedPower: Number(data?.recommended_power ?? data?.recommendedPower ?? data?.power ?? 0),
    rewardHint: formatRewardHint(data?.reward_hint || data?.rewardHint || data?.reward, '贡献越高，奖赏越丰'),
  }
}

function extractBossOptions(data: any): CoopBossOption[] {
  const rawLists = [
    data?.bosses,
    data?.available_bosses,
    data?.templates,
    data?.stages,
  ]

  for (const rawList of rawLists) {
    if (Array.isArray(rawList)) {
      return rawList
        .map((entry, index) => normalizeBossOption(entry, index))
        .filter((entry): entry is CoopBossOption => Boolean(entry))
    }
  }

  return []
}

function normalizeRoomMember(data: any, currentPlayerId: string): CoopRoomMember {
  const id = data?.player_id ?? data?.id ?? data?.member_id ?? ''
  const normalizedId = normalizeCoopPlayerId(id)
  const ready = getCoopRoomMemberReady(data)

  return {
    id: normalizedId || `member-${Math.random()}`,
    name: data?.name || data?.player_name || data?.nick_name || '江湖同伴',
    avatar: data?.avatar || data?.icon || '🧑‍🤝‍🧑',
    damage: Number(data?.damage_dealt ?? data?.damage ?? 0),
    ready,
    status: data?.status || (ready ? 'ready' : 'waiting'),
    isOwner: Boolean(data?.is_owner ?? data?.is_creator ?? data?.host),
    isSelf: normalizedId !== '' && normalizedId === currentPlayerId,
  }
}

function normalizeRoomSummary(data: any): CoopRoomSummary | null {
  const id = data?.id ?? data?.room_id ?? data?.roomId

  if (id === undefined || id === null || id === '') {
    return null
  }

  return {
    id,
    stageId: data?.stage_id ?? data?.stageId ?? data?.boss_config_id ?? data?.bossConfigId ?? data?.config_id ?? id,
    bossName: data?.boss_name || data?.bossName || data?.name || '组队首领',
    status: normalizeRoomStatus(data?.status ?? data?.room_status ?? data?.roomStatus),
    currentMembers: Number(data?.current_members ?? data?.currentMembers ?? data?.member_count ?? data?.memberCount ?? data?.members?.length ?? 1),
    maxMembers: Number(data?.max_members ?? data?.maxMembers ?? data?.member_limit ?? data?.memberLimit ?? 3),
    bossCurrentHp: Number(data?.boss_current_hp ?? data?.bossCurrentHp ?? data?.current_hp ?? data?.currentHp ?? data?.bossHp ?? data?.boss_hp ?? 0),
    bossMaxHp: Number(data?.boss_max_hp ?? data?.bossMaxHp ?? data?.max_hp ?? data?.maxHp ?? data?.boss_total_hp ?? 0),
    creatorId: getCoopRoomCreatorId(data),
    creatorName: data?.creator_name || data?.creatorName || data?.owner_name || data?.ownerName || data?.host_name || data?.hostName || '房主未署名',
    memberIds: getCoopRoomMemberIds(data),
    remainingText: formatRemainingText(data?.expires_at ?? data?.expire_at ?? data?.remaining_time),
  }
}

function normalizeRoomDetail(
  roomData: any,
  bossStateData: any,
  resultData: any,
  currentPlayerId: string,
): CoopRoomDetail | null {
  const summary = normalizeRoomSummary({
    ...roomData,
    roomId: bossStateData?.room_id ?? bossStateData?.roomId ?? roomData?.room_id ?? roomData?.roomId ?? roomData?.id,
    status: bossStateData?.room_status ?? bossStateData?.roomStatus ?? roomData?.status,
    current_members: bossStateData?.member_count ?? bossStateData?.memberCount ?? roomData?.current_members,
    boss_current_hp: bossStateData?.boss_current_hp ?? bossStateData?.current_hp ?? bossStateData?.currentHp ?? roomData?.boss_current_hp,
    boss_max_hp: bossStateData?.boss_max_hp ?? bossStateData?.max_hp ?? bossStateData?.maxHp ?? roomData?.boss_max_hp,
  })

  if (!summary) {
    return null
  }

  const members = Array.isArray(roomData?.members)
    ? roomData.members.map((member: any) => normalizeRoomMember(member, currentPlayerId))
    : Array.isArray(roomData?.list)
      ? roomData.list.map((member: any) => normalizeRoomMember(member, currentPlayerId))
      : []

  return {
    ...summary,
    bossPhase: Number(bossStateData?.boss_phase ?? bossStateData?.phase ?? roomData?.boss_phase ?? 1),
    bossShield: Number(bossStateData?.boss_shield ?? bossStateData?.shield ?? roomData?.boss_shield ?? 0),
    members,
    rewardHint: formatRewardHint(roomData?.reward_hint || roomData?.reward || resultData?.reward_hint, '击杀后按贡献度分配赏格'),
    resultHint: resultData?.summary || resultData?.result_hint || '',
  }
}

function normalizeDamageEntry(data: any, index: number): CoopDamageEntry {
  return {
    id: data?.player_id ?? data?.id ?? `rank-${index + 1}`,
    name: data?.name || data?.player_name || '江湖侠客',
    damage: Number(data?.damage ?? data?.damage_dealt ?? 0),
    contribution: data?.contribution !== undefined ? Number(data.contribution) : undefined,
    rank: Number(data?.rank ?? index + 1),
  }
}

function extractRoomList(data: any): CoopRoomSummary[] {
  const rawLists = [
    data,
    data?.list,
    data?.rooms,
    data?.items,
  ]

  for (const rawList of rawLists) {
    if (Array.isArray(rawList)) {
      return rawList
        .map(normalizeRoomSummary)
        .filter((entry): entry is CoopRoomSummary => Boolean(entry))
    }
  }

  return []
}

export default function CoopPanel() {
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = (location.state as CoopRouteState | null) || null
  const { player, addToast } = useGameStore()
  const currentPlayerId = normalizeCoopPlayerId(player?.id || localStorage.getItem('playerId') || '')
  const currentPlayerName = normalizeCoopPlayerId(player?.displayName || player?.nickName || player?.name || '')
  const playerLevel = player?.level || 1

  const [bossOptions, setBossOptions] = useState<CoopBossOption[]>(FALLBACK_BOSS_OPTIONS)
  const [rooms, setRooms] = useState<CoopRoomSummary[]>([])
  const [roomListStatus, setRoomListStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [activeRoomId, setActiveRoomId] = useState<number | string | null>(routeState?.roomId ?? null)
  const [activeRoom, setActiveRoom] = useState<CoopRoomDetail | null>(null)
  const [roomDetailStatus, setRoomDetailStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [damageRanks, setDamageRanks] = useState<CoopDamageEntry[]>([])
  const [listError, setListError] = useState('')
  const [roomError, setRoomError] = useState('')
  const [creatingStageId, setCreatingStageId] = useState<number | string | null>(null)
  const [joiningRoomId, setJoiningRoomId] = useState<number | string | null>(null)
  const [leavingRoomId, setLeavingRoomId] = useState<number | string | null>(null)
  const [togglingReady, setTogglingReady] = useState(false)
  const [enteringRoomId, setEnteringRoomId] = useState<number | string | null>(null)
  const [lobbyTab, setLobbyTab] = useState<CoopLobbyTab>('rooms')
  const [localCoopRoomIds, setLocalCoopRoomIds] = useState<string[]>(readLocalCoopRoomIds)
  const activeRoomRef = useRef<CoopRoomDetail | null>(null)
  const activeRoomSummaryRef = useRef<CoopRoomSummary | null>(null)
  const roomsRef = useRef<CoopRoomSummary[]>([])

  const rememberLocalCoopRoom = useCallback((roomId: number | string) => {
    const normalizedRoomId = normalizeCoopPlayerId(roomId)
    if (!normalizedRoomId) {
      return
    }

    setLocalCoopRoomIds((prev) => {
      const next = Array.from(new Set([...prev, normalizedRoomId]))
      writeLocalCoopRoomIds(next)
      return next
    })
  }, [])

  const applyLocalRoomMembership = useCallback((room: CoopRoomSummary): CoopRoomSummary => {
    const roomId = normalizeCoopPlayerId(room.id)
    const isLocalRoom = roomId && localCoopRoomIds.includes(roomId)
    const creatorNameMatchesSelf = Boolean(currentPlayerName && normalizeCoopPlayerId(room.creatorName) === currentPlayerName)

    if ((!isLocalRoom && !creatorNameMatchesSelf) || !currentPlayerId) {
      return room
    }

    return {
      ...room,
      creatorId: room.creatorId || currentPlayerId,
      memberIds: Array.from(new Set([...(room.memberIds || []), currentPlayerId])),
    }
  }, [currentPlayerId, currentPlayerName, localCoopRoomIds])

  const activeRoomSummary = useMemo(
    () => rooms.find((room) => normalizeCoopPlayerId(room.id) === normalizeCoopPlayerId(activeRoomId)) || null,
    [activeRoomId, rooms],
  )
  const activeDisplayRoom = activeRoom || activeRoomSummary
  const activeActionRoom = useMemo(() => {
    if (!activeDisplayRoom || !currentPlayerId) {
      return activeDisplayRoom
    }

    const hasRemoteMembership = Boolean(activeDisplayRoom.creatorId || activeDisplayRoom.memberIds.length > 0)
    const isRememberedRoom = localCoopRoomIds.includes(normalizeCoopPlayerId(activeDisplayRoom.id))
    const creatorNameMatchesSelf = Boolean(currentPlayerName && normalizeCoopPlayerId(activeDisplayRoom.creatorName) === currentPlayerName)

    if (!isRememberedRoom && !creatorNameMatchesSelf && hasRemoteMembership) {
      return activeDisplayRoom
    }

    return {
      ...activeDisplayRoom,
      creatorId: activeDisplayRoom.creatorId || currentPlayerId,
      memberIds: Array.from(new Set([...(activeDisplayRoom.memberIds || []), currentPlayerId])),
    }
  }, [activeDisplayRoom, currentPlayerId, currentPlayerName, localCoopRoomIds])
  const activeSelfMember = useMemo(
    () => activeRoom?.members.find((member) => member.isSelf) || null,
    [activeRoom?.members],
  )
  const activeSelfInRoom = useMemo(
    () => Boolean(activeActionRoom && isCoopRoomMember(activeActionRoom, currentPlayerId)),
    [activeActionRoom, currentPlayerId],
  )
  const activeSelfIsOwner = useMemo(
    () => Boolean(activeActionRoom && normalizeCoopPlayerId(activeActionRoom.creatorId) === currentPlayerId),
    [activeActionRoom, currentPlayerId],
  )
  const activeBattleAction = activeActionRoom
    ? getCoopRoomBattleActionState({
      room: activeActionRoom,
      currentPlayerId,
      selfReady: activeSelfInRoom ? activeSelfMember?.ready ?? false : undefined,
      enteringRoomId,
      joiningRoomId,
    })
    : null

  useEffect(() => {
    activeRoomRef.current = activeRoom
  }, [activeRoom])

  useEffect(() => {
    activeRoomSummaryRef.current = activeRoomSummary
  }, [activeRoomSummary])

  useEffect(() => {
    roomsRef.current = rooms
  }, [rooms])

  const loadRoomList = useCallback(async () => {
    setRoomListStatus('loading')
    setListError('')

    try {
      const res: any = await coopApi.getRoomList()
      if (res?.code === 0) {
        setRooms(extractRoomList(res.data).map(applyLocalRoomMembership))
        const remoteBossOptions = extractBossOptions(res.data)
        if (remoteBossOptions.length > 0) {
          setBossOptions(remoteBossOptions)
        }
        setRoomListStatus('ready')
        return
      }

      throw new Error(res?.msg || '组队房间暂未送达')
    } catch (error: any) {
      setRooms([])
      setRoomListStatus('error')
      setListError(error?.msg || error?.message || '组队房间暂未送达')
    }
  }, [applyLocalRoomMembership])

  const loadRoomDetail = useCallback(async (
    roomId: number | string,
    options?: {
      backgroundRefresh?: boolean
    },
  ) => {
    const backgroundRefresh = options?.backgroundRefresh ?? false
    const hasVisibleRoom = Boolean(activeRoomRef.current || activeRoomSummaryRef.current)

    if (shouldShowCoopRoomDetailLoading({
      hasActiveDisplayRoom: hasVisibleRoom,
      backgroundRefresh,
    })) {
      setRoomDetailStatus('loading')
    }

    if (!backgroundRefresh) {
      setRoomError('')
    }

    try {
      const [roomRes, bossRes, rankRes, resultRes]: any[] = await Promise.all([
        coopApi.getRoomInfo(roomId),
        coopApi.getBossState(roomId).catch(() => null),
        coopApi.getDamageRank(roomId).catch(() => null),
        coopApi.getBattleResult(roomId).catch(() => null),
      ])

      const fallbackRoom = roomsRef.current.find((room) => normalizeCoopPlayerId(room.id) === normalizeCoopPlayerId(roomId))
      const roomData = roomRes?.code === 0 && roomRes?.data
        ? roomRes.data
        : fallbackRoom || { id: roomId, roomId }
      const bossData = bossRes?.code === 0 ? bossRes.data : null

      if (!roomData && !bossData) {
        throw new Error(roomRes?.msg || '房间战报暂未送达')
      }

      const detail = normalizeRoomDetail(
        applyLocalRoomMembership(normalizeRoomSummary(roomData) || roomData),
        bossData,
        resultRes?.code === 0 ? resultRes.data : null,
        currentPlayerId,
      )

      if (!detail) {
        throw new Error('房间战报暂未送达')
      }

      setActiveRoom(detail)
      setDamageRanks(
        Array.isArray(rankRes?.data?.list)
          ? rankRes.data.list.map((entry: any, index: number) => normalizeDamageEntry(entry, index))
          : Array.isArray(rankRes?.data?.rankings)
            ? rankRes.data.rankings.map((entry: any, index: number) => normalizeDamageEntry(entry, index))
            : [],
      )
      setRoomDetailStatus('ready')
      setRoomError('')
    } catch (error: any) {
      const nextError = error?.msg || error?.message || '房间战报暂未送达'

      if (backgroundRefresh && hasVisibleRoom) {
        setRoomError(nextError)
        return
      }

      setActiveRoom(null)
      setDamageRanks([])
      setRoomDetailStatus('error')
      setRoomError(nextError)
    }
  }, [applyLocalRoomMembership, currentPlayerId])

  useEffect(() => {
    void loadRoomList()
  }, [loadRoomList])

  useEffect(() => {
    if (routeState?.roomId) {
      setActiveRoomId(routeState.roomId)
    }
  }, [routeState?.roomId])

  useEffect(() => {
    if (!activeRoomId) {
      return
    }

    void loadRoomDetail(activeRoomId)
  }, [activeRoomId, loadRoomDetail])

  useEffect(() => {
    if (!activeRoomId) {
      return
    }

    const timer = window.setInterval(() => {
      void loadRoomDetail(activeRoomId, { backgroundRefresh: true })
    }, 8000)

    return () => window.clearInterval(timer)
  }, [activeRoomId, loadRoomDetail])

  const handleCreateRoom = async (boss: CoopBossOption) => {
    if (creatingStageId === boss.stageId) {
      return
    }

    if (playerLevel < boss.unlockLevel) {
      addToast({ message: `需达到 Lv.${boss.unlockLevel} 方可开启此局`, type: 'info' })
      return
    }

    setCreatingStageId(boss.stageId)
    try {
      const res: any = await coopApi.createRoom(boss.stageId)
      if (res?.code === 0) {
        const roomId = res.data?.room_id ?? res.data?.id ?? res.data?.room?.id
        addToast({ message: '房间已开启，快邀同伴入局', type: 'success' })
        await loadRoomList()
        setLobbyTab('rooms')
        if (roomId !== undefined && roomId !== null && roomId !== '') {
          rememberLocalCoopRoom(roomId)
          setActiveRoomId(roomId)
        }
      } else {
        addToast({ message: res?.msg || '创建房间失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '创建房间失败', type: 'error' })
    } finally {
      setCreatingStageId(null)
    }
  }

  const handleJoinRoom = async (room: CoopRoomSummary) => {
    if (normalizeCoopPlayerId(joiningRoomId) === normalizeCoopPlayerId(room.id)) {
      return
    }

    setJoiningRoomId(room.id)
    try {
      const res: any = await coopApi.joinRoom(room.id)
      if (res?.code === 0) {
        addToast({ message: '已加入房间', type: 'success' })
        rememberLocalCoopRoom(room.id)
        setActiveRoomId(room.id)
        await loadRoomList()
        await loadRoomDetail(room.id)
      } else {
        addToast({ message: res?.msg || '加入房间失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '加入房间失败', type: 'error' })
    } finally {
      setJoiningRoomId(null)
    }
  }

  const handleLeaveRoom = async () => {
    if (!activeRoomId || leavingRoomId === activeRoomId) {
      return
    }

    setLeavingRoomId(activeRoomId)
    try {
      const res: any = await coopApi.leaveRoom(activeRoomId)
      if (res?.code === 0) {
        const nextRoomIds = forgetLocalCoopRoom(activeRoomId)
        setLocalCoopRoomIds(nextRoomIds)
        addToast({ message: activeSelfIsOwner ? '房间已解散' : '已离开房间', type: 'info' })
        setActiveRoomId(null)
        setActiveRoom(null)
        setDamageRanks([])
        await loadRoomList()
      } else {
        addToast({ message: res?.msg || '离开房间失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '离开房间失败', type: 'error' })
    } finally {
      setLeavingRoomId(null)
    }
  }

  const handleToggleReady = async () => {
    if (!activeRoomId || togglingReady || !activeSelfMember) {
      return
    }

    setTogglingReady(true)
    try {
      const nextReady = !activeSelfMember.ready
      const res: any = await coopApi.setReady(activeRoomId, nextReady)
      if (res?.code === 0) {
        addToast({ message: nextReady ? '已整备阵容，待众人齐心' : '已取消准备', type: 'success' })
        await loadRoomDetail(activeRoomId)
        await loadRoomList()
      } else {
        addToast({ message: res?.msg || '准备状态更新失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '准备状态更新失败', type: 'error' })
    } finally {
      setTogglingReady(false)
    }
  }

  const handleEnterBattle = async () => {
    if (!activeRoomId || enteringRoomId === activeRoomId) {
      return
    }

    setEnteringRoomId(activeRoomId)
    try {
      if (activeDisplayRoom?.status === 'waiting' && activeSelfInRoom && !activeSelfMember?.ready) {
        const readyRes: any = await coopApi.setReady(activeRoomId, true)
        if (readyRes?.code !== 0) {
          throw new Error(readyRes?.msg || '整备状态更新失败')
        }
      }

      const res: any = await coopApi.enterBattle(activeRoomId)
      if (res?.code === 0 || isNonFatalCoopEnterBattleError(res)) {
        navigate('/battle/coop', {
          state: {
            roomId: activeRoomId,
            stageId: activeDisplayRoom?.stageId,
          },
        })
      } else {
        addToast({ message: res?.msg || '暂未能踏入攻坚战场', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '暂未能踏入攻坚战场', type: 'error' })
    } finally {
      setEnteringRoomId(null)
    }
  }

  const bossProgress = activeDisplayRoom && activeDisplayRoom.bossMaxHp > 0
    ? Math.max(0, Math.min(100, (activeDisplayRoom.bossCurrentHp / activeDisplayRoom.bossMaxHp) * 100))
    : 0
  const ownedOrJoinedRooms = rooms.filter((room) => isCoopRoomMember(room, currentPlayerId))
  const openRoomCount = rooms.filter((room) => room.status === 'waiting' && room.currentMembers < room.maxMembers).length
  const lobbyRoomsTitle = ownedOrJoinedRooms.length > 0 ? `我的房间 ${ownedOrJoinedRooms.length}` : `可加入 ${openRoomCount}`

  return (
    <div className="coop-panel">
      <div className="coop-header">
        <button className="coop-back-btn" type="button" onClick={() => navigate('/dungeon')}>
          ←
        </button>
        <div className="coop-header-copy">
          <div className="coop-header-kicker">攻坚大厅</div>
          <div className="coop-header-title">组队副本</div>
          <div className="coop-header-subtitle">群侠接力，共击首领，共分赏格</div>
        </div>
        <button className="coop-refresh-btn" type="button" onClick={() => void loadRoomList()}>
          刷新
        </button>
      </div>

      <div className="coop-scroll">
        <section className="coop-hero-card">
          <div>
            <div className="coop-kicker">当前概览</div>
            <div className="coop-title">
              {activeDisplayRoom ? activeDisplayRoom.bossName : '江湖同道正在集结'}
            </div>
            <div className="coop-desc">
              {activeDisplayRoom
                ? `房间 ${activeDisplayRoom.id} · ${activeDisplayRoom.currentMembers}/${activeDisplayRoom.maxMembers} 人 · ${activeDisplayRoom.remainingText}`
                : `现有 ${rooms.length} 个房间可供加入，创建新局后即可与同伴共削首领气血。`}
            </div>
          </div>
          <div className={`coop-status-pill status-${activeDisplayRoom?.status || 'waiting'}`}>
            {activeDisplayRoom
              ? activeDisplayRoom.status === 'waiting'
                ? '待整备'
                : activeDisplayRoom.status === 'in_progress'
                  ? '鏖战中'
                  : activeDisplayRoom.status === 'cleared'
                    ? '已击破'
                    : '已结束'
              : '大厅'}
          </div>
        </section>

        {activeRoomId ? (
          <section className="coop-section">
            <div className="coop-section-head">
              <div>
                <div className="coop-kicker">当前房间</div>
                <div className="coop-section-title">{activeDisplayRoom?.bossName || '正在调阅房间情报'}</div>
              </div>
              <button className="coop-text-btn" type="button" onClick={() => setActiveRoomId(null)}>
                返回大厅
              </button>
            </div>

            {roomDetailStatus === 'loading' ? <div className="coop-state-card">正在探查房间战况...</div> : null}
            {roomDetailStatus === 'error' && !activeDisplayRoom ? <div className="coop-state-card">{roomError}</div> : null}

            {activeDisplayRoom ? (
              <>
                {roomDetailStatus === 'error' ? (
                  <div className="coop-state-card">房间战报暂未送达，已使用列表信息展示。你仍可直接挑战首领。</div>
                ) : null}
                <div className="coop-boss-card">
                  <div className="coop-boss-topline">
                    <strong>{activeDisplayRoom.bossName}</strong>
                    <span>{activeDisplayRoom.remainingText}</span>
                  </div>
                  <div className="coop-boss-bar">
                    <div className="coop-boss-fill" style={{ width: `${bossProgress}%` }} />
                  </div>
                  <div className="coop-boss-meta">
                    <span>{`HP ${activeDisplayRoom.bossCurrentHp.toLocaleString()} / ${activeDisplayRoom.bossMaxHp.toLocaleString()}`}</span>
                    <span>{`阶段 ${activeRoom?.bossPhase ?? 1}`}</span>
                    <span>{`护盾 ${(activeRoom?.bossShield ?? 0).toLocaleString()}`}</span>
                  </div>
                  <div className="coop-boss-note">
                    {activeRoom?.resultHint || activeRoom?.rewardHint || '房间已建立，首领气血由全队共削，可单人先开战，也可等待同伴加入。'}
                  </div>
                </div>

                <div className="coop-action-panel">
                  {activeBattleAction ? <div className="coop-action-hint">{activeBattleAction.hint}</div> : null}
                  <div className="coop-room-actions">
                    <button
                      className="coop-primary-btn"
                      type="button"
                      onClick={() => {
                        if (!activeBattleAction) {
                          return
                        }
                        if (activeBattleAction.canJoin) {
                          void handleJoinRoom(activeDisplayRoom)
                          return
                        }
                        if (activeBattleAction.canChallenge) {
                          void handleEnterBattle()
                        }
                      }}
                      disabled={!activeBattleAction || activeBattleAction.disabled}
                    >
                      {activeBattleAction?.label || '挑战首领'}
                    </button>
                    {activeDisplayRoom.status === 'waiting' && activeSelfInRoom && activeSelfMember ? (
                      <button className="coop-secondary-btn" type="button" onClick={() => void handleToggleReady()} disabled={togglingReady}>
                        {togglingReady ? '提交中...' : activeSelfMember.ready ? '取消准备' : '准备就绪'}
                      </button>
                    ) : null}
                    <button className="coop-secondary-btn" type="button" onClick={() => activeRoomId && void loadRoomDetail(activeRoomId)}>
                      刷新战况
                    </button>
                    {activeSelfInRoom ? (
                      <button className="coop-secondary-btn warn" type="button" onClick={() => void handleLeaveRoom()} disabled={leavingRoomId === activeRoomId}>
                        {leavingRoomId === activeRoomId ? (activeSelfIsOwner ? '解散中...' : '离开中...') : activeSelfIsOwner ? '解散房间' : '离开房间'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {activeRoom ? (
                  <>
                    <div className="coop-card-grid">
                      {activeRoom.members.map((member) => (
                        <div key={member.id} className={`coop-member-card ${member.ready ? 'ready' : ''}`}>
                          <div className="coop-member-avatar">{member.avatar}</div>
                          <div className="coop-member-copy">
                            <div className="coop-member-name">
                              {member.name}
                              {member.isOwner ? <span className="coop-badge">房主</span> : null}
                              {member.isSelf ? <span className="coop-badge muted">我</span> : null}
                            </div>
                            <div className="coop-member-meta">
                              <span>{member.ready ? '已准备' : '待准备'}</span>
                              <span>{`伤害 ${member.damage.toLocaleString()}`}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="coop-section-head compact">
                      <div className="coop-section-title">伤害贡献榜</div>
                    </div>
                    {damageRanks.length === 0 ? (
                      <div className="coop-state-card">当前尚无贡献排行，待交锋开始后会实时结算。</div>
                    ) : (
                      <div className="coop-rank-list">
                        {damageRanks.map((entry) => (
                          <div key={`${entry.id}-${entry.rank}`} className="coop-rank-item">
                            <span className="coop-rank-no">{entry.rank}</span>
                            <span className="coop-rank-name">{entry.name}</span>
                            <span className="coop-rank-damage">{entry.damage.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : null}
              </>
            ) : null}
          </section>
        ) : null}

        {!activeRoomId ? (
        <div className="coop-lobby-tabs" role="tablist" aria-label="组队副本大厅">
          <button
            className={`coop-lobby-tab ${lobbyTab === 'rooms' ? 'active' : ''}`}
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'rooms'}
            onClick={() => setLobbyTab('rooms')}
          >
            <span>房间</span>
            <strong>{lobbyRoomsTitle}</strong>
          </button>
          <button
            className={`coop-lobby-tab ${lobbyTab === 'create' ? 'active' : ''}`}
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'create'}
            onClick={() => setLobbyTab('create')}
          >
            <span>创建</span>
            <strong>{`${bossOptions.length} 个首领`}</strong>
          </button>
        </div>
        ) : null}

        {!activeRoomId && lobbyTab === 'create' ? (
        <section className="coop-section">
          <div className="coop-section-head">
            <div>
              <div className="coop-kicker">创建房间</div>
              <div className="coop-section-title">选择攻坚首领</div>
            </div>
          </div>

          <div className="coop-create-grid">
            {bossOptions.map((boss) => (
              <div key={String(boss.stageId)} className="coop-create-card">
                <div className="coop-create-title">{boss.name}</div>
                <div className="coop-create-subtitle">{boss.subtitle}</div>
                <div className="coop-create-desc">{boss.desc}</div>
                <div className="coop-create-meta">
                  <span>{`Lv.${boss.unlockLevel}+`}</span>
                  <span>{`荐战 ${boss.recommendedPower}`}</span>
                </div>
                <div className="coop-create-reward">{boss.rewardHint}</div>
                <button
                  className="coop-primary-btn"
                  type="button"
                  onClick={() => void handleCreateRoom(boss)}
                  disabled={creatingStageId === boss.stageId}
                >
                  {creatingStageId === boss.stageId ? '创建中...' : '创建房间'}
                </button>
              </div>
            ))}
          </div>
        </section>
        ) : null}

        {!activeRoomId && lobbyTab === 'rooms' ? (
        <section className="coop-section">
          <div className="coop-section-head">
            <div>
              <div className="coop-kicker">房间列表</div>
              <div className="coop-section-title">江湖同伴正在攻坚</div>
            </div>
          </div>

          {roomListStatus === 'loading' ? <div className="coop-state-card">正在查探可加入的房间...</div> : null}
          {roomListStatus === 'error' ? <div className="coop-state-card">{listError}</div> : null}
          {roomListStatus === 'ready' && rooms.length === 0 ? <div className="coop-state-card">当前暂无房间，可先自行开局。</div> : null}

          {roomListStatus === 'ready' ? (
            <div className="coop-room-list">
              {rooms.map((room) => {
                const hpPercent = room.bossMaxHp > 0 ? Math.max(0, Math.min(100, (room.bossCurrentHp / room.bossMaxHp) * 100)) : 0
                const isSelected = normalizeCoopPlayerId(activeRoomId) === normalizeCoopPlayerId(room.id)
                const actionState = getCoopRoomListActionState({
                  room,
                  currentPlayerId,
                  isSelected,
                  joiningRoomId,
                })

                return (
                  <div key={String(room.id)} className={`coop-room-card ${isSelected ? 'selected' : ''} ${actionState.kind === 'owner' ? 'own-room' : ''} ${actionState.kind === 'member' ? 'joined-room' : ''}`}>
                    <div className="coop-room-topline">
                      <div>
                        <div className="coop-room-title">{room.bossName}</div>
                        <div className="coop-room-subtitle">{formatCoopRoomSubtitle(room, currentPlayerId)}</div>
                      </div>
                      <span className={`coop-status-chip status-${room.status}`}>
                        {room.status === 'waiting' ? '待整备' : room.status === 'in_progress' ? '鏖战中' : room.status === 'cleared' ? '已击破' : '已结束'}
                      </span>
                    </div>
                    <div className="coop-mini-bar">
                      <div className="coop-mini-fill" style={{ width: `${hpPercent}%` }} />
                    </div>
                    <div className="coop-room-meta">
                      <span>{`${room.currentMembers}/${room.maxMembers} 人`}</span>
                      <span>{room.remainingText}</span>
                      <span>{`HP ${room.bossCurrentHp.toLocaleString()}`}</span>
                    </div>
                    <div className="coop-room-actions">
                      <button className="coop-secondary-btn" type="button" onClick={() => setActiveRoomId(room.id)}>
                        {isSelected ? '查看中' : '查看房间'}
                      </button>
                      <button
                        className={`coop-primary-btn ${actionState.canJoin ? '' : 'ghost'}`}
                        type="button"
                        onClick={() => {
                          if (actionState.canJoin) {
                            void handleJoinRoom(room)
                          } else {
                            setActiveRoomId(room.id)
                          }
                        }}
                        disabled={actionState.disabled}
                      >
                        {actionState.label}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : null}
        </section>
        ) : null}
      </div>
    </div>
  )
}
