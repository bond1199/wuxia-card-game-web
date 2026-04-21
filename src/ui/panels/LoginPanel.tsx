import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { playerApi, heroApi, martialApi, gachaApi, activityApi } from '../../net/api'
import { wsManager } from '../../net/websocket'
import './LoginPanel.css'

// 微信小程序类型声明
declare const wx: {
  login: (options: { success: (res: { code: string }) => void; fail: (err: any) => void }) => void
} | undefined

// 展示用侠客数据
const HEROES = [
  { id: 1, name: '张无忌', title: '明教教主', quality: 'legendary' as const, stars: 5 },
  { id: 2, name: '杨过', title: '神雕大侠', quality: 'legendary' as const, stars: 5 },
  { id: 3, name: '郭靖', title: '北侠', quality: 'epic' as const, stars: 4 },
]

export default function LoginPanel() {
  const navigate = useNavigate()
  const { login, setHeroes, setMartials, setGachaPity, setSignIn, setDailyTasks, addToast } = useGameStore()
  
  const [isLoading, setIsLoading] = useState(false)
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0)
  const [error, setError] = useState('')
  
  // 手机号登录状态
  const [showPhoneLogin, setShowPhoneLogin] = useState(false)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  
  const currentHero = HEROES[currentHeroIndex]

  // 加载玩家初始数据
  const loadInitialData = async () => {
    try {
      const [heroesRes, martialsRes, gachaRes, tasksRes] = await Promise.all([
        heroApi.getList().catch(() => ({ data: { list: [] } })),
        martialApi.getList().catch(() => ({ data: { list: [] } })),
        gachaApi.getPity('standard').catch(() => ({ data: { pity_count: 0 } })),
        activityApi.getDailyTasks().catch(() => ({ data: { tasks: [], signed: false, sign_day: 0 } }))
      ])

      setHeroes(heroesRes.data?.list || [])
      setMartials(martialsRes.data?.list || [])
      setGachaPity(gachaRes.data?.pity_count || 0)
      setSignIn(tasksRes.data?.signed || false, tasksRes.data?.sign_day || 0)
      setDailyTasks(tasksRes.data?.tasks || [])
    } catch (err) {
      console.error('加载初始数据失败:', err)
    }
  }

  // 微信快捷登录
  const handleWeChatLogin = async () => {
    setIsLoading(true)
    setError('')
    
    try {
      let code: string
      
      // 检测是否在微信小程序环境中
      if (typeof wx !== 'undefined' && wx.login) {
        // 微信小程序环境：调用 wx.login
        const wxResult = await new Promise<{ code: string }>((resolve, reject) => {
          wx.login({
            success: (res) => resolve({ code: res.code }),
            fail: reject
          })
        })
        code = wxResult.code
      } else {
        // 非微信环境：使用模拟 code（开发环境）
        // 实际项目中应该弹出提示让用户使用微信打开
        code = `wechat_test_001`
      }
      
      const res = await playerApi.loginWithWeChat(code) as any

      const token = res.data?.token
      const refreshToken = res.data?.refresh_token
      const player = res.data?.player_data

      if (!token) {
        throw new Error(res.msg || '登录失败：未获取到 token')
      }

      const playerId = player?.id || player?.player_id
      if (playerId !== undefined && playerId !== null) {
        localStorage.setItem('playerId', String(playerId))
      }
      login(token, player, refreshToken)
      wsManager.connect(token)
      await loadInitialData()
      
      addToast({ message: `欢迎回来，${player?.nick_name || '侠客'}！`, type: 'success', duration: 2000 })
      navigate('/')
    } catch (err: any) {
      console.error('微信登录失败:', err)
      const errorMsg = err?.msg || err?.message || '网络错误，请检查网络后重试'
      setError(errorMsg)
      addToast({ message: errorMsg, type: 'error', duration: 3000 })
    } finally {
      setIsLoading(false)
    }
  }

  // 手机号密码登录
  const handlePhoneLogin = async () => {
    if (!phone || !password) {
      addToast({ message: '请输入手机号和密码', type: 'warning' })
      return
    }
    
    setIsLoading(true)
    setError('')
    
    try {
      const res = await playerApi.loginWithPhone(phone, password) as any

      const token = res.data?.token
      const refreshToken = res.data?.refresh_token
      const player = res.data?.player_data

      if (!token) {
        throw new Error(res.msg || '登录失败：未获取到 token')
      }

      const playerId = player?.id || player?.player_id
      if (playerId !== undefined && playerId !== null) {
        localStorage.setItem('playerId', String(playerId))
      }
      login(token, player, refreshToken)
      wsManager.connect(token)
      await loadInitialData()
      
      addToast({ message: `欢迎回来，${player?.nick_name || '侠客'}！`, type: 'success', duration: 2000 })
      navigate('/')
    } catch (err: any) {
      console.error('手机号登录失败:', err)
      const errorMsg = err?.msg || err?.message || '手机号或密码错误'
      setError(errorMsg)
      addToast({ message: errorMsg, type: 'error', duration: 3000 })
    } finally {
      setIsLoading(false)
    }
  }

  // 切换到手机号登录
  const handleShowPhoneLogin = () => {
    setShowPhoneLogin(true)
  }

  // 切换回微信登录
  const handleBackToWeChat = () => {
    setShowPhoneLogin(false)
    setPhone('')
    setPassword('')
    setError('')
  }

  return (
    <div className="login-panel">
      {/* 背景场景 */}
      <div className="scene-bg">
        <div className="moon"></div>
        <div className="stars">
          {Array.from({ length: 50 }).map((_, i) => (
            <div 
              key={i} 
              className="star"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 60}%`,
                animationDelay: `${Math.random() * 2}s`
              }}
            />
          ))}
        </div>
        <div className="mountains">
          <div className="mountain mountain-1"></div>
          <div className="mountain mountain-2"></div>
          <div className="mountain mountain-3"></div>
        </div>
      </div>
      
      {/* 飘落粒子 */}
      <div className="particles">
        {Array.from({ length: 15 }).map((_, i) => (
          <div 
            key={i}
            className="particle"
            style={{
              left: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 10}s`,
              animationDuration: `${10 + Math.random() * 10}s`
            }}
          />
        ))}
      </div>
      
      {/* 主容器 */}
      <div className="container">
        {/* 侠客展示 */}
        <div className="hero-showcase">
          <div className={`hero-card quality-${currentHero.quality}`}>
            <div className="quality-badge"></div>
            <span className="quality-text">
              {currentHero.quality === 'legendary' ? '传说' : currentHero.quality === 'epic' ? '史诗' : '稀有'}
            </span>
            <div className="hero-avatar">
              <span className="avatar-placeholder">⚔️</span>
            </div>
            <div className="hero-info">
              <div className="hero-name">{currentHero.name}</div>
              <div className="hero-title">{currentHero.title}</div>
              <div className="hero-stars">
                {Array.from({ length: currentHero.stars }).map((_, i) => (
                  <span key={i} className="star-icon">★</span>
                ))}
              </div>
            </div>
          </div>
          
          {/* 切换指示器 */}
          <div className="hero-indicators">
            {HEROES.map((_, i) => (
              <div 
                key={i}
                className={`indicator ${i === currentHeroIndex ? 'active' : ''}`}
                onClick={() => setCurrentHeroIndex(i)}
              />
            ))}
          </div>
        </div>
        
        {/* 游戏标题 */}
        <div className="game-title">
          <div className="title-main">武侠·剑心录</div>
          <div className="title-sub">江湖路远 剑心不灭</div>
        </div>
        
        {/* 错误提示 */}
        {error && (
          <div className="login-error">
            {error}
          </div>
        )}
        
        {/* 登录区域 */}
        <div className="login-section">
          {!showPhoneLogin ? (
            <>
              {/* 微信快捷登录主按钮 */}
              <button 
                className="login-btn wechat-btn" 
                onClick={handleWeChatLogin}
                disabled={isLoading}
              >
                {isLoading ? (
                  '登录中...'
                ) : (
                  <>
                    <svg className="wechat-icon" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348z"/>
                    </svg>
                    微信快捷登录
                  </>
                )}
              </button>
              
              {/* 手机号登录小按钮 */}
              <button 
                className="login-btn phone-btn"
                onClick={handleShowPhoneLogin}
                disabled={isLoading}
              >
                <span className="phone-icon">📱</span>
                手机号登录
              </button>
            </>
          ) : (
            <>
              {/* 手机号登录表单 */}
              <div className="phone-login-form">
                <div className="form-title">手机号登录</div>
                
                <div className="form-input-group">
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="请输入手机号"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={11}
                  />
                </div>
                
                <div className="form-input-group">
                  <input
                    type="password"
                    className="form-input"
                    placeholder="请输入密码"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                
                <button 
                  className="login-btn phone-submit-btn"
                  onClick={handlePhoneLogin}
                  disabled={isLoading || !phone || !password}
                >
                  {isLoading ? '登录中...' : '登录'}
                </button>
                
                <button 
                  className="back-btn"
                  onClick={handleBackToWeChat}
                >
                  返回微信登录
                </button>
              </div>
            </>
          )}
        </div>
        
        {/* 底部信息 */}
        <div className="footer-info">
          <p>v1.0.0 | <a href="#">用户协议</a> | <a href="#">隐私政策</a></p>
        </div>
      </div>
    </div>
  )
}
