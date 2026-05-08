/**
 * 活动中心面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { DailyTask as StoreDailyTask, useGameStore } from '../../store/gameStore'
import { activityApi } from '../../net/api'
import { formatRewardDisplay, resolveRewardText } from '../../utils/rewardDisplay'
import './ActivityPanel.css'

interface Activity {
  id: number | string
  featureId?: string
  name: string
  desc: string
  type: 'limit' | 'daily' | 'weekly' | 'permanent' | 'growth'
  icon: string
  reward: string
  progress?: number
  maxProgress?: number
  progressText?: string
  endTime?: string
  status: 'available' | 'ongoing' | 'upcoming' | 'completed' | 'expired' | 'locked'
  unlockText?: string
  actionRoute?: string | null
}

interface ActivityTask {
  id: string | number
  type: StoreDailyTask['type']
  name: string
  desc: string
  rewardLabel: string
  progress: number
  target: number
  claimed: boolean
  isCompleted: boolean
}

const MOCK_TASKS: StoreDailyTask[] = [
  { id: 1, type: 'growth', name: '每日登录', desc: '登录游戏', reward: { type: 'diamond', count: 10 }, progress: 1, target: 1, claimed: true },
  { id: 2, type: 'battle', name: '挑战副本', desc: '通关任意副本3次', reward: { type: 'item', count: 50 }, progress: 3, target: 3, claimed: true },
  { id: 3, type: 'growth', name: '抽卡一次', desc: '进行任意抽卡1次', reward: { type: 'item', count: 1 }, progress: 1, target: 1, claimed: true },
  { id: 4, type: 'battle', name: '竞技场挑战', desc: '完成竞技场挑战5次', reward: { type: 'gold', count: 2000 }, progress: 2, target: 5, claimed: false },
  { id: 5, type: 'social', name: '好友互动', desc: '与好友赠送体力', reward: { type: 'item', count: 20 }, progress: 0, target: 3, claimed: false },
]

function formatTaskReward(task: StoreDailyTask) {
  if (typeof (task as any).reward === 'string') {
    return resolveRewardText((task as any).reward)
  }

  if (!task.reward) {
    return '奖励待定'
  }

  return formatRewardDisplay(task.reward).replace(' +', 'x')
}

function normalizeDailyTask(task: any): StoreDailyTask {
  const rawID = task?.task_id ?? task?.taskId ?? task?.id ?? ''
  const reward = typeof task?.reward === 'string'
    ? {
        type: 'item' as const,
        count: 1,
      }
    : {
        type: task?.reward?.type || 'item',
        count: Number(task?.reward?.count ?? 0),
      }

  const progress = Number(task?.progress ?? 0)
  const target = Number(task?.target ?? task?.max_progress ?? 1)
  const claimed = Boolean(task?.claimed ?? task?.is_claimed)
  const completed = Boolean(task?.is_completed ?? progress >= target)

  return {
    id: String(rawID),
    type: task?.type || 'growth',
    name: task?.name || '未命名任务',
    desc: task?.desc || task?.description || '暂无说明',
    reward,
    progress,
    target,
    claimed: claimed || completed && claimed,
  }
}

function normalizeActivityType(value: unknown): Activity['type'] {
  const type = String(value || '').toLowerCase()

  if (type === 'daily') {
    return 'daily'
  }

  if (type === 'weekly') {
    return 'weekly'
  }

  if (type === 'growth') {
    return 'growth'
  }

  if (type === 'permanent' || type === 'normal') {
    return 'permanent'
  }

  if (type === 'limited' || type === 'limit' || type === 'event') {
    return 'limit'
  }

  return 'limit'
}

function normalizeActivityStatus(value: unknown): Activity['status'] {
  const status = String(value || '').toLowerCase()

  if (status === 'available' || status === 'claimable') {
    return 'available'
  }

  if (status === 'completed' || status === 'finished') {
    return 'completed'
  }

  if (status === 'locked') {
    return 'locked'
  }

  if (status === 'upcoming' || status === 'pending') {
    return 'upcoming'
  }

  if (status === 'expired' || status === 'ended') {
    return 'expired'
  }

  if (status === 'in_progress' || status === 'ongoing' || status === 'active') {
    return 'ongoing'
  }

  return 'ongoing'
}

function parseActivityProgress(value: unknown) {
  if (typeof value === 'number') {
    return { progress: value, maxProgress: undefined as number | undefined, progressText: undefined as string | undefined }
  }

  if (typeof value === 'string') {
    const match = value.match(/(\d+)\s*\/\s*(\d+)/)

    if (match) {
      return {
        progress: Number(match[1]),
        maxProgress: Number(match[2]),
        progressText: value,
      }
    }

    return {
      progress: undefined,
      maxProgress: undefined,
      progressText: value,
    }
  }

  return {
    progress: undefined,
    maxProgress: undefined,
    progressText: undefined as string | undefined,
  }
}

function getActivityIcon(type: Activity['type'], rawIcon?: unknown) {
  if (typeof rawIcon === 'string' && rawIcon.trim()) {
    return rawIcon
  }

  if (type === 'daily') {
    return '📅'
  }

  if (type === 'weekly') {
    return '🗓️'
  }

  if (type === 'growth') {
    return '🌱'
  }

  if (type === 'permanent') {
    return '🏮'
  }

  return '🎉'
}

function resolveActivityRoute(entry: any, type: Activity['type']) {
  const route = entry?.route || entry?.path || entry?.jump_to || entry?.jumpTo

  if (typeof route === 'string' && route.startsWith('/')) {
    return route
  }

  const featureKey = String(
    entry?.featureId ||
    entry?.feature_id ||
    entry?.key ||
    entry?.code ||
    entry?.name ||
    '',
  ).toLowerCase()

  if (/sign|task|daily|activity/.test(featureKey)) {
    return '/activity'
  }

  if (/guild|union/.test(featureKey)) {
    return '/guild'
  }

  if (/shop|recharge|charge/.test(featureKey)) {
    return '/shop'
  }

  if (/gacha|pool|summon|draw/.test(featureKey)) {
    return '/gacha'
  }

  if (/dungeon|trial|challenge|stage|battle/.test(featureKey)) {
    return '/dungeon'
  }

  if (/arena|pvp|rank/.test(featureKey)) {
    return '/pvp'
  }

  if (type === 'daily') {
    return '/activity'
  }

  if (type === 'weekly') {
    return '/guild'
  }

  if (type === 'limit') {
    return '/gacha'
  }

  return null
}

function normalizeActivityEntry(entry: any, index: number): Activity | null {
  const type = normalizeActivityType(entry?.type || entry?.activity_type || entry?.category)
  const progressInfo = parseActivityProgress(entry?.progress ?? entry?.progress_text ?? entry?.progressText)
  const progress = progressInfo.progress ?? Number(entry?.current_progress ?? entry?.currentProgress ?? entry?.current ?? NaN)
  const maxProgress = progressInfo.maxProgress ?? Number(entry?.max_progress ?? entry?.maxProgress ?? entry?.target ?? entry?.total ?? NaN)
  const id = entry?.id ?? entry?.activity_id ?? entry?.event_id ?? entry?.featureId ?? entry?.feature_id ?? `activity-${index + 1}`
  const rawReward = entry?.rewardHint || entry?.reward_hint || entry?.reward || entry?.reward_preview || '奖励待揭晓'
  const reward = typeof rawReward === 'object' && rawReward
    ? formatRewardDisplay(rawReward) || '奖励待揭晓'
    : resolveRewardText(String(rawReward))

  return {
    id,
    featureId: entry?.featureId || entry?.feature_id || entry?.key || entry?.code,
    name: entry?.name || entry?.title || '未命名活动',
    desc: entry?.desc || entry?.description || entry?.summary || '暂无活动说明',
    type,
    icon: getActivityIcon(type, entry?.icon || entry?.icon_emoji || entry?.emoji),
    reward,
    progress: Number.isFinite(progress) ? progress : undefined,
    maxProgress: Number.isFinite(maxProgress) && maxProgress > 0 ? maxProgress : undefined,
    progressText: progressInfo.progressText,
    endTime: entry?.endTime || entry?.end_time || entry?.deadline || entry?.countdown_text || entry?.countdownText,
    status: normalizeActivityStatus(entry?.status),
    unlockText: entry?.unlockText || entry?.unlock_text || entry?.unlock_condition || entry?.unlockCondition,
    actionRoute: resolveActivityRoute(entry, type),
  }
}

function extractActivityEntries(data: any): Activity[] {
  const rawLists = [
    data,
    data?.list,
    data?.items,
    data?.activities,
    data?.events,
    data?.entries,
  ]

  for (const rawList of rawLists) {
    if (Array.isArray(rawList)) {
      return rawList
        .map((entry, index) => normalizeActivityEntry(entry, index))
        .filter((entry): entry is Activity => Boolean(entry))
    }
  }

  const groupedKeys = ['daily', 'weekly', 'limited', 'growth', 'permanent']
  const groupedEntries = groupedKeys.flatMap((key) => Array.isArray(data?.[key]) ? data[key] : [])

  if (groupedEntries.length > 0) {
    return groupedEntries
      .map((entry, index) => normalizeActivityEntry(entry, index))
      .filter((entry): entry is Activity => Boolean(entry))
  }

  if (Array.isArray(data?.groups)) {
    return data.groups.flatMap((group: any) => extractActivityEntries(group))
  }

  return []
}

function toActivityTask(task: StoreDailyTask): ActivityTask {
  const progress = Number(task.progress || 0)
  const target = Number(task.target || 1)

  return {
    id: task.id,
    type: task.type,
    name: task.name,
    desc: task.desc,
    rewardLabel: formatTaskReward(task),
    progress,
    target,
    claimed: Boolean(task.claimed),
    isCompleted: progress >= target,
  }
}

export default function ActivityPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, isLoggedIn, _hydrated, addToast, setSignIn, setDailyTasks, claimTaskReward, activity } = useGameStore()
  const [activeTab, setActiveTab] = useState<'activity' | 'daily'>('activity')
  const [activities, setActivities] = useState<Activity[]>([])
  const [isActivityLoading, setIsActivityLoading] = useState(false)
  const [activityLoadError, setActivityLoadError] = useState<string | null>(null)
  const displayTasks = (activity.dailyTasks.length > 0 ? activity.dailyTasks : MOCK_TASKS).map(toActivityTask)

  // 获取每日任务 - 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    if (activeTab === 'daily' || activeTab === 'activity') {
      activityApi.getDailyTasks().then((res: any) => {
        if (res.code === 0 && res.data) {
          setSignIn(Boolean(res.data.signed), Number(res.data.sign_day || 0))
          setDailyTasks((res.data.tasks || []).map(normalizeDailyTask))
        }
      }).catch(() => {
        if (activity.dailyTasks.length === 0) {
          setDailyTasks(MOCK_TASKS)
        }
      })
    }
  }, [activeTab, _hydrated, isLoggedIn, setDailyTasks, setSignIn, activity.dailyTasks.length])

  useEffect(() => {
    if (!_hydrated || !isLoggedIn || activeTab !== 'activity') {
      return
    }

    setIsActivityLoading(true)
    setActivityLoadError(null)

    activityApi.getActivityList().then((res: any) => {
      if (res?.code === 0) {
        setActivities(extractActivityEntries(res.data))
        return
      }

      setActivities([])
      setActivityLoadError(res?.msg || '活动榜暂未开放')
    }).catch((error: any) => {
      setActivities([])
      setActivityLoadError(error?.msg || error?.message || '活动榜暂未送达')
    }).finally(() => {
      setIsActivityLoading(false)
    })
  }, [_hydrated, isLoggedIn, activeTab])

  // 签到
  const handleSignIn = async () => {
    if (activity.signedToday) {
      return
    }

    try {
      const res: any = await activityApi.signIn()
      if (res.code === 0 && res.data) {
        setSignIn(true, res.data.sign_day || activity.currentSignDay + 1)
        if (res.data.player) {
          setPlayer(res.data.player)
        }
        addToast({ message: `签到成功！获得 ${res.data.reward || 100} 玉珏`, type: 'success' })
      } else {
        addToast({ message: res.msg || '签到失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '签到失败', type: 'error' })
    }
  }

  // 领取任务奖励
  const handleClaimReward = async (taskId: string | number) => {
    try {
      const res: any = await activityApi.claimReward(taskId)
      if (res.code === 0 && res.data) {
        claimTaskReward(taskId)
        if (res.data.player) {
          setPlayer(res.data.player)
        }
        if (Array.isArray(res.data.tasks)) {
          setDailyTasks(res.data.tasks.map(normalizeDailyTask))
        }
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
    growth: '成长',
  }

  const typeColors: Record<string, string> = {
    limit: '#FF8C00',
    daily: '#4CAF50',
    weekly: '#9932CC',
    permanent: '#4169E1',
    growth: '#C864FF',
  }

  const getTaskActionLabel = (task: ActivityTask) => {
    if (task.claimed) {
      return '已领'
    }

    if (task.isCompleted) {
      return '领取'
    }

    return '前往'
  }

  const handleTaskAction = (task: ActivityTask) => {
    if (task.claimed) {
      return
    }

    if (task.isCompleted) {
      void handleClaimReward(task.id)
      return
    }

    const route = task.type === 'battle'
      ? '/dungeon'
      : task.type === 'social'
        ? '/guild'
        : task.name.includes('抽卡')
          ? '/gacha'
          : '/hero'

    navigate(route)
  }

  const getActivityActionLabel = (entry: Activity) => {
    if (entry.status === 'available') {
      return '查看'
    }

    if (entry.status === 'completed') {
      return '已完成'
    }

    if (entry.status === 'locked') {
      return '未解锁'
    }

    if (entry.status === 'upcoming') {
      return '预告'
    }

    if (entry.status === 'expired') {
      return '已结束'
    }

    return '前往'
  }

  const handleActivityAction = (entry: Activity) => {
    if (entry.status === 'locked') {
      addToast({ message: entry.unlockText || '该活动尚未解锁', type: 'info' })
      return
    }

    if (entry.status === 'expired') {
      addToast({ message: '该活动已结束', type: 'info' })
      return
    }

    if (entry.actionRoute) {
      navigate(entry.actionRoute)
      return
    }

    addToast({ message: '活动详情整理中，稍后再来看看', type: 'info' })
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
          <div className={`signin-card ${activity.signedToday ? 'signed' : ''}`} onClick={activity.signedToday ? undefined : handleSignIn}>
            <div className="signin-icon">📅</div>
            <div className="signin-content">
              <div className="signin-title">每日签到</div>
              <div className="signin-desc">{activity.signedToday ? `今日已签到，第 ${activity.currentSignDay || 1} 日奖励已入账` : '点击签到领取奖励'}</div>
            </div>
            <div className={`signin-btn ${activity.signedToday ? 'disabled' : ''}`}>
              {activity.signedToday ? '已签到' : '签到'}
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
                  {activity.status === 'upcoming' ? <span className="activity-preview-tag">预告</span> : null}
                  {activity.status === 'available' ? <span className="activity-preview-tag">可参与</span> : null}
                  {activity.status === 'locked' && activity.unlockText ? <span className="activity-preview-tag">{activity.unlockText}</span> : null}
                </div>
                <div className="activity-desc">{activity.desc}</div>
                {activity.progress !== undefined && activity.maxProgress ? (
                  <div className="activity-progress">
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${Math.min(100, (activity.progress / activity.maxProgress) * 100)}%` }} />
                    </div>
                    <span className="progress-text">{activity.progress}/{activity.maxProgress}</span>
                  </div>
                ) : activity.progressText ? <div className="activity-desc">{activity.progressText}</div> : null}
                <div className="activity-footer">
                  <span className="activity-reward">🎁 {activity.reward}</span>
                  {activity.endTime && <span className="activity-end">⏰ {activity.endTime}</span>}
                </div>
              </div>
              <button
                className={`activity-btn ${activity.status === 'completed' || activity.status === 'locked' || activity.status === 'expired' ? 'is-muted' : ''}`}
                type="button"
                onClick={() => handleActivityAction(activity)}
                disabled={activity.status === 'completed'}
              >
                {getActivityActionLabel(activity)}
              </button>
            </div>
          ))}

          {isActivityLoading ? <div className="activity-state">活动情报整理中...</div> : null}
          {!isActivityLoading && activityLoadError ? <div className="activity-state">{activityLoadError}</div> : null}
          {!isActivityLoading && !activityLoadError && activities.length === 0 ? <div className="activity-state">当前暂无可展示活动</div> : null}
        </div>
      )}

      {/* 每日任务 */}
      {activeTab === 'daily' && (
        <div className="daily-section">
          <div className="daily-header">
            <span>今日任务</span>
            <span className="daily-progress">
              {displayTasks.filter(t => t.claimed).length}/{displayTasks.length} 已领取
            </span>
          </div>
          <div className="task-list">
            {displayTasks.map(task => (
              <div key={task.id} className={`task-item ${task.claimed ? 'completed' : task.isCompleted ? 'claimable' : ''}`}>
                <div className="task-info">
                  <div className="task-name">{task.name}</div>
                  <div className="task-desc">{task.desc}</div>
                </div>
                <div className="task-progress">
                  <div className="progress-bar small">
                    <div className="progress-fill" style={{ width: `${Math.min(100, (task.progress / Math.max(task.target, 1)) * 100)}%` }} />
                  </div>
                  <span>{task.progress}/{task.target}</span>
                </div>
                <div className="task-reward">
                  <span>{task.rewardLabel}</span>
                  {task.claimed ? (
                    <span className="task-complete">✓</span>
                  ) : (
                    <button
                      className={`task-btn ${task.isCompleted ? 'claimable' : ''}`}
                      type="button"
                      onClick={() => handleTaskAction(task)}
                    >
                      {getTaskActionLabel(task)}
                    </button>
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
