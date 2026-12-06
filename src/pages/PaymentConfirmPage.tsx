import { BadgeCheck, CheckCircle2, QrCode, ShieldCheck, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CompactFooter } from '../components/Footer'
import { CompactHeader } from '../components/Header'
import { formatDateTime, formatPrice } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { fetchSharedOrderByCode, saveSharedOrder } from '../lib/orderSync'
import { load } from '../store/data'
import type { Order } from '../types'

export function PaymentConfirmPage() {
  const { orderCode } = useParams()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  usePageTitle('Xác nhận thanh toán QR')
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    const loadOrder = async () => {
      const code = orderCode ?? ''
      const localOrder = load<Order[]>('orders', []).find((item) => item.code.toLowerCase() === code.toLowerCase()) ?? null
      const sharedOrder = await fetchSharedOrderByCode(code)
      const next = sharedOrder ?? localOrder
      if (cancelled) return
      if (!next) {
        setError('Không tìm thấy đơn hàng. Liên kết có thể đã hết hiệu lực.')
        setLoading(false)
        return
      }
      if (!next.paymentToken || next.paymentToken !== token) {
        setError('Liên kết xác nhận thanh toán không hợp lệ hoặc đã hết hiệu lực.')
        setOrder(next)
        setLoading(false)
        return
      }
      setOrder(next)
      setLoading(false)
    }
    void loadOrder()
    return () => {
      cancelled = true
    }
  }, [orderCode, token])

  const expired = order ? Date.now() > new Date(order.createdAt).getTime() + 5 * 60_000 : false
  const payable = Boolean(order && order.status === 'PENDING_PAYMENT' && order.paymentStatus === 'PENDING' && !expired)

  const confirmPayment = async () => {
    if (!order || !payable) return
    setSubmitting(true)
    setError('')
    const now = new Date().toISOString()
    const updated: Order = {
      ...order,
      paymentStatus: 'PAID',
      status: 'CONFIRMED',
      paymentSimulated: true,
      statusHistory: [
        ...order.statusHistory,
        { status: 'CONFIRMED', at: now, note: 'Thanh toán QR mô phỏng xác nhận từ thiết bị quét mã' },
      ],
      updatedAt: now,
    }
    const saved = await saveSharedOrder(updated)
    if (!saved) {
      setError('Không thể kết nối máy chủ đồng bộ đơn hàng. Vui lòng thử lại.')
      setSubmitting(false)
      return
    }
    setOrder(updated)
    setConfirmed(true)
    setSubmitting(false)
  }

  return (
    <div className="success-shell">
      <CompactHeader title="Xác nhận thanh toán QR" backTo="/" backLabel="Về trang chủ" />
      <main className="success-page">
        <div className="container success-container">
          {loading ? (
            <div className="success-card">
              <p>Đang tải thông tin thanh toán…</p>
            </div>
          ) : !order ? (
            <div className="success-card expired-card">
              <span className="success-icon warning"><Timer size={34} /></span>
              <h1>Không thể xác nhận thanh toán</h1>
              <p>{error}</p>
              <div className="success-actions"><Link to="/" className="btn btn-primary">Về trang chủ</Link></div>
            </div>
          ) : confirmed ? (
            <div className="success-card">
              <span className="success-icon"><BadgeCheck size={36} /></span>
              <span className="eyebrow"><CheckCircle2 size={13} /> Thanh toán thành công</span>
              <h1>Đã xác nhận thanh toán</h1>
              <p>Đơn hàng <strong>{order.code}</strong> đã được ghi nhận thanh toán mô phỏng. Quay lại thiết bị ban đầu để xem trạng thái đơn hàng.</p>
              <div className="success-meta">
                <div><span>Mã đơn</span><strong>{order.code}</strong></div>
                <div><span>Số tiền</span><strong className="grand">{formatPrice(order.total)}</strong></div>
                <div><span>Trạng thái</span><strong>Đã thanh toán</strong></div>
              </div>
            </div>
          ) : error ? (
            <div className="success-card expired-card">
              <span className="success-icon warning"><ShieldCheck size={34} /></span>
              <h1>Liên kết không hợp lệ</h1>
              <p>{error}</p>
              <div className="success-actions"><Link to="/" className="btn btn-primary">Về trang chủ</Link></div>
            </div>
          ) : !payable ? (
            <div className="success-card expired-card">
              <span className="success-icon warning"><Timer size={34} /></span>
              <h1>{expired ? 'Mã QR đã hết hạn' : 'Đơn hàng không còn chờ thanh toán'}</h1>
              <p>
                {expired
                  ? <>Đơn hàng <strong>{order.code}</strong> đã quá 5 phút giữ hàng. Vui lòng tạo đơn mới trên thiết bị ban đầu.</>
                  : <>Đơn hàng <strong>{order.code}</strong> hiện không ở trạng thái chờ thanh toán.</>}
              </p>
              <div className="success-actions"><Link to="/" className="btn btn-ghost">Về trang chủ</Link></div>
            </div>
          ) : (
            <div className="success-card payment-confirm-card">
              <span className="eyebrow"><QrCode size={13} /> Xác nhận thanh toán mô phỏng</span>
              <h1>Xác nhận thanh toán đơn hàng</h1>
              <p>Đây là trang xác nhận mở từ mã QR trên thiết bị khác. Kiểm tra thông tin rồi bấm xác nhận.</p>
              <div className="success-meta">
                <div><span>Mã đơn</span><strong>{order.code}</strong></div>
                <div><span>Số tiền</span><strong className="grand">{formatPrice(order.total)}</strong></div>
                <div><span>Ngày tạo</span><strong>{formatDateTime(order.createdAt)}</strong></div>
                <div><span>Phương thức</span><strong>QR mô phỏng · 5 phút</strong></div>
              </div>
              <div className="demo-warning">
                <ShieldCheck size={17} />
                <span>Giao dịch chỉ mang tính mô phỏng cho đồ án LapHub, không phát sinh chuyển tiền thật.</span>
              </div>
              <div className="success-actions">
                <button type="button" className="btn btn-primary" onClick={confirmPayment} disabled={submitting}>
                  <CheckCircle2 size={17} /> {submitting ? 'Đang xác nhận…' : 'Xác nhận thanh toán'}
                </button>
                <Link to="/" className="btn btn-ghost">Hủy</Link>
              </div>
            </div>
          )}
        </div>
      </main>
      <CompactFooter />
    </div>
  )
}
