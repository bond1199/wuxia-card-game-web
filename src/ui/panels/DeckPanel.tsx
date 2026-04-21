/**
 * 阵容编辑面板
 */
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore, Hero } from '../../store/gameStore'
import { heroApi, martialApi, deckApi } from '../../net/api'
import { loadHeroConfigs, mergeHeroList } from '../../config/heroConfig'
import { loadMartialConfigs, mergeMartialList, MARTIAL_QUALITY_COLORS } from '../../config/martialConfig'
import './DeckPanel.css'

// 品质颜色映射
const QUALITY_COLORS: Record<string, string> = {
  legendary: '#FF8C00',
  epic: '#9932CC',
  rare: '#4169E1',
  common: '#32CD32',
}

// 武功类型名称
const MARTIAL_TYPE_NAMES: Record<string, string> = {
  instant_damage: '瞬发',
  delayed_damage: '延迟',
  heal: '治疗',
  buff: '增益',
  debuff: '减益',
}

// 阵容最大侠客数（设计文档规定）
const MAX_DECK_SIZE = 3

type DeckType = 'default' | 'pvp' | 'pve'

type DeckPayload = {
  id?: string
  name?: string
  deck_type?: DeckType
  hero_ids?: string[]
  martial_assignment?: Record<string, string[]>
}

const EMPTY_DECK: DeckPayload = {
  hero_ids: Array(MAX_DECK_SIZE).fill(''),
  martial_assignment: {},
}

function extractDeckPayloads(data: any): Record<DeckType, DeckPayload> {
  return {
    default: data?.default_deck || data || EMPTY_DECK,
    pvp: data?.pvp_deck || EMPTY_DECK,
    pve: data?.pve_deck || EMPTY_DECK,
  }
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

function findHeroForDeckId(heroId: string, heroList: Hero[]) {
  const numericHeroId = extractNumericHeroId(heroId)

  return heroList.find((hero) => {
    if (String(hero.id) === heroId || hero.configId === heroId) {
      return true
    }

    if (numericHeroId === null) {
      return false
    }

    return String(hero.id) === String(numericHeroId)
  }) || null
}

export default function DeckPanel() {
  const navigate = useNavigate()
  const { heroes, setHeroes, formation, setFormation, addToast } = useGameStore()
  const [slots, setSlots] = useState<(Hero | null)[]>(Array(MAX_DECK_SIZE).fill(null))
  const [activeDeckType, setActiveDeckType] = useState<DeckType>('default')
  const [deckPayloads, setDeckPayloads] = useState<Record<DeckType, DeckPayload>>({
    default: EMPTY_DECK,
    pvp: EMPTY_DECK,
    pve: EMPTY_DECK,
  })
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const hasLoadedRef = useRef(false)
  
  // 武功相关状态
  const [martials, setMartials] = useState<any[]>([])
  const [selectedMartialSlot, setSelectedMartialSlot] = useState<{ heroIndex: number; slotIndex: number } | null>(null)
  const [heroMartials, setHeroMartials] = useState<Record<string, string[]>>({}) // heroId -> martialIds

  const applyDeckPayload = (deck: DeckPayload, heroList: Hero[]) => {
    const heroIds = deck?.hero_ids || []
    const nextSlots = heroIds.map((heroId) => {
      if (!heroId) return null
      return findHeroForDeckId(heroId, heroList)
    })

    while (nextSlots.length < MAX_DECK_SIZE) {
      nextSlots.push(null)
    }

    const normalizedMartials: Record<string, string[]> = {}
    const rawMartialAssignment = deck?.martial_assignment || {}

    Object.entries(rawMartialAssignment).forEach(([heroId, martialIds]) => {
      const matchedHero = findHeroForDeckId(heroId, heroList)
      if (!matchedHero || !Array.isArray(martialIds)) {
        return
      }

      normalizedMartials[String(matchedHero.id)] = martialIds.map((martialId) => String(martialId))
    })

    setSlots(nextSlots.slice(0, MAX_DECK_SIZE))
    setHeroMartials(normalizedMartials)
    setSelectedSlot(null)
    setSelectedMartialSlot(null)
  }

  // 加载侠客列表和阵容
  useEffect(() => {
    const loadData = async () => {
      // 防止 React StrictMode 导致的重复请求
      if (hasLoadedRef.current) return
      hasLoadedRef.current = true

      try {
        // 先加载配置表
        await Promise.all([
          loadHeroConfigs(),
          loadMartialConfigs()
        ])
        
        // 并行加载侠客、武功和阵容
        const [heroesRes, martialsRes, deckRes] = await Promise.all([
          heroApi.getList().catch(() => ({ data: [] })),
          martialApi.getList().catch(() => ({ data: [] })),
          deckApi.get().catch(() => ({ data: { hero_ids: Array(MAX_DECK_SIZE).fill(''), martial_assignment: {} } }))
        ])

        // 调试：查看API返回
        console.log('[DeckPanel] heroesRes:', heroesRes)
        console.log('[DeckPanel] martialsRes:', martialsRes)
        console.log('[DeckPanel] deckRes:', deckRes)

        // 后端返回 { code: 0, data: [...] }，data 直接是数组
        const instances = (heroesRes as any).data || []
        const martialInstances = (martialsRes as any).data || []

        console.log('[DeckPanel] instances:', instances)
        console.log('[DeckPanel] martialInstances:', martialInstances)
        console.log('[DeckPanel] martialConfigs loaded:', loadMartialConfigs() !== null)
        
        // 合并实例数据和配置数据
        const mergedHeroes = mergeHeroList(instances)
        const mergedMartials = mergeMartialList(martialInstances)
        
        console.log('[DeckPanel] mergedHeroes:', mergedHeroes.map((h: any) => ({ id: h.id, configId: h.configId, name: h.name })))
        
        setHeroes(mergedHeroes)
        setMartials(mergedMartials)

        const nextDeckPayloads = extractDeckPayloads((deckRes as any).data)
        setDeckPayloads(nextDeckPayloads)
        applyDeckPayload(nextDeckPayloads.default, mergedHeroes)
      } catch (err) {
        console.error('加载阵容数据失败:', err)
      }
    }
    
    loadData()
  }, [setHeroes])

  useEffect(() => {
    if (heroes.length === 0) return
    applyDeckPayload(deckPayloads[activeDeckType] || EMPTY_DECK, heroes)
  }, [activeDeckType, deckPayloads, heroes])

  // 可用侠客（未上阵的）
  const availableHeroes = heroes.filter(
    h => !slots.some(s => s?.id === h.id)
  )

  const handleSelectSlot = (index: number) => {
    setSelectedSlot(selectedSlot === index ? null : index)
  }

  const handlePlaceHero = (hero: Hero) => {
    if (selectedSlot === null) {
      // 找第一个空位
      const emptySlot = slots.findIndex(s => s === null)
      if (emptySlot >= 0) {
        const newSlots = [...slots]
        newSlots[emptySlot] = hero
        setSlots(newSlots)
      }
    } else {
      const newSlots = [...slots]
      newSlots[selectedSlot] = hero
      setSlots(newSlots)
      setSelectedSlot(null)
    }
  }

  const handleRemoveHero = (index: number) => {
    const newSlots = [...slots]
    newSlots[index] = null
    setSlots(newSlots)
    
    // 同时清除该侠客的武功配置
    const heroId = slots[index]?.id
    if (heroId && heroMartials[String(heroId)]) {
      const newHeroMartials = { ...heroMartials }
      delete newHeroMartials[String(heroId)]
      setHeroMartials(newHeroMartials)
    }
  }
  
  // 武功选择相关
  const handleSelectMartialSlot = (heroIndex: number, slotIndex: number) => {
    if (!slots[heroIndex]) return // 没有侠客不能选武功
    setSelectedMartialSlot({ heroIndex, slotIndex })
  }
  
  const handleEquipMartial = (martial: any) => {
    if (!selectedMartialSlot) return
    
    const { heroIndex, slotIndex } = selectedMartialSlot
    const heroId = String(slots[heroIndex]!.id)
    
    // 更新武功配置
    const currentMartials = heroMartials[heroId] || []
    const newMartials = [...currentMartials]
    newMartials[slotIndex] = martial.configId || martial.id
    
    setHeroMartials({
      ...heroMartials,
      [heroId]: newMartials
    })
    
    setSelectedMartialSlot(null)
  }
  
  const handleRemoveMartial = (heroIndex: number, slotIndex: number) => {
    const heroId = String(slots[heroIndex]!.id)
    const currentMartials = heroMartials[heroId] || []
    
    if (currentMartials[slotIndex]) {
      const newMartials = [...currentMartials]
      newMartials[slotIndex] = ''
      
      setHeroMartials({
        ...heroMartials,
        [heroId]: newMartials
      })
    }
  }
  
  // 可用武功（过滤掉已装备的）
  const getAvailableMartials = (heroIndex: number) => {
    const hero = slots[heroIndex]
    if (!hero) return []
    
    const equippedIds = Object.values(heroMartials).flat().filter(id => id)
    return martials.filter(m => !equippedIds.includes(m.configId || m.id))
  }

  const handleSave = async () => {
    setIsLoading(true)
    try {
      const heroIds = slots.map(s => s?.id ?? null)
      
      // 构建 martial_assignment（只包含有武功的侠客）
      const martialAssignment: Record<string, string[]> = {}
      Object.keys(heroMartials).forEach(heroId => {
        const martials = heroMartials[heroId].filter(id => id) // 过滤空值
        if (martials.length > 0) {
          martialAssignment[heroId] = martials
        }
      })
      
      // 调用 API 保存阵容
      const res: any = await deckApi.save(heroIds as Array<number | string | null>, martialAssignment, activeDeckType)
      
      if (res.code === 0) {
        setDeckPayloads((prev) => ({
          ...prev,
          [activeDeckType]: {
            ...prev[activeDeckType],
            deck_type: activeDeckType,
            hero_ids: heroIds.map((id) => id ? String(id) : ''),
            martial_assignment: martialAssignment,
          },
        }))
        if (activeDeckType === 'default' || activeDeckType === 'pvp') {
          setFormation({
            ...formation,
            slots: heroIds.map((id) => typeof id === 'number' ? id : (id ? parseInt(String(id), 10) || null : null)),
            name: activeDeckType === 'default' ? '默认阵容' : 'PVP阵容',
            martialAssignment,
          })
        }
        addToast({ message: `${activeDeckType.toUpperCase()} 阵容保存成功！`, type: 'success' })
        navigate(-1)
      } else {
        addToast({ message: res.msg || '保存失败', type: 'error' })
      }
    } catch (err) {
      // API 失败时只保存到本地
      const heroIds = slots.map(s => s?.id ?? null)
      if (activeDeckType === 'default' || activeDeckType === 'pvp') {
        setFormation({
          ...formation,
          slots: heroIds.map((id) => typeof id === 'number' ? id : (id ? parseInt(String(id), 10) || null : null)),
          name: activeDeckType === 'default' ? '默认阵容' : 'PVP阵容',
          martialAssignment: heroMartials,
        })
      }
      addToast({ message: '已保存到本地', type: 'info' })
      navigate(-1)
    } finally {
      setIsLoading(false)
    }
  }

  const totalPower = slots.reduce((sum, s) => sum + (s ? (s.atk || 0) + (s.def || 0) + (s.hp || 0) / 10 : 0), 0)

  return (
    <div className="deck-panel">
      <div className="deck-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">⚔ 阵容编辑</div>
        <div className="power-badge">战力 {Math.floor(totalPower)}</div>
      </div>

      <div className="deck-type-tabs">
        {([
          ['default', '默认阵容'],
          ['pvp', 'PVP阵容'],
          ['pve', 'PVE阵容'],
        ] as Array<[DeckType, string]>).map(([deckType, label]) => (
          <button
            key={deckType}
            type="button"
            className={`deck-type-tab ${activeDeckType === deckType ? 'active' : ''}`}
            onClick={() => setActiveDeckType(deckType)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 阵容槽位 */}
      <div className="deck-formation">
        <div className="formation-title">当前阵容: {activeDeckType === 'default' ? '默认' : activeDeckType.toUpperCase()}</div>
        <div className="formation-slots">
          {slots.map((hero, i) => (
            <div
              key={i}
              className={`formation-slot ${selectedSlot === i ? 'selected' : ''} ${hero ? 'filled' : 'empty'}`}
              onClick={() => handleSelectSlot(i)}
            >
              {hero ? (
                <>
                  <div className="slot-avatar" style={{ borderColor: QUALITY_COLORS[hero.quality] }}>
                    {hero.imagePath ? (
                      <img 
                        src={`/images/${hero.imagePath}`} 
                        alt={hero.name}
                        className="hero-image"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none'
                        }}
                      />
                    ) : (
                      hero.name.charAt(0)
                    )}
                  </div>
                  <div className="slot-name">{hero.name}</div>
                  
                  {/* 武功槽位 */}
                  <div className="martial-slots">
                    {[0, 1].map(mIndex => {
                      const heroId = String(hero.id)
                      const martialId = heroMartials[heroId]?.[mIndex]
                      const martial = martialId ? martials.find(m => m.configId === martialId || m.id === martialId) : null
                      
                      return (
                        <div
                          key={mIndex}
                          className={`martial-slot ${martial ? 'equipped' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectMartialSlot(i, mIndex)
                          }}
                          style={martial ? { borderColor: MARTIAL_QUALITY_COLORS[martial.qualityNum] } : {}}
                        >
                          {martial ? (
                            <>
                              <span className="martial-icon">⚔</span>
                              <span className="martial-type">{MARTIAL_TYPE_NAMES[martial.type]}</span>
                              <div 
                                className="martial-remove"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRemoveMartial(i, mIndex)
                                }}
                              >×</div>
                            </>
                          ) : (
                            <span className="martial-empty">+</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  
                  <div className="slot-remove" onClick={(e) => { e.stopPropagation(); handleRemoveHero(i) }}>✕</div>
                </>
              ) : (
                <div className="slot-empty">+</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 侠客选择列表 */}
      <div className="deck-hero-list">
        <div className="list-title">选择侠客</div>
        <div className="hero-grid">
          {availableHeroes.map(hero => (
            <div
              key={hero.id}
              className={`hero-option quality-${hero.quality}`}
              onClick={() => handlePlaceHero(hero)}
            >
              <div className="hero-avatar" style={{ borderColor: QUALITY_COLORS[hero.quality] }}>
                {hero.imagePath ? (
                  <img 
                    src={`/images/${hero.imagePath}`} 
                    alt={hero.name}
                    className="hero-image"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none'
                    }}
                  />
                ) : (
                  hero.name.charAt(0)
                )}
              </div>
              <div className="hero-name">{hero.name}</div>
              <div className="hero-level">Lv.{hero.level}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 武功选择弹窗 */}
      {selectedMartialSlot && (
        <div className="martial-select-modal" onClick={() => setSelectedMartialSlot(null)}>
          <div className="martial-select-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">选择武功</div>
              <div className="modal-close" onClick={() => setSelectedMartialSlot(null)}>×</div>
            </div>
            
            <div className="martial-grid">
              {getAvailableMartials(selectedMartialSlot.heroIndex).map(martial => (
                <div
                  key={martial.id}
                  className={`martial-option quality-${martial.quality}`}
                  onClick={() => handleEquipMartial(martial)}
                  style={{ borderLeftColor: MARTIAL_QUALITY_COLORS[martial.qualityNum] }}
                >
                  <div className="martial-header">
                    <span className="martial-name">{martial.name}</span>
                    <span className="martial-level">Lv.{martial.level}</span>
                  </div>
                  <div className="martial-type-badge">{martial.typeName}</div>
                  <div className="martial-stats">
                    <span>伤害率: {(martial.damageRate * 100).toFixed(0)}%</span>
                    <span>命中: {(martial.hitRate * 100).toFixed(0)}%</span>
                  </div>
                </div>
              ))}
              
              {getAvailableMartials(selectedMartialSlot.heroIndex).length === 0 && (
                <div className="no-martials">暂无可用武功</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 底部操作 */}
      <div className="deck-actions">
        <button className="btn btn-dark" onClick={() => navigate(-1)}>取消</button>
        <button className="btn btn-gold" onClick={handleSave}>保存阵容</button>
      </div>
    </div>
  )
}
