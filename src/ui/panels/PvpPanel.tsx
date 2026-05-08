/**
 * PVP 天梯对战面板
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { wsManager, WsEventType } from '../../net/websocket'
import { rankApi, deckApi } from '../../net/api'
import './PvpPanel.css'

// 段位数据
interface RankTier {
  id: number
  name: string
  icon: string
  minScore: number
  maxScore: number
  color: string
}

const RANK_TIERS: RankTier[] = [
  { id: 1, name: '青铜', icon: '🥉', minScore: 0, maxScore: 999, color: '#CD7F32' },
  { id: 2, name: '白银', icon: '🥈', minScore: 1000, maxScore: 1999, color: '#C0C0C0' },
  { id: 3, name: '黄金', icon: '🥇', minScore: 2000, maxScore: 2999, color: '#FFD700' },
  { id: 4, name: '铂金', icon: '💎', minScore: 3000, maxScore: 3999, color: '#E5E4E2' },
  { id: 5, name: '钻石', icon: '💠', minScore: 4000, maxScore: 4999, color: '#B9F2FF' },
  { id: 6, name: '大师', icon: '👑', minScore: 5000, maxScore: 5999, color: '#9932CC' },
  { id: 7, name: '王者', icon: '🏆', minScore: 6000, maxScore: 99999, color: '#FF8C00' },
]

// 对手数据
interface Opponent {
  id: string
  name: string
  avatar: string
  tier: number
  score: number
  power: number
  winRate: number
}

// 匹配成功消息
interface MatchFoundData {
  room_id: string
  opponent_id: string
  opponent_name?: string
  opponent_rank: number
  opponent_deck: {
    hero_ids: string[]
    martial_assignment: Record<string, string[]>
  }
}

// 排行榜玩家
interface RankPlayer {
  player_id: string
  name: string
  avatar: string
  score: number
  rank: number
  tier: number
}

function extractNumericHeroId(rawId: string): number | null {
  if (!rawId) return null

  if (/^\d+$/.test(rawId)) {
    return parseInt(rawId, 10)
  }

  const lastPart = rawId.includes(':') ? rawId.split(':').pop() || rawId : rawId
  const heroMatch = lastPart.match(/hero_(\d+)/)
  if (heroMatch) {
    return parseInt(heroMatch[1], 10)
  }

  const numberMatch = lastPart.match(/(\d+)/)
  return numberMatch ? parseInt(numberMatch[1], 10) : null
}

function selectPvpDeckPayload(data: any) {
  return data?.pvp_deck || data?.default_deck || data || {}
}

function sanitizeDeckHeroIds(heroIds: unknown[]): string[] {
  return (heroIds || [])
    .map((heroId) => String(heroId || '').trim())
    .filter((heroId) => heroId.length > 0)
}

function sanitizeDeckMartialAssignment(martialAssignment: Record<string, unknown> | undefined) {
  const result: Record<string, string[]> = {}

  Object.entries(martialAssignment || {}).forEach(([heroId, martials]) => {
    const normalizedHeroId = String(heroId || '').trim()
    if (!normalizedHeroId || !Array.isArray(martials)) {
      return
    }

    const normalizedMartials = martials
      .map((martialId) => String(martialId || '').trim())
      .filter((martialId) => martialId.length > 0)

    if (normalizedMartials.length > 0) {
      result[normalizedHeroId] = normalizedMartials
    }
  })

  return result
}

function normalizeDeckFormation(deck: any) {
  const slots = (deck?.hero_ids || []).map((id: string) => extractNumericHeroId(String(id)))
  while (slots.length < 3) {
    slots.push(null)
  }
  const martialAssignment: Record<string, string[]> = {}
  const rawMartialAssignment = deck?.martial_assignment || {}

  Object.entries(rawMartialAssignment).forEach(([heroId, martials]) => {
    const numericHeroId = extractNumericHeroId(String(heroId))
    if (numericHeroId !== null) {
      martialAssignment[String(numericHeroId)] = Array.isArray(martials)
        ? martials.map((martialId) => String(martialId))
        : []
    }
  })

  return {
    slots,
    martialAssignment,
    name: deck?.name || 'PVP阵容',
  }
}

export default function PvpPanel() {
  const navigate = useNavigate()
  const { player, heroes, formation, setFormation, isLoggedIn, _hydrated, token, connectionState } = useGameStore()
  
  const [isMatching, setIsMatching] = useState(false)
  const [matchedRoom, setMatchedRoom] = useState<MatchFoundData | null>(null)
  const [activeTab, setActiveTab] = useState<'match' | 'rank'>('match')
  const [rankList, setRankList] = useState<RankPlayer[]>([])
  const [playerRank, setPlayerRank] = useState<number>(0)
  const [playerScore, setPlayerScore] = useState<number>(0)
  const [playerBestScore, setPlayerBestScore] = useState<number>(0)
  const [isConnecting, setIsConnecting] = useState(false)
  
  // 匹配超时计时器
  const matchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const MATCH_TIMEOUT = 30000 // 30 秒超时

  // 使用 ref 跟踪匹配状态，避免闭包问题
  const isMatchedRef = useRef(false)

  // 获取玩家段位
  const getPlayerTier = (score: number): RankTier => {
    for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
      if (score >= RANK_TIERS[i].minScore) {
        return RANK_TIERS[i]
      }
    }
    return RANK_TIERS[0]
  }

  // 清除匹配超时计时器
  const clearMatchTimeout = useCallback(() => {
    if (matchTimeoutRef.current) {
      clearTimeout(matchTimeoutRef.current)
      matchTimeoutRef.current = null
    }
  }, [])

  // 发送匹配请求
  const handleStartMatch = useCallback(async () => {
    if (!player || isMatching) return

    // 优先使用后端返回的 pvp_deck 快照
    let heroIDs: string[] = []
    let martialMap: Record<string, string[]> = {}

    try {
      const deckRes: any = await deckApi.get()
      if (deckRes?.code === 0 && deckRes?.data) {
        const deck = selectPvpDeckPayload(deckRes.data)
        heroIDs = sanitizeDeckHeroIds(deck?.hero_ids || [])
        martialMap = sanitizeDeckMartialAssignment(deck?.martial_assignment)
      }
    } catch (err) {
      console.warn('[PVP] 读取 pvp_deck 失败，回退到本地阵容:', err)
    }

    if (heroIDs.length === 0) {
      formation.slots.forEach((heroId) => {
        if (!heroId) return

        const heroIdStr = String(heroId)
        heroIDs.push(heroIdStr)

        if (formation.martialAssignment) {
          if (formation.martialAssignment[heroIdStr]) {
            martialMap[heroIdStr] = formation.martialAssignment[heroIdStr]
          } else {
            const paddedId = heroIdStr.padStart(3, '0')
            if (formation.martialAssignment[paddedId]) {
              martialMap[heroIdStr] = formation.martialAssignment[paddedId]
            }
          }
        }

        if (!martialMap[heroIdStr]) {
          const hero = heroes.find(h => h.id === heroId)
          if (hero) {
            martialMap[heroIdStr] = (hero.martials || []).map(m => String(m))
          }
        }
      })
    }

    if (heroIDs.length === 0) {
      alert('请先在阵容编辑中设置出战侠客！')
      navigate('/deck')
      return
    }

    // 检查 WebSocket 连接状态
    if (!wsManager.isConnected) {
      // 未连接，尝试连接
      if (token && connectionState !== 'connecting' && connectionState !== 'reconnecting') {
        console.log('[PVP] WebSocket 未连接，尝试连接...')
        setIsConnecting(true)
        wsManager.connect(token)
        
        // 等待连接成功后再匹配（最多等待 5 秒）
        const maxWait = 5000
        const startTime = Date.now()
        while (!wsManager.isConnected && Date.now() - startTime < maxWait) {
          await new Promise(resolve => setTimeout(resolve, 100))
        }
        
        if (!wsManager.isConnected) {
          setIsConnecting(false)
          console.error('[PVP] WebSocket 连接超时')
          alert('网络连接失败，请刷新页面后重试')
          return
        }
        setIsConnecting(false)
      } else {
        console.error('[PVP] WebSocket 未连接，无法匹配')
        alert('网络连接异常，请稍后重试')
        return
      }
    }

    setIsMatching(true)

    // 段位计算公式：floor(score / 100) + 1，范围 0-19
    // 0分=无段位(0), 1-99=青铜III(1), 100-199=青铜II(2), ..., 1800+=宗师(19)
    const rank = Math.floor(playerScore / 100)
    const matchData = {
      rank: rank,
      score: playerScore,
      hero_ids: heroIDs,
      martial_assignment: martialMap
    }
    
    console.log('[PVP] 发送匹配请求:', matchData)

    // 发送匹配请求
    wsManager.send({
      type: 'match_request',
      data: matchData
    }).then(() => {
      console.log('[PVP] 匹配请求已发送')
      
      // 启动前端匹配超时计时器
      clearMatchTimeout()
      matchTimeoutRef.current = setTimeout(() => {
        console.log('[PVP] 前端匹配超时（30秒）')
        setIsMatching(false)
        alert('匹配超时，请重新匹配')
      }, MATCH_TIMEOUT)
    }).catch((err) => {
      console.error('[PVP] 匹配请求发送失败:', err)
      setIsMatching(false)
      alert('论剑传讯失败，请重试')
    })
  }, [player, isMatching, formation, heroes, playerScore, token, connectionState, clearMatchTimeout])

  // 取消匹配
  const handleCancelMatch = useCallback(() => {
    clearMatchTimeout()
    isMatchedRef.current = false // 重置匹配状态
    wsManager.send({ type: 'match_cancel', data: {} })
    setIsMatching(false)
  }, [clearMatchTimeout])

  // 确认战斗
  const handleConfirmBattle = useCallback(() => {
    if (matchedRoom) {
      // 发送房间准备就绪，等待 room_info 后再跳转
      wsManager.send({
        type: 'room_ready',
        data: { room_id: matchedRoom.room_id }
      }).then(() => {
        console.log('[PVP] room_ready 已发送，等待 room_info...')
      }).catch((err) => {
        console.error('[PVP] room_ready 发送失败:', err)
      })
      // 不立即跳转，等待 room_info 事件
    }
  }, [matchedRoom])

  // 监听 WebSocket 消息
  useEffect(() => {
    // 匹配成功 - 监听后端 match_found 事件
    const unsubMatchFound = wsManager.on('match_found', (data: MatchFoundData) => {
      console.log('[PVP] ★ 收到匹配成功事件:', data)
      isMatchedRef.current = true // 先标记，避免超时事件触发
      clearMatchTimeout() // 清除前端超时计时器
      setIsMatching(false)
      setMatchedRoom(data)
    })

    // 房间信息 - 收到后跳转到战斗页面
    const unsubRoomInfo = wsManager.on('room_info', (data: any) => {
      console.log('[PVP] ★ 收到房间信息事件:', data)
      // 保存房间信息到 localStorage（BattlePanel 会读取）
      localStorage.setItem('pvpRoomInfo', JSON.stringify(data))
      // 跳转到战斗页面
      navigate('/battle/pvp')
    })

    // 匹配超时 - 后端事件（作为补充确认）
    const unsubMatchTimeout = wsManager.on('match_timeout', () => {
      console.log('[PVP] ★ 收到匹配超时事件, isMatchedRef.current:', isMatchedRef.current)
      clearMatchTimeout()
      setIsMatching(false)
      // 只有在没有匹配到对手时才提示
      if (!isMatchedRef.current) {
        console.log('[PVP] 显示超时提示')
        alert('匹配超时，请重新匹配')
      } else {
        console.log('[PVP] 已匹配成功，忽略超时事件')
      }
    })

    // 匹配错误
    const unsubMatchError = wsManager.on('error', (data: any) => {
      console.error('[PVP] 匹配错误:', data)
      clearMatchTimeout()
      setIsMatching(false)
      alert('匹配失败: ' + (data.message || '未知错误'))
    })

    // 连接状态变化
    const unsubConnect = wsManager.on('net:connected' as WsEventType, () => {
      console.log('[PVP] WebSocket 已连接')
      setIsConnecting(false)
    })

    const unsubDisconnect = wsManager.on('net:disconnected' as WsEventType, () => {
      console.log('[PVP] WebSocket 已断开')
      setIsConnecting(false)
      clearMatchTimeout()
      setIsMatching(false)
    })

    return () => {
      unsubMatchFound()
      unsubRoomInfo()
      unsubMatchTimeout()
      unsubMatchError()
      unsubConnect()
      unsubDisconnect()
      clearMatchTimeout()
    }
  }, [navigate, matchedRoom, clearMatchTimeout])

  // 获取玩家自己的 PVP 排名与积分
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return

    rankApi.getPlayerRank('pvp').then((res: any) => {
      if (res.code === 0 && res.data) {
        const nextScore = Number(res.data.score ?? res.data.pvp_score ?? 0)
        setPlayerRank(Number(res.data.rank ?? 0))
        setPlayerScore(nextScore)
        setPlayerBestScore(Number(res.data.best_score ?? res.data.highest_score ?? nextScore))
      }
    }).catch((error) => {
      console.error('[PVP] 获取玩家排名失败:', error)
    })
  }, [_hydrated, isLoggedIn])

  // 加载阵容数据 - 从后端获取最新阵容
  useEffect(() => {
    if (!_hydrated || !isLoggedIn || !token) return

    // 从后端获取阵容数据
    deckApi.get().then((res: any) => {
      if (res.code === 0 && res.data) {
        const deck = selectPvpDeckPayload(res.data)
        const normalized = normalizeDeckFormation(deck)

        // 更新 store 中的阵容数据
        setFormation({
          slots: normalized.slots,
          name: normalized.name,
          martialAssignment: normalized.martialAssignment
        })
        console.log('[PVP] 阵容数据已加载:', normalized.slots, 'martialAssignment:', normalized.martialAssignment)
      }
    }).catch((err) => {
      console.error('[PVP] 加载阵容失败:', err)
    })
  }, [_hydrated, isLoggedIn, token, setFormation])

  // 获取排行榜 - 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    if (activeTab === 'rank') {
      // 调用 API 获取 PVP 排行榜
      rankApi.getRankList('pvp', 1, 20).then((res: any) => {
        if (res.code === 0 && res.data) {
          const list = (res.data.list || []).map((p: any, index: number) => ({
            player_id: p.player_id || String(index),
            name: p.name || '江湖高手',
            avatar: p.avatar || '🥷',
            score: p.score || p.pvp_score || 0,
            rank: p.rank || index + 1,
            tier: Math.floor((p.score || p.pvp_score || 0) / 1000)
          }))
          setRankList(list)
        }
      }).catch(() => {
        setRankList([])
      })
    }
  }, [activeTab, _hydrated, isLoggedIn])

  const currentTier = getPlayerTier(playerScore)
  const nextTier = RANK_TIERS[RANK_TIERS.indexOf(currentTier) + 1]
  const progress = nextTier 
    ? ((playerScore - currentTier.minScore) / (nextTier.minScore - currentTier.minScore)) * 100
    : 100

  return (
    <div className="pvp-panel">
      <div className="pvp-header">
        <div className="back-btn" onClick={() => navigate('/main')}>←</div>
        <div className="header-title">🏆 天梯对战</div>
        <div className="rank-badge">第{playerRank || '--'}名</div>
      </div>

      {/* 段位展示 */}
      <div className="rank-display">
        <div className="rank-icon" style={{ background: `linear-gradient(135deg, ${currentTier.color}, #FFD700)` }}>
          {currentTier.icon}
        </div>
        <div className="rank-name" style={{ color: currentTier.color }}>{currentTier.name}</div>
        <div className="rank-stars">⭐ {playerScore} 分</div>
        {nextTier && (
          <div className="rank-progress">
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-text">距离 {nextTier.name} 还需 {nextTier.minScore - playerScore} 分</div>
          </div>
        )}
      </div>

      {/* Tab 切换 */}
      <div className="pvp-tabs">
        <div className={`pvp-tab ${activeTab === 'match' ? 'active' : ''}`} onClick={() => setActiveTab('match')}>
          匹配对手
        </div>
        <div className={`pvp-tab ${activeTab === 'rank' ? 'active' : ''}`} onClick={() => setActiveTab('rank')}>
          排行榜
        </div>
      </div>

      {/* 匹配区域 */}
      {activeTab === 'match' && (
        <div className="match-section">
          {!matchedRoom ? (
            <>
              <div className="match-info">
                <div className="info-item">
                  <span className="info-label">当前段位</span>
                  <span className="info-value">{currentTier.icon} {currentTier.name}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">历史最高</span>
                  <span className="info-value">{getPlayerTier(playerBestScore || playerScore).icon} {getPlayerTier(playerBestScore || playerScore).name}</span>
                </div>
              </div>
              
              {isMatching ? (
                <button className="match-btn matching" onClick={handleCancelMatch}>
                  取消匹配
                </button>
              ) : (
                <button className="match-btn" onClick={handleStartMatch}>
                  开始匹配
                </button>
              )}
              
              {isMatching && (
                <div className="matching-animation">
                  <div className="match-circle" />
                  <div className="match-text">正在为你寻找对手...</div>
                </div>
              )}
            </>
          ) : (
            <div className="opponent-card">
              <div className="opponent-header">匹配到对手</div>
              <div className="opponent-info">
                <div className="opponent-avatar">🥷</div>
                <div className="opponent-name">{matchedRoom.opponent_name || `对手 ${matchedRoom.opponent_id.slice(0, 6)}`}</div>
                <div className="opponent-tier">
                  {getPlayerTier(matchedRoom.opponent_rank).icon} {getPlayerTier(matchedRoom.opponent_rank).name}
                </div>
              </div>
              <div className="opponent-stats">
                <div className="stat-item">
                  <span className="stat-label">段位分</span>
                  <span className="stat-value">{matchedRoom.opponent_rank}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">侠客数</span>
                  <span className="stat-value">{matchedRoom.opponent_deck.hero_ids.length}</span>
                </div>
              </div>
              <div className="opponent-actions">
                <button className="btn btn-dark" onClick={() => setMatchedRoom(null)}>换一批</button>
                <button className="btn btn-gold" onClick={handleConfirmBattle}>应战</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 排行榜区域 */}
      {activeTab === 'rank' && (
        <div className="rank-section">
          <div className="rank-list">
            {rankList.map((p, index) => (
              <div key={p.player_id} className={`rank-item ${index < 3 ? 'top-three' : ''}`}>
                <div className="rank-index">{index + 1}</div>
                <div className="rank-avatar">{p.avatar}</div>
                <div className="rank-info">
                  <div className="rank-player-name">{p.name}</div>
                  <div className="rank-player-tier">
                    {getPlayerTier(p.score).icon} {getPlayerTier(p.score).name} · {p.score}分
                  </div>
                </div>
                <div className="rank-power">{p.score}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
