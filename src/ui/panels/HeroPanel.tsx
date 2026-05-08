import { CSSProperties, useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore, Hero } from '../../store/gameStore'
import { heroApi, skinApi } from '../../net/api'
import { 
  loadHeroConfigs, 
  mergeHeroList, 
  QUALITY_COLORS, 
  QUALITY_NAMES 
} from '../../config/heroConfig'
import {
  extractOwnedSkinIds,
  getDefaultSkinId,
  getHeroSkinOptions,
  getQualityColor,
  getQualityName,
  loadSkinConfigs,
  resolveHeroImagePath,
  saveLocalEquippedSkinId,
  type HeroSkinOption,
  type SkinConfig,
} from '../../config/skinConfig'
import {
  formatGrowthCostItem,
  getHeroGrowthPreview,
  type HeroGrowthActionPreview,
} from './heroGrowthCost'
import './HeroPanel.css'

export default function HeroPanel() {
  const navigate = useNavigate()
  const { heroes, selectedHeroId, selectHero, setHeroes, updateHero, player, setPlayer, addToast } = useGameStore()
  const [isLoading, setIsLoading] = useState(false)
  const [skinConfigs, setSkinConfigs] = useState<SkinConfig[]>([])
  const [ownedSkinIds, setOwnedSkinIds] = useState<Set<string>>(new Set())
  const [skinPreviewMode, setSkinPreviewMode] = useState(false)
  const [sortType, setSortType] = useState<'quality' | 'level' | 'stars'>('quality')
  const [heroActionBusy, setHeroActionBusy] = useState<'levelup' | 'starup' | null>(null)
  const [skinActionBusyId, setSkinActionBusyId] = useState<string | null>(null)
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
        const [, loadedSkinConfigs] = await Promise.all([
          loadHeroConfigs(),
          loadSkinConfigs(),
        ])
        setSkinConfigs(loadedSkinConfigs)

        try {
          const skinRes = await skinApi.getList()
          setOwnedSkinIds(extractOwnedSkinIds(skinRes, loadedSkinConfigs))
          setSkinPreviewMode(false)
        } catch (skinError) {
          console.warn('加载皮肤拥有列表失败，启用本地试穿兜底:', skinError)
          setOwnedSkinIds(new Set(loadedSkinConfigs.map((skin) => skin.id)))
          setSkinPreviewMode(true)
        }
        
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

    loadHeroes()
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
  const selectedHeroSkinOptions = selectedHero
    ? getHeroSkinOptions(selectedHero, skinConfigs, ownedSkinIds)
    : []
  const selectedHeroImagePath = selectedHero
    ? resolveHeroImagePath(selectedHero, skinConfigs)
    : ''
  const selectedHeroGrowthPreview = selectedHero
    ? getHeroGrowthPreview(selectedHero, player)
    : null

  const syncPlayerFromPayload = (payload: any) => {
    const playerPayload = payload?.player || payload?.player_info || payload?.profile

    if (playerPayload) {
      setPlayer(playerPayload)
      return
    }

    const nextPlayer: Record<string, number> = {}
    const gold = payload?.gold ?? payload?.remaining_gold
    const diamond = payload?.diamond ?? payload?.remaining_diamond

    if (gold !== undefined) nextPlayer.gold = Number(gold)
    if (diamond !== undefined) nextPlayer.diamond = Number(diamond)
    if (Object.keys(nextPlayer).length > 0) {
      setPlayer(nextPlayer as any)
    }
  }

  const extractHeroPatch = (payload: any): Partial<Hero> => {
    const heroPayload = payload?.hero || payload?.hero_info || payload?.heroInfo || payload || {}
    const patch: Partial<Hero> = {}
    const level = Number(heroPayload.level)
    const stars = Number(heroPayload.stars ?? heroPayload.star)
    const exp = Number(heroPayload.exp)
    const expToNext = Number(heroPayload.expToNext ?? heroPayload.exp_to_next)
    const fragments = Number(heroPayload.fragments)

    if (Number.isFinite(level) && level > 0) patch.level = level
    if (Number.isFinite(stars) && stars > 0) patch.stars = stars
    if (Number.isFinite(exp)) patch.exp = exp
    if (Number.isFinite(expToNext)) patch.expToNext = expToNext
    if (Number.isFinite(fragments)) patch.fragments = fragments

    ;(['hp', 'atk', 'def', 'spd'] as const).forEach((key) => {
      const value = Number(heroPayload[key] ?? heroPayload.stats?.[key])
      if (Number.isFinite(value) && value > 0) {
        patch[key] = value
      }
    })

    const preserveCost = (target: keyof Hero, ...keys: string[]) => {
      for (const source of [heroPayload, payload]) {
        for (const key of keys) {
          if (source?.[key] !== undefined && source[key] !== null) {
            ;(patch as any)[target] = source[key]
            return
          }
        }
      }
    }

    preserveCost('levelUpCost', 'levelUpCost', 'level_up_cost', 'upgradeCost', 'upgrade_cost', 'nextLevelCost', 'next_level_cost')
    preserveCost('upgradeCost', 'upgradeCost', 'upgrade_cost')
    preserveCost('starUpCost', 'starUpCost', 'star_up_cost', 'nextStarCost', 'next_star_cost')
    preserveCost('nextUpgrade', 'nextUpgrade', 'next_upgrade')
    preserveCost('nextStar', 'nextStar', 'next_star')

    return patch
  }

  const renderGrowthCostCard = (
    title: string,
    nextLabel: string,
    preview: HeroGrowthActionPreview,
  ) => (
    <article className={`growth-cost-card ${preview.status}`}>
      <div className="growth-cost-heading">
        <span>{title}</span>
        <strong>{nextLabel}</strong>
      </div>
      {preview.items.length > 0 ? (
        <div className="growth-cost-items">
          {preview.items.map((item) => (
            <span
              key={`${item.id}-${item.name}`}
              className={`growth-cost-item ${item.owned !== undefined && item.owned < item.amount ? 'short' : ''}`}
            >
              {formatGrowthCostItem(item)}
            </span>
          ))}
        </div>
      ) : (
        <div className="growth-cost-empty">{preview.hint}</div>
      )}
      <div className="growth-cost-hint">{preview.hint}</div>
    </article>
  )

  const getSkinUnlockHint = (skin: HeroSkinOption) => {
    if (skin.source === 'SHOP') {
      return `「${skin.name}」需通过商行、活动或皮肤令解锁后使用`
    }

    if (skin.source === 'EVENT' || skin.source === 'SEASON') {
      return `「${skin.name}」来自限时活动，获得完整外观后即可换上`
    }

    return `「${skin.name}」尚未解锁，获得外观或残页合成后即可使用`
  }

  // 升级侠客
  const handleLevelUp = async (heroId: string | number) => {
    if (heroActionBusy) return
    setHeroActionBusy('levelup')
    try {
      const res = await heroApi.levelUp(heroId) as any
      if (res?.code !== undefined && res.code !== 0) {
        throw new Error(res.msg || res.message || '升级失败')
      }
      const payload = res?.data || {}
      const patch = extractHeroPatch(payload)
      updateHero(heroId, Object.keys(patch).length > 0 ? patch : { level: (selectedHero?.level || 1) + 1 })
      syncPlayerFromPayload(payload)
      addToast({ message: res?.message || '升级成功！', type: 'success' })
    } catch (err: any) {
      addToast({ message: err?.msg || err?.message || '升级失败，所需资源不足或传讯未达', type: 'error' })
    } finally {
      setHeroActionBusy(null)
    }
  }

  // 升星侠客
  const handleStarUp = async (heroId: string | number) => {
    if (heroActionBusy) return
    setHeroActionBusy('starup')
    try {
      const res = await heroApi.starUp(heroId) as any
      if (res?.code !== undefined && res.code !== 0) {
        throw new Error(res.msg || res.message || '升星失败')
      }
      const payload = res?.data || {}
      const patch = extractHeroPatch(payload)
      updateHero(heroId, Object.keys(patch).length > 0 ? patch : { stars: (selectedHero?.stars || 0) + 1 })
      syncPlayerFromPayload(payload)
      addToast({ message: res?.message || '升星成功！', type: 'success' })
    } catch (err: any) {
      addToast({ message: err?.msg || err?.message || '升星失败，碎片或玉珏不足', type: 'error' })
    } finally {
      setHeroActionBusy(null)
    }
  }

  const handleEquipSkin = async (hero: Hero, skin: HeroSkinOption) => {
    if (skinActionBusyId) return

    if (skin.equipped) {
      addToast({ message: `「${skin.name}」已在使用`, type: 'info' })
      return
    }

    if (!skin.owned) {
      setSkinActionBusyId(skin.id)
      try {
        const unlockRes = await skinApi.unlock(hero.id, skin.id) as any
        if (unlockRes?.code !== undefined && unlockRes.code !== 0) {
          throw new Error(unlockRes.msg || unlockRes.message || getSkinUnlockHint(skin))
        }
        setOwnedSkinIds((prev) => new Set(prev).add(skin.id))
        addToast({ message: `已解锁「${skin.name}」`, type: 'success' })
      } catch (err: any) {
        addToast({ message: err?.msg || err?.message || getSkinUnlockHint(skin), type: 'warning' })
        setSkinActionBusyId(null)
        return
      }
    }

    setSkinActionBusyId(skin.id)
    const apiSkinId = skin.isDefault ? getDefaultSkinId(hero) : skin.id
    const nextEquippedSkinId = skin.isDefault ? undefined : skin.id

    try {
      const res = await skinApi.equip(hero.id, apiSkinId) as any
      if (res?.code !== undefined && res.code !== 0) {
        throw new Error(res.msg || res.message || '装备皮肤失败')
      }

      updateHero(hero.id, { equippedSkinId: nextEquippedSkinId })
      saveLocalEquippedSkinId(hero, nextEquippedSkinId)
      addToast({ message: skin.isDefault ? '已恢复初始立绘' : `已换上「${skin.name}」`, type: 'success' })
    } catch (err: any) {
      updateHero(hero.id, { equippedSkinId: nextEquippedSkinId })
      saveLocalEquippedSkinId(hero, nextEquippedSkinId)
      addToast({
        message: skinPreviewMode ? `已本地试穿「${skin.name}」` : err?.msg || err?.message || '换装传讯暂未送达，已先行试穿',
        type: skinPreviewMode ? 'info' : 'warning',
      })
    } finally {
      setSkinActionBusyId(null)
    }
  }

  return (
    <div className="hero-panel">
      {/* 顶部导航 */}
      <div className="panel-header">
        <button className="hero-back-btn" type="button" onClick={() => navigate('/')}>
          <span className="hero-back-arrow">←</span>
          <span className="hero-back-label">返回</span>
        </button>
        <h2>侠客阁</h2>
        <div className="header-placeholder"></div>
      </div>

      <div className="hero-content">
        <aside className="hero-roster" aria-label="侠客名册">
          <div className="sort-bar">
            <span className="sort-label">排序</span>
            <button
              type="button"
              className={`sort-btn ${sortType === 'quality' ? 'active' : ''}`}
              onClick={() => setSortType('quality')}
            >品质</button>
            <button
              type="button"
              className={`sort-btn ${sortType === 'level' ? 'active' : ''}`}
              onClick={() => setSortType('level')}
            >等级</button>
            <button
              type="button"
              className={`sort-btn ${sortType === 'stars' ? 'active' : ''}`}
              onClick={() => setSortType('stars')}
            >星级</button>
          </div>

          <div className="hero-list">
            {isLoading ? (
              <div className="loading">加载中...</div>
            ) : sortedHeroes.length === 0 ? (
              <div className="empty">暂无侠客，去抽卡吧！</div>
            ) : (
              sortedHeroes.map(hero => {
                const heroImagePath = resolveHeroImagePath(hero, skinConfigs)
                const heroAccent = hero.qualityColor || QUALITY_COLORS[hero.qualityNum || 1]

                return (
                  <button
                    key={hero.id}
                    type="button"
                    className={`hero-card ${selectedHeroId === hero.id ? 'selected' : ''}`}
                    style={{ '--hero-accent': heroAccent } as CSSProperties}
                    onClick={() => selectHero(hero.id)}
                  >
                    <div className="hero-avatar">
                      {heroImagePath ? (
                        <img
                          src={`/images/${heroImagePath}`}
                          alt={hero.name}
                          className="hero-card-image"
                          onError={(e) => { e.currentTarget.style.display = 'none' }}
                        />
                      ) : null}
                      <span className="avatar-char">{hero.name.charAt(0)}</span>
                    </div>
                    <div className="hero-info">
                      <div className="hero-name">{hero.name}</div>
                      <div className="hero-card-meta">
                        <span>Lv.{hero.level}</span>
                        <span>{Array.from({ length: hero.stars }).map(() => '★').join('')}</span>
                      </div>
                    </div>
                    <div className="hero-quality-badge">
                      {hero.qualityName || QUALITY_NAMES[hero.qualityNum || 1]}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        <main className="hero-detail" aria-label="侠客详情">
          {selectedHero ? (
            <>
              <section className="hero-showcase-card" style={{ '--hero-accent': selectedHero.qualityColor || QUALITY_COLORS[selectedHero.qualityNum || 1] } as CSSProperties}>
                <div className="detail-heading">
                  <div>
                    <span className="detail-kicker">{selectedHero.qualityName || QUALITY_NAMES[selectedHero.qualityNum || 1]}</span>
                    <h3>{selectedHero.name}</h3>
                  </div>
                  <div className="detail-stars">
                    {Array.from({ length: selectedHero.stars }).map((_, i) => (
                      <span key={i}>★</span>
                    ))}
                  </div>
                </div>

                <div className="hero-portrait-frame">
                  {selectedHeroImagePath ? (
                    <img
                      src={`/images/${selectedHeroImagePath}`}
                      alt={selectedHero.name}
                      className="hero-portrait-image"
                      onError={(e) => { e.currentTarget.style.display = 'none' }}
                    />
                  ) : null}
                  <span className="hero-portrait-fallback">{selectedHero.name.charAt(0)}</span>
                </div>
              </section>

              <section className="detail-stats">
                <div className="stat-row">
                  <span className="stat-label">生命</span>
                  <div className="stat-bar">
                    <div className="stat-fill hp" style={{ width: '100%' }}></div>
                  </div>
                  <span className="stat-value">{selectedHero.hp || selectedHero.stats?.hp || 0}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">攻击</span>
                  <div className="stat-bar">
                    <div className="stat-fill atk" style={{ width: '80%' }}></div>
                  </div>
                  <span className="stat-value">{selectedHero.atk || selectedHero.stats?.atk || 0}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">防御</span>
                  <div className="stat-bar">
                    <div className="stat-fill def" style={{ width: '60%' }}></div>
                  </div>
                  <span className="stat-value">{selectedHero.def || selectedHero.stats?.def || 0}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">速度</span>
                  <div className="stat-bar">
                    <div className="stat-fill spd" style={{ width: '40%' }}></div>
                  </div>
                  <span className="stat-value">{selectedHero.spd || selectedHero.stats?.spd || 0}</span>
                </div>
              </section>

              {selectedHeroGrowthPreview && (
                <section className="growth-cost-section" aria-label="侠客养成消耗">
                  {renderGrowthCostCard(
                    '升级',
                    `Lv.${selectedHero.level} → Lv.${selectedHero.level + 1}`,
                    selectedHeroGrowthPreview.levelUp,
                  )}
                  {renderGrowthCostCard(
                    '升星',
                    selectedHeroGrowthPreview.starUp.status === 'maxed'
                      ? '满星'
                      : `${selectedHero.stars}星 → ${selectedHero.stars + 1}星`,
                    selectedHeroGrowthPreview.starUp,
                  )}
                </section>
              )}

              <div className="detail-actions">
                <button
                  className="action-btn levelup"
                  type="button"
                  onClick={() => handleLevelUp(selectedHero.id)}
                  disabled={Boolean(heroActionBusy)}
                >
                  {heroActionBusy === 'levelup' ? '升级中' : '升级'}
                </button>
                <button
                  className="action-btn starup"
                  type="button"
                  onClick={() => handleStarUp(selectedHero.id)}
                  disabled={Boolean(heroActionBusy) || selectedHeroGrowthPreview?.starUp.status === 'maxed'}
                >
                  {heroActionBusy === 'starup' ? '升星中' : '升星'}
                </button>
              </div>

              {selectedHeroSkinOptions.length > 0 && (
                <section className="skin-section">
                  <div className="skin-section-header">
                    <div>
                      <span className="skin-section-kicker">外观</span>
                      <h4>侠客皮肤</h4>
                    </div>
                    {skinPreviewMode && <span className="skin-preview-tag">本地试穿</span>}
                  </div>

                  <div className="skin-strip">
                    {selectedHeroSkinOptions.map((skin) => (
                      <button
                        key={skin.id}
                        type="button"
                        className={`skin-card ${skin.equipped ? 'equipped' : ''} ${!skin.owned ? 'locked' : ''}`}
                        style={{ '--skin-accent': getQualityColor(skin.quality) } as CSSProperties}
                        onClick={() => handleEquipSkin(selectedHero, skin)}
                        disabled={skinActionBusyId === skin.id}
                      >
                        <div className="skin-thumb">
                          {skin.portraitPath ? (
                            <img src={`/images/${skin.portraitPath}`} alt={skin.name} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                          ) : (
                            <span>{selectedHero.name.charAt(0)}</span>
                          )}
                          {!skin.owned && <span className="skin-lock">锁</span>}
                        </div>
                        <div className="skin-meta">
                          <strong>{skin.name}</strong>
                          <span>{getQualityName(skin.quality)}</span>
                        </div>
                        <span className="skin-action">
                          {skinActionBusyId === skin.id ? '处理中' : skin.equipped ? '使用中' : skin.owned ? '换上' : '解锁'}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {selectedHero.story && (
                <section className="detail-story">
                  <h4>人物简介</h4>
                  <p>{selectedHero.story}</p>
                </section>
              )}
            </>
          ) : (
            <div className="hero-detail-empty">请从左侧名册中选择侠客</div>
          )}
        </main>
      </div>
    </div>
  )
}
