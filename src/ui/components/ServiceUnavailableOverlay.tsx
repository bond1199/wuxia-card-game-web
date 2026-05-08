import { ConnectionState, useGameStore } from '../../store/gameStore'
import './ServiceUnavailableOverlay.css'

interface ServiceUnavailableOverlayProps {
  visible: boolean
  connectionState: ConnectionState
  onRetry: () => void
}

function getConnectionCopy(connectionState: ConnectionState) {
  if (connectionState === 'reconnecting') {
    return '正在重续江湖传讯，请稍候。'
  }

  if (connectionState === 'connecting') {
    return '正在探查传讯状态。'
  }

  return '当前传讯暂断。'
}

function normalizeBackendError(message: string | null) {
  if (!message) return null

  const normalized = message.trim()

  if (!normalized) return null

  if (
    normalized === 'Network Error' ||
    normalized.includes('ERR_CONNECTION_REFUSED') ||
    normalized.includes('Failed to fetch')
  ) {
    return '江湖驿路暂断，请确认本地山门已开启。'
  }

  if (normalized === '后端服务暂不可用') {
    return '山门传讯暂不可用，请稍后再试。'
  }

  if (normalized.includes('请求超时') || normalized.includes('ECONNABORTED')) {
    return '传讯迟迟未回，请稍后再试。'
  }

  return normalized
}

export default function ServiceUnavailableOverlay({
  visible,
  connectionState,
  onRetry,
}: ServiceUnavailableOverlayProps) {
  const { backendService } = useGameStore()
  const errorMessage = normalizeBackendError(backendService.lastApiError)

  if (!visible) return null

  return (
    <div className="service-overlay" role="alert" aria-live="assertive">
      <div className="service-overlay-panel">
        <div className="service-overlay-kicker">传讯异常</div>
        <div className="service-overlay-title">江湖驿路暂断</div>
        <div className="service-overlay-desc">
          当前未能取回江湖战报。为避免出手落空，页面已暂时锁定，恢复后可继续进行。
        </div>
        <div className="service-overlay-status">
          <span>{getConnectionCopy(connectionState)}</span>
          {errorMessage ? <span className="service-overlay-status-detail">提示：{errorMessage}</span> : null}
        </div>
        <div className="service-overlay-actions">
          <button type="button" className="service-overlay-btn" onClick={onRetry}>
            重新尝试
          </button>
        </div>
      </div>
    </div>
  )
}
