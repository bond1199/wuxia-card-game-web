/**
 * 武功阁面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore, Martial } from '../../store/gameStore'
import { martialApi } from '../../net/api'
import './MartialPanel.css'

// 品质颜色映射
const QUALITY_COLORS: Record<string, string> = {
  legendary: '#FF8C00',
  epic: '#9932CC',
  rare: '#4169E1',
  common: '#32CD32',
}

const QUALITY_NAMES: Record<string, string> = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  common: '普通',
}

// 模拟武功数据（API 失败时使用）
const MOCK_MARTIALS: Martial[] = [
  { id: 1, name: '独孤九剑', type: 'external', quality: 'legendary', stars: 5, owned: 1, effects: { atk: 450, crit: 15 }, skill: '破剑式', desc: '天下武功，唯快不破。' },
  { id: 2, name: '易筋经', type: 'internal', quality: 'legendary', stars: 5, owned: 1, effects: { hp: 2000, def: 150 }, skill: '洗髓', desc: '少林至高心法。' },
  { id: 3, name: '吸星大法', type: 'internal', quality: 'epic', stars: 4, owned: 1, effects: { atk: 320, hp: 800 }, skill: '吸星', desc: '吸取敌方内力化为己用。' },
  { id: 4, name: '降龙十八掌', type: 'external', quality: 'legendary', stars: 5, owned: 1, effects: { atk: 500, crit: 20 }, skill: '亢龙有悔', desc: '天下第一掌法。' },
  { id: 5, name: '玉女心经', type: 'internal', quality: 'epic', stars: 4, owned: 1, effects: { hp: 1500, spd: 20 }, skill: '玉女素心', desc: '古墓派至高心法。' },
  { id: 6, name: '铁布衫', type: 'external', quality: 'rare', stars: 3, owned: 2, effects: { def: 120 }, skill: '金钟罩', desc: '外功防御秘技。' },
  { id: 7, name: '清风剑法', type: 'external', quality: 'common', stars: 2, owned: 3, effects: { atk: 100 }, skill: '清风拂柳', desc: '入门剑法。' },
  { id: 8, name: '九阴白骨爪', type: 'external', quality: 'rare', stars: 3, owned: 1, effects: { atk: 250, crit: 10 }, skill: '白骨索命', desc: '九阴真经中的爪法。' },
]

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
    martialApi.getList().then((res: any) => {
      if (res.code === 0 && res.data) {
        const martialList = Array.isArray(res.data) ? res.data : (res.data.martials || [])
        const martials = martialList.map((m: any) => ({
          id: m.id,
          name: m.name || m.config_id?.replace('martial_', '') || '未知',
          type: m.type || 'external',
          quality: m.quality || 'common',
          stars: m.stars || 1,
          owned: m.owned || 1,
          effects: m.effects || {},
          skill: m.skill || '',
          desc: m.desc || m.description || ''
        }))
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
          {['all', 'legendary', 'epic', 'rare', 'common'].map(q => (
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
          {['all', 'internal', 'external'].map(t => (
            <span
              key={t}
              className={`filter-tag ${typeFilter === t ? 'active' : ''}`}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? '全部' : t === 'internal' ? '内功' : '外功'}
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
              <div className="martial-icon">{m.type === 'internal' ? '🔮' : '⚔️'}</div>
              <div className="martial-info">
                <div className="martial-name">{m.name}</div>
                <div className="martial-meta">
                  <span style={{ color: QUALITY_COLORS[m.quality] }}>{QUALITY_NAMES[m.quality]}</span>
                  <span>⭐{m.stars}</span>
                  <span>x{m.owned}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {selectedMartial && (
          <div className="martial-detail">
            <div className={`detail-header quality-${selectedMartial.quality}`}>
              <div className="detail-icon">{selectedMartial.type === 'internal' ? '🔮' : '⚔️'}</div>
              <div className="detail-title">
                <h3>{selectedMartial.name}</h3>
                <span style={{ color: QUALITY_COLORS[selectedMartial.quality] }}>
                  {QUALITY_NAMES[selectedMartial.quality]} · {'⭐'.repeat(selectedMartial.stars)}
                </span>
              </div>
            </div>
            <div className="detail-skill">
              <span className="skill-label">招式:</span>
              <span className="skill-name">{selectedMartial.skill}</span>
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
          </div>
        )}
      </div>
    </div>
  )
}
