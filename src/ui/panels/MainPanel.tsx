import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { playerApi, activityApi } from '../../net/api'
import { wsManager } from '../../net/websocket'
import { getBattleRoutePath, isBattleInProgress } from '../../utils/battle'
import './MainPanel.css'

export default function MainPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, activity, setSignIn, setDailyTasks, logout, addToast, battle } = useGameStore()
  const activeBattlePath = isBattleInProgress(battle) ? getBattleRoutePath(battle) : null
  const activeBattleLabel = battle.battleType === 'pvp' ? '实时对战' : '副本战斗'
  const activeBattleRound = battle.turn || battle.round || 1

  // 处理退出登录
  const handleLogout = () => {
    if (confirm('确定要退出登录吗？')) {
      // 断开 WebSocket
      wsManager.disconnect()
      // 清除登录状态
      logout()
      // 跳转登录页
      navigate('/login')
      addToast({ message: '已退出登录', type: 'info' })
    }
  }

  // 刷新玩家数据
  useEffect(() => {
    const refreshPlayerData = async () => {
      try {
        const [playerRes, tasksRes] = await Promise.all([
          playerApi.getInfo().catch(() => null),
          activityApi.getDailyTasks().catch(() => null)
        ])

        if (playerRes?.data) {
          setPlayer(playerRes.data)
        }

        if (tasksRes?.data) {
          setSignIn(tasksRes.data.signed || false, tasksRes.data.sign_day || 0)
          setDailyTasks(tasksRes.data.tasks || [])
        }
      } catch (err) {
        console.error('刷新玩家数据失败:', err)
      }
    }

    refreshPlayerData()

    // 每30秒刷新一次玩家数��
    const interval = setInterval(refreshPlayerData, 30000)
    return () => clearInterval(interval)
  }, [setPlayer, setSignIn, setDailyTasks])
  
  return (
    <div className="main-panel">
      {/* 背景场景 */}
      <div className="scene-container">
        <div className="sky"></div>
        <div className="stars">
          {Array.from({ length: 60 }).map((_, i) => (
            <div 
              key={i}
              className="star"
              style={{
                width: `${Math.random() * 2 + 1}px`,
                height: `${Math.random() * 2 + 1}px`,
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 2}s`
              }}
            />
          ))}
        </div>
        <div className="moon"></div>
        <div className="mountains">
          <div className="mountain-layer mountain-far"></div>
          <div className="mountain-layer mountain-mid"></div>
          <div className="mountain-layer mountain-near"></div>
        </div>
        <div className="mist"></div>
      </div>
      
      {/* 主内容 */}
      <div className="main-content">
        {/* 顶部信息栏 */}
        <div className="top-bar">
          <div className="player-info">
            <div className="avatar">⚔️</div>
            <div className="player-detail">
              <div className="player-name">{player?.name || '侠客'}</div>
              <div className="player-level">Lv.{player?.level || 1}</div>
            </div>
          </div>
          <div className="resources">
            <div className="resource-item">
              <span className="resource-icon">💎</span>
              <span className="resource-value">{player?.diamond?.toLocaleString() || 0}</span>
            </div>
            <div className="resource-item">
              <span className="resource-icon">💰</span>
              <span className="resource-value">{player?.gold?.toLocaleString() || 0}</span>
            </div>
            <div className="resource-item">
              <span className="resource-icon">⚡</span>
              <span className="resource-value">{player?.stamina || 0}/{player?.maxStamina || 150}</span>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout} title="退出登录">
            🚪
          </button>
        </div>

        {activeBattlePath && (
          <div className="resume-battle-banner" onClick={() => navigate(activeBattlePath)}>
            <div className="resume-battle-copy">
              <div className="resume-battle-title">未完成战斗仍在继续</div>
              <div className="resume-battle-desc">
                {activeBattleLabel}，当前第 {activeBattleRound} 回合，点击可直接返回战场
              </div>
            </div>
            <button
              className="resume-battle-btn"
              onClick={(event) => {
                event.stopPropagation()
                navigate(activeBattlePath)
              }}
            >
              继续战斗
            </button>
          </div>
        )}
        
        {/* 功能按钮区 */}
        <div className="function-area">
          <div className="function-grid">
            <FunctionBtn icon="🏯" name="侠客阁" to="/hero" hasNew />
            <FunctionBtn icon="📜" name="武功阁" to="/martial" />
            <FunctionBtn icon="⚔️" name="阵容" to="/deck" />
            <FunctionBtn icon="🎁" name="抽卡" to="/gacha" highlight hasNew />
            <FunctionBtn icon="🏪" name="商店" to="/shop" />
            <FunctionBtn icon="🏯" name="帮派" to="/guild" />
          </div>
        </div>
        
        {/* 战斗快捷入口 - 测试用 */}
        <div className="battle-quick-entry">
          <div className="quick-title">⚔️ 战斗测试</div>
          <div className="quick-buttons">
            <button 
              className="quick-btn pve"
              onClick={() => navigate(activeBattlePath || '/battle/pve')}
            >
              <span className="btn-icon">🗺️</span>
              <span className="btn-text">{activeBattlePath ? '继续' : 'PVE'}</span>
              <span className="btn-desc">{activeBattlePath ? '未完成战斗' : '副本战斗'}</span>
            </button>
            <button 
              className="quick-btn pvp"
              onClick={() => navigate('/pvp')}
            >
              <span className="btn-icon">⚔️</span>
              <span className="btn-text">PVP</span>
              <span className="btn-desc">实时对战</span>
            </button>
          </div>
        </div>
        
        {/* 底部导航 */}
        <div className="bottom-nav">
          <NavTab icon="🏠" name="主页" active />
          <NavTab icon="🗺️" name="副本" to="/dungeon" />
          <NavTab icon="🎉" name="活动" to="/activity" />
          <NavTab icon="⚔️" name="战斗" to={activeBattlePath || '/battle'} />
        </div>
      </div>
    </div>
  )
}

function FunctionBtn({ icon, name, to, highlight, hasNew }: {
  icon: string
  name: string
  to?: string
  highlight?: boolean
  hasNew?: boolean
}) {
  const navigate = useNavigate()
  
  return (
    <div 
      className={`function-btn ${highlight ? 'highlight' : ''}`}
      onClick={() => to && navigate(to)}
    >
      {hasNew && <div className="red-dot"></div>}
      <span className="btn-icon">{icon}</span>
      <span className="btn-name">{name}</span>
    </div>
  )
}

function NavTab({ icon, name, to, active }: {
  icon: string
  name: string
  to?: string
  active?: boolean
}) {
  const navigate = useNavigate()
  
  return (
    <div 
      className={`nav-item ${active ? 'active' : ''}`}
      onClick={() => to && navigate(to)}
    >
      <span className="nav-icon">{icon}</span>
      <span className="nav-text">{name}</span>
    </div>
  )
}
