/**
 * 帮派面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { guildApi } from '../../net/api'
import './GuildPanel.css'

// 帮派成员数据
interface GuildMember {
  id: number
  name: string
  avatar: string
  position: 'leader' | 'elder' | 'member'
  contribution: number
  level: number
}

const MOCK_MEMBERS: GuildMember[] = [
  { id: 1, name: '江湖盟主', avatar: '👑', position: 'leader', contribution: 15800, level: 52 },
  { id: 2, name: '华山剑圣', avatar: '⚔️', position: 'elder', contribution: 9800, level: 48 },
  { id: 3, name: '少林武僧', avatar: '🙏', position: 'elder', contribution: 8500, level: 45 },
  { id: 4, name: '明教护法', avatar: '🔥', position: 'member', contribution: 6200, level: 42 },
  { id: 5, name: '逍遥散人', avatar: '🌸', position: 'member', contribution: 4500, level: 38 },
  { id: 6, name: '峨眉仙子', avatar: '🗡️', position: 'member', contribution: 3200, level: 35 },
]

// 帮派活动
interface GuildActivity {
  id: number
  name: string
  desc: string
  reward: string
  status: 'ongoing' | 'upcoming' | 'finished'
  time: string
}

const MOCK_ACTIVITIES: GuildActivity[] = [
  { id: 1, name: '帮派战', desc: '与其他帮派争夺领地', reward: '帮派贡献+500', status: 'ongoing', time: '进行中' },
  { id: 2, name: '帮派副本', desc: '挑战帮派专属Boss', reward: '稀有武功', status: 'upcoming', time: '明日 20:00' },
  { id: 3, name: '资源争夺', desc: '争夺帮派领地资源', reward: '金币+10000', status: 'finished', time: '已结束' },
]

export default function GuildPanel() {
  const navigate = useNavigate()
  const { player, isLoggedIn, _hydrated } = useGameStore()
  const [activeTab, setActiveTab] = useState<'info' | 'members' | 'activity'>('info')
  const [guildInfo, setGuildInfo] = useState<any>(null)
  const [members, setMembers] = useState<GuildMember[]>(MOCK_MEMBERS)

  // 获取帮派信息 - 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    guildApi.getInfo().then((res: any) => {
      if (res.code === 0 && res.data) {
        setGuildInfo(res.data)
      }
    }).catch(() => {
      // API 失败时使用默认数据
      setGuildInfo({
        name: '江湖盟',
        level: 5,
        members: 128,
        maxMembers: 200,
        president: '江湖盟主',
        notice: '欢迎各位江湖侠士加入本帮！',
        funds: 158000,
        rank: 15,
      })
    })
  }, [_hydrated, isLoggedIn])

  // 获取成员列表 - 需要等待数据恢复完成且已登录
  useEffect(() => {
    if (!_hydrated || !isLoggedIn) return
    
    if (activeTab === 'members') {
      guildApi.getMembers().then((res: any) => {
        if (res.code === 0 && res.data) {
          const memberList: GuildMember[] = (res.data.members || []).map((m: any) => ({
            id: m.id,
            name: m.name,
            avatar: m.avatar || '🥷',
            position: m.position,
            contribution: m.contribution || 0,
            level: m.level || 1
          }))
          setMembers(memberList)
        }
      }).catch(() => {
        // 使用 mock 数据
      })
    }
  }, [activeTab, _hydrated, isLoggedIn])

  // 默认帮派数据
  const defaultGuildInfo = {
    name: '未加入帮派',
    level: 0,
    members: 0,
    maxMembers: 0,
    president: '-',
    notice: '点击下方按钮加入帮派',
    funds: 0,
    rank: 0,
  }
  const info = guildInfo || defaultGuildInfo

  const positionColors: Record<string, string> = {
    leader: '#FFD700',
    elder: '#9932CC',
    member: '#4169E1',
  }

  return (
    <div className="guild-panel">
      <div className="guild-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">🏯 帮派</div>
        <div className="guild-rank">第{info.rank}名</div>
      </div>

      {/* 帮派信息 */}
      <div className="guild-info">
        <div className="guild-icon">🏯</div>
        <div className="guild-details">
          <div className="guild-name">{info.name}</div>
          <div className="guild-level">等级 {info.level}</div>
        </div>
        <div className="guild-members">
          <span className="member-count">{info.members}</span>/{info.maxMembers}
        </div>
      </div>

      {/* Tab 切换 */}
      <div className="guild-tabs">
        <div className={`guild-tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
          帮派信息
        </div>
        <div className={`guild-tab ${activeTab === 'members' ? 'active' : ''}`} onClick={() => setActiveTab('members')}>
          成员列表
        </div>
        <div className={`guild-tab ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
          帮派活动
        </div>
      </div>

      {/* 帮派信息 */}
      {activeTab === 'info' && guildInfo && (
        <div className="info-section">
          <div className="info-card">
            <div className="info-label">帮主</div>
            <div className="info-value">{guildInfo.president || '暂无'}</div>
          </div>
          <div className="info-card">
            <div className="info-label">帮派资金</div>
            <div className="info-value">💰 {(guildInfo.funds || 0).toLocaleString()}</div>
          </div>
          <div className="info-card">
            <div className="info-label">今日贡献</div>
            <div className="info-value">+2,580</div>
          </div>
          
          <div className="notice-section">
            <div className="notice-title">帮派公告</div>
            <div className="notice-content">{guildInfo.notice || '暂无公告'}</div>
          </div>

          <div className="quick-actions">
            <button className="action-btn">🏰 帮派战</button>
            <button className="action-btn">📜 帮派商店</button>
            <button className="action-btn">💝 捐赠</button>
          </div>
        </div>
      )}

      {/* 成员列表 */}
      {activeTab === 'members' && (
        <div className="members-section">
          <div className="members-list">
            {MOCK_MEMBERS.map((member, index) => (
              <div key={member.id} className="member-item">
                <div className="member-rank">{index + 1}</div>
                <div className="member-avatar">{member.avatar}</div>
                <div className="member-info">
                  <div className="member-name">
                    {member.name}
                    <span className="member-position" style={{ color: positionColors[member.position] }}>
                      {member.position === 'leader' ? '帮主' : member.position === 'elder' ? '长老' : '成员'}
                    </span>
                  </div>
                  <div className="member-level">等级 {member.level}</div>
                </div>
                <div className="member-contribution">
                  <div className="contribution-value">{member.contribution.toLocaleString()}</div>
                  <div className="contribution-label">贡献</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 帮派活动 */}
      {activeTab === 'activity' && (
        <div className="activity-section">
          <div className="activity-list">
            {MOCK_ACTIVITIES.map(activity => (
              <div key={activity.id} className={`activity-item status-${activity.status}`}>
                <div className="activity-info">
                  <div className="activity-name">{activity.name}</div>
                  <div className="activity-desc">{activity.desc}</div>
                </div>
                <div className="activity-meta">
                  <div className="activity-reward">{activity.reward}</div>
                  <div className="activity-time">{activity.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}