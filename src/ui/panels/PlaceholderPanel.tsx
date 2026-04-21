/**
 * 占位面板组件 - 功能待实现的面板使用
 */
import { useNavigate } from 'react-router-dom'
import './PlaceholderPanel.css'

interface Props {
  title: string
  icon: string
  desc?: string
}

export default function PlaceholderPanel({ title, icon, desc }: Props) {
  const navigate = useNavigate()

  return (
    <div className="placeholder-panel">
      <div className="header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">{title}</div>
        <div style={{ width: 36 }}></div>
      </div>
      <div className="content">
        <div className="icon">{icon}</div>
        <div className="title">{title}</div>
        {desc && <div className="desc-feature">{desc}</div>}
        <div className="desc">功能开发中，敬请期待...</div>
        <button className="btn btn-primary" onClick={() => navigate(-1)}>
          返回
        </button>
      </div>
    </div>
  )
}
