/**
 * 抽卡面板 - 侠客池/武功池
 */
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { gachaApi } from '../../net/api'
import { loadHeroConfigs, type HeroConfig } from '../../config/heroConfig'
import { loadMartialConfigs, type MartialConfig } from '../../config/martialConfig'
import {
  getGachaSkipPreference,
  getHasSeenGachaCeremony,
  markGachaCeremonySeen,
  orderGachaResultsForReveal,
  resolveGachaResultImagePath,
  setGachaSkipPreference,
  shouldPlayGachaCeremony,
} from './gachaPanelState'
import './GachaPanel.css'

// 品质名称映射
const QUALITY_NAMES: Record<string, string> = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  common: '普通',
}

type GachaQuality = 'legendary' | 'epic' | 'rare' | 'common'
type GachaPhase = 'idle' | 'requesting' | 'ceremony' | 'result'

interface GachaResult {
  id: string | number
  name: string
  quality: GachaQuality
  type: 'hero' | 'martial'
  isNew?: boolean
  imagePath?: string
}

const normalizeQuality = (quality: unknown): GachaQuality => {
  const value = String(quality || '').toUpperCase()
  if (value === 'UR' || value === 'SSR' || value === 'LEGENDARY' || value === 'DIVINE') return 'legendary'
  if (value === 'SR' || value === 'EPIC') return 'epic'
  if (value === 'R' || value === 'RARE' || value === 'SUPERB') return 'rare'
  return 'common'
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
  const [phase, setPhase] = useState<GachaPhase>('idle')
  const [results, setResults] = useState<GachaResult[]>([])
  const [pityLimit, setPityLimit] = useState(gacha.pityLimit || 90)
  const [hasSeenCeremony, setHasSeenCeremony] = useState(false)
  const [skipCeremony, setSkipCeremony] = useState(false)
  const [lastPullCount, setLastPullCount] = useState<1 | 10>(1)
  const [heroConfigs, setHeroConfigs] = useState<HeroConfig[]>([])
  const [martialConfigs, setMartialConfigs] = useState<MartialConfig[]>([])
  const ceremonyTimerRef = useRef<number | null>(null)
  
  const pityCount = gacha.pityCount
  const pityGuaranteed = gacha.pityCount >= pityLimit
  const isBusy = phase === 'requesting' || phase === 'ceremony'
  const showResult = phase === 'result'

  const poolTitle = activePool === 'hero' ? '侠客池·群侠名册' : '武功池·武学秘卷'
  const singleCost = activePool === 'hero' ? 160 : 160
  const tenCost = activePool === 'hero' ? 1440 : 1440
  const featuredName = activePool === 'hero' ? '群侠名册' : '武学秘卷'
  const featuredSub = activePool === 'hero' ? '一帖入册，群豪赴约' : '秘卷开封，绝学现世'
  const ceremonyTitle = activePool === 'hero' ? '名帖入册' : '秘卷启封'

  useEffect(() => {
    setHasSeenCeremony(getHasSeenGachaCeremony())
    setSkipCeremony(getGachaSkipPreference())
  }, [])

  useEffect(() => {
    let cancelled = false

    Promise.all([loadHeroConfigs(), loadMartialConfigs()]).then(([loadedHeroes, loadedMartials]) => {
      if (cancelled) return
      setHeroConfigs(loadedHeroes)
      setMartialConfigs(loadedMartials)
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (ceremonyTimerRef.current !== null) {
        window.clearTimeout(ceremonyTimerRef.current)
      }
    }
  }, [])

  // 获取保底进度
  useEffect(() => {
    const loadPity = async () => {
      try {
        const res: any = await gachaApi.getPity(activePool)
        if (res.code === 0 && res.data) {
          const basePool = activePool === 'martial' ? 'martial' : 'hero'
          setGachaPity(Number(res.data[`${basePool}_pity`] ?? 0))
          setPityLimit(Number(res.data[`${basePool}_hard`] ?? gacha.pityLimit ?? 90))
        }
      } catch (err) {
        console.error('获取保底进度失败:', err)
      }
    }
    loadPity()
  }, [activePool, setGachaPity])

  const revealResults = (nextResults: GachaResult[], count: 1 | 10) => {
    const orderedResults = orderGachaResultsForReveal(nextResults)
    const shouldPlay = shouldPlayGachaCeremony({
      hasSeenCeremony,
      skipPreferred: skipCeremony,
    })

    setResults(orderedResults)
    setLastPullCount(count)

    if (!shouldPlay) {
      setPhase('result')
      return
    }

    setPhase('ceremony')
    ceremonyTimerRef.current = window.setTimeout(() => {
      finishCeremony()
    }, count === 10 ? 3200 : 2400)
  }

  const finishCeremony = () => {
    if (ceremonyTimerRef.current !== null) {
      window.clearTimeout(ceremonyTimerRef.current)
      ceremonyTimerRef.current = null
    }

    markGachaCeremonySeen()
    setHasSeenCeremony(true)
    setPhase('result')
  }

  const handleSkipPreferenceChange = () => {
    const nextValue = !skipCeremony
    setSkipCeremony(nextValue)
    setGachaSkipPreference(undefined, nextValue)
  }

  const handlePull = async (count: 1 | 10) => {
    if (isBusy) return
    
    // 检查玉珏是否足够
    const cost = count === 1 ? singleCost : tenCost
    if ((player?.diamond || 0) < cost) {
      addToast({ message: '玉珏不足，请前往商店购买', type: 'warning' })
      return
    }
    
    setPhase('requesting')

    try {
      const res: any = await gachaApi.pull(activePool, count)
      
      if (res.code === 0 && res.data) {
        const gachaResults: GachaResult[] = (res.data.results || []).map((item: any) => ({
          id: item.config_id || item.id,
          name: item.name,
          quality: normalizeQuality(item.quality),
          type: activePool === 'martial' ? 'martial' : 'hero',
          isNew: item.is_new,
          imagePath: resolveGachaResultImagePath(
            { ...item, type: activePool === 'martial' ? 'martial' : 'hero' },
            { heroes: heroConfigs, martials: martialConfigs },
          ),
        }))
        
        setGachaPity(Number(res.data.new_pity ?? 0))
        
        if (res.data.player) {
          setPlayer(res.data.player)
        }
        
        if (res.data.heroes) setHeroes(res.data.heroes)
        if (res.data.martials) setMartials(res.data.martials)
        
        const hasLegendary = gachaResults.some(r => r.quality === 'legendary')
        if (hasLegendary) {
          addToast({ message: activePool === 'hero' ? '传说侠客入册！' : '传说绝学现世！', type: 'success', duration: 3000 })
        }

        revealResults(gachaResults, count)
      } else {
        addToast({ message: res.message || res.msg || '寻访失败', type: 'error' })
        setPhase('idle')
        return
      }
    } catch (error) {
      console.error('寻访失败，使用模拟数据:', error)
      const mockResult = (count === 1 ? MOCK_RESULTS[0] : MOCK_RESULTS[1]).map((item) => ({
        ...item,
        imagePath: resolveGachaResultImagePath(item, { heroes: heroConfigs, martials: martialConfigs }),
      }))
      setGachaPity(pityCount + count)
      revealResults(mockResult, count)
    }
  }

  const handleCloseResult = () => {
    setPhase('idle')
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
          <span className="currency-icon">玉</span>
          <span className="currency-value">{player?.diamond ?? 0}</span>
        </div>
      </div>

      {/* 池切换 Tab */}
      <div className="pool-tabs">
        <div
          className={`pool-tab ${activePool === 'hero' ? 'active' : ''}`}
          onClick={() => !isBusy && setActivePool('hero')}
        >
          侠客池
        </div>
        <div
          className={`pool-tab ${activePool === 'martial' ? 'active' : ''}`}
          onClick={() => !isBusy && setActivePool('martial')}
        >
          武功池
        </div>
      </div>

      <div className={`gacha-scroll-stage ${activePool}`}>
        <div className="scroll-aura" />
        <div className="scroll-ribbon left" />
        <div className="scroll-ribbon right" />
        <div className="scroll-sheet">
          <div className="scroll-seal">{activePool === 'hero' ? '侠' : '武'}</div>
          <div className="scroll-kicker">招贤纳士</div>
          <div className="scroll-title">{featuredName}</div>
          <div className="scroll-subtitle">{featuredSub}</div>
          <div className="scroll-featured">
            <span>{activePool === 'hero' ? '令狐冲' : '独孤九剑'}</span>
            <small>{activePool === 'hero' ? '概率提升' : '绝学现世'}</small>
          </div>
        </div>
      </div>

      <div className="pity-section">
        <div className="pity-header">
          <span>保底进度</span>
          <span className="pity-count">
            {pityCount}/{pityLimit}
            {pityGuaranteed && <span className="pity-guaranteed">保底将至</span>}
          </span>
        </div>
        <div className="pity-bar">
          <div
            className="pity-fill"
            style={{ width: `${Math.min(100, (pityCount / pityLimit) * 100)}%` }}
          />
          <div
            className={`pity-marker ${pityCount >= 70 ? 'active' : ''}`}
            style={{ left: `${Math.min(100, (70 / pityLimit) * 100)}%` }}
          />
        </div>
        <div className="pity-info">
          70次后概率递增，90次必出传说品质
        </div>
      </div>

      <div className="gacha-skip-row">
        {hasSeenCeremony ? (
          <label className="skip-toggle">
            <input type="checkbox" checked={skipCeremony} onChange={handleSkipPreferenceChange} />
            <span />
            略过演出
          </label>
        ) : (
          <div className="first-ceremony-note">初次寻访需观礼</div>
        )}
      </div>

      <div className="gacha-actions">
        <button
          className="gacha-btn single"
          onClick={() => handlePull(1)}
          disabled={isBusy}
        >
          <div className="btn-label">访贤一次</div>
          <div className="btn-cost">玉珏 {singleCost}</div>
        </button>
        <button
          className="gacha-btn ten"
          onClick={() => handlePull(10)}
          disabled={isBusy}
        >
          <div className="btn-label">十帖同邀</div>
          <div className="btn-cost">玉珏 {tenCost}</div>
        </button>
      </div>

      {phase === 'requesting' && (
        <div className="pulling-overlay requesting">
          <div className="requesting-card">
            <div className="requesting-brush" />
            <div className="pulling-text">递送名帖...</div>
          </div>
        </div>
      )}

      {phase === 'ceremony' && (
        <div className={`pulling-overlay ceremony count-${lastPullCount}`}>
          <div className="ceremony-stage">
            <div className="ceremony-scroll">
              <div className="ceremony-ink" />
              <div className="ceremony-title">{ceremonyTitle}</div>
              <div className="ceremony-subtitle">{lastPullCount === 10 ? '十帖同开' : '一帖入册'}</div>
            </div>
            <div className="slip-field">
              {Array.from({ length: lastPullCount === 10 ? 10 : 5 }).map((_, index) => (
                <span key={index} style={{ animationDelay: `${index * 0.12}s` }} />
              ))}
            </div>
            <div className="ceremony-flash" />
            <button className="ceremony-skip" type="button" onClick={finishCeremony}>
              略过
            </button>
          </div>
        </div>
      )}

      {showResult && (
        <div className="result-overlay" onClick={handleCloseResult}>
          <div className="result-content" onClick={e => e.stopPropagation()}>
            <div className="result-title">
              {results.length === 1 ? '名帖揭晓' : '群英入册'}
            </div>
            <div className={`result-grid ${results.length === 1 ? 'single' : 'multi'}`}>
              {results.map((item, i) => (
                <div
                  key={i}
                  className={`result-card quality-${item.quality}`}
                  style={{ animationDelay: `${i * 0.1}s` }}
                >
                  <div className="card-quality">{QUALITY_NAMES[item.quality]}</div>
                  <div className={`card-portrait ${item.type}`}>
                    {item.imagePath ? (
                      <img src={`/images/${item.imagePath}`} alt={item.name} onError={(event) => { event.currentTarget.style.display = 'none' }} />
                    ) : null}
                    <span>{item.type === 'hero' ? '侠' : '武'}</span>
                  </div>
                  <div className="card-name">{item.name}</div>
                  {item.isNew && <div className="card-new">新得</div>}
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
