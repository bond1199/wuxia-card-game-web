import { useEffect, useState } from 'react'
import { playerApi } from '../../net/api'
import { type Player, useGameStore } from '../../store/gameStore'
import './ProfileEditor.css'

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

export const AVATAR_PRESETS = [
  { id: 'sword', label: '剑影', symbol: '剑', gradient: 'linear-gradient(135deg, #6f7ea8 0%, #2c3654 100%)' },
  { id: 'wind', label: '流风', symbol: '风', gradient: 'linear-gradient(135deg, #4f8e8a 0%, #24485a 100%)' },
  { id: 'moon', label: '孤月', symbol: '月', gradient: 'linear-gradient(135deg, #6f64a8 0%, #2d2552 100%)' },
  { id: 'flame', label: '赤焰', symbol: '焰', gradient: 'linear-gradient(135deg, #b56a47 0%, #5c271d 100%)' },
  { id: 'bamboo', label: '青竹', symbol: '竹', gradient: 'linear-gradient(135deg, #5d8a58 0%, #1d3d32 100%)' },
  { id: 'crane', label: '白鹤', symbol: '鹤', gradient: 'linear-gradient(135deg, #8aa4b5 0%, #304560 100%)' },
] as const

type AvatarVisual =
  | { kind: 'image'; value: string }
  | { kind: 'text'; value: string; gradient: string }

const DEFAULT_AVATAR_GRADIENT = 'linear-gradient(135deg, #5d688d 0%, #28314d 100%)'

export const isAvatarUrl = (avatar?: string) =>
  Boolean(avatar) && (/^https?:\/\//.test(avatar || '') || avatar?.startsWith('/'))

export const getAvatarVisual = (
  avatar?: string,
  avatarType?: Player['avatarType'],
  fallbackName = '侠客'
): AvatarVisual => {
  if (avatar && (avatarType === 'url' || isAvatarUrl(avatar))) {
    return { kind: 'image', value: avatar }
  }

  const preset = AVATAR_PRESETS.find((item) => item.id === avatar)
  if (preset) {
    return { kind: 'text', value: preset.symbol, gradient: preset.gradient }
  }

  if (avatar) {
    return { kind: 'text', value: avatar.slice(0, 1), gradient: DEFAULT_AVATAR_GRADIENT }
  }

  return { kind: 'text', value: fallbackName.slice(0, 1) || '侠', gradient: DEFAULT_AVATAR_GRADIENT }
}

const formatCooldownText = (nextEditableAt?: number) => {
  if (!nextEditableAt || nextEditableAt <= Date.now()) {
    return '当前可修改资料'
  }

  const diff = nextEditableAt - Date.now()
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000))
  const dateText = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(nextEditableAt)

  return `资料将于 ${dateText} 解锁，约剩 ${days} 天`
}

interface ProfileEditorProps {
  open: boolean
  player: Player | null
  onClose: () => void
}

export default function ProfileEditor({ open, player, onClose }: ProfileEditorProps) {
  const { setPlayer, addToast } = useGameStore()
  const [nickname, setNickname] = useState('')
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_PRESETS[0].id)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open || !player) {
      return
    }

    setNickname(player.displayName || player.name || '侠客')
    setSelectedAvatar(player.avatar || AVATAR_PRESETS[0].id)
  }, [open, player])

  const currentName = player?.displayName || player?.name || '侠客'
  const currentAvatar = player?.avatar || AVATAR_PRESETS[0].id
  const trimmedNickname = nickname.trim()
  const isLocked = Boolean(player?.nextProfileEditableAt && player.nextProfileEditableAt > Date.now())
  const hasChanged = trimmedNickname !== currentName || selectedAvatar !== currentAvatar
  const avatarVisual = getAvatarVisual(selectedAvatar, 'preset', trimmedNickname || currentName)

  if (!open || !player) {
    return null
  }

  const handleSave = async () => {
    if (isLocked) {
      addToast({ message: '资料仍在冷却中，请稍后再试', type: 'warning' })
      return
    }

    if (!hasChanged) {
      addToast({ message: '资料未发生变化', type: 'info' })
      return
    }

    if (trimmedNickname.length < 2 || trimmedNickname.length > 12) {
      addToast({ message: '昵称需为 2 到 12 个字符', type: 'warning' })
      return
    }

    if (!/[\u4e00-\u9fa5A-Za-z0-9]/.test(trimmedNickname)) {
      addToast({ message: '昵称至少需要包含一个文字或数字', type: 'warning' })
      return
    }

    const payload: {
      nick_name?: string
      avatar?: string
      avatar_type?: 'preset' | 'url'
    } = {}

    const nameChanged = trimmedNickname !== currentName
    const avatarChanged = selectedAvatar !== currentAvatar

    if (nameChanged) {
      payload.nick_name = trimmedNickname
    }

    if (avatarChanged) {
      payload.avatar = selectedAvatar
      payload.avatar_type = 'preset'
    }

    setIsSaving(true)

    try {
      const response = await playerApi.updateProfile(payload) as any
      const serverPlayer =
        response?.data?.player ||
        response?.data?.player_data ||
        response?.data ||
        {}
      const now = Date.now()
      const nextEditableAt =
        serverPlayer?.next_profile_editable_at ||
        serverPlayer?.nextProfileEditableAt ||
        now + THIRTY_DAYS_MS

      setPlayer({
        ...serverPlayer,
        name: trimmedNickname,
        displayName: trimmedNickname,
        nickName: trimmedNickname,
        avatar: selectedAvatar,
        avatarType: avatarChanged ? 'preset' : player.avatarType || 'preset',
        nextProfileEditableAt: nextEditableAt,
        ...(nameChanged ? { lastNicknameChangeAt: now } : {}),
        ...(avatarChanged ? { lastAvatarChangeAt: now } : {})
      })

      addToast({ message: '资料更新成功', type: 'success' })
      onClose()
    } catch (error: any) {
      const message = error?.msg || error?.message || '资料更新失败，请稍后重试'
      addToast({ message, type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="profile-editor-overlay" onClick={onClose}>
      <div className="profile-editor" onClick={(event) => event.stopPropagation()}>
        <div className="profile-editor-header">
          <div>
            <div className="profile-editor-title">侠客名册</div>
            <div className="profile-editor-subtitle">资料每 30 天可修改一次</div>
          </div>
          <button className="profile-editor-close" type="button" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="profile-editor-preview">
          <div
            className="profile-editor-avatar"
            style={avatarVisual.kind === 'text' ? { background: avatarVisual.gradient } : undefined}
          >
            {avatarVisual.kind === 'image' ? (
              <img src={avatarVisual.value} alt={trimmedNickname || currentName} />
            ) : (
              <span>{avatarVisual.value}</span>
            )}
          </div>

          <div className="profile-editor-preview-copy">
            <div className="profile-editor-preview-name">{trimmedNickname || currentName}</div>
            <div className="profile-editor-preview-title">{player.title || '初入江湖'}</div>
            <div className={`profile-editor-cooldown ${isLocked ? 'locked' : 'ready'}`}>
              {formatCooldownText(player.nextProfileEditableAt)}
            </div>
          </div>
        </div>

        <label className="profile-editor-field">
          <span className="profile-editor-label">昵称</span>
          <input
            className="profile-editor-input"
            value={nickname}
            maxLength={12}
            disabled={isLocked}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="输入你的江湖名号"
          />
        </label>

        <div className="profile-editor-section">
          <div className="profile-editor-label">预设头像</div>
          <div className="profile-editor-avatar-grid">
            {AVATAR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`profile-editor-avatar-option ${selectedAvatar === preset.id ? 'active' : ''}`}
                disabled={isLocked}
                onClick={() => setSelectedAvatar(preset.id)}
              >
                <div className="profile-editor-avatar-chip" style={{ background: preset.gradient }}>
                  <span>{preset.symbol}</span>
                </div>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="profile-editor-footer">
          <div className="profile-editor-tip">
            修改后将进入 30 天冷却。若名册已有更精确时辰，将以名册记录为准。
          </div>
          <button
            className="profile-editor-save"
            type="button"
            disabled={isSaving || isLocked || !hasChanged}
            onClick={handleSave}
          >
            {isSaving ? '保存中...' : '保存资料'}
          </button>
        </div>
      </div>
    </div>
  )
}
