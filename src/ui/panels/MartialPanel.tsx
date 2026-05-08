/**
 * 武功阁面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore, Martial } from '../../store/gameStore'
import { acupointApi, martialApi } from '../../net/api'
import { getMartialConfig, loadMartialConfigs, MARTIAL_TYPE_NAMES } from '../../config/martialConfig'
import './MartialPanel.css'

// 品质颜色映射
const QUALITY_COLORS: Record<string, string> = {
  legendary: '#FF8C00',
  epic: '#9932CC',
  rare: '#4169E1',
  uncommon: '#32CD32',
  common: '#32CD32',
}

const QUALITY_NAMES: Record<string, string> = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  uncommon: '良品',
  common: '普通',
}

// 模拟武功数据（API 失败时使用）
const MOCK_MARTIALS: Martial[] = [
  { id: 1, name: '独孤九剑', type: 'instant_damage', quality: 'legendary', level: 1, rank: 0, exp: 0, expToNext: 100, stars: 1, owned: 1, effects: { atk: 450, crit: 15 }, skill: '破剑式', desc: '天下武功，唯快不破。', neiliCost: 6 },
  { id: 2, name: '易筋经', type: 'heal', quality: 'legendary', level: 1, rank: 0, exp: 0, expToNext: 100, stars: 1, owned: 1, effects: { hp: 2000, def: 150 }, skill: '洗髓', desc: '少林至高心法。', neiliCost: 6, neiliRecover: 2 },
  { id: 3, name: '吸星大法', type: 'buff', quality: 'epic', level: 1, rank: 0, exp: 0, expToNext: 100, stars: 1, owned: 1, effects: { atk: 320, hp: 800 }, skill: '吸星', desc: '吸取敌方内力化为己用。', neiliCost: 5, neiliRecover: 3 },
]

const MARTIAL_ACUPOINTS = [
  { id: 'martial_origin_1', name: '行气', req: 'Lv.5', effect: '内力流转' },
  { id: 'martial_origin_2', name: '凝神', req: 'Lv.7', effect: '命中精进' },
  { id: 'martial_origin_3', name: '化境', req: 'Lv.10', effect: '招式质变' },
]

function formatMartialSummary(config: any, fallbackDesc: string) {
  if (!config) {
    return fallbackDesc
  }

  const fragments = [
    MARTIAL_TYPE_NAMES[config.type] || config.type,
    `消耗 ${config.neiliCost ?? 0} 内力`,
  ]

  if (config.neiliRecover) {
    fragments.push(`施放后回复 ${config.neiliRecover} 内力`)
  }

  if (fallbackDesc) {
    fragments.push(fallbackDesc)
  }

  return fragments.join(' · ')
}

function qualityKeyFromConfig(config: any): Martial['quality'] {
  const quality = Number(config?.quality || 1)
  if (quality >= 5) return 'legendary'
  if (quality === 4) return 'epic'
  if (quality === 3) return 'rare'
  if (quality === 2) return 'uncommon'
  return 'common'
}

function normalizeMartial(instance: any): Martial {
  const configId = instance.config_id || instance.configId
  const config = configId ? getMartialConfig(configId) : undefined
  const rank = Number(instance.rank ?? 0)
  const quality = qualityKeyFromConfig(config)
  return {
    id: instance.id,
    configId,
    name: instance.name || config?.name || configId?.replace('martial_', '') || '未知',
    type: config?.type || instance.type || 'instant_damage',
    quality,
    qualityNum: config?.quality,
    qualityName: config?.quality ? QUALITY_NAMES[quality] : undefined,
    level: Number(instance.level ?? 1),
    rank,
    exp: Number(instance.exp ?? 0),
    expToNext: Number(instance.exp_to_next ?? instance.expToNext ?? 100),
    stars: rank + 1,
    owned: instance.owned || 1,
    effects: instance.effects || {},
    skill: instance.skill || config?.name || '',
    desc: formatMartialSummary(config, instance.desc || instance.description || ''),
    neiliCost: config?.neiliCost,
    neiliRecover: config?.neiliRecover,
    imagePath: config?.imagePath,
    acupoints: config?.acupoints,
    acupointOpened: instance.acupoint_opened || instance.acupointOpened || {},
    enlightened: Boolean(instance.enlightened),
  }
}

function getRankMultiplier(rank: number = 0) {
  if (rank <= 0) return '100%'
  if (rank === 1) return '108%'
  if (rank === 2) return '116%'
  if (rank === 3) return '125%'
  if (rank === 4) return '135%'
  return '150%'
}

export default function MartialPanel() {
  const navigate = useNavigate()
  const { martials, setMartials, addToast } = useGameStore()
  const [qualityFilter, setQualityFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [selectedMartial, setSelectedMartial] = useState<Martial | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  // 获取武功列表
  useEffect(() => {
    setIsLoading(true)
    loadMartialConfigs().then(() => martialApi.getList()).then((res: any) => {
      if (res.code === 0 && res.data) {
        const martialList = Array.isArray(res.data) ? res.data : (res.data.martials || [])
        const martials = martialList.map(normalizeMartial)
        setMartials(martials)
      }
    }).catch(() => {
      setMartials(MOCK_MARTIALS)
    }).finally(() => {
      setIsLoading(false)
    })
  }, [setMartials])

  // 使用 store 中的数据或 mock 数据
  const displayMartials = martials.length > 0 ? martials : MOCK_MARTIALS
  const filteredMartials = displayMartials.filter(m => {
    if (qualityFilter !== 'all' && m.quality !== qualityFilter) return false
    if (typeFilter !== 'all' && m.type !== typeFilter) return false
    return true
  })

  const updateMartialFromResponse = (data: any) => {
    const normalized = normalizeMartial(data)
    setMartials(displayMartials.map((m) => String(m.id) === String(normalized.id) ? { ...m, ...normalized } : m))
    setSelectedMartial((current) => current && String(current.id) === String(normalized.id) ? { ...current, ...normalized } : current)
  }

  const handleAddExp = async () => {
    if (!selectedMartial) return
    try {
      const res: any = await martialApi.addExp(selectedMartial.id, 100)
      if (res.code === 0 && res.data) {
        updateMartialFromResponse(res.data)
        addToast({ message: '武功经验 +100', type: 'success' })
      } else {
        addToast({ message: res.message || res.msg || '经验材料不足', type: 'warning' })
      }
    } catch (err: any) {
      addToast({ message: err?.message || err?.msg || '注入经验失败', type: 'error' })
    }
  }

  const handleUpgrade = async () => {
    if (!selectedMartial) return
    try {
      const res: any = await martialApi.upgrade(selectedMartial.id)
      if (res.code === 0 && res.data) {
        updateMartialFromResponse(res.data)
        addToast({ message: '武功升级成功', type: 'success' })
      } else {
        addToast({ message: res.message || res.msg || '经验不足', type: 'warning' })
      }
    } catch (err: any) {
      addToast({ message: err?.message || err?.msg || '升级失败', type: 'error' })
    }
  }

  const handleRankUp = async () => {
    if (!selectedMartial) return
    try {
      const res: any = await martialApi.rankUp(selectedMartial.id)
      if (res.code === 0 && res.data) {
        updateMartialFromResponse(res.data)
        addToast({ message: '武功升阶成功', type: 'success' })
      } else {
        addToast({ message: res.message || res.msg || '专属碎片不足', type: 'warning' })
      }
    } catch (err: any) {
      addToast({ message: err?.message || err?.msg || '升阶失败', type: 'error' })
    }
  }

  const handleOpenAcupoint = async (acupointId: string) => {
    if (!selectedMartial) return
    try {
      const res: any = await acupointApi.openMartial(selectedMartial.id, acupointId)
      if (res.code === 0 && res.data) {
        updateMartialFromResponse(res.data)
        addToast({ message: '穴位已开辟', type: 'success' })
      } else {
        addToast({ message: res.message || res.msg || '开穴条件不足', type: 'warning' })
      }
    } catch (err: any) {
      addToast({ message: err?.message || err?.msg || '开穴失败', type: 'error' })
    }
  }

  return (
    <div className="martial-panel">
      <div className="martial-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">📜 武功阁</div>
        <div style={{ width: 36 }}></div>
      </div>

      <div className="martial-filters">
        <div className="filter-row">
          <span className="filter-label">品质:</span>
          {['all', 'legendary', 'epic', 'rare', 'uncommon', 'common'].map(q => (
            <span
              key={q}
              className={`filter-tag ${qualityFilter === q ? 'active' : ''}`}
              onClick={() => setQualityFilter(q)}
            >
              {q === 'all' ? '全部' : QUALITY_NAMES[q as keyof typeof QUALITY_NAMES]}
            </span>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">类型:</span>
          {['all', 'instant_damage', 'delayed_damage', 'heal', 'buff', 'debuff'].map(t => (
            <span
              key={t}
              className={`filter-tag ${typeFilter === t ? 'active' : ''}`}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? '全部' : MARTIAL_TYPE_NAMES[t] || t}
            </span>
          ))}
        </div>
      </div>

      <div className="martial-content">
        <div className="martial-list">
          {filteredMartials.map(m => (
            <div
              key={m.id}
              className={`martial-card ${selectedMartial?.id === m.id ? 'selected' : ''} quality-${m.quality}`}
              onClick={() => setSelectedMartial(m)}
            >
              <div className="martial-icon">
                {m.imagePath ? (
                  <img src={`/images/${m.imagePath}`} alt={m.name} />
                ) : (
                  m.type === 'internal' ? '🔮' : '⚔️'
                )}
              </div>
              <div className="martial-info">
                <div className="martial-name">{m.name}</div>
                <div className="martial-meta">
                  <span style={{ color: QUALITY_COLORS[m.quality] }}>{QUALITY_NAMES[m.quality]}</span>
                  <span>Lv.{m.level ?? 1}</span>
                  <span>{m.rank ?? 0}阶</span>
                  <span>x{m.owned}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {selectedMartial && (
          <div className="martial-detail">
            <div className={`detail-header quality-${selectedMartial.quality}`}>
              <div className="detail-icon">
                {selectedMartial.imagePath ? (
                  <img src={`/images/${selectedMartial.imagePath}`} alt={selectedMartial.name} />
                ) : (
                  selectedMartial.type === 'internal' ? '🔮' : '⚔️'
                )}
              </div>
              <div className="detail-title">
                <h3>{selectedMartial.name}</h3>
                <span style={{ color: QUALITY_COLORS[selectedMartial.quality] }}>
                  {QUALITY_NAMES[selectedMartial.quality]} · Lv.{selectedMartial.level ?? 1} · {selectedMartial.rank ?? 0}阶
                  {selectedMartial.enlightened ? ' · 已悟道' : ''}
                </span>
              </div>
            </div>
            <div className="martial-growth">
              <div className="growth-stat">
                <span>经验</span>
                <strong>{selectedMartial.exp ?? 0}/{selectedMartial.expToNext ?? 100}</strong>
              </div>
              <div className="growth-effects">
                <span>等级每级提升招式效果</span>
                <span>升阶倍率 {getRankMultiplier(selectedMartial.rank)}</span>
                <span>{selectedMartial.enlightened ? '悟道已生效：内力-1 / 命中提升 / 状态强化' : '全穴位开启后可悟道'}</span>
              </div>
              <div className="growth-actions">
                <button onClick={handleAddExp}>注入经验</button>
                <button onClick={handleUpgrade}>升级</button>
                <button onClick={handleRankUp}>升阶</button>
              </div>
            </div>
            <div className="detail-skill">
              <span className="skill-label">招式:</span>
              <span className="skill-name">{selectedMartial.skill}</span>
            </div>
            <div className="detail-skill">
              <span className="skill-label">内力:</span>
              <span className="skill-name">
                {`消耗 ${selectedMartial.neiliCost ?? 0}`}
                {selectedMartial.neiliRecover ? ` · 回复 ${selectedMartial.neiliRecover}` : ''}
              </span>
            </div>
            <div className="detail-effects">
              <span className="effect-label">属性加成:</span>
              <div className="effect-list">
                {Object.entries(selectedMartial.effects).map(([key, val]) => (
                  <span key={key} className="effect-item">
                    {key === 'atk' ? '攻击' : key === 'def' ? '防御' : key === 'hp' ? '气血' :
                     key === 'spd' ? '速度' : key === 'crit' ? '暴击' : key} +{val}
                  </span>
                ))}
              </div>
            </div>
            <div className="detail-desc">{selectedMartial.desc}</div>
            <div className="martial-acupoints">
              {MARTIAL_ACUPOINTS.map((point) => {
                const opened = Boolean(selectedMartial.acupointOpened?.[point.id])
                return (
                  <button
                    key={point.id}
                    className={opened ? 'opened' : ''}
                    onClick={() => !opened && handleOpenAcupoint(point.id)}
                    disabled={opened}
                  >
                    <span>{point.name}</span>
                    <small>{opened ? '已开' : `${point.req} · ${point.effect}`}</small>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
