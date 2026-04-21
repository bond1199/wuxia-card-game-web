/**
 * 排行榜面板
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './RankPanel.css'

// 排行榜玩家数据
interface RankPlayer {
  rank: number
  name: string
  avatar: string
  level: number
  power: number
  value: number // 战力/财富等数值
  title?: string
}

const MOCK_RANKINGS: Record<string, RankPlayer[]> = {
  power: [
    { rank: 1, name: '江湖盟主', avatar: '👑', level: 58, power: 128500, value: 128500 },
    { rank: 2, name: '华山剑圣', avatar: '⚔️', level: 55, power: 115200, value: 115200 },
    { rank: 3, name: '明教教主', avatar: '🔥', level: 54, power: 108900, value: 108900 },
    { rank: 4, name: '少林方丈', avatar: '🙏', level: 52, power: 98500, value: 98500 },
    { rank: 5, name: '逍遥派主', avatar: '🌸', level: 51, power: 92000, value: 92000 },
    { rank: 6, name: '峨眉师太', avatar: '🗡️', level: 50, power: 88000, value: 88000 },
    { rank: 7, name: '武当掌门', avatar: '☯️', level: 49, power: 85000, value: 85000 },
    { rank: 8, name: '江湖小虾', avatar: '🦐', level: 45, power: 72000, value: 72000 },
  ],
  arena: [
    { rank: 1, name: '天梯王者', avatar: '🏆', level: 56, power: 0, value: 2500 },
    { rank: 2, name: '竞技达人', avatar: '⚔️', level: 54, power: 0, value: 2350 },
    { rank: 3, name: '战斗天才', avatar: '🎯', level: 52, power: 0, value: 2200 },
    { rank: 4, name: '武林高手', avatar: '💪', level: 50, power: 0, value: 2050 },
    { rank: 5, name: '江湖新星', avatar: '⭐', level: 48, power: 0, value: 1900 },
  ],
  wealth: [
    { rank: 1, name: '富甲天下', avatar: '💰', level: 60, power: 0, value: 15800000 },
    { rank: 2, name: '江湖富豪', avatar: '💎', level: 58, power: 0, value: 12500000 },
    { rank: 3, name: '金银满屋', avatar: '🏠', level: 55, power: 0, value: 9800000 },
    { rank: 4, name: '日进斗金', avatar: '📈', level: 52, power: 0, value: 7500000 },
    { rank: 5, name: '腰缠万贯', avatar: '💵', level: 50, power: 0, value: 5200000 },
  ],
}

export default function RankPanel() {
  const navigate = useNavigate()
  const [activeRankType, setActiveRankType] = useState<'power' | 'arena' | 'wealth'>('power')

  const rankTypes = [
    { key: 'power', label: '战力榜', icon: '⚔️' },
    { key: 'arena', label: '天梯榜', icon: '🏆' },
    { key: 'wealth', label: '财富榜', icon: '💰' },
  ]

  const rankings = MOCK_RANKINGS[activeRankType] || []
  const currentPlayer = { rank: 18, name: '你的昵称', avatar: '🧑', level: 42, power: 65000, value: 65000 }

  const formatValue = (val: number, type: string) => {
    if (type === 'wealth') {
      if (val >= 1000000) return (val / 1000000).toFixed(1) + 'M'
      if (val >= 1000) return (val / 1000).toFixed(0) + 'K'
    }
    if (val >= 10000) return (val / 10000).toFixed(1) + 'W'
    if (val >= 1000) return (val / 1000).toFixed(1) + 'K'
    return val.toString()
  }

  const getRankIcon = (rank: number) => {
    if (rank === 1) return '🥇'
    if (rank === 2) return '🥈'
    if (rank === 3) return '🥉'
    return rank
  }

  return (
    <div className="rank-panel">
      <div className="rank-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">📊 排行榜</div>
        <div style={{ width: 60 }}></div>
      </div>

      {/* 排行榜类型 Tab */}
      <div className="rank-types">
        {rankTypes.map(type => (
          <div
            key={type.key}
            className={`rank-type ${activeRankType === type.key ? 'active' : ''}`}
            onClick={() => setActiveRankType(type.key as any)}
          >
            <span className="type-icon">{type.icon}</span>
            <span className="type-label">{type.label}</span>
          </div>
        ))}
      </div>

      {/* Top 3 展示 */}
      <div className="top-three">
        {rankings.slice(0, 3).map((player, index) => (
          <div key={player.rank} className={`top-player rank-${index + 1}`}>
            <div className="top-icon">{getRankIcon(player.rank)}</div>
            <div className="top-avatar">{player.avatar}</div>
            <div className="top-name">{player.name}</div>
            <div className="top-value">
              {activeRankType === 'power' ? formatValue(player.value, 'power') + ' 战力' :
               activeRankType === 'arena' ? player.value + ' 分' :
               '💰 ' + formatValue(player.value, 'wealth')}
            </div>
          </div>
        ))}
      </div>

      {/* 排行榜列表 */}
      <div className="rank-list">
        <div className="list-header">
          <span>排名</span>
          <span>玩家</span>
          <span>{activeRankType === 'power' ? '战力' : activeRankType === 'arena' ? '段位分' : '财富'}</span>
        </div>
        {rankings.map(player => (
          <div key={player.rank} className="rank-item">
            <div className="item-rank">
              {player.rank <= 3 ? (
                <span className={`medal medal-${player.rank}`}>{getRankIcon(player.rank)}</span>
              ) : (
                <span>{player.rank}</span>
              )}
            </div>
            <div className="item-player">
              <div className="player-avatar">{player.avatar}</div>
              <div className="player-info">
                <div className="player-name">{player.name}</div>
                <div className="player-level">Lv.{player.level}</div>
              </div>
            </div>
            <div className="item-value">
              {activeRankType === 'power' ? formatValue(player.value, 'power') :
               activeRankType === 'arena' ? player.value.toString() :
               formatValue(player.value, 'wealth')}
            </div>
          </div>
        ))}

        {/* 当前玩家 */}
        <div className="current-player">
          <div className="item-rank">{currentPlayer.rank}</div>
          <div className="item-player">
            <div className="player-avatar">{currentPlayer.avatar}</div>
            <div className="player-info">
              <div className="player-name">{currentPlayer.name}</div>
              <div className="player-level">Lv.{currentPlayer.level}</div>
            </div>
          </div>
          <div className="item-value">{formatValue(currentPlayer.value, activeRankType)}</div>
        </div>
      </div>
    </div>
  )
}