/**
 * 副本面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { coopApi } from '../../net/api'
import { getBattleRoutePath, isBattleInProgress } from '../../utils/battle'
import './DungeonPanel.css'

// 章节数据
interface Chapter {
  id: number
  name: string
  icon: string
  desc: string
  stages: Stage[]
  isUnlocked: boolean
  isCompleted: boolean
}

// 关卡数据
interface Stage {
  id: number
  name: string
  difficulty: 'normal' | 'hard' | 'hell'
  reward: string
  stamina: number
  isUnlocked: boolean
  isCompleted: boolean
  stars: number // 0-3
}

const MOCK_CHAPTERS: Chapter[] = [
  {
    id: 1,
    name: '新手试炼',
    icon: '🌱',
    desc: '初入江湖，先从基础开始',
    isUnlocked: true,
    isCompleted: false,
    stages: [
      { id: 101, name: '华山脚下', difficulty: 'normal', reward: '金币+500', stamina: 5, isUnlocked: true, isCompleted: true, stars: 3 },
      { id: 102, name: '华山山道', difficulty: 'normal', reward: '金币+800', stamina: 8, isUnlocked: true, isCompleted: true, stars: 3 },
      { id: 103, name: '华山论剑', difficulty: 'hard', reward: '侠客令x1', stamina: 12, isUnlocked: true, isCompleted: false, stars: 0 },
    ]
  },
  {
    id: 2,
    name: '福威镖局',
    icon: '🚩',
    desc: '林家灭门，江湖震动',
    isUnlocked: true,
    isCompleted: false,
    stages: [
      { id: 201, name: '福威镖局', difficulty: 'normal', reward: '金币+1200', stamina: 10, isUnlocked: true, isCompleted: true, stars: 2 },
      { id: 202, name: '青城派', difficulty: 'normal', reward: '金币+1500', stamina: 12, isUnlocked: true, isCompleted: false, stars: 0 },
      { id: 203, name: '辟邪剑谱', difficulty: 'hell', reward: '武功宝箱', stamina: 20, isUnlocked: false, isCompleted: false, stars: 0 },
    ]
  },
  {
    id: 3,
    name: '日月神教',
    icon: '🌙',
    desc: '魔教教主，势力庞大',
    isUnlocked: false,
    isCompleted: false,
    stages: [
      { id: 301, name: '黑木崖', difficulty: 'hard', reward: '稀有武功', stamina: 18, isUnlocked: false, isCompleted: false, stars: 0 },
      { id: 302, name: '东方不败', difficulty: 'hell', reward: '传说侠客', stamina: 30, isUnlocked: false, isCompleted: false, stars: 0 },
    ]
  },
]

export default function DungeonPanel() {
  const navigate = useNavigate()
  const { player, isLoggedIn, _hydrated, battle, setBattle } = useGameStore()
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(MOCK_CHAPTERS[0])
  const [selectedStage, setSelectedStage] = useState<Stage | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>(MOCK_CHAPTERS)
  const [rooms, setRooms] = useState<any[]>([])
  const activeBattlePath = isBattleInProgress(battle) ? getBattleRoutePath(battle) : null

  // 获取房间列表（组队副本）- 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    coopApi.getRoomList().then((res: any) => {
      if (res.code === 0 && res.data) {
        setRooms(res.data.rooms || [])
      }
    }).catch(() => {
      // 使用空房间列表
    })
  }, [_hydrated, isLoggedIn])

  // 创建或加入房间
  const handleJoinRoom = async (roomId?: number) => {
    try {
      if (roomId) {
        // 加入已有房间
        await coopApi.joinRoom(roomId)
      } else if (selectedStage) {
        // 创建新房间
        await coopApi.createRoom(selectedStage.id)
      }
      // 跳转到战斗页面
      navigate('/battle')
    } catch (error) {
      console.error('加入���间失败:', error)
    }
  }

  const handleStageClick = (stage: Stage) => {
    if (stage.isUnlocked) {
      setSelectedStage(stage)
    }
  }

  const handleStartBattle = () => {
    if (activeBattlePath) {
      navigate(activeBattlePath)
      return
    }

    if (selectedStage) {
      setBattle({
        battleType: 'pve',
        stageId: selectedStage.id,
        battleResult: null,
      })
      navigate('/battle/pve')
    }
  }

  return (
    <div className="dungeon-panel">
      <div className="dungeon-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">🗺️ 副本</div>
        <div className="stamina-display">💪 120/150</div>
      </div>

      {/* 章节选择 */}
      <div className="chapter-list">
        {MOCK_CHAPTERS.map(chapter => (
          <div
            key={chapter.id}
            className={`chapter-item ${selectedChapter?.id === chapter.id ? 'active' : ''} ${!chapter.isUnlocked ? 'locked' : ''}`}
            onClick={() => chapter.isUnlocked && setSelectedChapter(chapter)}
          >
            <div className="chapter-icon">{chapter.isUnlocked ? chapter.icon : '🔒'}</div>
            <div className="chapter-info">
              <div className="chapter-name">{chapter.name}</div>
              <div className="chapter-desc">{chapter.desc}</div>
            </div>
            {chapter.isCompleted && <div className="chapter-complete">✓</div>}
          </div>
        ))}
      </div>

      {/* 关卡列表 */}
      {selectedChapter && (
        <div className="stage-section">
          <div className="section-title">
            <span>{selectedChapter.icon} {selectedChapter.name}</span>
            <span className="stage-count">
              {selectedChapter.stages.filter(s => s.isCompleted).length}/{selectedChapter.stages.length} 通关
            </span>
          </div>
          <div className="stage-grid">
            {selectedChapter.stages.map(stage => (
              <div
                key={stage.id}
                className={`stage-card ${!stage.isUnlocked ? 'locked' : ''} ${stage.isCompleted ? 'completed' : ''}`}
                onClick={() => handleStageClick(stage)}
              >
                <div className="stage-header">
                  <span className={`difficulty difficulty-${stage.difficulty}`}>
                    {stage.difficulty === 'normal' ? '普通' : stage.difficulty === 'hard' ? '困难' : '地狱'}
                  </span>
                  <span className="stamina-cost">💪 {stage.stamina}</span>
                </div>
                <div className="stage-name">{stage.name}</div>
                <div className="stage-reward">{stage.reward}</div>
                {stage.isCompleted ? (
                  <div className="stage-stars">{'⭐'.repeat(stage.stars)}</div>
                ) : stage.isUnlocked ? (
                  <div className="stage-enter">进入</div>
                ) : (
                  <div className="stage-locked">🔒</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 关卡详情弹窗 */}
      {selectedStage && (
        <div className="stage-detail-overlay" onClick={() => setSelectedStage(null)}>
          <div className="stage-detail" onClick={e => e.stopPropagation()}>
            <div className="detail-header">
              <div className="detail-title">{selectedStage.name}</div>
              <div className="detail-close" onClick={() => setSelectedStage(null)}>✕</div>
            </div>
            <div className="detail-content">
              <div className="detail-row">
                <span className="detail-label">难度</span>
                <span className={`difficulty difficulty-${selectedStage.difficulty}`}>
                  {selectedStage.difficulty === 'normal' ? '普通' : selectedStage.difficulty === 'hard' ? '困难' : '地狱'}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">消耗体力</span>
                <span className="detail-value">💪 {selectedStage.stamina}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">通关奖励</span>
                <span className="detail-value reward">{selectedStage.reward}</span>
              </div>
              {selectedStage.isCompleted && (
                <div className="detail-row">
                  <span className="detail-label">历史最佳</span>
                  <span className="detail-value">{'⭐'.repeat(selectedStage.stars)}</span>
                </div>
              )}
            </div>
            <div className="detail-actions">
              <button className="btn btn-gold" onClick={handleStartBattle}>
                {selectedStage.isCompleted ? '再次挑战' : '开始挑战'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
