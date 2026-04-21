/**
 * 抽卡面板 - 侠客池/武功池
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { gachaApi } from '../../net/api'
import './GachaPanel.css'

// 品质名称映射
const QUALITY_NAMES: Record<string, string> = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  common: '普通',
}

interface GachaResult {
  id: number
  name: string
  quality: 'legendary' | 'epic' | 'rare' | 'common'
  type: 'hero' | 'martial'
  isNew?: boolean
}

// 模拟抽卡结果（API 失败时使用）
const MOCK_RESULTS: GachaResult[][] = [
  [{ id: 1, name: '令狐冲', quality: 'legendary', type: 'hero', isNew: true }],
  [
    { id: 2, name: '清风剑法', quality: 'common', type: 'martial' },
    { id: 3, name: '任盈盈', quality: 'epic', type: 'hero' },
    { id: 4, name: '铁布衫', quality: 'rare', type: 'martial' },
    { id: 5, name: '吸星大法', quality: 'epic', type: 'martial' },
    { id: 6, name: '梅超风', quality: 'rare', type: 'hero' },
    { id: 7, name: '打狗棒法', quality: 'rare', type: 'martial' },
    { id: 8, name: '小龙女', quality: 'epic', type: 'hero' },
    { id: 9, name: '玉女心经', quality: 'epic', type: 'martial' },
    { id: 10, name: '九阴白骨爪', quality: 'rare', type: 'martial' },
    { id: 11, name: '降龙十八掌', quality: 'legendary', type: 'martial', isNew: true },
  ],
]

export default function GachaPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, gacha, setGachaPity, setHeroes, setMartials, addToast } = useGameStore()
  const [activePool, setActivePool] = useState<'hero' | 'martial'>('hero')
  const [isPulling, setIsPulling] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const [results, setResults] = useState<GachaResult[]>([])
  
  const pityCount = gacha.pityCount
  const pityGuaranteed = gacha.pityCount >= gacha.pityLimit

  const poolTitle = activePool === 'hero' ? '侠客池·风云际会' : '武功池·绝学出世'
  const singleCost = activePool === 'hero' ? 160 : 160
  const tenCost = activePool === 'hero' ? 1440 : 1440

  // 获取保底进度
  useEffect(() => {
    const loadPity = async () => {
      try {
        const res: any = await gachaApi.getPity(activePool)
        if (res.code === 0 && res.data) {
          setGachaPity(res.data.pity_count || 0)
        }
      } catch (err) {
        console.error('获取保底进度失败:', err)
      }
    }
    loadPity()
  }, [activePool, setGachaPity])

  const handlePull = async (count: 1 | 10) => {
    if (isPulling) return
    
    // 检查钻石是否足够
    const cost = count === 1 ? singleCost : tenCost
    if ((player?.diamond || 0) < cost) {
      addToast({ message: '钻石不足，请前往商店购买', type: 'warning' })
      return
    }
    
    setIsPulling(true)

    try {
      // 调用真实抽卡 API
      const res: any = await gachaApi.pull(activePool, count)
      
      if (res.code === 0 && res.data) {
        // 转换后端数据格式
        const gachaResults: GachaResult[] = (res.data.rewards || []).map((item: any) => ({
          id: item.id,
          name: item.name,
          quality: item.quality,
          type: item.type,
          isNew: item.is_new
        }))
        setResults(gachaResults)
        
        // 更新保底计数
        setGachaPity(res.data.pity_count || 0)
        
        // 更新玩家资源
        if (res.data.player) {
          setPlayer(res.data.player)
        }
        
        // 更新侠客/武功列表
        if (res.data.heroes) setHeroes(res.data.heroes)
        if (res.data.martials) setMartials(res.data.martials)
        
        // 提示获得传说
        const hasLegendary = gachaResults.some(r => r.quality === 'legendary')
        if (hasLegendary) {
          addToast({ message: '恭喜获得传说侠客！', type: 'success', duration: 3000 })
        }
      } else {
        // API 返回错误
        addToast({ message: res.msg || '抽卡失败', type: 'error' })
        setIsPulling(false)
        return
      }
    } catch (error) {
      // API 调用失败，使用 mock 数据（开发模式）
      console.error('抽卡失败，使用模拟数据:', error)
      const mockResult = count === 1 ? MOCK_RESULTS[0] : MOCK_RESULTS[1]
      setResults(mockResult)
      setGachaPity(pityCount + count)
    }

    setIsPulling(false)
    setShowResult(true)
  }

  const handleCloseResult = () => {
    setShowResult(false)
    setResults([])
  }

  return (
    <div className="gacha-panel">
      {/* 顶部导航 */}
      <div className="gacha-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-center">
          <span className="header-title">{poolTitle}</span>
        </div>
        <div className="currency">
          <span className="currency-icon">💎</span>
          <span className="currency-value">{player?.diamond ?? 0}</span>
        </div>
      </div>

      {/* 池切换 Tab */}
      <div className="pool-tabs">
        <div
          className={`pool-tab ${activePool === 'hero' ? 'active' : ''}`}
          onClick={() => setActivePool('hero')}
        >
          侠客池
        </div>
        <div
          className={`pool-tab ${activePool === 'martial' ? 'active' : ''}`}
          onClick={() => setActivePool('martial')}
        >
          武功池
        </div>
      </div>

      {/* Banner 区域 */}
      <div className="gacha-banner">
        <div className="banner-glow" />
        <div className="banner-content">
          <div className="banner-quality">传说概率UP</div>
          <div className="banner-featured">
            {activePool === 'hero' ? '令狐冲' : '独孤九剑'}
          </div>
          <div className="banner-sub">
            {activePool === 'hero'
              ? '华山派大弟子，独孤九剑传人'
              : '天下武学，唯快不破'}
          </div>
        </div>
      </div>

      {/* 保底进度 */}
      <div className="pity-section">
        <div className="pity-header">
          <span>保底进度</span>
          <span className="pity-count">
            {pityCount}/90
            {pityGuaranteed && <span className="pity-guaranteed">即将触发保底!</span>}
          </span>
        </div>
        <div className="pity-bar">
          <div
            className="pity-fill"
            style={{ width: `${Math.min(100, (pityCount / 90) * 100)}%` }}
          />
          <div
            className={`pity-marker ${pityCount >= 70 ? 'active' : ''}`}
            style={{ left: `${(70 / 90) * 100}%` }}
          />
        </div>
        <div className="pity-info">
          70次后概率递增，90次必出传说品质
        </div>
      </div>

      {/* 抽卡按钮 */}
      <div className="gacha-actions">
        <button
          className="gacha-btn single"
          onClick={() => handlePull(1)}
          disabled={isPulling}
        >
          <div className="btn-label">单抽</div>
          <div className="btn-cost">💎 {singleCost}</div>
        </button>
        <button
          className="gacha-btn ten"
          onClick={() => handlePull(10)}
          disabled={isPulling}
        >
          <div className="btn-label">十连抽</div>
          <div className="btn-cost">💎 {tenCost}</div>
        </button>
      </div>

      {/* 抽卡动画 */}
      {isPulling && (
        <div className="pulling-overlay">
          <div className="pulling-animation">
            <div className="pulling-circle" />
            <div className="pulling-text">召唤中...</div>
          </div>
        </div>
      )}

      {/* 抽卡结果 */}
      {showResult && (
        <div className="result-overlay" onClick={handleCloseResult}>
          <div className="result-content" onClick={e => e.stopPropagation()}>
            <div className="result-title">
              {results.length === 1 ? '召唤结果' : '十连结果'}
            </div>
            <div className={`result-grid ${results.length === 1 ? 'single' : 'multi'}`}>
              {results.map((item, i) => (
                <div
                  key={i}
                  className={`result-card quality-${item.quality}`}
                  style={{ animationDelay: `${i * 0.1}s` }}
                >
                  <div className="card-quality">{QUALITY_NAMES[item.quality]}</div>
                  <div className="card-icon">
                    {item.type === 'hero' ? '👤' : '📜'}
                  </div>
                  <div className="card-name">{item.name}</div>
                  {item.isNew && <div className="card-new">NEW</div>}
                </div>
              ))}
            </div>
            <button className="btn btn-gold result-close" onClick={handleCloseResult}>
              确认
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
