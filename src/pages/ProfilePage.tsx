import {
  BadgeCheck,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AddressFields, type AddressInput } from '../components/AddressFields'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { OrderStatusPill } from '../components/Header'
import { SafeProductImage } from '../components/SafeProductImage'
import { Stars } from '../components/Stars'
import { formatAddress, formatDate, formatDateTime, formatPrice, initials, isPhoneValid, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, SHIPMENT_STATUS_LABEL, storageLabel } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'
import type { Address, Order, OrderItem } from '../types'

type Tab = 'info' | 'addresses' | 'orders' | 'security'
const TABS: { id: Tab; label: string; icon: typeof UserRound }[] = [
  { id: 'info', label: 'Thông tin cá nhân', icon: UserRound },
  { id: 'addresses', label: 'Địa chỉ giao hàng', icon: MapPin },
  { id: 'orders', label: 'Đơn hàng của tôi', icon: Package },
  { id: 'security', label: 'Đổi mật khẩu', icon: Lock },
]

type OrderFilter = 'all' | 'processing' | 'shipping' | 'completed' | 'cancelled'
const ORDER_FILTERS: { id: OrderFilter; label: string; statuses?: Order['status'][] }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'processing', label: 'Đang xử lý', statuses: ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP'] },
  { id: 'shipping', label: 'Đang giao', statuses: ['SHIPPING'] },
  { id: 'completed', label: 'Hoàn thành', statuses: ['COMPLETED'] },
  { id: 'cancelled', label: 'Đã hủy', statuses: ['CANCELLED'] },
]

function canContinuePayment(order: Order) {
  return order.paymentMethod === 'QR' && order.status === 'PENDING_PAYMENT' && order.paymentStatus === 'PENDING'
}

function paymentHref(order: Order) {
  return `/checkout/success/${order.code}${order.guestToken ? `?token=${order.guestToken}` : ''}`
}

const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

function emptyAddress(userName = '', phone = ''): AddressInput {
  return { recipientName: userName, phoneNumber: phone, province: '', district: '', ward: '', streetAddress: '' }
}

function validateAddress(value: AddressInput) {
  const errors: Partial<Record<keyof AddressInput, string>> = {}
  if (value.recipientName.trim().length < 2) errors.recipientName = 'Vui lòng nhập họ tên người nhận.'
  if (!isPhoneValid(value.phoneNumber)) errors.phoneNumber = 'Số điện thoại chưa đúng định dạng Việt Nam.'
  if (!value.province) errors.province = 'Chọn Tỉnh/Thành phố.'
  if (!value.district) errors.district = 'Chọn Quận/Huyện.'
  if (!value.ward) errors.ward = 'Chọn Phường/Xã.'
  if (value.streetAddress.trim().length < 4) errors.streetAddress = 'Vui lòng nhập địa chỉ cụ thể.'
  return errors
}

export function ProfilePage() {
  const { user, myOrders, orders, allProducts, updateProfile, changePassword, startEmailChange, confirmEmailChange, requestAccountDeletionOtp, deleteAccount, addAddress, updateAddress, deleteAddress, setDefaultAddress, logout, cancelOrder, addReview, addToCart, getVariantStock, toast } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { id: orderId } = useParams()
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.id === params.get('tab'))?.id ?? 'info') as Tab)
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [orderPage, setOrderPage] = useState(1)
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [reviewTarget, setReviewTarget] = useState<{ order: Order; item: OrderItem } | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null)
  const [deleteAccountStep, setDeleteAccountStep] = useState<'confirm' | 'otp' | null>(null)
  const [deleteAccountOtp, setDeleteAccountOtp] = useState('')
  const [deleteAccountError, setDeleteAccountError] = useState('')
  const [addressEditing, setAddressEditing] = useState<'new' | Address | null>(null)
  const [addressForm, setAddressForm] = useState<AddressInput>(emptyAddress())
  const [addressDefault, setAddressDefault] = useState(true)
  const [addressErrors, setAddressErrors] = useState<Partial<Record<keyof AddressInput, string>>>({})

  usePageTitle(orderId ? 'Chi tiết đơn hàng' : 'Tài khoản của tôi')

  const detailOrder = orderId ? myOrders.find((o) => o.id === orderId) : undefined
  const guestToken = params.get('token')
  const guestOrder = orderId ? orders.find((o) => o.id === orderId) : undefined
  const visibleDetail = detailOrder ?? guestOrder

  useEffect(() => {
    if (user || orderId) return
    navigate(`/auth?tab=login&returnUrl=${encodeURIComponent(location.pathname + location.search)}`, { replace: true })
  }, [user, orderId, navigate, location.pathname, location.search])

  useEffect(() => {
    setTab((TABS.find((t) => t.id === params.get('tab'))?.id ?? 'info') as Tab)
  }, [params])

  const filteredOrders = useMemo(() => {
    const filter = ORDER_FILTERS.find((f) => f.id === orderFilter)
    const list = filter?.statuses ? myOrders.filter((o) => filter.statuses?.includes(o.status)) : myOrders
    const searched = orderSearch ? list.filter((o) => o.code.toLowerCase().includes(orderSearch.toLowerCase())) : list
    return [...searched].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
  }, [myOrders, orderFilter, orderSearch])
  const visibleOrders = filteredOrders.slice((Math.min(orderPage, Math.max(1, Math.ceil(filteredOrders.length / 5))) - 1) * 5, Math.min(orderPage, Math.max(1, Math.ceil(filteredOrders.length / 5))) * 5)

  const [username, setUsername] = useState(user?.username ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [infoErrors, setInfoErrors] = useState<Record<string, string>>({})
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' })
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({})
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNext, setShowNext] = useState(false)
  const [emailChange, setEmailChange] = useState<{ newEmail: string } | null>(null)
  const [emailForm, setEmailForm] = useState({ newEmail: '', oldOtp: '', newOtp: '' })
  const [emailError, setEmailError] = useState('')

  useEffect(() => {
    if (!user) return
    setUsername(user.username)
    setPhone(user.phone)
  }, [user])

  if (!user && !orderId) return null

  const openAddress = (address?: Address) => {
    if (address) {
      setAddressEditing(address)
      setAddressForm({
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
        province: address.province,
        district: address.district,
        ward: address.ward,
        streetAddress: address.streetAddress,
      })
      setAddressDefault(address.isDefault)
    } else {
      setAddressEditing('new')
      setAddressForm(emptyAddress(user?.fullName, user?.phone))
      setAddressDefault(!user?.addresses.length)
    }
    setAddressErrors({})
  }

  const saveAddress = () => {
    const errors = validateAddress(addressForm)
    setAddressErrors(errors)
    if (Object.keys(errors).length) return
    if (addressEditing === 'new') addAddress({ ...addressForm, isDefault: addressDefault })
    else if (addressEditing) updateAddress({ ...addressEditing, ...addressForm, isDefault: addressDefault })
    setAddressEditing(null)
  }

  const saveInfo = () => {
    const errors: Record<string, string> = {}
    if (!isPhoneValid(phone)) errors.phone = 'Số điện thoại chưa đúng định dạng Việt Nam.'
    setInfoErrors(errors)
    if (Object.keys(errors).length) return
    const result = updateProfile(username, phone)
    if (!result.ok) {
      setInfoErrors({ [result.field ?? 'phone']: result.message })
      return
    }
    toast(result.message, 'success')
  }

  const savePassword = () => {
    const errors: Record<string, string> = {}
    if (!passwordForm.current) errors.current = 'Vui lòng nhập mật khẩu hiện tại.'
    if (!PASSWORD_RE.test(passwordForm.next)) errors.next = 'Mật khẩu mới tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.'
    if (passwordForm.next !== passwordForm.confirm) errors.confirm = 'Xác nhận mật khẩu mới chưa trùng khớp.'
    setPasswordErrors(errors)
    if (Object.keys(errors).length) return
    const result = changePassword(passwordForm.current, passwordForm.next)
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      setPasswordForm({ current: '', next: '', confirm: '' })
      window.setTimeout(() => navigate('/auth?tab=login'), 500)
    }
  }

  const beginEmailChange = async () => {
    setEmailError('')
    const result = await startEmailChange(emailForm.newEmail)
    if (!result.ok) {
      setEmailError(result.message)
      return
    }
    setEmailChange({ newEmail: emailForm.newEmail.trim().toLowerCase() })
    toast(result.message, 'success')
  }

  const finishEmailChange = () => {
    setEmailError('')
    if (emailForm.oldOtp.length !== 6 || emailForm.newOtp.length !== 6) {
      setEmailError('Vui lòng nhập đủ hai mã OTP 6 chữ số.')
      return
    }
    const result = confirmEmailChange(emailForm.oldOtp, emailForm.newOtp)
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      setEmailChange(null)
      navigate('/auth?tab=login')
    } else {
      setEmailError(result.message)
    }
  }

  const beginDeleteAccount = () => {
    setDeleteAccountStep('confirm')
    setDeleteAccountOtp('')
    setDeleteAccountError('')
  }

  const sendDeleteAccountOtp = async () => {
    const result = await requestAccountDeletionOtp()
    if (!result.ok) {
      toast(result.message, 'error')
      return
    }
    setDeleteAccountOtp('')
    setDeleteAccountError('')
    setDeleteAccountStep('otp')
    toast(result.message, 'success')
  }

  const confirmDeleteAccount = () => {
    if (deleteAccountOtp.length !== 6) {
      setDeleteAccountError('Vui lòng nhập mã OTP gồm 6 chữ số.')
      return
    }
    const result = deleteAccount(deleteAccountOtp)
    if (!result.ok) {
      setDeleteAccountError(result.message)
      return
    }
    setDeleteAccountStep(null)
    toast(result.message, 'success')
    navigate('/')
  }

  const cancelDeleteAccount = () => {
    setDeleteAccountStep(null)
    setDeleteAccountOtp('')
    setDeleteAccountError('')
  }

  const submitCancel = () => {
    if (!cancelTarget) return
    if (!cancelReason.trim()) {
      toast('Vui lòng nhập lý do hủy đơn hàng.', 'error')
      return
    }
    const result = cancelOrder(cancelTarget.id, cancelReason.trim())
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      setCancelTarget(null)
      setCancelReason('')
    }
  }

  const submitReview = () => {
    if (!reviewTarget) return
    if (!reviewText.trim()) {
      toast('Vui lòng chia sẻ cảm nhận của bạn về sản phẩm.', 'error')
      return
    }
    const result = addReview(reviewTarget.order, reviewTarget.item.variantId, reviewRating, reviewText.trim())
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) {
      setReviewTarget(null)
      setReviewText('')
      setReviewRating(5)
    }
  }

  const buyAgain = (order: Order) => {
    let added = 0
    for (const item of order.items) {
      const product = allProducts.find((p) => p.id === item.productId)
      const variant = product?.variants.find((v) => v.id === item.variantId)
      if (!product || !variant) continue
      if (getVariantStock(product, variant) <= 0 && !product.preOrder) continue
      const result = addToCart(product, variant, item.quantity)
      if (result.ok) added += 1
    }
    if (added > 0) {
      toast(`Đã thêm ${added} sản phẩm vào giỏ hàng.`, 'success')
      navigate('/cart')
    } else {
      toast('Các sản phẩm trong đơn cũ hiện không còn khả dụng.', 'error')
    }
  }

  const canCancel = (order: Order) => ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP'].includes(order.status)
  const canReview = (order: Order) => order.status === 'COMPLETED' && order.paymentStatus === 'PAID'

  if (orderId) {
    if (!visibleDetail) {
      return (
        <div className="container page-section">
          <EmptyState icon={<Package size={32} />} title="Không tìm thấy đơn hàng" description="Đơn hàng không tồn tại hoặc bạn không có quyền truy cập." action={<Link to="/" className="btn btn-primary">Về trang chủ</Link>} />
        </div>
      )
    }
    const accessDenied = visibleDetail.userId ? visibleDetail.userId !== user?.id : visibleDetail.guestToken !== guestToken
    if (accessDenied) {
      return (
        <div className="container page-section">
          <EmptyState icon={<ShieldCheck size={32} />} title="Bạn không có quyền xem đơn hàng này" description="Vui lòng đăng nhập đúng tài khoản đã đặt hàng hoặc dùng liên kết xác thực được gửi qua email." action={<Link to="/auth?tab=login" className="btn btn-primary">Đăng nhập</Link>} />
        </div>
      )
    }
    return (
      <>
        <OrderDetailView
          order={visibleDetail}
          backTo={user ? '/profile?tab=orders' : '/'}
          backLabel={user ? 'Quay lại danh sách đơn hàng' : 'Về trang chủ'}
          canCancel={canCancel(visibleDetail)}
          canReview={canReview(visibleDetail)}
          onCancel={() => { setCancelTarget(visibleDetail); setCancelReason('') }}
          onReview={(item) => { setReviewTarget({ order: visibleDetail, item }); setReviewRating(5); setReviewText('') }}
          onBuyAgain={() => buyAgain(visibleDetail)}
        />
        <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="Hủy đơn hàng" size="sm">
          {cancelTarget && (
            <div className="cancel-modal">
              <p>Bạn muốn hủy đơn <strong>{cancelTarget.code}</strong> với tổng giá trị <strong>{formatPrice(cancelTarget.total)}</strong>?</p>
              <label className="field">
                <span>Lý do hủy *</span>
                <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} placeholder="VD: Tôi muốn thay đổi cấu hình..." />
              </label>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setCancelTarget(null)}>Giữ đơn hàng</button>
                <button type="button" className="btn btn-danger" onClick={submitCancel}><XCircle size={15} /> Xác nhận hủy</button>
              </div>
            </div>
          )}
        </Modal>
        <Modal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title="Đánh giá sản phẩm đã mua">
          {reviewTarget && (
            <div className="review-modal">
              <div className="review-product">
                <SafeProductImage src={reviewTarget.item.productImage} alt="" />
                <div>
                  <strong>{reviewTarget.item.productName}</strong>
                  <span>{reviewTarget.item.ramGB}GB RAM · {storageLabel(reviewTarget.item.storageGB)} SSD · {reviewTarget.item.variantName}</span>
                </div>
              </div>
              <div className="review-rating-field">
                <span>Chất lượng sản phẩm</span>
                <Stars value={reviewRating} size={25} interactive onChange={setReviewRating} />
                <em>{reviewRating === 5 ? 'Tuyệt vời' : reviewRating === 4 ? 'Rất tốt' : reviewRating === 3 ? 'Ổn' : reviewRating === 2 ? 'Cần cải thiện' : 'Không hài lòng'}</em>
              </div>
              <label className="field">
                <span>Nhận xét của bạn *</span>
                <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={4} placeholder="Chia sẻ trải nghiệm thực tế của bạn..." />
              </label>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setReviewTarget(null)}>Hủy</button>
                <button type="button" className="btn btn-primary" onClick={submitReview}>Gửi đánh giá</button>
              </div>
            </div>
          )}
        </Modal>
      </>
    )
  }

  if (!user) return null

  return (
    <div className="profile-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Tài khoản của tôi' }]} />
        <h1 className="sr-only">Tài khoản của tôi</h1>
      </div>
      <div className="container profile-layout">
        <aside className="profile-side">
          <div className="profile-user">
            <span className="avatar xl">{initials(user.username)}</span>
            <strong>{user.username}</strong>
            <span>{user.email}</span>
            {user.role === 'ADMIN' && <em className="admin-tag">Quản trị viên</em>}
          </div>
          <nav className="profile-nav">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'active' : ''}
                onClick={() => { setTab(item.id); navigate(`/profile?tab=${item.id}`) }}
              >
                <item.icon size={17} /> {item.label} <ChevronRight size={14} />
              </button>
            ))}
            {(user.role === 'ADMIN' || user.role === 'STAFF') && <Link to="/admin" className="profile-admin-link"><ShieldCheck size={17} /> Trang quản trị <ChevronRight size={14} /></Link>}
            <button type="button" className="profile-logout" onClick={() => { logout(); navigate('/'); toast('Đã đăng xuất khỏi tài khoản.', 'info') }}>
              <LogOut size={17} /> Đăng xuất
            </button>
          </nav>
        </aside>

        <section className="profile-content">
          {tab === 'info' && (
            <>
              <div className="panel-head">
                <div><span className="eyebrow"><UserRound size={13} /> Hồ sơ</span><h2>Thông tin cá nhân</h2><p>Quản lý thông tin hồ sơ để bảo mật tài khoản.</p></div>
              </div>
              <div className="profile-card">
                <label className={`field ${infoErrors.username ? 'has-error' : ''}`}>
                  <span>Username *</span>
                  <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="violet01" autoComplete="username" />
                  {infoErrors.username ? <em>{infoErrors.username}</em> : <em className="hint">Username là tên hiển thị của tài khoản, có thể trùng với tài khoản khác.</em>}
                </label>
                <label className="field">
                  <span>Email đăng nhập</span>
                  <input value={user.email} readOnly disabled />
                  <em className="hint">Email là định danh tài khoản và không thể thay đổi.</em>
                </label>
                <label className={`field ${infoErrors.phone ? 'has-error' : ''}`}>
                  <span>Số điện thoại *</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
                  {infoErrors.phone ? <em>{infoErrors.phone}</em> : <em className="hint">Hỗ trợ đầu số 0 hoặc +84.</em>}
                </label>
                <button type="button" className="btn btn-primary" onClick={saveInfo}>Lưu thay đổi</button>
              </div>
              <div className="profile-card account-danger-zone">
                <div>
                  <h3>Xóa tài khoản</h3>
                  <p>Xóa vĩnh viễn tài khoản, giỏ hàng, hội thoại và dữ liệu cá nhân liên quan. Thao tác này không thể hoàn tác.</p>
                </div>
                <button type="button" className="btn btn-danger" onClick={beginDeleteAccount}><Trash2 size={15} /> Xóa tài khoản</button>
              </div>
            </>
          )}

          {tab === 'addresses' && (
            <>
              <div className="panel-head with-action">
                <div><span className="eyebrow"><MapPin size={13} /> Sổ địa chỉ</span><h2>Địa chỉ giao hàng</h2><p>Quản lý địa chỉ nhận hàng cho các lần mua tiếp theo.</p></div>
                <button type="button" className="btn btn-primary" onClick={() => openAddress()}><Plus size={16} /> Thêm địa chỉ mới</button>
              </div>
              {user.addresses.length === 0 ? (
                <EmptyState icon={<MapPin size={30} />} title="Bạn chưa lưu địa chỉ giao hàng nào" description="Thêm địa chỉ để thuận tiện hơn khi thanh toán." action={<button type="button" className="btn btn-primary" onClick={() => openAddress()}>Thêm địa chỉ</button>} />
              ) : (
                <div className="address-list">
                  {user.addresses.map((address) => (
                    <div key={address.id} className="address-card">
                      <div className="address-top">
                        <div>
                          <strong>{address.recipientName}</strong>
                          <span className="address-phone">{address.phoneNumber}</span>
                          {address.isDefault && <span className="default-tag">Mặc định</span>}
                        </div>
                        <span className="address-icon"><MapPin size={18} /></span>
                      </div>
                      <p>{formatAddress(address)}</p>
                      <div className="address-actions">
                        {!address.isDefault && <button type="button" onClick={() => setDefaultAddress(address.id)}>Đặt làm mặc định</button>}
                        <button type="button" onClick={() => openAddress(address)}><Pencil size={13} /> Chỉnh sửa</button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => setDeleteTarget(address)}
                          disabled={address.isDefault && user.addresses.length > 1}
                          title={address.isDefault && user.addresses.length > 1 ? 'Hãy đặt địa chỉ khác làm mặc định trước khi xóa.' : undefined}
                        >
                          <Trash2 size={13} /> Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'orders' && (
            <>
              <div className="panel-head">
                <div><span className="eyebrow"><Package size={13} /> Lịch sử mua hàng</span><h2>Đơn hàng của tôi</h2><p>Theo dõi trạng thái và quản lý các đơn hàng đã đặt.</p></div>
              </div>
              <div className="order-tools-row">
                <div className="order-filter-tabs">
                {ORDER_FILTERS.map((filter) => {
                  const count = filter.statuses ? myOrders.filter((o) => filter.statuses?.includes(o.status)).length : myOrders.length
                  return (
                    <button key={filter.id} type="button" className={orderFilter === filter.id ? 'active' : ''} onClick={() => setOrderFilter(filter.id)}>
                      {filter.label} ({count})
                    </button>
                  )
                })}
                </div>
                <div className="admin-search profile-order-search"><Search size={15} /><input value={orderSearch} onChange={(e) => { setOrderSearch(e.target.value); setOrderPage(1) }} placeholder="Tìm mã đơn hàng..." /></div>
              </div>
              {filteredOrders.length === 0 ? (
                <EmptyState icon={<Package size={30} />} title="Chưa có đơn hàng nào" description="Các đơn hàng bạn đặt sẽ xuất hiện tại đây." action={<Link to="/products" className="btn btn-primary">Mua sắm ngay</Link>} />
              ) : (
                <div className="order-list">
                  {visibleOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      canCancel={canCancel(order)}
                      canReview={canReview(order)}
                      onCancel={() => { setCancelTarget(order); setCancelReason('') }}
                      onReview={(item) => { setReviewTarget({ order, item }); setReviewRating(5); setReviewText('') }}
                      onBuyAgain={() => buyAgain(order)}
                    />
                  ))}
                </div>
              )}
              <Pagination page={Math.min(orderPage, Math.max(1, Math.ceil(filteredOrders.length / 5)))} totalPages={Math.max(1, Math.ceil(filteredOrders.length / 5))} onChange={setOrderPage} />
            </>
          )}

          {tab === 'security' && (
            <>
              <div className="panel-head">
                <div><span className="eyebrow"><Lock size={13} /> Bảo mật</span><h2>Đổi mật khẩu</h2><p>Mật khẩu mạnh giúp bảo vệ tài khoản và đơn hàng của bạn.</p></div>
              </div>
              <div className="profile-card narrow">
                <label className={`field ${passwordErrors.current ? 'has-error' : ''}`}>
                  <span>Mật khẩu hiện tại *</span>
                  <div className="input-icon"><Lock size={16} /><input type={showCurrent ? 'text' : 'password'} value={passwordForm.current} onChange={(e) => setPasswordForm((p) => ({ ...p, current: e.target.value }))} placeholder="••••••••" /><button type="button" className="eye-btn" onClick={() => setShowCurrent((v) => !v)}>{showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                  {passwordErrors.current && <em>{passwordErrors.current}</em>}
                </label>
                <label className={`field ${passwordErrors.next ? 'has-error' : ''}`}>
                  <span>Mật khẩu mới *</span>
                  <div className="input-icon"><Lock size={16} /><input type={showNext ? 'text' : 'password'} value={passwordForm.next} onChange={(e) => setPasswordForm((p) => ({ ...p, next: e.target.value }))} placeholder="••••••••" /><button type="button" className="eye-btn" onClick={() => setShowNext((v) => !v)}>{showNext ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                  {passwordErrors.next ? <em>{passwordErrors.next}</em> : <em className="hint">Tối thiểu 8 ký tự, gồm chữ và số.</em>}
                </label>
                <label className={`field ${passwordErrors.confirm ? 'has-error' : ''}`}>
                  <span>Xác nhận mật khẩu mới *</span>
                  <input type="password" value={passwordForm.confirm} onChange={(e) => setPasswordForm((p) => ({ ...p, confirm: e.target.value }))} placeholder="••••••••" />
                  {passwordErrors.confirm && <em>{passwordErrors.confirm}</em>}
                </label>
                <button type="button" className="btn btn-primary" onClick={savePassword}>Cập nhật mật khẩu</button>
              </div>
              <div className="profile-card narrow email-change-card">
                <h3>Đổi email đăng nhập</h3>
                <p className="muted">Email hiện tại: <strong>{user.email}</strong>. Cần xác minh OTP ở cả email cũ và email mới trước khi thay đổi.</p>
                {emailError && <div className="form-alert">{emailError}</div>}
                {!emailChange ? (
                  <>
                    <label className="field">
                      <span>Email mới *</span>
                      <div className="input-icon"><Mail size={16} /><input value={emailForm.newEmail} onChange={(e) => setEmailForm((p) => ({ ...p, newEmail: e.target.value }))} placeholder="emailmoi@gmail.com" /></div>
                    </label>
                    <button type="button" className="btn btn-outline" onClick={beginEmailChange}><Mail size={15} /> Gửi mã xác minh hai email</button>
                  </>
                ) : (
                  <>
                    <div className="form-row two">
                      <label className="field">
                        <span>OTP email cũ *</span>
                        <input className="otp-input" value={emailForm.oldOtp} onChange={(e) => setEmailForm((p) => ({ ...p, oldOtp: e.target.value.replace(/\D/g, '').slice(0, 6) }))} placeholder="_ _ _ _ _ _" maxLength={6} />
                      </label>
                      <label className="field">
                        <span>OTP email mới *</span>
                        <input className="otp-input" value={emailForm.newOtp} onChange={(e) => setEmailForm((p) => ({ ...p, newOtp: e.target.value.replace(/\D/g, '').slice(0, 6) }))} placeholder="_ _ _ _ _ _" maxLength={6} />
                      </label>
                    </div>
                    <div className="modal-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => setEmailChange(null)}>Hủy</button>
                      <button type="button" className="btn btn-primary" onClick={finishEmailChange}>Xác nhận đổi email</button>
                    </div>
                  </>
                )}
              </div>
              <div className="security-note"><ShieldCheck size={18} /><span>Tài khoản của bạn được bảo vệ bằng mật khẩu mã hóa. Không chia sẻ mật khẩu cho bất kỳ ai. <Link to="/cookie-policy">Chính sách Cookie & dữ liệu trình duyệt</Link>.</span></div>
            </>
          )}
        </section>
      </div>

      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="Hủy đơn hàng" size="sm">
        {cancelTarget && (
          <div className="cancel-modal">
            <p>Bạn muốn hủy đơn <strong>{cancelTarget.code}</strong> với tổng giá trị <strong>{formatPrice(cancelTarget.total)}</strong>?</p>
            <label className="field">
              <span>Lý do hủy *</span>
              <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} placeholder="VD: Tôi muốn thay đổi cấu hình..." />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setCancelTarget(null)}>Giữ đơn hàng</button>
              <button type="button" className="btn btn-danger" onClick={submitCancel}><XCircle size={15} /> Xác nhận hủy</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title="Đánh giá sản phẩm đã mua">
        {reviewTarget && (
          <div className="review-modal">
            <div className="review-product">
              <SafeProductImage src={reviewTarget.item.productImage} alt="" />
              <div>
                <strong>{reviewTarget.item.productName}</strong>
                <span>{reviewTarget.item.ramGB}GB RAM · {storageLabel(reviewTarget.item.storageGB)} SSD · {reviewTarget.item.variantName}</span>
              </div>
            </div>
            <div className="review-rating-field">
              <span>Chất lượng sản phẩm</span>
              <Stars value={reviewRating} size={25} interactive onChange={setReviewRating} />
              <em>{reviewRating === 5 ? 'Tuyệt vời' : reviewRating === 4 ? 'Rất tốt' : reviewRating === 3 ? 'Ổn' : reviewRating === 2 ? 'Cần cải thiện' : 'Không hài lòng'}</em>
            </div>
            <label className="field">
              <span>Nhận xét của bạn *</span>
              <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={4} placeholder="Chia sẻ trải nghiệm thực tế của bạn về hiệu năng, màn hình, tản nhiệt của chiếc laptop này..." />
            </label>
            <p className="review-note"><BadgeCheck size={14} /> Đánh giá sẽ hiển thị kèm nhãn “Đã mua hàng tại LapHub”.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setReviewTarget(null)}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={submitReview}>Gửi đánh giá</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Xóa địa chỉ giao hàng" size="sm">
        {deleteTarget && (
          <div className="confirm-remove">
            <p>Bạn có chắc muốn xóa địa chỉ <strong>{deleteTarget.streetAddress}, {deleteTarget.ward}, {deleteTarget.district}, {deleteTarget.province}</strong>?</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>Hủy</button>
              <button type="button" className="btn btn-danger" onClick={() => { deleteAddress(deleteTarget.id); setDeleteTarget(null) }}><Trash2 size={15} /> Xóa địa chỉ</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={deleteAccountStep === 'confirm'} onClose={cancelDeleteAccount} title="Xóa tài khoản" size="sm">
        <div className="confirm-remove account-delete-modal">
          <p>Bạn có chắc muốn xóa tài khoản <strong>{user.email}</strong>?</p>
          <p className="muted">Tài khoản, giỏ hàng, đánh giá, thông báo và hội thoại chat liên quan sẽ bị xóa. Đơn hàng đã phát sinh được giữ lại để đối soát. Thao tác này không thể hoàn tác.</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={cancelDeleteAccount}>Hủy</button>
            <button type="button" className="btn btn-danger" onClick={sendDeleteAccountOtp}><Trash2 size={15} /> Xác nhận xóa</button>
          </div>
        </div>
      </Modal>

      <Modal open={deleteAccountStep === 'otp'} onClose={cancelDeleteAccount} title="Nhập OTP xác nhận xóa tài khoản" size="sm">
        <div className="account-delete-modal">
          <p>Mã xác minh 6 số đã được gửi tới <strong>{user.email}</strong>. Nhập mã để xác nhận xóa vĩnh viễn tài khoản.</p>
          {deleteAccountError && <div className="form-alert">{deleteAccountError}</div>}
          <label className="field">
            <span>Mã OTP *</span>
            <input
              className="otp-input"
              value={deleteAccountOtp}
              onChange={(e) => setDeleteAccountOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="_ _ _ _ _ _"
              inputMode="numeric"
              maxLength={6}
              autoFocus
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={cancelDeleteAccount}>Hủy</button>
            <button type="button" className="btn btn-danger" onClick={confirmDeleteAccount}><Trash2 size={15} /> Xóa tài khoản</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(addressEditing)} onClose={() => setAddressEditing(null)} title={addressEditing === 'new' ? 'Thêm địa chỉ giao hàng mới' : 'Chỉnh sửa địa chỉ giao hàng'}>
        <div className="address-form-modal">
          <AddressFields value={addressForm} onChange={setAddressForm} errors={addressErrors} />
          <label className="check-line"><input type="checkbox" checked={addressDefault} onChange={(e) => setAddressDefault(e.target.checked)} disabled={addressEditing !== 'new' && addressEditing?.isDefault} /> Đặt làm địa chỉ giao hàng mặc định</label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setAddressEditing(null)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={saveAddress}>Lưu địa chỉ</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function OrderCard({
  order,
  canCancel,
  canReview,
  onCancel,
  onReview,
  onBuyAgain,
}: {
  order: Order
  canCancel: boolean
  canReview: boolean
  onCancel: () => void
  onReview: (item: OrderItem) => void
  onBuyAgain: () => void
}) {
  const reviewed = order.reviewedItemIds ?? []
  return (
    <article className="order-card">
      <div className="order-card-head">
        <div>
          <strong>Mã đơn: #{order.code}</strong>
          <span>Ngày đặt: {formatDate(order.createdAt)}</span>
        </div>
        <OrderStatusPill status={order.status} />
      </div>
      <div className="order-card-items">
        {order.items.map((item) => (
          <div key={item.variantId} className="order-item">
            <SafeProductImage src={item.productImage} alt="" />
            <div className="order-item-info">
              <Link to={`/products/${item.slug}?variant=${item.variantId}`}>{item.productName}</Link>
              <span>{item.ramGB}GB RAM · {storageLabel(item.storageGB)} SSD · Model: {item.model} · SKU: {item.sku ?? '—'}</span>
              <span>Số lượng: x{item.quantity} · Thanh toán: {order.paymentMethod}</span>
              {canReview && (
                reviewed.includes(item.variantId)
                  ? <em className="reviewed-note"><BadgeCheck size={12} /> Đã đánh giá</em>
                  : <button type="button" className="review-inline-btn" onClick={() => onReview(item)}><Star size={12} /> Đánh giá sản phẩm</button>
              )}
            </div>
            <strong>{formatPrice(item.subtotal)}</strong>
          </div>
        ))}
      </div>
      <div className="order-card-foot">
        <div className="order-total">
          <span>Tổng thanh toán</span>
          <strong>{formatPrice(order.total)}</strong>
          <small>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</small>
        </div>
        <div className="order-actions">
          {canContinuePayment(order) && <Link to={paymentHref(order)} className="btn btn-primary btn-sm">Tiếp tục thanh toán</Link>}
          {order.status === 'CANCELLED' && <button type="button" className="btn btn-outline btn-sm" onClick={onBuyAgain}><RotateCcw size={14} /> Mua lại</button>}
          {canCancel && <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={onCancel}>Hủy đơn hàng</button>}
          <Link to={`/profile/orders/${order.id}${order.guestToken ? `?token=${order.guestToken}` : ''}`} className="btn btn-outline btn-sm">Xem chi tiết</Link>
        </div>
      </div>
    </article>
  )
}

function OrderDetailView({
  order,
  backTo,
  backLabel,
  canCancel,
  canReview,
  onCancel,
  onReview,
  onBuyAgain,
}: {
  order: Order
  backTo: string
  backLabel: string
  canCancel: boolean
  canReview: boolean
  onCancel: () => void
  onReview: (item: OrderItem) => void
  onBuyAgain: () => void
}) {
  const milestones: Order['status'][] = order.paymentMethod === 'QR'
    ? ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPING', 'COMPLETED']
    : ['CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPING', 'COMPLETED']
  const reached = new Set(order.statusHistory.map((h) => h.status))
  reached.add(order.status)
  const currentIndex = milestones.indexOf(order.status)
  const reviewed = order.reviewedItemIds ?? []

  return (
    <div className="order-detail-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Đơn hàng', to: '/profile?tab=orders' }, { label: `#${order.code}` }]} />
        <Link to={backTo} className="back-link"><ChevronRight size={15} className="flip" /> {backLabel}</Link>
        <div className="order-detail-title">
          <div><span className="eyebrow"><Package size={13} /> Chi tiết đơn hàng</span><h1>#{order.code}</h1><p>Đặt lúc {formatDateTime(order.createdAt)}</p></div>
          <div className="order-title-side"><OrderStatusPill status={order.status} /><span>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</span></div>
        </div>
      </div>
      <div className="container order-detail-layout">
        <div className="order-detail-main">
          <section className="order-panel">
            <h2>Tiến trình đơn hàng</h2>
            {order.status === 'CANCELLED' ? (
              <div className="cancelled-banner">
                <XCircle size={20} />
                <div>
                  <strong>Đơn hàng đã bị hủy</strong>
                  <span>{order.cancelReason ? `Lý do: ${order.cancelReason}` : 'Đơn hàng đã hủy.'}</span>
                  {order.cancelledAt && <small>{formatDateTime(order.cancelledAt)}</small>}
                </div>
              </div>
            ) : (
              <div className="timeline">
                {milestones.map((status, index) => {
                  const done = reached.has(status) || (currentIndex >= 0 && index <= currentIndex)
                  const current = order.status === status
                  return (
                    <div key={status} className={`timeline-step ${done ? 'done' : ''} ${current ? 'current' : ''}`}>
                      <span className="timeline-dot">{done ? <BadgeCheck size={14} /> : index + 1}</span>
                      <div><strong>{ORDER_STATUS_LABEL[status]}</strong>{done && <small>{order.statusHistory.find((h) => h.status === status)?.at ? formatDateTime(order.statusHistory.find((h) => h.status === status)!.at) : ''}</small>}</div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
          <section className="order-panel">
            <h2>Sản phẩm trong đơn</h2>
            {order.items.map((item) => (
              <div key={item.variantId} className="order-detail-item">
                <SafeProductImage src={item.productImage} alt="" />
                <div>
                  <Link to={`/products/${item.slug}?variant=${item.variantId}`}>{item.productName}</Link>
                  <span>{item.brand} · Model: {item.model}</span>
                  <span>{item.ramGB}GB RAM · {storageLabel(item.storageGB)} SSD · {item.variantName} · SKU: {item.sku ?? '—'}</span>
                  {canReview && (
                    reviewed.includes(item.variantId)
                      ? <em className="reviewed-note"><BadgeCheck size={12} /> Đã đánh giá</em>
                      : <button type="button" className="review-inline-btn" onClick={() => onReview(item)}><Star size={12} /> Đánh giá sản phẩm</button>
                  )}
                </div>
                <div className="order-detail-item-price"><strong>{formatPrice(item.subtotal)}</strong><span>{formatPrice(item.unitPrice)} × {item.quantity}</span></div>
              </div>
            ))}
          </section>
          <section className="order-panel">
            <h2>Thông tin nhận hàng</h2>
            <div className="info-grid">
              <div><span>Người nhận</span><strong>{order.recipientName}</strong></div>
              <div><span>Số điện thoại</span><strong>{order.phone}</strong></div>
              <div><span>Email</span><strong>{order.email}</strong></div>
              <div><span>Phương thức vận chuyển</span><strong>{order.shippingMethod === 'STANDARD' ? 'Giao tiêu chuẩn (2 – 3 ngày)' : 'Giao hỏa tốc (2 – 4 giờ)'}</strong></div>
              <div><span>Vận đơn</span><strong>{order.shipment ? `${order.shipment.carrier} · ${order.shipment.trackingCode} · ${SHIPMENT_STATUS_LABEL[order.shipment.status] ?? order.shipment.status}` : 'Chưa tạo vận đơn'}</strong></div>
              <div className="span-2"><span>Địa chỉ</span><strong>{order.address}</strong></div>
              {order.note && <div className="span-2"><span>Ghi chú</span><strong>{order.note}</strong></div>}
            </div>
          </section>
        </div>
        <aside className="order-detail-side">
          <div className="summary-card">
            <h2>Thanh toán</h2>
            <div className="summary-row"><span>Tạm tính</span><strong>{formatPrice(order.subtotal)}</strong></div>
            <div className="summary-row"><span>Phí vận chuyển</span><strong>{order.shippingFee ? formatPrice(order.shippingFee) : 'Miễn phí'}</strong></div>
            <div className="summary-row"><span>Giảm giá</span><span>{order.discount ? `-${formatPrice(order.discount)}` : '0đ'}</span></div>
            <div className="summary-divider" />
            <div className="summary-total"><span>Tổng cộng</span><strong>{formatPrice(order.total)}</strong></div>
            <div className="payment-status-row"><span>Trạng thái thanh toán</span><strong>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</strong></div>
            <div className="summary-divider" />
            {canContinuePayment(order) && <Link to={paymentHref(order)} className="btn btn-primary full">Tiếp tục thanh toán</Link>}
            {canCancel && <button type="button" className="btn btn-ghost danger-text full" onClick={onCancel}>Hủy đơn hàng</button>}
            {order.status === 'CANCELLED' && <button type="button" className="btn btn-primary full" onClick={onBuyAgain}><RotateCcw size={15} /> Mua lại</button>}
            <Link to="/products" className="btn btn-outline full">Tiếp tục mua sắm</Link>
            <p className="summary-note"><Clock size={13} /> Cần hỗ trợ? Gọi hotline 1900 0000</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
