import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useGameStore } from './store/gameStore'
import { wsManager } from './net/websocket'
import LoginPanel from './ui/panels/LoginPanel'
import MainPanel from './ui/panels/MainPanel'
import HeroPanel from './ui/panels/HeroPanel'
import {
  MartialPanel,
  DeckPanel,
  GachaPanel,
  BattlePanel,
  ShopPanel,
  PvpPanel,
	  GuildPanel,
	  DungeonPanel,
	  CoopPanel,
	  ActivityPanel,
	  RankPanel,
	  BagPanel
	} from './ui/panels/index.tsx'
import ToastContainer from './ui/components/Toast'
import ServiceUnavailableOverlay from './ui/components/ServiceUnavailableOverlay'
import './App.css'

function App() {
  const { isLoggedIn, _hydrated, token, connectionState, backendService } = useGameStore()
  const showServiceOverlay =
    _hydrated &&
    isLoggedIn &&
    !backendService.apiReachable &&
    connectionState !== 'connected'

  // 自动重连 WebSocket（已登录但未连接时）
  useEffect(() => {
    if (_hydrated && isLoggedIn && token) {
      // 检查 WebSocket 连接状态
      if (!wsManager.isConnected && connectionState === 'disconnected') {
        console.log('[App] WebSocket 未连接，尝试自动重连...')
        wsManager.connect(token)
      }
    }
  }, [_hydrated, isLoggedIn, token, connectionState])

  // 监听 WebSocket 断开事件，提示用户
  useEffect(() => {
    const handleDisconnect = () => {
      console.log('[App] WebSocket 已断开')
    }
    const handleReconnecting = () => {
      console.log('[App] WebSocket 正在重连...')
    }
    const handleConnected = () => {
      console.log('[App] WebSocket 已连接')
    }

    const unsub1 = wsManager.on('net:disconnected' as any, handleDisconnect)
    const unsub2 = wsManager.on('net:reconnecting' as any, handleReconnecting)
    const unsub3 = wsManager.on('net:connected' as any, handleConnected)

    return () => {
      unsub1()
      unsub2()
      unsub3()
    }
  }, [])

  // 数据还未从 localStorage 恢复时，显示加载中
  if (!_hydrated) {
    return (
      <div className="app-container" style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        background: '#0a0a1a',
        color: '#D4A843'
      }}>
        载入中...
      </div>
    )
  }

  return (
    <div className="app-container">
      <ToastContainer />
      <ServiceUnavailableOverlay
        visible={showServiceOverlay}
        connectionState={connectionState}
        onRetry={() => window.location.reload()}
      />
      <Routes>
        {!isLoggedIn ? (
          <>
            <Route path="/login" element={<LoginPanel />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<MainPanel />} />
            <Route path="/hero" element={<HeroPanel />} />
            <Route path="/martial" element={<MartialPanel />} />
            <Route path="/deck" element={<DeckPanel />} />
            <Route path="/gacha" element={<GachaPanel />} />
            <Route path="/battle" element={<BattlePanel />} />
            <Route path="/battle/:battleType" element={<BattlePanel />} />
            <Route path="/shop" element={<ShopPanel />} />
            <Route path="/pvp" element={<PvpPanel />} />
            <Route path="/guild" element={<GuildPanel />} />
	            <Route path="/dungeon" element={<DungeonPanel />} />
	            <Route path="/coop" element={<CoopPanel />} />
	            <Route path="/activity" element={<ActivityPanel />} />
	            <Route path="/rank" element={<RankPanel />} />
	            <Route path="/bag" element={<BagPanel />} />
	            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    </div>
  )
}

export default App
