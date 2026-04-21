import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore, Hero } from '../../store/gameStore'
import { heroApi } from '../../net/api'
import { 
  loadHeroConfigs, 
  mergeHeroList, 
  QUALITY_COLORS, 
  QUALITY_NAMES 
} from '../../config/heroConfig'
import './HeroPanel.css'

export default function HeroPanel() {
  const navigate = useNavigate()
  const { heroes, selectedHeroId, selectHero, setHeroes, updateHero, player, setPlayer, addToast } = useGameStore()
  const [isLoading, setIsLoading] = useState(false)
  const [sortType, setSortType] = useState<'quality' | 'level' | 'stars'>('quality')
  const hasLoadedRef = useRef(false)

  // 加载侠客列表
  useEffect(() => {
    const loadHeroes = async () => {
      // 防止 React StrictMode 导致的重复请求
      if (hasLoadedRef.current) return
      hasLoadedRef.current = true

      setIsLoading(true)
      try {
        // 先加载配置表
        await loadHeroConfigs()
        
        // 获取实例数据
        const res = await heroApi.getList() as any
        
        // 后端返回 { code: 0, data: [...] }，data 直接是数组
        const instances = res.data || []
        
        // 合并实例数据和配置数据
        const mergedHeroes = mergeHeroList(instances)
        
        setHeroes(mergedHeroes)
      } catch (err) {
        console.error('加载侠客列表失败:', err)
        addToast({ message: '加载侠客失败', type: 'error' })
      } finally {
        setIsLoading(false)
      }
    }

    if (heroes.length === 0) {
      loadHeroes()
    }
  }, [heroes.length, setHeroes, addToast])

  // 排序侠客
  const sortedHeroes = [...heroes].sort((a, b) => {
    if (sortType === 'quality') {
      // 按品质数字排序（5 > 4 > 3 > 2 > 1）
      return (b.qualityNum || 5) - (a.qualityNum || 5)
    } else if (sortType === 'level') {
      return b.level - a.level
    } else {
      return b.stars - a.stars
    }
  })

  // 选中侠客详情
  const selectedHero = heroes.find(h => h.id === selectedHeroId)

  // 升级侠客
  const handleLevelUp = async (heroId: string | number) => {
    try {
      const res = await heroApi.levelUp(Number(heroId)) as any
      if (res.code === 0) {
        updateHero(heroId, { level: res.data?.level || 1, exp: res.data?.exp || 0 })
        setPlayer({ gold: res.data?.gold || player?.gold || 0 })
        addToast({ message: '升级成功！', type: 'success' })
      }
    } catch (err: any) {
      addToast({ message: err?.msg || '升级失败', type: 'error' })
    }
  }

  // 升星侠客
  const handleStarUp = async (heroId: string | number) => {
    try {
      const res = await heroApi.starUp(Number(heroId)) as any
      if (res.code === 0) {
        updateHero(heroId, { stars: res.data?.stars || 1 })
        setPlayer({ diamond: res.data?.diamond || player?.diamond || 0 })
        addToast({ message: '升星成功！', type: 'success' })
      }
    } catch (err: any) {
      addToast({ message: err?.msg || '升星失败', type: 'error' })
    }
  }

  return (
    <div className="hero-panel">
      {/* 顶部导航 */}
      <div className="panel-header">
        <button className="back-btn" onClick={() => navigate('/')}>← 返回</button>
        <h2>侠客阁</h2>
        <div className="header-placeholder"></div>
      </div>

      {/* 排序筛选 */}
      <div className="sort-bar">
        <span className="sort-label">排序：</span>
        <button 
          className={`sort-btn ${sortType === 'quality' ? 'active' : ''}`}
          onClick={() => setSortType('quality')}
        >品质</button>
        <button 
          className={`sort-btn ${sortType === 'level' ? 'active' : ''}`}
          onClick={() => setSortType('level')}
        >等级</button>
        <button 
          className={`sort-btn ${sortType === 'stars' ? 'active' : ''}`}
          onClick={() => setSortType('stars')}
        >星级</button>
      </div>

      {/* 侠客列表 */}
      <div className="hero-list">
        {isLoading ? (
          <div className="loading">加载中...</div>
        ) : sortedHeroes.length === 0 ? (
          <div className="empty">暂无侠客，去抽卡吧！</div>
        ) : (
          sortedHeroes.map(hero => (
            <div 
              key={hero.id}
              className={`hero-card ${selectedHeroId === hero.id ? 'selected' : ''}`}
              onClick={() => selectHero(hero.id)}
            >
              <div 
                className="hero-avatar"
                style={{ borderColor: hero.qualityColor || QUALITY_COLORS[hero.qualityNum || 1] }}
              >
                {hero.imagePath ? (
                  <img 
                    src={`/images/${hero.imagePath}`} 
                    alt={hero.name}
                    className="hero-image"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none'
                      const parent = (e.target as HTMLImageElement).parentElement
                      if (parent && !parent.querySelector('.avatar-char')) {
                        const span = document.createElement('span')
                        span.className = 'avatar-char'
                        span.style.color = hero.qualityColor || QUALITY_COLORS[hero.qualityNum || 1] || '#808080'
                        span.textContent = hero.name.charAt(0)
                        parent.appendChild(span)
                      }
                    }}
                  />
                ) : (
                  <span className="avatar-char" style={{ color: hero.qualityColor || QUALITY_COLORS[hero.qualityNum || 1] }}>
                    {hero.name.charAt(0)}
                  </span>
                )}
              </div>
              <div className="hero-info">
                <div className="hero-name" style={{ color: hero.qualityColor || QUALITY_COLORS[hero.qualityNum || 1] }}>
                  {hero.name}
                </div>
                <div className="hero-level">Lv.{hero.level}</div>
                <div className="hero-stars">
                  {Array.from({ length: hero.stars }).map((_, i) => (
                    <span key={i} className="star">★</span>
                  ))}
                </div>
              </div>
              <div className="hero-quality-badge">
                {hero.qualityName || QUALITY_NAMES[hero.qualityNum || 1]}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 侠客详情 */}
      {selectedHero && (
        <div className="hero-detail">
          <div className="detail-header">
            <div 
              className="detail-avatar"
              style={{ borderColor: selectedHero.qualityColor || QUALITY_COLORS[selectedHero.qualityNum || 1] }}
            >
              {selectedHero.imagePath ? (
                <img 
                  src={`/images/${selectedHero.imagePath}`} 
                  alt={selectedHero.name}
                  className="hero-image large"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none'
                    const parent = (e.target as HTMLImageElement).parentElement
                    if (parent && !parent.querySelector('.avatar-char')) {
                      const span = document.createElement('span')
                      span.className = 'avatar-char'
                      span.style.color = selectedHero.qualityColor || QUALITY_COLORS[selectedHero.qualityNum || 1] || '#808080'
                      span.textContent = selectedHero.name.charAt(0)
                      parent.appendChild(span)
                    }
                  }}
                />
              ) : (
                <span className="avatar-char" style={{ color: selectedHero.qualityColor || QUALITY_COLORS[selectedHero.qualityNum || 1] }}>
                  {selectedHero.name.charAt(0)}
                </span>
              )}
            </div>
            <div className="detail-info">
              <h3 style={{ color: selectedHero.qualityColor || QUALITY_COLORS[selectedHero.qualityNum || 1] }}>
                {selectedHero.name}
              </h3>
              <p className="hero-title">{selectedHero.qualityName || ''}</p>
              <div className="hero-stars">
                {Array.from({ length: selectedHero.stars }).map((_, i) => (
                  <span key={i} className="star">★</span>
                ))}
              </div>
            </div>
          </div>

          <div className="detail-stats">
            <div className="stat-row">
              <span className="stat-label">生命</span>
              <div className="stat-bar">
                <div className="stat-fill" style={{ width: '100%', background: '#4CAF50' }}></div>
              </div>
              <span className="stat-value">{selectedHero.hp || selectedHero.stats?.hp || 0}</span>
            </div>
            <div className="stat-row">
              <span className="stat-label">攻击</span>
              <div className="stat-bar">
                <div className="stat-fill" style={{ width: '80%', background: '#F44336' }}></div>
              </div>
              <span className="stat-value">{selectedHero.atk || selectedHero.stats?.atk || 0}</span>
            </div>
            <div className="stat-row">
              <span className="stat-label">防御</span>
              <div className="stat-bar">
                <div className="stat-fill" style={{ width: '60%', background: '#2196F3' }}></div>
              </div>
              <span className="stat-value">{selectedHero.def || selectedHero.stats?.def || 0}</span>
            </div>
            <div className="stat-row">
              <span className="stat-label">速度</span>
              <div className="stat-bar">
                <div className="stat-fill" style={{ width: '40%', background: '#FF9800' }}></div>
              </div>
              <span className="stat-value">{selectedHero.spd || selectedHero.stats?.spd || 0}</span>
            </div>
          </div>

          <div className="detail-actions">
            <button 
              className="action-btn levelup"
              onClick={() => handleLevelUp(selectedHero.id)}
            >
              升级
            </button>
            <button 
              className="action-btn starup"
              onClick={() => handleStarUp(selectedHero.id)}
            >
              升星
            </button>
          </div>

          {selectedHero.story && (
            <div className="detail-story">
              <h4>人物简介</h4>
              <p>{selectedHero.story}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}