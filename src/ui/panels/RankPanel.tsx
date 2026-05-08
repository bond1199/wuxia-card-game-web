/**
 * 排行榜面板
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { rankApi } from '../../net/api'
import { useGameStore } from '../../store/gameStore'
import './RankPanel.css'

type RankType = 'power' | 'arena' | 'wealth'

interface RankPlayer {
  rank: number
  name: string
  avatar: string
  level: number
  value: number
}

interface CurrentPlayerRank {
  rank: number | null
  name: string
  avatar: string
  level: number
  value: number
}

const RANK_TYPES: Array<{ key: RankType; label: string; icon: string; apiType: string }> = [
  { key: 'power', label: '战力榜', icon: '⚔️', apiType: 'power' },
  { key: 'arena', label: '天梯榜', icon: '🏆', apiType: 'pvp' },
  { key: 'wealth', label: '财富榜', icon: '💰', apiType: 'wealth' },
]

function getAvatarText(name: string, avatar?: string) {
  if (avatar && avatar.length <= 4 && !avatar.startsWith('http') && !avatar.startsWith('/')) {
    return avatar
  }

  return name?.trim().charAt(0) || '侠'
}

function pickRankValue(data: any, rankType: RankType) {
  if (rankType === 'arena') {
    return Number(data?.score ?? data?.pvp_score ?? data?.value ?? 0)
  }

  if (rankType === 'wealth') {
    return Number(data?.wealth ?? data?.gold ?? data?.diamond ?? data?.value ?? 0)
  }

  return Number(data?.power ?? data?.combat_power ?? data?.value ?? 0)
}

function normalizeRankPlayer(data: any, index: number, rankType: RankType): RankPlayer {
  const name = data?.name || data?.player_name || '江湖侠客'

  return {
    rank: Number(data?.rank ?? index + 1),
    name,
    avatar: getAvatarText(name, data?.avatar),
    level: Number(data?.level ?? 1),
    value: pickRankValue(data, rankType),
  }
}

function normalizeCurrentPlayer(data: any, fallback: CurrentPlayerRank, rankType: RankType): CurrentPlayerRank {
  if (!data) {
    return fallback
  }

  const name = data?.name || data?.player_name || fallback.name

  return {
    rank: data?.rank !== undefined && data?.rank !== null ? Number(data.rank) : fallback.rank,
    name,
    avatar: getAvatarText(name, data?.avatar || fallback.avatar),
    level: Number(data?.level ?? fallback.level),
    value: pickRankValue(data, rankType) || fallback.value,
  }
}

export default function RankPanel() {
  const navigate = useNavigate()
  const { player, isLoggedIn, _hydrated } = useGameStore()
  const [activeRankType, setActiveRankType] = useState<RankType>('power')
  const [rankings, setRankings] = useState<RankPlayer[]>([])
  const [currentPlayer, setCurrentPlayer] = useState<CurrentPlayerRank>({
    rank: null,
    name: player?.displayName || player?.name || '江湖客',
    avatar: getAvatarText(player?.displayName || player?.name || '江湖客', player?.avatar),
    level: player?.level || 1,
    value: 0,
  })
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const currentType = useMemo(
    () => RANK_TYPES.find((type) => type.key === activeRankType) || RANK_TYPES[0],
    [activeRankType],
  )

  useEffect(() => {
    setCurrentPlayer((prev) => ({
      ...prev,
      name: player?.displayName || player?.name || prev.name,
      avatar: getAvatarText(player?.displayName || player?.name || prev.name, player?.avatar),
      level: player?.level || prev.level,
      value: activeRankType === 'wealth'
        ? Number(player?.gold || 0)
        : activeRankType === 'arena'
          ? prev.value
          : Number(player?.level || prev.value || 0),
    }))
  }, [player, activeRankType])

  useEffect(() => {
    if (!_hydrated || !isLoggedIn) {
      return
    }

    setIsLoading(true)
    setLoadError(null)

    Promise.all([
      rankApi.getRankList(currentType.apiType, 1, 20),
      rankApi.getPlayerRank(currentType.apiType).catch(() => null),
    ]).then(([listRes, playerRes]: any) => {
      if (listRes?.code === 0 && listRes?.data) {
        const list = (listRes.data.list || listRes.data.items || listRes.data.rankings || []).map((entry: any, index: number) =>
          normalizeRankPlayer(entry, index, activeRankType),
        )
        setRankings(list)
      } else {
        setRankings([])
      }

      setCurrentPlayer((prev) =>
        normalizeCurrentPlayer(playerRes?.code === 0 ? playerRes.data : null, prev, activeRankType),
      )
    }).catch((error: any) => {
      setRankings([])
      setLoadError(error?.message || '榜单暂未送达')
    }).finally(() => {
      setIsLoading(false)
    })
  }, [_hydrated, isLoggedIn, currentType.apiType, activeRankType])

  const formatValue = (val: number, type: RankType) => {
    if (type === 'wealth') {
      if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`
      if (val >= 1000) return `${(val / 1000).toFixed(0)}K`
    }

    if (val >= 10000) return `${(val / 10000).toFixed(1)}W`
    if (val >= 1000) return `${(val / 1000).toFixed(1)}K`
    return String(val)
  }

  const getRankIcon = (rank: number) => {
    if (rank === 1) return '🥇'
    if (rank === 2) return '🥈'
    if (rank === 3) return '🥉'
    return rank
  }

  const topThree = rankings.slice(0, 3)

  return (
    <div className="rank-panel">
      <div className="rank-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">📊 排行榜</div>
        <div style={{ width: 60 }}></div>
      </div>

      <div className="rank-types">
        {RANK_TYPES.map((type) => (
          <div
            key={type.key}
            className={`rank-type ${activeRankType === type.key ? 'active' : ''}`}
            onClick={() => setActiveRankType(type.key)}
          >
            <span className="type-icon">{type.icon}</span>
            <span className="type-label">{type.label}</span>
          </div>
        ))}
      </div>

      <div className="top-three">
        {topThree.length > 0 ? topThree.map((entry, index) => (
          <div key={`${entry.rank}-${entry.name}`} className={`top-player rank-${index + 1}`}>
            <div className="top-icon">{getRankIcon(entry.rank)}</div>
            <div className="top-avatar">{entry.avatar}</div>
            <div className="top-name">{entry.name}</div>
            <div className="top-value">
              {activeRankType === 'power'
                ? `${formatValue(entry.value, 'power')} 战力`
                : activeRankType === 'arena'
                  ? `${entry.value} 分`
                  : `💰 ${formatValue(entry.value, 'wealth')}`}
            </div>
          </div>
        )) : (
          <div className="rank-state">榜单暂未张贴</div>
        )}
      </div>

      <div className="rank-list">
        <div className="list-header">
          <span>排名</span>
          <span>玩家</span>
          <span>{activeRankType === 'power' ? '战力' : activeRankType === 'arena' ? '段位分' : '财富'}</span>
        </div>

        {isLoading ? <div className="rank-state">榜单整理中...</div> : null}
        {!isLoading && loadError ? <div className="rank-state">{loadError}</div> : null}

        {!isLoading && !loadError ? rankings.map((entry) => (
          <div key={`${entry.rank}-${entry.name}`} className="rank-item">
            <div className="item-rank">
              {entry.rank <= 3 ? (
                <span className={`medal medal-${entry.rank}`}>{getRankIcon(entry.rank)}</span>
              ) : (
                <span>{entry.rank}</span>
              )}
            </div>
            <div className="item-player">
              <div className="player-avatar">{entry.avatar}</div>
              <div className="player-info">
                <div className="player-name">{entry.name}</div>
                <div className="player-level">Lv.{entry.level}</div>
              </div>
            </div>
            <div className="item-value">
              {activeRankType === 'arena' ? entry.value.toString() : formatValue(entry.value, activeRankType)}
            </div>
          </div>
        )) : null}

        <div className="current-player">
          <div className="item-rank">{currentPlayer.rank ?? '--'}</div>
          <div className="item-player">
            <div className="player-avatar">{currentPlayer.avatar}</div>
            <div className="player-info">
              <div className="player-name">{currentPlayer.name}</div>
              <div className="player-level">Lv.{currentPlayer.level}</div>
            </div>
          </div>
          <div className="item-value">
            {activeRankType === 'arena' ? currentPlayer.value.toString() : formatValue(currentPlayer.value, activeRankType)}
          </div>
        </div>
      </div>
    </div>
  )
}
