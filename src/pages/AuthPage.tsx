import { ArrowLeft, Eye, EyeOff, Lock, Mail, Phone, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { ToastHost } from '../components/ToastHost'
import { isEmailValid, isPhoneValid } from '../lib/format'
import { requestOtp, verifyOtp } from '../lib/otpService'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

type Tab = 'login' | 'register'
type ForgotStep = 0 | 1 | 2 | 3

const USERNAME_RE = /^(?![.])(?!.*\.\.)[a-zA-Z0-9_.]{3,20}(?<![.])$/
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
const RESERVED_USERNAMES = ['admin', 'administrator', 'support', 'system', 'api']

export function AuthPage() {
  const { login, register, applyPasswordReset, toast } = useApp()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const returnUrl = params.get('returnUrl') || ''
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'register' ? 'register' : 'login')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  usePageTitle(tab === 'register' ? 'Đăng ký' : 'Đăng nhập')

  useEffect(() => {
    setTab(params.get('tab') === 'register' ? 'register' : 'login')
  }, [params])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [candidates, setCandidates] = useState<string[]>([])
  const [pendingLogin, setPendingLogin] = useState({ email: '', password: '' })

  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [terms, setTerms] = useState(false)
  const [regErrors, setRegErrors] = useState<Record<string, string>>({})
  const [pendingRegistration, setPendingRegistration] = useState<{ username: string; email: string; password: string; phone: string } | null>(null)
  const [registrationOtp, setRegistrationOtp] = useState('')
  const [registrationOtpError, setRegistrationOtpError] = useState('')
  const [registrationCountdown, setRegistrationCountdown] = useState(0)

  const [forgotStep, setForgotStep] = useState<ForgotStep>(0)
  const [resetEmail, setResetEmail] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [resetOtpError, setResetOtpError] = useState('')
  const [resetUserId, setResetUserId] = useState<string | null>(null)
  const [resetCountdown, setResetCountdown] = useState(0)
  const [newPassword, setNewPassword] = useState('')
  const [newConfirm, setNewConfirm] = useState('')
  const [resetError, setResetError] = useState('')

  useEffect(() => {
    if (registrationCountdown <= 0) return
    const timer = window.setInterval(() => setRegistrationCountdown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [registrationCountdown])

  useEffect(() => {
    if (resetCountdown <= 0) return
    const timer = window.setInterval(() => setResetCountdown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [resetCountdown])

  const switchTab = (next: Tab) => {
    setTab(next)
    const nextParams = new URLSearchParams(params)
    nextParams.set('tab', next)
    setParams(nextParams, { replace: true })
    setLoginError('')
    setRegErrors({})
    setCandidates([])
    setPendingRegistration(null)
    setRegistrationOtp('')
    setRegistrationOtpError('')
    setRegistrationCountdown(0)
    setForgotStep(0)
    setResetOtp('')
    setResetOtpError('')
    setResetError('')
    setResetCountdown(0)
  }

  const finishLogin = (foundEmail: string, foundPassword: string, usernameValue?: string) => {
    const result = login(foundEmail, foundPassword, usernameValue)
    if (!result.ok) {
      if (result.requiresUsername && result.candidates) {
        setCandidates(result.candidates)
        setPendingLogin({ email: foundEmail, password: foundPassword })
        setLoginError('Email này liên kết với nhiều tài khoản. Chọn username để tiếp tục.')
        return
      }
      setLoginError(result.message)
      return
    }
    toast('Đăng nhập thành công. Chào mừng bạn quay lại LapHub!', 'success')
    setCandidates([])
    const destination = returnUrl || (result.user?.role === 'ADMIN' || result.user?.role === 'STAFF' ? '/admin' : '/')
    navigate(destination)
  }

  const submitLogin = (event: FormEvent) => {
    event.preventDefault()
    setLoginError('')
    if (!email.trim() || !password) {
      setLoginError('Vui lòng nhập email và mật khẩu.')
      return
    }
    if (!isEmailValid(email)) {
      setLoginError('Email chưa đúng định dạng.')
      return
    }
    finishLogin(email.trim().toLowerCase(), password)
  }

  const submitRegister = async (event: FormEvent) => {
    event.preventDefault()
    const errors: Record<string, string> = {}
    if (!USERNAME_RE.test(username.trim())) errors.username = 'Username 3–20 ký tự, chỉ gồm chữ, số, dấu chấm hoặc gạch dưới.'
    if (RESERVED_USERNAMES.includes(username.trim().toLowerCase())) errors.username = 'Username này dành riêng cho hệ thống.'
    if (!isEmailValid(regEmail)) errors.email = 'Email chưa đúng định dạng.'
    if (!phone.trim()) errors.phone = 'Vui lòng nhập số điện thoại.'
    else if (!isPhoneValid(phone)) errors.phone = 'Số điện thoại chưa đúng định dạng Việt Nam.'
    if (!PASSWORD_RE.test(regPassword)) errors.password = 'Mật khẩu tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.'
    if (confirmPassword !== regPassword) errors.confirm = 'Xác nhận mật khẩu chưa trùng khớp.'
    if (!terms) errors.terms = 'Bạn cần đồng ý với điều khoản sử dụng.'
    setRegErrors(errors)
    if (Object.keys(errors).length) return
    const delivery = await requestOtp(regEmail.trim(), 'REGISTER', username.trim())
    if (!delivery.ok) {
      setRegErrors({ email: delivery.message })
      return
    }
    setPendingRegistration({ username: username.trim(), email: regEmail.trim(), password: regPassword, phone: phone.trim() })
    setRegistrationOtp('')
    setRegistrationOtpError('')
    setRegistrationCountdown(60)
    toast(delivery.message, 'success')
  }

  const confirmRegistrationOtp = async () => {
    if (!pendingRegistration) return
    if (registrationOtp.length !== 6) {
      setRegistrationOtpError('Mã OTP phải gồm 6 chữ số.')
      return
    }
    const verified = await verifyOtp(pendingRegistration.email, registrationOtp, 'REGISTER')
    if (!verified.ok) {
      setRegistrationOtpError(verified.message)
      return
    }
    const result = await register({
      username: pendingRegistration.username,
      email: pendingRegistration.email,
      password: pendingRegistration.password,
      phone: pendingRegistration.phone,
    })
    if (!result.ok || !result.userId) {
      setRegErrors({ [result.field ?? 'email']: result.message })
      setPendingRegistration(null)
      return
    }
    toast(result.message, 'success')
    navigate('/setup-address')
  }

  const resendRegistrationOtp = async () => {
    if (!pendingRegistration) return
    const result = await requestOtp(pendingRegistration.email, 'REGISTER', pendingRegistration.username)
    if (!result.ok) {
      toast(result.message, 'error')
      return
    }
    setRegistrationOtp('')
    setRegistrationOtpError('')
    setRegistrationCountdown(60)
    toast(result.message, 'success')
  }

  const requestPasswordResetOtp = async () => {
    if (!isEmailValid(resetEmail)) {
      setResetError('Vui lòng nhập email đã đăng ký hợp lệ.')
      return
    }
    const result = await requestOtp(resetEmail.trim(), 'PASSWORD_RESET')
    if (!result.ok) {
      setResetError(result.message)
      return
    }
    setResetOtp('')
    setResetOtpError('')
    setResetError('')
    setForgotStep(2)
    setResetCountdown(60)
    toast(result.message, 'success')
  }

  const confirmPasswordResetOtp = async () => {
    if (resetOtp.length !== 6) {
      setResetOtpError('Mã OTP phải gồm 6 chữ số.')
      return
    }
    const result = await verifyOtp(resetEmail.trim(), resetOtp, 'PASSWORD_RESET')
    if (!result.ok || !result.userId) {
      setResetOtpError(result.message)
      return
    }
    setResetUserId(result.userId)
    setResetEmail(result.email ?? '')
    setResetOtpError('')
    setForgotStep(3)
  }

  const finishPasswordReset = () => {
    if (!PASSWORD_RE.test(newPassword)) {
      setResetError('Mật khẩu mới tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.')
      return
    }
    if (newPassword !== newConfirm) {
      setResetError('Xác nhận mật khẩu mới chưa trùng khớp.')
      return
    }
    if (!resetUserId) {
      setResetError('Phiên đặt lại mật khẩu không hợp lệ.')
      return
    }
    applyPasswordReset(resetUserId, newPassword)
    toast('Đặt lại mật khẩu thành công. Vui lòng đăng nhập.', 'success')
    setForgotStep(0)
    setNewPassword('')
    setNewConfirm('')
    setEmail(resetEmail)
    setPassword('')
    setResetUserId(null)
    switchTab('login')
  }

  return (
    <div className="auth-shell">
      <CompactHeader title="Tài khoản LapHub" />
      <main className="auth-page">
        <div className="auth-card">
          {pendingRegistration ? (
            <div className="forgot-panel otp-step">
              <span className="eyebrow">Xác minh email đăng ký</span>
              <h1>Nhập mã OTP</h1>
              <p>Mã OTP 6 số đã được gửi tới <strong>{pendingRegistration.email}</strong> cho username <strong>{pendingRegistration.username}</strong>. Mã có hiệu lực trong 5 phút.</p>
              {registrationOtpError && <div className="form-alert">{registrationOtpError}</div>}
              <label className="field">
                <span>Mã OTP *</span>
                <input
                  className="otp-input"
                  value={registrationOtp}
                  onChange={(e) => setRegistrationOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="_ _ _ _ _ _"
                  inputMode="numeric"
                  maxLength={6}
                />
              </label>
              <button type="button" className="btn btn-primary auth-submit" onClick={confirmRegistrationOtp}>Xác nhận tạo tài khoản</button>
              <button type="button" className="resend-btn" disabled={registrationCountdown > 0} onClick={resendRegistrationOtp}>
                {registrationCountdown > 0 ? `Gửi lại sau ${registrationCountdown}s` : 'Gửi lại mã OTP'}
              </button>
              <button type="button" className="back-link" onClick={() => { setPendingRegistration(null); setRegistrationOtpError('') }}><ArrowLeft size={14} /> Nhập lại thông tin đăng ký</button>
            </div>
          ) : forgotStep > 0 ? (
            <div className="forgot-panel">
              <button type="button" className="back-link" onClick={() => { setForgotStep(0); setResetError('') }}><ArrowLeft size={15} /> Quay lại đăng nhập</button>
              {forgotStep === 1 && (
                <>
                  <span className="eyebrow">Khôi phục mật khẩu (1/3)</span>
                  <h1>Quên mật khẩu</h1>
                  <p>Nhập email đã đăng ký để nhận mã OTP đặt lại mật khẩu. Nếu email không tồn tại, hệ thống vẫn trả thông báo chung và không gửi mã.</p>
                  {resetError && <div className="form-alert">{resetError}</div>}
                  <label className="field">
                    <span>Email *</span>
                    <div className="input-icon"><Mail size={16} /><input value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} placeholder="tenban@gmail.com" autoComplete="email" /></div>
                  </label>
                  <button type="button" className="btn btn-primary auth-submit" onClick={requestPasswordResetOtp}>Gửi mã OTP</button>
                </>
              )}
              {forgotStep === 2 && (
                <>
                  <span className="eyebrow">Xác thực OTP (2/3)</span>
                  <h1>Nhập mã OTP</h1>
                  <p>Nếu email tồn tại, mã OTP đã được gửi tới email đăng ký. Mã có hiệu lực trong 5 phút.</p>
                  {resetOtpError && <div className="form-alert">{resetOtpError}</div>}
                  <label className="field">
                    <span>Mã OTP *</span>
                    <input
                      className="otp-input"
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="_ _ _ _ _ _"
                      inputMode="numeric"
                      maxLength={6}
                    />
                  </label>
                  <button type="button" className="btn btn-primary auth-submit" onClick={confirmPasswordResetOtp}>Xác nhận OTP</button>
                  <button type="button" className="resend-btn" disabled={resetCountdown > 0} onClick={requestPasswordResetOtp}>
                    {resetCountdown > 0 ? `Gửi lại sau ${resetCountdown}s` : 'Gửi lại mã OTP'}
                  </button>
                  <button type="button" className="back-link" onClick={() => { setForgotStep(1); setResetOtpError('') }}><ArrowLeft size={14} /> Nhập lại email</button>
                </>
              )}
              {forgotStep === 3 && (
                <>
                  <span className="eyebrow">Đặt lại mật khẩu (3/3)</span>
                  <h1>Mật khẩu mới</h1>
                  <p>Nhập mật khẩu mới cho tài khoản <strong>{resetEmail}</strong>.</p>
                  {resetError && <div className="form-alert">{resetError}</div>}
                  <label className="field">
                    <span>Mật khẩu mới *</span>
                    <div className="input-icon"><Lock size={16} /><input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" /></div>
                    <em className="hint">Tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.</em>
                  </label>
                  <label className="field">
                    <span>Xác nhận mật khẩu mới *</span>
                    <div className="input-icon"><Lock size={16} /><input type="password" value={newConfirm} onChange={(e) => setNewConfirm(e.target.value)} placeholder="••••••••" /></div>
                  </label>
                  <button type="button" className="btn btn-primary auth-submit" onClick={finishPasswordReset}>Xác nhận đổi mật khẩu</button>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button type="button" className={tab === 'login' ? 'active' : ''} onClick={() => switchTab('login')}>Đăng nhập</button>
                <button type="button" className={tab === 'register' ? 'active' : ''} onClick={() => switchTab('register')}>Đăng ký</button>
              </div>

          {tab === 'login' ? (
            <form className="auth-form" onSubmit={submitLogin}>
              <div className="auth-intro">
                <h1>Chào mừng bạn quay lại LapHub</h1>
                <p>Đăng nhập để theo dõi đơn hàng, lưu địa chỉ và nhận ưu đãi riêng.</p>
              </div>
              {loginError && <div className="form-alert">{loginError}</div>}
              {candidates.length > 0 ? (
                <div className="candidate-list">
                  <span>Chọn tài khoản:</span>
                  {candidates.map((candidate) => (
                    <button key={candidate} type="button" className="btn btn-outline" onClick={() => finishLogin(pendingLogin.email, pendingLogin.password, candidate)}>
                      <UserRound size={15} /> {candidate}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <label className="field">
                    <span>Email *</span>
                    <div className="input-icon"><Mail size={16} /><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tenban@gmail.com" autoComplete="email" /></div>
                  </label>
                  <label className="field">
                    <span>Mật khẩu *</span>
                    <div className="input-icon">
                      <Lock size={16} />
                      <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
                      <button type="button" className="eye-btn" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                    </div>
                  </label>
                  <div className="auth-options">
                    <span className="muted small-note">Phiên đăng nhập có hiệu lực tối đa 7 ngày</span>
                    <button type="button" className="text-link" onClick={() => { setForgotStep(1); setResetEmail(''); setResetError('') }}>Quên mật khẩu?</button>
                  </div>
                  <button type="submit" className="btn btn-primary auth-submit">Đăng nhập</button>
                </>
              )}
              <p className="auth-switch">Chưa có tài khoản? <button type="button" onClick={() => switchTab('register')}>Đăng ký ngay</button></p>
            </form>
          ) : (
            <form className="auth-form" onSubmit={submitRegister}>
              <div className="auth-intro">
                <h1>Tạo tài khoản thành viên LapHub</h1>
                <p>Đăng ký bằng username, email, số điện thoại và mật khẩu.</p>
              </div>
              <label className={`field ${regErrors.username ? 'has-error' : ''}`}>
                <span>Username *</span>
                <div className="input-icon"><UserRound size={16} /><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="violet01" autoComplete="username" /></div>
                {regErrors.username ? <em>{regErrors.username}</em> : <em className="hint">3–20 ký tự: chữ, số, dấu chấm, gạch dưới.</em>}
              </label>
              <label className={`field ${regErrors.email ? 'has-error' : ''}`}>
                <span>Email *</span>
                <div className="input-icon"><Mail size={16} /><input value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="tenban@gmail.com" autoComplete="email" /></div>
                {regErrors.email && <em>{regErrors.email}</em>}
              </label>
              <label className={`field ${regErrors.phone ? 'has-error' : ''}`}>
                <span>Số điện thoại *</span>
                <div className="input-icon"><Phone size={16} /><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901 234 567" inputMode="tel" autoComplete="tel" /></div>
                {regErrors.phone && <em>{regErrors.phone}</em>}
              </label>
              <label className={`field ${regErrors.password ? 'has-error' : ''}`}>
                <span>Mật khẩu *</span>
                <div className="input-icon">
                  <Lock size={16} />
                  <input type={showPassword ? 'text' : 'password'} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
                  <button type="button" className="eye-btn" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
                <em className="hint">Tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.</em>
                {regErrors.password && <em>{regErrors.password}</em>}
              </label>
              <label className={`field ${regErrors.confirm ? 'has-error' : ''}`}>
                <span>Xác nhận mật khẩu *</span>
                <div className="input-icon">
                  <Lock size={16} />
                  <input type={showConfirm ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
                  <button type="button" className="eye-btn" onClick={() => setShowConfirm((v) => !v)} aria-label={showConfirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
                {regErrors.confirm && <em>{regErrors.confirm}</em>}
              </label>
              <label className={`check-line terms ${regErrors.terms ? 'has-error' : ''}`}>
                <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                <span>Tôi đồng ý với Điều khoản sử dụng & Chính sách bảo mật của LapHub</span>
              </label>
              {regErrors.terms && <em className="field-error">{regErrors.terms}</em>}
              <button type="submit" className="btn btn-primary auth-submit">Tạo tài khoản</button>
              <p className="auth-switch">Đã có tài khoản? <button type="button" onClick={() => switchTab('login')}>Đăng nhập ngay</button></p>
            </form>
          )}
            </>
          )}
        </div>
        <p className="auth-back-home"><Link to="/"><ArrowLeft size={14} /> Về trang chủ LapHub</Link></p>
        <p className="auth-policy-link"><Link to="/cookie-policy">Chính sách Cookie & dữ liệu trình duyệt</Link></p>
      </main>
      <CompactFooter />
      <ToastHost />
    </div>
  )
}
