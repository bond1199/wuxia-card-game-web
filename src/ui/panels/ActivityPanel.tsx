/**
 * 活动中心面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { activityApi } from '../../net/api'
import './ActivityPanel.css'

// 品质名称映射
const QUALITY_NAMES: Record<string, string> = {
  legendary: '传说',
  epic: '史诗',
  rare: '稀有',
  common: '普通',
}

// 活动数据
interface Activity {
  id: number
  name: string
  desc: string
  type: 'limit' | 'daily' | 'weekly' | 'permanent'
  icon: string
  reward: string
  progress?: number
  maxProgress?: number
  endTime?: string
  status: 'ongoing' | 'upcoming' | 'expired'
}

const MOCK_ACTIVITIES: Activity[] = [
  {
    id: 1,
    name: '登录豪礼',
    desc: '每日登录领取超值奖励',
    type: 'daily',
    icon: '🎁',
    reward: '钻石x100',
    progress: 3,
    maxProgress: 7,
    status: 'ongoing',
  },
  {
    id: 2,
    name: '首充礼包',
    desc: '首次充值获得超值返利',
    type: 'limit',
    icon: '💎',
    reward: '侠客自选包',
    status: 'ongoing',
  },
  {
    id: 3,
    name: '周末狂欢',
    desc: '周末限定抽卡优惠',
    type: 'weekly',
    icon: '🎉',
    reward: '抽卡券x5',
    endTime: '周日 23:59',
    status: 'ongoing',
  },
  {
    id: 4,
    name: '江湖闯关',
    desc: '挑战关卡赢取丰厚奖励',
    type: 'limit',
    icon: '⚔️',
    reward: '传说武功',
    progress: 15,
    maxProgress: 30,
    endTime: '04-15 23:59',
    status: 'ongoing',
  },
  {
    id: 5,
    name: '公会战',
    desc: '与帮派成员并肩作战',
    type: 'weekly',
    icon: '🏯',
    reward: '帮派贡献x1000',
    endTime: '周六 20:00',
    status: 'upcoming',
  },
  {
    id: 6,
    name: '每日任务',
    desc: '完成日常任务获得奖励',
    type: 'daily',
    icon: '📋',
    reward: '金币x5000',
    progress: 5,
    maxProgress: 10,
    status: 'ongoing',
  },
]

// 日常任务
interface DailyTask {
  id: number
  name: string
  desc: string
  reward: string
  progress: number
  maxProgress: number
  isCompleted: boolean
}

const MOCK_TASKS: DailyTask[] = [
  { id: 1, name: '每日登录', desc: '登录游戏', reward: '钻石x10', progress: 1, maxProgress: 1, isCompleted: true },
  { id: 2, name: '挑战副本', desc: '通关任意副本3次', reward: '体力x50', progress: 3, maxProgress: 3, isCompleted: true },
  { id: 3, name: '抽卡一次', desc: '进行任意抽卡1次', reward: '抽卡券x1', progress: 1, maxProgress: 1, isCompleted: true },
  { id: 4, name: '竞技场挑战', desc: '完成竞技场挑战5次', reward: '金币x2000', progress: 2, maxProgress: 5, isCompleted: false },
  { id: 5, name: '好友互动', desc: '与好友赠送体力', reward: '好友点x20', progress: 0, maxProgress: 3, isCompleted: false },
]

export default function ActivityPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, isLoggedIn, _hydrated, addToast, setSignIn, activity } = useGameStore()
  const [activeTab, setActiveTab] = useState<'activity' | 'daily'>('activity')
  const [activities, setActivities] = useState<Activity[]>(MOCK_ACTIVITIES)
  const [tasks, setTasks] = useState<DailyTask[]>(MOCK_TASKS)
  const [signedToday, setSignedToday] = useState(false)

  // 获取每日任务 - 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    if (activeTab === 'daily') {
      activityApi.getDailyTasks().then((res: any) => {
        if (res.code === 0 && res.data) {
          const taskList: DailyTask[] = (res.data.tasks || []).map((t: any) => ({
            id: t.id,
            name: t.name,
            desc: t.desc,
            reward: t.reward,
            progress: t.progress,
            maxProgress: t.max_progress,
            isCompleted: t.is_completed
          }))
          setTasks(taskList)
        }
      }).catch(() => {
        // 使用 mock 数据
      })
    }
  }, [activeTab, _hydrated, isLoggedIn])

  // 签到
  const handleSignIn = async () => {
    try {
      const res: any = await activityApi.signIn()
      if (res.code === 0 && res.data) {
        setSignedToday(true)
        setSignIn(true, res.data.sign_day || activity.currentSignDay + 1)
        setPlayer(res.data.player)
        addToast({ message: `签到成功！获得 ${res.data.reward || 100} 钻石`, type: 'success' })
      } else {
        addToast({ message: res.msg || '签到失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '签到失败', type: 'error' })
    }
  }

  // 领取任务奖励
  const handleClaimReward = async (taskId: number) => {
    try {
      const res: any = await activityApi.claimReward(taskId)
      if (res.code === 0 && res.data) {
        setTasks(tasks.map(t => t.id === taskId ? { ...t, isCompleted: true, claimed: true } : t))
        setPlayer(res.data.player)
        addToast({ message: '领取成功！', type: 'success' })
      } else {
        addToast({ message: res.msg || '领取失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '领取失败', type: 'error' })
    }
  }

  const typeLabels: Record<string, string> = {
    limit: '限时',
    daily: '每日',
    weekly: '每周',
    permanent: '常驻',
  }

  const typeColors: Record<string, string> = {
    limit: '#FF8C00',
    daily: '#4CAF50',
    weekly: '#9932CC',
    permanent: '#4169E1',
  }

  return (
    <div className="activity-panel">
      <div className="activity-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">🎉 活动中心</div>
        <div className="activity-time">刷新: 12:00</div>
      </div>

      {/* Tab 切换 */}
      <div className="activity-tabs">
        <div className={`activity-tab ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
          精彩活动
        </div>
        <div className={`activity-tab ${activeTab === 'daily' ? 'active' : ''}`} onClick={() => setActiveTab('daily')}>
          每日任务
        </div>
      </div>

      {/* 精彩活动 */}
      {activeTab === 'activity' && (
        <div className="activity-list">
          {/* 签到按钮 */}
          <div className="signin-card" onClick={signedToday ? undefined : handleSignIn}>
            <div className="signin-icon">📅</div>
            <div className="signin-content">
              <div className="signin-title">每日签到</div>
              <div className="signin-desc">{signedToday ? '今日已签到' : '点击签到领取奖励'}</div>
            </div>
            <div className={`signin-btn ${signedToday ? 'disabled' : ''}`}>
              {signedToday ? '已签到' : '签到'}
            </div>
          </div>

          {activities.map(activity => (
            <div key={activity.id} className={`activity-card status-${activity.status}`}>
              <div className="activity-icon">{activity.icon}</div>
              <div className="activity-content">
                <div className="activity-header-row">
                  <span className="activity-name">{activity.name}</span>
                  <span className="activity-type" style={{ background: `${typeColors[activity.type]}20`, color: typeColors[activity.type] }}>
                    {typeLabels[activity.type]}
                  </span>
                </div>
                <div className="activity-desc">{activity.desc}</div>
                {activity.progress !== undefined && activity.maxProgress && (
                  <div className="activity-progress">
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${(activity.progress / activity.maxProgress) * 100}%` }} />
                    </div>
                    <span className="progress-text">{activity.progress}/{activity.maxProgress}</span>
                  </div>
                )}
                <div className="activity-footer">
                  <span className="activity-reward">🎁 {activity.reward}</span>
                  {activity.endTime && <span className="activity-end">⏰ {activity.endTime}</span>}
                </div>
              </div>
              <button className="activity-btn">
                {activity.status === 'upcoming' ? '提醒' : '前往'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 每日任务 */}
      {activeTab === 'daily' && (
        <div className="daily-section">
          <div className="daily-header">
            <span>今日任务</span>
            <span className="daily-progress">
              {tasks.filter(t => t.isCompleted).length}/{tasks.length} 完成
            </span>
          </div>
          <div className="task-list">
            {tasks.map(task => (
              <div key={task.id} className={`task-item ${task.isCompleted ? 'completed' : ''}`}>
                <div className="task-info">
                  <div className="task-name">{task.name}</div>
                  <div className="task-desc">{task.desc}</div>
                </div>
                <div className="task-progress">
                  <div className="progress-bar small">
                    <div className="progress-fill" style={{ width: `${(task.progress / task.maxProgress) * 100}%` }} />
                  </div>
                  <span>{task.progress}/{task.maxProgress}</span>
                </div>
                <div className="task-reward">
                  <span>{task.reward}</span>
                  {task.isCompleted ? (
                    <span className="task-complete">✓</span>
                  ) : (
                    <button className="task-btn">前往</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}