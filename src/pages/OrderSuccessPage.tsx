import { BadgeCheck, Check, CheckCircle2, Copy, Info, Package, QrCode, ShieldCheck, ShoppingBag, Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChatWidget } from '../components/ChatWidget'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { EmptyState } from '../components/EmptyState'
import { SafeProductImage } from '../components/SafeProductImage'
import { ToastHost } from '../components/ToastHost'
import { formatDateTime, formatPrice, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, storageLabel } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'
import type { Order } from '../types'

function remainingSeconds(order: Order) {
  return Math.max(0, Math.floor((new Date(order.createdAt).getTime() + 5 * 60_000 - Date.now()) / 1000))
}

export function OrderSuccessPage() {
  const { orderCode } = useParams()
  const [params] = useSearchParams()
  const { orders, user, expireOrder, toast, getOrderByCode } = useApp()
  const order = getOrderByCode(orderCode ?? '') ?? orders.find((o) => o.code === orderCode)
  const token = params.get('token')
  usePageTitle('Đặt hàng thành công')
  const [remaining, setRemaining] = useState(() => (order ? remainingSeconds(order) : 0))
  const [qrData, setQrData] = useState('')
  const expiryScheduled = useRef(false)
  const demoPaymentMode = order?.paymentMethod === 'QR' && order.paymentStatus === 'PENDING' && order.status === 'PENDING_PAYMENT'
  const paymentUrl = order?.paymentToken
    ? `${window.location.origin}/payment-confirm/${order.code}?token=${encodeURIComponent(order.paymentToken)}`
    : ''
  const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname)

  useEffect(() => {
    expiryScheduled.current = false
  }, [order?.id])

  useEffect(() => {
    if (!order || !demoPaymentMode) return
    setRemaining(remainingSeconds(order))
    const timer = window.setInterval(() => setRemaining(remainingSeconds(order)), 1000)
    return () => window.clearInterval(timer)
  }, [order, demoPaymentMode])

  useEffect(() => {
    if (!order || !demoPaymentMode || remaining > 0 || expiryScheduled.current) return
    expiryScheduled.current = true
    const timer = window.setTimeout(() => expireOrder(order.id), 200)
    return () => window.clearTimeout(timer)
  }, [order, demoPaymentMode, remaining, expireOrder])

  useEffect(() => {
    if (!paymentUrl) {
      setQrData('')
      return
    }
    let active = true
    QRCode.toDataURL(paymentUrl, { width: 300, margin: 1, color: { dark: '#101426', light: '#ffffff' } })
      .then((url) => {
        if (active) setQrData(url)
      })
      .catch(() => {
        if (active) setQrData('')
      })
    return () => {
      active = false
    }
  }, [paymentUrl])

  if (!order) {
    return (
      <div className="success-shell">
        <CompactHeader title="Kết quả đơn hàng" backTo="/" backLabel="Về trang chủ" />
        <div className="container page-section">
          <EmptyState icon={<Package size={32} />} title="Không tìm thấy đơn hàng" description="Mã đơn hàng không tồn tại hoặc bạn không có quyền truy cập." action={<Link to="/products" className="btn btn-primary">Tiếp tục mua sắm</Link>} />
        </div>
        <CompactFooter />
      </div>
    )
  }

  const guestDenied = !order.userId && order.guestToken && token !== order.guestToken
  const ownerDenied = Boolean(order.userId) && order.userId !== user?.id
  if (guestDenied || ownerDenied) {
    return (
      <div className="success-shell">
        <CompactHeader title="Kết quả đơn hàng" backTo="/" backLabel="Về trang chủ" />
        <div className="container page-section">
          <EmptyState icon={<ShieldCheck size={32} />} title="Liên kết xem đơn hàng không hợp lệ" description="Đơn hàng khách vãng lai chỉ có thể xem bằng liên kết xác thực được gửi kèm khi đặt hàng." action={<Link to="/" className="btn btn-primary">Về trang chủ</Link>} />
        </div>
        <CompactFooter />
      </div>
    )
  }

  const paid = ['CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPING', 'COMPLETED'].includes(order.status)
  const expired = order.status === 'CANCELLED' && order.cancelReason === 'QR hết hạn sau 5 phút'
  const paymentFailed = order.status === 'CANCELLED' && order.cancelReason === 'Thanh toán mô phỏng thất bại'
  const cancelled = order.status === 'CANCELLED'
  const orderHref = `/profile/orders/${order.id}${order.guestToken ? `?token=${order.guestToken}` : ''}`

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(order.code)
      toast('Đã sao chép mã đơn hàng.', 'success')
    } catch {
      toast(`Mã đơn hàng: ${order.code}`, 'info')
    }
  }

  return (
    <div className="success-shell">
      <CompactHeader title="Kết quả đơn hàng" backTo="/" backLabel="Về trang chủ" />
      <main className="success-page">
        <div className="container success-container">
          <h1 className="sr-only">Kết quả đơn hàng LapHub</h1>
          <div className="checkout-steps">
            <span className="done"><Check size={13} /> Giỏ hàng</span>
            <i />
            <span className="done"><Check size={13} /> Thông tin & thanh toán</span>
            <i />
            <span className="active"><span>3</span> Hoàn tất</span>
          </div>

          {cancelled ? (
            <div className="success-card expired-card">
              <span className="success-icon warning"><Timer size={34} /></span>
              <h1>{expired ? 'Đã hết thời gian giữ hàng' : paymentFailed ? 'Thanh toán mô phỏng thất bại' : 'Đơn hàng đã bị hủy'}</h1>
              <p>
                {expired
                  ? <>Đơn hàng <strong>{order.code}</strong> đã bị hủy sau 5 phút chưa thanh toán. Tồn kho đã được hoàn lại.</>
                  : paymentFailed
                    ? <>Đơn hàng <strong>{order.code}</strong> đã bị hủy vì giao dịch mô phỏng thất bại. Tồn kho đã được hoàn lại.</>
                    : <>Đơn hàng <strong>{order.code}</strong> đã bị hủy{order.cancelReason ? ` với lý do: ${order.cancelReason}` : '.'}</>}
              </p>
              <div className="success-actions">
                <Link to="/cart" className="btn btn-primary">Tạo đơn hàng mới</Link>
                <Link to="/products" className="btn btn-ghost">Tiếp tục mua sắm</Link>
              </div>
            </div>
          ) : !paid && demoPaymentMode ? (
            <div className="qr-card payment-qr-card">
              <div className="qr-head">
                <div>
                  <span className="eyebrow"><QrCode size={13} /> Thanh toán mô phỏng · Quét QR</span>
                  <h1>Quét mã QR để xác nhận thanh toán</h1>
                  <p>Đơn hàng <strong>{order.code}</strong> đang tạm giữ tồn kho trong 5 phút.</p>
                </div>
                <span className="countdown"><Timer size={16} /> {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</span>
              </div>
              <div className="payment-qr-body">
                <div className="payment-qr-media">
                  {qrData ? <img src={qrData} alt={`Mã QR xác nhận thanh toán đơn ${order.code}`} /> : <div className="payment-qr-loading">Đang tạo mã QR…</div>}
                </div>
                <div className="payment-qr-info">
                  <div className="demo-payment-info">
                    <div><span>Số tiền thanh toán</span><strong>{formatPrice(order.total)}</strong></div>
                    <div><span>Nội dung</span><strong>{order.code}</strong></div>
                    <div><span>Phương thức</span><strong>QR mô phỏng · 5 phút</strong></div>
                  </div>
                  <div className="demo-warning">
                    <Info size={17} />
                    <span>Mở camera trên điện thoại/thiết bị khác và quét mã QR này. Trang xác nhận sẽ mở ra trên thiết bị đó; bấm <strong>Xác nhận thanh toán</strong> để hoàn tất. Không xác nhận trên thiết bị đang mở đơn hàng.</span>
                  </div>
                  {localHost && (
                    <p className="payment-qr-note">Bạn đang mở bằng <code>localhost</code>. Để quét bằng thiết bị khác, hãy truy cập website qua địa chỉ IP LAN của máy chạy server.</p>
                  )}
                  <p className="payment-qr-wait"><Timer size={15} /> Đang chờ xác nhận từ thiết bị quét mã…</p>
                  <Link to={orderHref} className="btn btn-ghost">Để sau</Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="success-card">
              <span className="success-icon"><BadgeCheck size={36} /></span>
              <span className="eyebrow"><SparklesIcon /> Đặt hàng thành công</span>
              <h1>Cảm ơn bạn đã tin chọn LapHub!</h1>
              <p>Đơn hàng <strong>{order.code}</strong> đã được ghi nhận. LapHub sẽ liên hệ xác nhận và chuẩn bị hàng trong thời gian sớm nhất.</p>
              <div className="success-meta">
                <div><span>Mã đơn hàng</span><strong>{order.code} <button type="button" className="copy-btn" onClick={copyCode} aria-label="Sao chép mã đơn"><Copy size={13} /></button></strong></div>
                <div><span>Ngày đặt</span><strong>{formatDateTime(order.createdAt)}</strong></div>
                <div><span>Thanh toán</span><strong>{order.paymentMethod === 'COD' ? 'COD khi nhận hàng' : 'QR mô phỏng (demo)'} · {PAYMENT_STATUS_LABEL[order.paymentStatus]}</strong></div>
                <div><span>Trạng thái</span><strong>{ORDER_STATUS_LABEL[order.status]}</strong></div>
                <div><span>Tổng thanh toán</span><strong className="grand">{formatPrice(order.total)}</strong></div>
              </div>
              <div className="success-address">
                <span>Giao đến</span>
                <strong>{order.recipientName} · {order.phone}</strong>
                <p>{order.address}</p>
                {order.note && <p>Ghi chú: {order.note}</p>}
              </div>
              <div className="success-summary">
                {order.items.map((item) => (
                  <div key={item.variantId} className="success-item">
                    <SafeProductImage src={item.productImage} alt="" />
                    <div>
                      <Link to={`/products/${item.slug}?variant=${item.variantId}`}>{item.productName}</Link>
                      <span>{item.ramGB}GB RAM · {storageLabel(item.storageGB)} SSD · SL: {item.quantity} · SKU: {item.sku ?? '—'}</span>
                    </div>
                    <strong>{formatPrice(item.subtotal)}</strong>
                  </div>
                ))}
              </div>
              <div className="success-actions">
                <Link to={orderHref} className="btn btn-primary"><Package size={16} /> Theo dõi đơn hàng</Link>
                <Link to="/products" className="btn btn-ghost"><ShoppingBag size={16} /> Tiếp tục mua sắm</Link>
              </div>
            </div>
          )}
        </div>
      </main>
      <CompactFooter />
      <ChatWidget />
      <ToastHost />
    </div>
  )
}

function SparklesIcon() {
  return <CheckCircle2 size={13} />
}
