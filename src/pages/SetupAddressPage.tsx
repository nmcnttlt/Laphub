import { ArrowRight, MapPin, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AddressFields, type AddressInput } from '../components/AddressFields'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { ToastHost } from '../components/ToastHost'
import { isPhoneValid } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

export function SetupAddressPage() {
  usePageTitle('Thiết lập địa chỉ giao hàng')
  const { users, user, addAddress, addAddressForUser, toast } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pendingId = sessionStorage.getItem('laphub:pendingUserId')
  const pendingUser = users.find((u) => u.id === pendingId)
  const target = user ?? pendingUser
  const returnUrl = params.get('returnUrl') || ''
  const [form, setForm] = useState<AddressInput>({
    recipientName: target?.fullName ?? '',
    phoneNumber: target?.phone ?? '',
    province: '',
    district: '',
    ward: '',
    streetAddress: '',
  })
  const [errors, setErrors] = useState<Partial<Record<keyof AddressInput, string>>>({})

  const leave = () => {
    if (user) {
      navigate(returnUrl || '/profile?tab=addresses')
    } else {
      navigate('/auth?tab=login')
    }
  }

  const skip = () => {
    toast(user ? 'Bạn có thể bổ sung địa chỉ trong Hồ sơ cá nhân.' : 'Tạo tài khoản thành công. Vui lòng đăng nhập để tiếp tục.', 'info')
    sessionStorage.removeItem('laphub:pendingUserId')
    leave()
  }

  const confirm = () => {
    const next: Partial<Record<keyof AddressInput, string>> = {}
    if (form.recipientName.trim().length < 2) next.recipientName = 'Vui lòng nhập họ tên người nhận.'
    if (!isPhoneValid(form.phoneNumber)) next.phoneNumber = 'Số điện thoại chưa đúng định dạng Việt Nam.'
    if (!form.province) next.province = 'Chọn Tỉnh/Thành phố.'
    if (!form.district) next.district = 'Chọn Quận/Huyện.'
    if (!form.ward) next.ward = 'Chọn Phường/Xã.'
    if (form.streetAddress.trim().length < 4) next.streetAddress = 'Vui lòng nhập địa chỉ cụ thể.'
    setErrors(next)
    if (Object.keys(next).length) return

    const payload = { ...form, isDefault: true }
    if (user) addAddress(payload)
    else if (pendingId) addAddressForUser(pendingId, payload)
    sessionStorage.removeItem('laphub:pendingUserId')
    toast(user ? 'Đã lưu địa chỉ giao hàng.' : 'Tạo tài khoản thành công. Vui lòng đăng nhập để tiếp tục.', 'success')
    leave()
  }

  return (
    <div className="setup-shell">
      <CompactHeader title="Bước 2/2: Thiết lập địa chỉ" />
      <main className="setup-page">
        <div className="setup-card">
          <div className="setup-head">
            <span className="setup-icon"><MapPin size={24} /></span>
            <div>
              <span className="eyebrow"><ShieldCheck size={13} /> Hoàn tất tài khoản</span>
              <h1>Thiết lập địa chỉ giao hàng</h1>
              <p>Lưu địa chỉ mặc định để đặt mua laptop nhanh hơn ở các lần tiếp theo.</p>
            </div>
          </div>

          {!target ? (
            <div className="form-alert">Không tìm thấy tài khoản cần thiết lập địa chỉ. <Link to="/auth?tab=login">Quay lại đăng nhập</Link></div>
          ) : (
            <>
              <AddressFields value={form} onChange={setForm} errors={errors} />
              <div className="setup-actions">
                <button type="button" className="btn btn-ghost" onClick={skip}>Bỏ qua</button>
                <button type="button" className="btn btn-primary" onClick={confirm}>Xác nhận <ArrowRight size={16} /></button>
              </div>
              <p className="setup-note">Bạn có thể thay đổi hoặc thêm nhiều địa chỉ khác trong mục <Link to={user ? '/profile?tab=addresses' : '/auth?tab=login'}>Hồ sơ cá nhân</Link>.</p>
            </>
          )}
        </div>
      </main>
      <CompactFooter />
      <ToastHost />
    </div>
  )
}
