import { ArrowLeft, BadgeCheck, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { ToastHost } from '../components/ToastHost'
import { formatDateTime } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

const USERNAME_RE = /^(?![.])(?!.*\.\.)[a-zA-Z0-9_.]{3,20}(?<![.])$/
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

export function StaffInvitePage() {
  usePageTitle('Chấp nhận lời mời nhân viên')
  const { token } = useParams()
  const { staffInvitations, acceptStaffInvitation, toast } = useApp()
  const navigate = useNavigate()
  const invitation = staffInvitations.find((item) => item.token === token)
  const [form, setForm] = useState({ username: '', fullName: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [now] = useState(() => Date.now())

  const valid = invitation && invitation.status === 'PENDING' && new Date(invitation.expiresAt).getTime() > now

  const submit = () => {
    if (!invitation) return
    const next: Record<string, string> = {}
    if (!USERNAME_RE.test(form.username.trim())) next.username = 'Username 3–20 ký tự, chỉ gồm chữ, số, dấu chấm hoặc gạch dưới.'
    if (['admin', 'administrator', 'support', 'system', 'api'].includes(form.username.trim().toLowerCase())) next.username = 'Username này dành riêng cho hệ thống.'
    if (form.fullName.trim().length < 2) next.fullName = 'Vui lòng nhập họ tên.'
    if (!PASSWORD_RE.test(form.password)) next.password = 'Mật khẩu tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.'
    if (form.confirm !== form.password) next.confirm = 'Xác nhận mật khẩu chưa trùng khớp.'
    setErrors(next)
    if (Object.keys(next).length) return
    const result = acceptStaffInvitation(invitation.token, { username: form.username.trim(), password: form.password, fullName: form.fullName.trim() })
    if (!result.ok) {
      setErrors({ form: result.message })
      return
    }
    toast(result.message, 'success')
    navigate('/auth?tab=login')
  }

  return (
    <div className="auth-shell">
      <CompactHeader title="Lời mời nhân viên" />
      <main className="auth-page">
        <div className="auth-card">
          <div className="forgot-panel">
            <span className="eyebrow"><ShieldCheck size={13} /> Staff onboarding</span>
            <h1>Chấp nhận lời mời STAFF</h1>
            {!valid ? (
              <>
                <div className="form-alert">Lời mời không hợp lệ, đã được sử dụng, bị thu hồi hoặc đã hết hạn.</div>
                <Link to="/" className="btn btn-primary auth-submit">Về trang chủ</Link>
              </>
            ) : (
              <>
                <p>Bạn được mời tham gia vận hành LapHub với email <strong>{invitation.email}</strong>. Hãy thiết lập username và mật khẩu riêng.</p>
                {invitation && <div className="invite-meta"><Mail size={14} /> {invitation.email} · Hết hạn {formatDateTime(invitation.expiresAt)}</div>}
                {errors.form && <div className="form-alert">{errors.form}</div>}
                <label className={`field ${errors.username ? 'has-error' : ''}`}>
                  <span>Username *</span>
                  <div className="input-icon"><UserRound size={16} /><input value={form.username} onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))} placeholder="nhanvien01" /></div>
                  {errors.username && <em>{errors.username}</em>}
                </label>
                <label className={`field ${errors.fullName ? 'has-error' : ''}`}>
                  <span>Họ và tên *</span>
                  <input value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} placeholder="Nguyễn Văn A" />
                  {errors.fullName && <em>{errors.fullName}</em>}
                </label>
                <label className={`field ${errors.password ? 'has-error' : ''}`}>
                  <span>Mật khẩu *</span>
                  <div className="input-icon"><Lock size={16} /><input type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} placeholder="••••••••" /></div>
                  {errors.password ? <em>{errors.password}</em> : <em className="hint">Tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.</em>}
                </label>
                <label className={`field ${errors.confirm ? 'has-error' : ''}`}>
                  <span>Xác nhận mật khẩu *</span>
                  <div className="input-icon"><Lock size={16} /><input type="password" value={form.confirm} onChange={(e) => setForm((p) => ({ ...p, confirm: e.target.value }))} placeholder="••••••••" /></div>
                  {errors.confirm && <em>{errors.confirm}</em>}
                </label>
                <button type="button" className="btn btn-primary auth-submit" onClick={submit}><BadgeCheck size={16} /> Kích hoạt tài khoản STAFF</button>
                <p className="auth-switch">Email mời phải trùng với email đăng nhập. <Link to="/auth?tab=login">Đến trang đăng nhập</Link></p>
              </>
            )}
          </div>
        </div>
        <p className="auth-back-home"><Link to="/"><ArrowLeft size={14} /> Về trang chủ LapHub</Link></p>
      </main>
      <CompactFooter />
      <ToastHost />
    </div>
  )
}
