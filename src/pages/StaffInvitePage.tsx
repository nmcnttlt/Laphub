import { ArrowLeft, BadgeCheck, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { ToastHost } from '../components/ToastHost'
import { formatDateTime } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

export function StaffInvitePage() {
  usePageTitle('Chấp nhận lời mời nhân viên')
  const { token } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, staffInvitations, acceptStaffInvitation, toast } = useApp()
  const invitation = staffInvitations.find((item) => item.token === token)
  const [error, setError] = useState('')
  const [now] = useState(() => Date.now())

  const expired = Boolean(invitation && new Date(invitation.expiresAt).getTime() <= now)
  const isTarget = Boolean(
    user && invitation && (invitation.userId ? invitation.userId === user.id : invitation.email.toLowerCase() === user.email.toLowerCase()),
  )
  const loginHref = `/auth?tab=login&returnUrl=${encodeURIComponent(location.pathname)}`

  const confirm = () => {
    if (!invitation) return
    const result = acceptStaffInvitation(invitation.token)
    if (!result.ok) {
      setError(result.message)
      toast(result.message, 'error')
      return
    }
    toast(result.message, 'success')
    navigate('/admin?tab=dashboard')
  }

  const invalidState = !invitation || invitation.status === 'REVOKED' || invitation.status === 'EXPIRED' || expired

  return (
    <div className="auth-shell">
      <CompactHeader title="Lời mời nhân viên" />
      <main className="auth-page">
        <div className="auth-card">
          <div className="forgot-panel">
            <span className="eyebrow"><ShieldCheck size={13} /> Staff invitation</span>
            <h1>Trở thành nhân viên LapHub</h1>

            {invalidState ? (
              <>
                <div className="form-alert">Lời mời không hợp lệ, đã bị thu hồi hoặc đã hết hạn.</div>
                <Link to="/" className="btn btn-primary auth-submit">Về trang chủ</Link>
              </>
            ) : invitation.status === 'ACCEPTED' ? (
              <>
                <div className="invite-success">
                  <span className="invite-success-icon"><BadgeCheck size={20} /></span>
                  <div>
                    <strong>Lời mời đã được xác nhận</strong>
                    <p>Tài khoản <strong>{invitation.email}</strong> đã có quyền nhân viên.</p>
                  </div>
                </div>
                {(user?.role === 'STAFF' || user?.role === 'ADMIN') ? (
                  <Link to="/admin?tab=dashboard" className="btn btn-primary auth-submit">Vào trang quản trị</Link>
                ) : (
                  <Link to={loginHref} className="btn btn-primary auth-submit">Đăng nhập tài khoản được mời</Link>
                )}
              </>
            ) : !user ? (
              <>
                <p>Lời mời này dành cho tài khoản <strong>{invitation.email}</strong>. Hãy đăng nhập đúng tài khoản để xác nhận, không cần tạo tài khoản mới.</p>
                <div className="invite-meta"><Mail size={14} /> {invitation.email} · Hết hạn {formatDateTime(invitation.expiresAt)}</div>
                <Link to={loginHref} className="btn btn-primary auth-submit">Đăng nhập để xác nhận</Link>
              </>
            ) : !isTarget ? (
              <>
                <div className="form-alert">Lời mời này dành cho <strong>{invitation.email}</strong>, nhưng bạn đang đăng nhập bằng <strong>{user.email}</strong>.</div>
                <Link to={loginHref} className="btn btn-primary auth-submit">Đăng nhập tài khoản khác</Link>
              </>
            ) : (
              <>
                <p>Bạn đang đăng nhập đúng tài khoản được mời. Xác nhận để nâng cấp tài khoản hiện tại lên <strong>STAFF</strong>. Không tạo tài khoản mới, không cần đặt lại mật khẩu.</p>
                {error && <div className="form-alert">{error}</div>}
                <div className="invite-account">
                  <span className="invite-account-icon"><UserRound size={18} /></span>
                  <div>
                    <strong>{user.username}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
                <div className="invite-meta"><Mail size={14} /> Lời mời hết hạn lúc {formatDateTime(invitation.expiresAt)}</div>
                <button type="button" className="btn btn-primary auth-submit" onClick={confirm}><BadgeCheck size={16} /> Xác nhận trở thành STAFF</button>
                <p className="auth-switch">Chưa muốn nhận lời mời? <Link to="/">Về trang chủ</Link></p>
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
