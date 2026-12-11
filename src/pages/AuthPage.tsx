import { ArrowLeft, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { ToastHost } from '../components/ToastHost'
import { isEmailValid, isPhoneValid } from '../lib/format'
import { completePasswordReset, requestResetOtp, verifyResetOtp } from '../lib/passwordResetService'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

type Tab = 'login' | 'register'
type ForgotStep = 0 | 1 | 2 | 3

const USERNAME_RE = /^(?![.])(?!.*\.\.)[a-zA-Z0-9_.]{3,20}(?<![.])$/
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
const RESERVED_USERNAMES = ['admin', 'administrator', 'support', 'system', 'api']

export function AuthPage() {
  const { login, register, verifyRegistration, resendRegistrationOtp, applyPasswordReset, toast } = useApp()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const returnUrl = params.get('returnUrl') || ''
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'register' ? 'register' : 'login')
  const [forgot, setForgot] = useState<ForgotStep>(0)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  usePageTitle(tab === 'register' ? 'Đăng ký' : 'Đăng nhập')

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
  const [registration, setRegistration] = useState<{ userId: string; email: string } | null>(null)
  const [otpInput, setOtpInput] = useState('')
  const [otpError, setOtpError] = useState('')
  const [resendCountdown, setResendCountdown] = useState(0)

  const [resetUsername, setResetUsername] = useState('')
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [resetAccountEmail, setResetAccountEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [otpErrorForgot, setOtpErrorForgot] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [newPassword, setNewPassword] = useState('')
  const [newConfirm, setNewConfirm] = useState('')
  const [resetError, setResetError] = useState('')

  useEffect(() => {
    const token = params.get('resetToken')
    if (token) {
      setResetToken(token)
      setResetUsername(params.get('resetUsername') ?? '')
      setForgot(3)
      return
    }
    setTab(params.get('tab') === 'register' ? 'register' : 'login')
    setForgot(0)
  }, [params])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setInterval(() => setCountdown((n) => Math.max(0, n - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [countdown])

  useEffect(() => {
    if (resendCountdown <= 0) return
    const timer = window.setInterval(() => setResendCountdown((n) => Math.max(0, n - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [resendCountdown])

  const switchTab = (next: Tab) => {
    setTab(next)
    setRegistration(null)
    const nextParams = new URLSearchParams(params)
    nextParams.set('tab', next)
    nextParams.delete('resetToken')
    nextParams.delete('resetUsername')
    setParams(nextParams, { replace: true })
    setForgot(0)
    setLoginError('')
    setRegErrors({})
    setCandidates([])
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
    if (phone.trim() && !isPhoneValid(phone)) errors.phone = 'Số điện thoại chưa đúng định dạng Việt Nam.'
    if (!PASSWORD_RE.test(regPassword)) errors.password = 'Mật khẩu tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.'
    if (confirmPassword !== regPassword) errors.confirm = 'Xác nhận mật khẩu chưa trùng khớp.'
    if (!terms) errors.terms = 'Bạn cần đồng ý với điều khoản sử dụng.'
    setRegErrors(errors)
    if (Object.keys(errors).length) return
    const result = await register({
      username: username.trim(),
      email: regEmail,
      password: regPassword,
      phone: phone.trim(),
    })
    if (!result.ok || !result.userId) {
      setRegErrors({ [result.field ?? 'email']: result.message })
      return
    }
    setRegistration({ userId: result.userId, email: regEmail.trim().toLowerCase() })
    setOtpInput('')
    setOtpError('')
    setResendCountdown(60)
    toast(result.message, 'success')
  }

  const submitRegistrationOtp = () => {
    if (!registration) return
    if (otpInput.length !== 6) {
      setOtpError('Mã OTP phải gồm 6 chữ số.')
      return
    }
    const result = verifyRegistration(registration.userId, otpInput)
    if (!result.ok) {
      setOtpError(result.message)
      return
    }
    toast(result.message, 'success')
    navigate('/setup-address')
  }

  const resendOtp = async () => {
    if (!registration) return
    const result = await resendRegistrationOtp(registration.userId)
    if (!result.ok) {
      toast(result.message, 'error')
      return
    }
    setOtpInput('')
    setOtpError('')
    setResendCountdown(60)
    toast(result.message, 'success')
  }

  const sendOtp = async () => {
    if (!resetUsername.trim()) {
      setResetError('Vui lòng nhập username.')
      return
    }
    const result = await requestResetOtp(resetUsername.trim())
    if (!result.ok) {
      setResetError(result.message)
      return
    }
    setOtp('')
    setOtpErrorForgot('')
    setResetError('')
    setForgot(2)
    setCountdown(60)
    toast(result.message, 'success')
  }

  const verifyOtp = async () => {
    if (otp.length !== 6) {
      setOtpErrorForgot('Mã OTP phải gồm 6 chữ số.')
      return
    }
    const result = await verifyResetOtp(resetUsername.trim(), otp)
    if (!result.ok || !result.resetToken) {
      setOtpErrorForgot(result.message)
      return
    }
    setResetToken(result.resetToken)
    setResetAccountEmail(result.email ?? '')
    setOtpErrorForgot('')
    setForgot(3)
    navigate(`/auth?resetToken=${result.resetToken}&resetUsername=${encodeURIComponent(result.username ?? resetUsername.trim())}`, { replace: true })
  }

  const finishReset = async () => {
    if (!PASSWORD_RE.test(newPassword)) {
      setResetError('Mật khẩu mới tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.')
      return
    }
    if (newPassword !== newConfirm) {
      setResetError('Xác nhận mật khẩu mới chưa trùng khớp.')
      return
    }
    if (!resetToken) {
      setResetError('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.')
      return
    }
    const result = await completePasswordReset(resetToken, newPassword)
    if (!result.ok || !result.userId) {
      setResetError(result.message)
      return
    }
    applyPasswordReset(result.userId, newPassword)
    toast(result.message, 'success')
    setResetToken(null)
    setForgot(0)
    setNewPassword('')
    setNewConfirm('')
    setEmail(result.email ?? resetAccountEmail)
    setPassword('')
    switchTab('login')
  }

  return (
    <div className="auth-shell">
      <CompactHeader title="Tài khoản LapHub" />
      <main className="auth-page">
        <div className="auth-card">
          {registration ? (
            <div className="forgot-panel otp-step">
              <span className="eyebrow"><ShieldCheck size={13} /> Xác minh email (1/3)</span>
              <h1>Nhập mã OTP đăng ký</h1>
              <p>Mã xác minh 6 số đã được gửi tới <strong>{registration.email}</strong>. Tài khoản chỉ được kích hoạt sau khi xác minh thành công.</p>
              {otpError && <div className="form-alert">{otpError}</div>}
              <label className="field">
                <span>Mã xác thực (OTP 6 số) *</span>
                <input
                  className="otp-input"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="_ _ _ _ _ _"
                  inputMode="numeric"
                  maxLength={6}
                />
              </label>
              <button type="button" className="btn btn-primary auth-submit" onClick={submitRegistrationOtp}>Xác nhận mã OTP</button>
              <button type="button" className="resend-btn" disabled={resendCountdown > 0} onClick={resendOtp}>
                {resendCountdown > 0 ? `Gửi lại sau ${resendCountdown}s` : 'Gửi lại mã OTP'}
              </button>
              <button type="button" className="back-link" onClick={() => setRegistration(null)}><ArrowLeft size={14} /> Nhập lại thông tin đăng ký</button>
            </div>
          ) : forgot === 0 ? (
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
                        <button type="button" className="text-link" onClick={() => { setForgot(1); setResetUsername(''); setResetToken(null); setResetError('') }}>Quên mật khẩu?</button>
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
                    <p>Đăng ký bằng username, email và mật khẩu. Số điện thoại có thể bổ sung sau.</p>
                  </div>
                  <label className={`field ${regErrors.username ? 'has-error' : ''}`}>
                    <span>Username *</span>
                    <div className="input-icon"><UserRound size={16} /><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="violet01" autoComplete="username" /></div>
                    {regErrors.username ? <em>{regErrors.username}</em> : <em className="hint">3–20 ký tự: chữ, số, dấu chấm, gạch dưới.</em>}
                  </label>
                  <label className={`field ${regErrors.email ? 'has-error' : ''}`}>
                    <span>Email (VD: Gmail) *</span>
                    <div className="input-icon"><Mail size={16} /><input value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="tenban@gmail.com" autoComplete="email" /></div>
                    {regErrors.email && <em>{regErrors.email}</em>}
                  </label>
                  <label className={`field ${regErrors.phone ? 'has-error' : ''}`}>
                    <span>Số điện thoại (tùy chọn)</span>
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
          ) : (
            <div className="forgot-panel">
              <button type="button" className="back-link" onClick={() => { setForgot(0); setResetError('') }}><ArrowLeft size={15} /> Quay lại đăng nhập</button>
              {forgot === 1 && (
                <>
                  <span className="eyebrow">Khôi phục mật khẩu (1/3)</span>
                  <h1>Quên mật khẩu</h1>
                  <p>Nhập username để nhận mã xác thực đặt lại mật khẩu.</p>
                  {resetError && <div className="form-alert">{resetError}</div>}
                  <label className="field">
                    <span>Username *</span>
                    <div className="input-icon"><UserRound size={16} /><input value={resetUsername} onChange={(e) => setResetUsername(e.target.value)} placeholder="violet01" autoComplete="username" /></div>
                  </label>
                  <button type="button" className="btn btn-primary auth-submit" onClick={sendOtp}>Gửi mã xác thực</button>
                </>
              )}
              {forgot === 2 && (
                <>
                  <span className="eyebrow">Xác thực OTP (2/3)</span>
                  <h1>Nhập mã xác thực</h1>
                  <p>Nếu username tồn tại, mã xác minh đã được gửi tới email đăng ký của tài khoản đó. Vui lòng kiểm tra hộp thư.</p>
                  {otpErrorForgot && <div className="form-alert">{otpErrorForgot}</div>}
                  <label className="field">
                    <span>Mã xác thực (OTP 6 số) *</span>
                    <input
                      className="otp-input"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="_ _ _ _ _ _"
                      inputMode="numeric"
                      maxLength={6}
                    />
                  </label>
                  <button type="button" className="btn btn-primary auth-submit" onClick={verifyOtp}>Xác nhận mã OTP</button>
                  <button type="button" className="resend-btn" disabled={countdown > 0} onClick={sendOtp}>{countdown > 0 ? `Gửi lại sau ${countdown}s` : 'Gửi lại mã OTP'}</button>
                  <button type="button" className="back-link" onClick={() => setForgot(1)}><ArrowLeft size={14} /> Nhập lại username</button>
                </>
              )}
              {forgot === 3 && (
                <>
                  <span className="eyebrow">Đặt lại mật khẩu (3/3)</span>
                  <h1>Mật khẩu mới</h1>
                  <p>Xác thực thành công. Nhập mật khẩu mới cho tài khoản <strong>{resetUsername}</strong>.</p>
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
                  <button type="button" className="btn btn-primary auth-submit" onClick={finishReset}>Xác nhận đổi mật khẩu</button>
                </>
              )}
            </div>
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
