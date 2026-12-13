import { Check, ChevronLeft, CreditCard, MapPin, Package, QrCode, ShieldCheck, Truck, UserRound, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AddressFields, type AddressInput } from '../components/AddressFields'
import { ChatWidget } from '../components/ChatWidget'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { EmptyState } from '../components/EmptyState'
import { ToastHost } from '../components/ToastHost'
import { EXPRESS_CITIES } from '../data/geo'
import { formatAddress, formatPrice, isEmailValid, isPhoneValid, storageLabel } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { getStoredCheckout, setStoredCheckout, toCartItem } from '../store/data'
import { useApp } from '../store/AppContext'
import { variantStock } from '../lib/search'
import type { CartItem } from '../types'

interface Problem {
  name: string
  message: string
}

export function CheckoutPage() {
  usePageTitle('Thanh toán')
  const { user, allProducts, cart, createOrder, addAddress, settings, toast } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const mode = params.get('mode') === 'buynow' ? 'buynow' : 'cart'

  const defaultAddress = user?.addresses.find((a) => a.isDefault) ?? user?.addresses[0]
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddress?.id ?? 'custom')
  const [customAddress, setCustomAddress] = useState(!defaultAddress)
  const [saveNewAddress, setSaveNewAddress] = useState(false)
  const [form, setForm] = useState<AddressInput>({
    recipientName: defaultAddress?.recipientName ?? user?.fullName ?? '',
    phoneNumber: defaultAddress?.phoneNumber ?? user?.phone ?? '',
    province: defaultAddress?.province ?? '',
    district: defaultAddress?.district ?? '',
    ward: defaultAddress?.ward ?? '',
    streetAddress: defaultAddress?.streetAddress ?? '',
  })
  const [email, setEmail] = useState(user?.email ?? '')
  const [note, setNote] = useState('')
  const [shipping, setShipping] = useState<'STANDARD' | 'EXPRESS'>('STANDARD')
  const [payment, setPayment] = useState<'COD' | 'QR'>('COD')
  const [errors, setErrors] = useState<Partial<Record<keyof AddressInput, string>>>({})
  const [emailError, setEmailError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const items: CartItem[] = useMemo(() => {
    const source = mode === 'buynow'
      ? getStoredCheckout()
      : cart.filter((item) => item.selected).map((item) => ({ variantId: item.variantId, quantity: item.quantity }))
    return source
      .map(({ variantId, quantity }) => {
        const product = allProducts.find((p) => p.variants.some((v) => v.id === variantId))
        const variant = product?.variants.find((v) => v.id === variantId)
        if (!product || !variant) return null
        const item = toCartItem(product, variant, quantity)
        return { ...item, price: variant.price, stock: variantStock(product, variant), quantity }
      })
      .filter((item): item is CartItem => Boolean(item))
  }, [mode, cart, allProducts])

  const problems: Problem[] = useMemo(
    () =>
      items
        .filter((item) => item.stock === 0 && !item.preOrder)
        .map((item) => ({ name: item.name, message: 'đã hết hàng' }))
        .concat(
          items
            .filter((item) => item.stock > 0 && item.quantity > item.stock)
            .map((item) => ({ name: item.name, message: `chỉ còn ${item.stock} máy, bạn đang đặt ${item.quantity}` })),
        ),
    [items],
  )

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const expressAvailable = settings.expressShippingEnabled && EXPRESS_CITIES.includes(form.province)
  const standardAvailable = settings.standardShippingEnabled
  const shippingFee = shipping === 'EXPRESS' ? settings.expressFee : 0
  const total = subtotal + shippingFee

  useEffect(() => {
    if (!expressAvailable && shipping === 'EXPRESS') setShipping('STANDARD')
    if (!standardAvailable && expressAvailable) setShipping('EXPRESS')
  }, [expressAvailable, standardAvailable, shipping])

  useEffect(() => {
    if (!settings.codEnabled && payment === 'COD') setPayment('QR')
    if (!settings.qrEnabled && payment === 'QR') setPayment('COD')
  }, [payment, settings.codEnabled, settings.qrEnabled])

  const chooseAddress = (id: string) => {
    setSelectedAddressId(id)
    const address = user?.addresses.find((a) => a.id === id)
    if (address) {
      setCustomAddress(false)
      setForm({
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
        province: address.province,
        district: address.district,
        ward: address.ward,
        streetAddress: address.streetAddress,
      })
    } else {
      setCustomAddress(true)
      setForm({
        recipientName: user?.fullName ?? '',
        phoneNumber: user?.phone ?? '',
        province: '',
        district: '',
        ward: '',
        streetAddress: '',
      })
    }
  }

  const validate = () => {
    const next: Partial<Record<keyof AddressInput, string>> = {}
    if (form.recipientName.trim().length < 2) next.recipientName = 'Vui lòng nhập họ tên người nhận.'
    if (!isPhoneValid(form.phoneNumber)) next.phoneNumber = 'Số điện thoại chưa đúng định dạng Việt Nam.'
    if (!form.province) next.province = 'Chọn Tỉnh/Thành phố.'
    if (!form.district) next.district = 'Chọn Quận/Huyện.'
    if (!form.ward) next.ward = 'Chọn Phường/Xã.'
    if (form.streetAddress.trim().length < 4) next.streetAddress = 'Vui lòng nhập địa chỉ cụ thể.'
    const emailInvalid = !isEmailValid(email)
    setErrors(next)
    setEmailError(emailInvalid ? 'Email nhận thông tin đơn hàng chưa hợp lệ.' : '')
    return { valid: Object.keys(next).length === 0 && !emailInvalid }
  }

  const submit = () => {
    if (!user) {
      toast('Vui lòng đăng nhập để đặt hàng.', 'error')
      return
    }
    if (items.length === 0) return
    const { valid } = validate()
    if (!valid) {
      toast('Vui lòng kiểm tra lại thông tin giao hàng và email.', 'error')
      document.getElementById('checkout-address')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (problems.length) {
      toast('Một số sản phẩm không đủ tồn kho. Vui lòng quay lại giỏ hàng để điều chỉnh.', 'error')
      return
    }
    setSubmitting(true)
    const order = createOrder({
      items,
      recipientName: form.recipientName.trim(),
      phone: form.phoneNumber.trim(),
      email: email.trim(),
      province: form.province,
      district: form.district,
      ward: form.ward,
      streetAddress: form.streetAddress,
      note,
      shippingMethod: shipping,
      paymentMethod: payment,
      fromCart: mode === 'cart',
    })
    if (user && customAddress) {
      const already = user.addresses.some(
        (a) =>
          a.recipientName === form.recipientName.trim() &&
          a.phoneNumber === form.phoneNumber.trim() &&
          a.streetAddress === form.streetAddress.trim(),
      )
      if (!already && user.addresses.length === 0) {
        addAddress({ ...form, isDefault: true })
      } else if (!already && saveNewAddress) {
        addAddress({ ...form, isDefault: false })
      }
    }
    if (mode === 'buynow') setStoredCheckout([])
    const token = order.guestToken ? `&token=${order.guestToken}` : ''
    const method = payment === 'QR' ? '&method=qr' : ''
    toast(payment === 'QR' ? 'Đã tạo đơn hàng. Vui lòng xác nhận thanh toán mô phỏng ở bước tiếp theo.' : 'Đặt hàng thành công!', 'success')
    navigate(`/checkout/success/${order.code}?new=1${token}${method}`)
  }

  if (!user) {
    return (
      <div className="checkout-shell">
        <CompactHeader title="Thanh toán" backTo="/cart" backLabel="Quay lại giỏ hàng" />
        <main className="checkout-page">
          <div className="container checkout-container">
            <EmptyState
              icon={<UserRound size={32} />}
              title="Bạn cần đăng nhập để thanh toán"
              description="Giỏ hàng của bạn vẫn được giữ lại. Hãy đăng nhập hoặc tạo tài khoản khách hàng để tiếp tục đặt hàng."
              action={<Link to={`/auth?tab=login&returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`} className="btn btn-primary">Đăng nhập</Link>}
            />
          </div>
        </main>
        <CompactFooter />
      </div>
    )
  }

  return (
    <div className="checkout-shell">
      <CompactHeader title="Thanh toán" backTo="/cart" backLabel="Quay lại giỏ hàng" />
      <main className="checkout-page">
        <div className="container checkout-container">
          <h1 className="sr-only">Thanh toán đơn hàng LapHub</h1>
          <div className="checkout-steps">
            <span className="done"><Check size={13} /> Giỏ hàng</span>
            <i />
            <span className="active"><span>2</span> Thông tin & thanh toán</span>
            <i />
            <span><span>3</span> Hoàn tất</span>
          </div>

          {user?.role === 'ADMIN' || user?.role === 'STAFF' ? (
            <EmptyState
              icon={<ShieldCheck size={32} />}
              title="Tài khoản quản trị/nhân viên không thể đặt hàng"
              description="Vui lòng đăng xuất và sử dụng một tài khoản khách hàng để mua sắm. Tài khoản ADMIN/STAFF chỉ dùng cho trang quản trị."
              action={<Link to="/admin" className="btn btn-primary">Về trang quản trị</Link>}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Package size={32} />}
              title="Không có sản phẩm nào để thanh toán"
              description="Giỏ hàng của bạn đang trống hoặc bạn chưa chọn sản phẩm nào."
              action={<Link to="/products" className="btn btn-primary">Chọn laptop ngay</Link>}
            />
          ) : (
            <>
              {problems.length > 0 && (
                <div className="checkout-problems">
                  <strong>Không thể tiếp tục thanh toán</strong>
                  {problems.map((problem) => <span key={`${problem.name}-${problem.message}`}>• {problem.name}: {problem.message}</span>)}
                  <Link to="/cart">Quay lại giỏ hàng để điều chỉnh</Link>
                </div>
              )}

              <section className="checkout-card">
                <div className="checkout-section-head">
                  <span className="step-dot">1</span>
                  <div><h2>Sản phẩm đặt mua</h2><p>{items.length} sản phẩm · {items.reduce((s, i) => s + i.quantity, 0)} máy</p></div>
                </div>
                <div className="checkout-items">
                  {items.map((item) => (
                    <div key={item.variantId} className="checkout-item">
                      <img src={item.image} alt={item.name} />
                      <div className="checkout-item-info">
                        <Link to={`/products/${item.slug}?variant=${item.variantId}`}>{item.name}</Link>
                        <span>{item.brand} · Model: {item.model}</span>
                        <span>{item.ramGB}GB RAM · {storageLabel(item.storageGB)} SSD · {item.variantName} · SKU: {item.sku}</span>
                        {item.preOrder && <em className="pre-note">Đặt trước · Dự kiến {item.expectedRestockDate ? new Date(item.expectedRestockDate).toLocaleDateString('vi-VN') : 'có hàng'}</em>}
                      </div>
                      <div className="checkout-item-price">
                        <strong>{formatPrice(item.price * item.quantity)}</strong>
                        <span>{formatPrice(item.price)} × {item.quantity}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="checkout-card" id="checkout-address">
                <div className="checkout-section-head">
                  <span className="step-dot">2</span>
                  <div><h2>Địa chỉ & thông tin khách hàng</h2><p>Thông tin người nhận và địa chỉ giao laptop</p></div>
                  <MapPin size={20} className="section-icon" />
                </div>

                {user && user.addresses.length > 0 && (
                  <div className="saved-addresses">
                    {user.addresses.map((address) => (
                      <button
                        key={address.id}
                        type="button"
                        className={`saved-address ${selectedAddressId === address.id && !customAddress ? 'active' : ''}`}
                        onClick={() => chooseAddress(address.id)}
                      >
                        <span className="radio-dot" />
                        <span>
                          <strong>{address.recipientName} <em>{address.phoneNumber}</em></strong>
                          <small>{formatAddress(address)}</small>
                        </span>
                        {address.isDefault && <span className="default-tag">Mặc định</span>}
                      </button>
                    ))}
                    <button type="button" className={`saved-address custom-choice ${customAddress ? 'active' : ''}`} onClick={() => chooseAddress('custom')}>
                      <span className="radio-dot" />
                      <span><strong>+ Nhập địa chỉ giao hàng khác</strong></span>
                    </button>
                  </div>
                )}

                {customAddress && (
                  <>
                    {!user && (
                      <p className="checkout-guest-note">Vui lòng nhập đầy đủ thông tin để LapHub liên hệ xác nhận đơn hàng.</p>
                    )}
                    <AddressFields value={form} onChange={setForm} errors={errors} />
                    {user && user.addresses.length > 0 && (
                      <label className="check-line checkout-save-address">
                        <input type="checkbox" checked={saveNewAddress} onChange={(e) => setSaveNewAddress(e.target.checked)} />
                        Lưu địa chỉ này vào sổ địa chỉ của tôi
                      </label>
                    )}
                    <label className={`field checkout-email ${emailError ? 'has-error' : ''}`}>
                      <span>Email nhận thông tin đơn hàng *</span>
                      <input value={email} onChange={(e) => { setEmail(e.target.value); setEmailError('') }} placeholder="tenban@gmail.com" type="email" />
                      {emailError && <em>{emailError}</em>}
                    </label>
                  </>
                )}
                {!customAddress && (
                  <label className={`field checkout-email ${emailError ? 'has-error' : ''}`}>
                    <span>Email nhận thông tin đơn hàng *</span>
                    <input value={email} onChange={(e) => { setEmail(e.target.value); setEmailError('') }} placeholder="tenban@gmail.com" type="email" />
                    {emailError && <em>{emailError}</em>}
                  </label>
                )}

                <label className="field">
                  <span>Ghi chú cho đơn hàng (Tùy chọn)</span>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="VD: Giao giờ hành chính, gọi trước khi giao..." />
                </label>
              </section>

              <section className="checkout-card">
                <div className="checkout-section-head">
                  <span className="step-dot">3</span>
                  <div><h2>Thông tin vận chuyển</h2><p>Chọn phương thức phù hợp với bạn</p></div>
                  <Truck size={20} className="section-icon" />
                </div>
                <div className="shipping-options">
                  <button type="button" className={`shipping-card ${shipping === 'STANDARD' ? 'active' : ''} ${!standardAvailable ? 'disabled' : ''}`} onClick={() => standardAvailable && setShipping('STANDARD')} disabled={!standardAvailable}>
                    <span className="radio-dot" />
                    <span>
                      <strong>Giao hàng tiêu chuẩn</strong>
                      <small>{standardAvailable ? 'Dự kiến 2 – 3 ngày làm việc' : 'Phương thức này đang tạm ngưng'}</small>
                    </span>
                    <em>Miễn phí</em>
                  </button>
                  <button
                    type="button"
                    className={`shipping-card ${shipping === 'EXPRESS' ? 'active' : ''} ${!expressAvailable ? 'disabled' : ''}`}
                    onClick={() => expressAvailable && setShipping('EXPRESS')}
                    disabled={!expressAvailable}
                  >
                    <span className="radio-dot" />
                    <span>
                      <strong>Giao hàng hỏa tốc nội thành</strong>
                      <small>{expressAvailable ? 'Dự kiến 2 – 4 giờ' : 'Chỉ hỗ trợ tại TP.HCM, Hà Nội, Đà Nẵng, Cần Thơ, Hải Phòng'}</small>
                    </span>
                    <em>{formatPrice(settings.expressFee)}</em>
                  </button>
                </div>
              </section>

              <section className="checkout-card">
                <div className="checkout-section-head">
                  <span className="step-dot">4</span>
                  <div><h2>Tổng hợp thanh toán</h2><p>Chi phí được tính tự động, minh bạch</p></div>
                  <Wallet size={20} className="section-icon" />
                </div>
                <div className="checkout-totals">
                  <div><span>Tổng giá máy ({items.reduce((s, i) => s + i.quantity, 0)} sản phẩm)</span><strong>{formatPrice(subtotal)}</strong></div>
                  <div><span>Phí vận chuyển</span><strong>{shippingFee === 0 ? 'Miễn phí' : formatPrice(shippingFee)}</strong></div>
                  <div><span>Các khoản giảm giá</span><span>0đ</span></div>
                  <div className="checkout-grand-total"><span>TỔNG CỘNG THANH TOÁN</span><strong>{formatPrice(total)}</strong></div>
                </div>
              </section>

              <section className="checkout-card">
                <div className="checkout-section-head">
                  <span className="step-dot">5</span>
                  <div><h2>Phương thức thanh toán</h2><p>LapHub chỉ hỗ trợ COD và QR mô phỏng</p></div>
                  <CreditCard size={20} className="section-icon" />
                </div>
                <div className="payment-options">
                  <button type="button" className={`payment-card ${payment === 'COD' ? 'active' : ''} ${!settings.codEnabled ? 'disabled' : ''}`} onClick={() => settings.codEnabled && setPayment('COD')} disabled={!settings.codEnabled}>
                    <span className="radio-dot" />
                    <Wallet size={22} />
                    <span>
                      <strong>Thanh toán khi nhận hàng (COD)</strong>
                      <small>Thanh toán tiền mặt trực tiếp cho nhân viên giao hàng khi nhận máy.</small>
                    </span>
                  </button>
                  <button type="button" className={`payment-card ${payment === 'QR' ? 'active' : ''} ${!settings.qrEnabled ? 'disabled' : ''}`} onClick={() => settings.qrEnabled && setPayment('QR')} disabled={!settings.qrEnabled}>
                    <span className="radio-dot" />
                    <QrCode size={22} />
                    <span>
                      <strong>Thanh toán QR (mô phỏng demo)</strong>
                      <small>Không phát sinh giao dịch thật. Đơn hàng giữ tồn kho 5 phút và dùng nút mô phỏng ở bước sau.</small>
                    </span>
                  </button>
                </div>
              </section>

              <div className="checkout-submit">
                <div className="checkout-security">
                  <ShieldCheck size={18} />
                  <span>Thông tin của bạn được bảo mật. Bằng cách đặt hàng, bạn đồng ý với điều khoản của LapHub.</span>
                </div>
                <button type="button" className="btn btn-primary checkout-submit-btn" onClick={submit} disabled={submitting || problems.length > 0 || (!settings.codEnabled && !settings.qrEnabled)}>
                  {payment === 'QR' ? <QrCode size={18} /> : <Check size={18} />}
                  {submitting ? 'Đang xử lý...' : payment === 'QR' ? 'Tạo đơn & thanh toán mô phỏng' : 'Đặt hàng (COD)'}
                </button>
                <Link to="/cart" className="checkout-back-link"><ChevronLeft size={14} /> Quay lại giỏ hàng</Link>
              </div>
              <div className="mobile-checkout-bar">
                <div><small>Tổng cộng</small><strong>{formatPrice(total)}</strong></div>
                <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting || problems.length > 0 || (!settings.codEnabled && !settings.qrEnabled)}>
                  {payment === 'QR' ? 'Thanh toán demo' : 'Đặt hàng'}
                </button>
              </div>
            </>
          )}
        </div>
      </main>
      <CompactFooter />
      <ChatWidget />
      <ToastHost />
    </div>
  )
}
