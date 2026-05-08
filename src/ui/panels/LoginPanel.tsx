/**
 * LoginPanel - 水墨风登录页
 *
 * 设计语言：对齐主城（MainPanel）水墨风设计系统
 * 登录方式：手机号+验证码为主，微信为辅
 * 不提供游客一键登录
 */
import { useState, useEffect, useCallback } from 'react'
import { useGameStore } from '../../store/gameStore'
import { playerApi } from '../../net/api'
import './LoginPanel.css'

type LoginTab = 'phone' | 'wechat' | 'password'

interface LoginState {
  phone: string
  code: string
  password: string
}

export default function LoginPanel() {
  const { login, addToast, setLoading, setError } = useGameStore()

  /* ── 登录状态 ── */
  const [activeTab, setActiveTab] = useState<LoginTab>('phone')
  const [form, setForm] = useState<LoginState>({ phone: '', code: '', password: '' })
  const [loading, setLoadingLocal] = useState(false)

  /* ── 验证码倒计时 ── */
  const [cooldown, setCooldown] = useState(0)
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  /* ── 输入处理 ── */
  const updateField = <K extends keyof LoginState>(field: K, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }))

  /* ── 发送验证码 ── */
  const handleSendCode = async () => {
    const phone = form.phone.trim()
    if (!phone) {
      addToast({ message: '请输入手机号码', type: 'warning' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      addToast({ message: '手机号码格式不正确', type: 'warning' })
      return
    }

    try {
      await playerApi.sendSmsCode(phone)
      setCooldown(60)
      addToast({ message: '验证码已发送', type: 'success' })
    } catch (err: any) {
      addToast({
        message: err?.response?.data?.message || err?.message || '发送失败，请稍后重试',
        type: 'error',
        duration: 4000,
      })
    }
  }

  /* ── 手机号+验证码登录 ── */
  const handlePhoneLogin = async () => {
    const phone = form.phone.trim()
    const code = form.code.trim()

    if (!phone) {
      addToast({ message: '请输入手机号码', type: 'warning' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      addToast({ message: '手机号码格式不正确', type: 'warning' })
      return
    }
    if (!code) {
      addToast({ message: '请输入验证码', type: 'warning' })
      return
    }

    setLoadingLocal(true)
    setLoading(true)
    setError(null)

    try {
      const res: any = await playerApi.loginWithPhone(phone, code)
      if (res.code === 0) {
        const { token, refresh_token, player } = res.data || {}
        login(token, player || {}, refresh_token)
        addToast({ message: `${player?.name || '少侠'}，欢迎来到江湖！`, type: 'success' })
      } else {
        throw new Error(res.message || '登录失败')
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || '登录失败，请检查手机号和验证码'
      addToast({ message: msg, type: 'error', duration: 4000 })
      setError(msg)
    } finally {
      setLoadingLocal(false)
      setLoading(false)
    }
  }

  /* ── 手机号+密码登录 ── */
  const handlePasswordLogin = async () => {
    const phone = form.phone.trim()
    const pwd = form.password

    if (!phone || !pwd) {
      addToast({ message: '请输入手机号和密码', type: 'warning' })
      return
    }

    setLoadingLocal(true)
    setLoading(true)
    setError(null)

    try {
      const res: any = await playerApi.loginWithPhone(phone, pwd)
      if (res.code === 0) {
        const { token, refresh_token, player } = res.data || {}
        login(token, player || {}, refresh_token)
        addToast({ message: `${player?.name || '少侠'}，欢迎回到江湖！`, type: 'success' })
      } else {
        throw new Error(res.message || '登录失败')
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || '登录失败'
      addToast({ message: msg, type: 'error', duration: 4000 })
      setError(msg)
    } finally {
      setLoadingLocal(false)
      setLoading(false)
    }
  }

  /* ── 微信登录 ── */
  const handleWechatLogin = useCallback(() => {
    // H5 环境：跳转微信 OAuth 或提示暂不可用
    // 后续可接入微信开放平台网页授权
    const isWechat = /MicroMessenger/i.test(navigator.userAgent)
    if (isWechat) {
      // 微信内置浏览器环境 — 调用 wx.login 获取 code
      if ((window as any).wx && (window as any).wx.login) {
        ;(window as any).wx.login({
          success: (res: any) => {
            handleWxCode(res.code)
          },
          fail: () => {
            addToast({ message: '微信授权失败', type: 'error' })
          },
        })
      } else {
        addToast({ message: '微信 SDK 未就绪，请在微信中打开', type: 'info' })
      }
    } else {
      addToast({ message: '微信登录需在微信客户端中使用', type: 'info', duration: 3500 })
    }
  }, [])

  const handleWxCode = async (code: string) => {
    setLoadingLocal(true)
    setLoading(true)
    setError(null)
    try {
      const res: any = await playerApi.loginWithWeChat(code)
      if (res.code === 0) {
        const { token, refresh_token, player } = res.data || {}
        login(token, player || {}, refresh_token)
        addToast({ message: `${player?.name || '少侠'}，欢迎来到江湖！`, type: 'success' })
      } else {
        throw new Error(res.message || '微信登录失败')
      }
    } catch (err: any) {
      addToast({
        message: err?.response?.data?.message || err?.message || '微信登录失败',
        type: 'error',
        duration: 4000,
      })
      setError(err?.message || '微信登录失败')
    } finally {
      setLoadingLocal(false)
      setLoading(false)
    }
  }

  /* ── 提交入口（根据当前 tab 分流） ── */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (activeTab === 'phone') handlePhoneLogin()
    else if (activeTab === 'password') handlePasswordLogin()
    else handleWechatLogin()
  }

  /* ── 切换 tab 时清空无关字段 ── */
  const switchTab = (tab: LoginTab) => {
    setActiveTab(tab)
    if (tab === 'phone') setForm(prev => ({ ...prev, code: '', password: '' }))
    if (tab === 'password') setForm(prev => ({ ...prev, code: '' }))
  }

  /* ==================== RENDER ==================== */

  return (
    <div className="login-page">
      {/* ═══ 水墨山水背景层 ═══ */}
      {/* 远山（最淡） */}
      <div className="login-bg login-bg-far" />
      {/* 中山 */}
      <div className="login-bg login-bg-mid" />
      {/* 近山（最深） */}
      <div className="login-bg login-bg-near" />
      {/* 雾气/水面反射 */}
      <div className="login-bg login-bg-mist" />
      {/* 宣纸纹理叠加 */}
      <div className="paper-texture" />

      {/* ═══ 月亮光晕（装饰） ═══ */}
      <div className="moon-glow" />

      {/* ═══ 飞鸟剪影 ═══ */}
      <div className="birds-deco">孤鹜齐飞</div>

      {/* ═══ 主内容区 ═══ */}
      <main className="login-main">
        {/* 游戏标题区 */}
        <header className="login-header">
          <h1 className="login-title">
            <span className="title-char">武</span>
            <span className="title-char">侠</span>
            <span className="title-char">风</span>
            <span className="title-char">云</span>
          </h1>
          <p className="login-subtitle">一入江湖岁月催 · 仗剑天涯任平生</p>
          {/* 品质色分隔线 */}
          <div className="login-divider">
            <span className="divider-line" />
            <span className="divider-glyph">☯</span>
            <span className="divider-line" />
          </div>
        </header>

        {/* 登录表单面板 */}
        <form className="login-form glass-panel-ink" onSubmit={handleSubmit} noValidate>
          {/* Tab 切换栏 */}
          <nav className="login-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'phone'}
              className={`login-tab${activeTab === 'phone' ? ' active' : ''}`}
              onClick={() => switchTab('phone')}
            >
              <span className="tab-icon">📱</span> 验证码
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'password'}
              className={`login-tab${activeTab === 'password' ? ' active' : ''}`}
              onClick={() => switchTab('password')}
            >
              <span className="tab-icon">🔑</span> 密码
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'wechat'}
              className={`login-tab${activeTab === 'wechat' ? ' active' : ''}`}
              onClick={() => switchTab('wechat')}
            >
              <span className="tab-icon">💬</span> 微信
            </button>
          </nav>

          {/* Tab 内容 */}
          <div className="login-tab-content">

            {/* ─── 手机号+验证码 ─── */}
            {activeTab !== 'wechat' && (
              <>
                {/* 手机号输入 */}
                <div className="input-group">
                  <label className="input-label" htmlFor="phone-input">
                    手机号码
                  </label>
                  <input
                    id="phone-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="请输入11位手机号"
                    value={form.phone}
                    onChange={e => updateField('phone', e.target.value.replace(/\D/g, '').slice(0, 11))}
                    className="ink-input"
                    autoComplete="tel"
                  />
                </div>

                {/* 验证码 / 密码输入 */}
                <div className="input-group">
                  <label className="input-label" htmlFor={activeTab === 'phone' ? 'code-input' : 'pwd-input'}>
                    {activeTab === 'phone' ? '短信验证码' : '登录密码'}
                  </label>
                  <div className="input-with-btn">
                    <input
                      id={activeTab === 'phone' ? 'code-input' : 'pwd-input'}
                      type={activeTab === 'password' ? 'password' : 'text'}
                      inputMode={activeTab === 'phone' ? 'numeric' : undefined}
                      maxLength={activeTab === 'phone' ? 6 : undefined}
                      placeholder={activeTab === 'phone' ? '请输入6位验证码' : '请输入登录密码'}
                      value={activeTab === 'phone' ? form.code : form.password}
                      onChange={e => {
                        const val = activeTab === 'phone'
                          ? e.target.value.replace(/\D/g, '').slice(0, 6)
                          : e.target.value
                        updateField(activeTab === 'phone' ? 'code' : 'password', val)
                      }}
                      className="ink-input flex-1"
                      autoComplete={activeTab === 'password' ? 'current-password' : 'one-time-code'}
                    />
                    {activeTab === 'phone' && (
                      <button
                        type="button"
                        className={`sms-code-btn${cooldown > 0 ? ' cooldown' : ''}`}
                        onClick={handleSendCode}
                        disabled={cooldown > 0 || loading}
                      >
                        {cooldown > 0 ? `${cooldown}s后重发` : '获取验证码'}
                      </button>
                    )}
                  </div>
                </div>

                {/* 提交按钮 */}
                <button
                  type="submit"
                  className={`seal-btn-ink login-submit${loading ? ' submitting' : ''}`}
                  disabled={loading}
                >
                  {loading ? (
                    <span className="btn-loading"><span className="spinner" /> 进入江湖...</span>
                  ) : (
                    activeTab === 'phone' ? '登 录' : '进 入 江 湖'
                  )}
                </button>
              </>
            )}

            {/* ─── 微信登录（非表单提交） ─── */}
            {activeTab === 'wechat' && (
              <div className="wechat-login-content">
                <div className="wechat-placeholder">
                  <span className="wechat-icon-large">💬</span>
                  <p className="wechat-hint">使用微信扫码或授权登录</p>
                </div>
                <button
                  type="button"
                  className="seal-btn-ink login-submit wechat-submit"
                  onClick={handleWechatLogin}
                  disabled={loading}
                >
                  {loading ? (
                    <span className="btn-loading"><span className="spinner" /> 连接中...</span>
                  ) : (
                    '微信一键登录'
                  )}
                </button>
                <p className="wechat-note">
                  需要在微信客户端内打开本页面
                </p>
              </div>
            )}

            {/* 底部协议 */}
            <p className="login-agreement">
              登录即表示同意{' '}
              <a href="#" className="link-gold" onClick={e => e.preventDefault()}>用户协议</a>
              {' '}和{' '}
              <a href="#" className="link-gold" onClick={e => e.preventDefault()}>隐私政策</a>
            </p>
          </div>
        </form>

        {/* 底部版本信息 */}
        <footer className="login-footer">
          <span className="version-tag">武侠风云 v2.0</span>
        </footer>
      </main>

      {/* ═══ 环境光粒子装饰 ═══ */}
      <div className="login-particles">
        {[...Array(6)].map((_, i) => (
          <span key={i} className="lp-particle" style={{
            '--lp-x': `${12 + i * 15}%`,
            '--lp-y': `${8 + (i % 3) * 25}%`,
            '--lp-delay': `${i * 0.8}s`,
            '--lp-size': `${3 + (i % 3)}px`,
          } as React.CSSProperties} />
        ))}
      </div>
    </div>
  )
}
