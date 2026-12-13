import { ArrowRight, Check, ChevronLeft, Minus, Plus, RefreshCw, ShieldCheck, ShoppingBag, Trash2, TriangleAlert, Truck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { formatPrice, storageLabel } from '../lib/format'
import { setStoredCheckout } from '../store/data'
import { useApp } from '../store/AppContext'
import { variantStock } from '../lib/search'
import { usePageTitle } from '../lib/hooks'

interface DerivedItem {
  variantId: string
  productId: string
  slug: string
  name: string
  image: string
  model: string
  brand: string
  variantName: string
  ramGB: number
  storageGB: number
  price: number
  addedPrice: number
  quantity: number
  selected: boolean
  preOrder: boolean
  stock: number
  priceChanged: boolean
  lowStock: boolean
  restocked: boolean
  out: boolean
  expectedRestockDate: string | null
}

export function CartPage() {
  usePageTitle('Giỏ hàng')
  const {
    cart,
    allProducts,
    user,
    updateCartQty,
    removeCartItem,
    toggleCartItem,
    setAllCartSelected,
    removeSelectedCartItems,
    toast,
  } = useApp()
  const navigate = useNavigate()
  const [removeTarget, setRemoveTarget] = useState<DerivedItem | null>(null)
  const [priceConfirmed, setPriceConfirmed] = useState(false)

  const items: DerivedItem[] = useMemo(
    () =>
      cart.map((item) => {
        const product = allProducts.find((p) => p.id === item.productId)
        const variant = product?.variants.find((v) => v.id === item.variantId)
        const stock = product && variant ? variantStock(product, variant) : item.stock
        const price = variant?.price ?? item.price
        return {
          ...item,
          image: product?.images[0] ?? item.image,
          name: product?.name ?? item.name,
          model: product?.model ?? item.model,
          brand: product?.brand ?? item.brand,
          variantName: variant?.name ?? item.variantName,
          ramGB: variant?.ramGB ?? item.ramGB,
          storageGB: variant?.storageGB ?? item.storageGB,
          price,
          addedPrice: item.addedPrice,
          quantity: item.quantity,
          stock,
          priceChanged: price !== item.addedPrice,
          lowStock: stock > 0 && stock <= 10,
          restocked: item.stock === 0 && stock > 0,
          out: stock === 0 && !item.preOrder,
          expectedRestockDate: product?.expectedRestockDate ?? item.expectedRestockDate,
        }
      }),
    [cart, allProducts],
  )

  const hasVariation = items.some((item) => item.priceChanged || item.lowStock || item.restocked || item.out)
  const priceChangedSelected = items.some((item) => item.priceChanged && item.selected)
  const selectableItems = items.filter((item) => !item.out)
  const allSelected = selectableItems.length > 0 && selectableItems.every((item) => item.selected)
  const selectedItems = items.filter((item) => item.selected && !item.out)
  const selectedCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0)

  const decrement = (item: DerivedItem) => {
    if (item.quantity <= 1) {
      setRemoveTarget(item)
      return
    }
    updateCartQty(item.variantId, item.quantity - 1)
  }

  const goCheckout = () => {
    if (!user) {
      toast('Vui lòng đăng nhập để thanh toán.', 'error')
      return
    }
    if (!selectedItems.length) {
      toast('Vui lòng chọn ít nhất một sản phẩm để thanh toán.', 'error')
      return
    }
    if (priceChangedSelected && !priceConfirmed) {
      toast('Vui lòng xác nhận mức giá mới của sản phẩm trong giỏ hàng.', 'error')
      return
    }
    setStoredCheckout(selectedItems.map((item) => ({ variantId: item.variantId, quantity: item.quantity })))
    navigate('/checkout?mode=cart')
  }

  return (
    <div className="cart-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Giỏ hàng' }]} />
        <div className="page-title-row">
          <div>
            <span className="eyebrow"><ShoppingBag size={13} /> Giỏ hàng của bạn</span>
            <h1>Giỏ hàng của bạn ({items.length} sản phẩm)</h1>
          </div>
          <Link to="/products" className="btn btn-ghost"><ChevronLeft size={15} /> Tiếp tục mua sắm</Link>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="container page-section">
          <EmptyState
            icon={<ShoppingBag size={34} />}
            title="Hiện chưa có laptop nào trong giỏ hàng của bạn"
            description="Khám phá hơn 150 dòng laptop chính hãng và chọn cấu hình phù hợp với nhu cầu."
            action={<Link to="/products" className="btn btn-primary">Tiếp tục mua sắm <ArrowRight size={15} /></Link>}
          />
        </div>
      ) : (
        <div className="container cart-layout">
          <div className="cart-main">
            {hasVariation && (
              <div className="cart-alert">
                <TriangleAlert size={18} />
                <div>
                  <strong>Một số sản phẩm trong giỏ hàng vừa có thay đổi về giá bán hoặc tình trạng tồn kho.</strong>
                  <span>Vui lòng kiểm tra các nhãn cảnh báo trên từng sản phẩm trước khi thanh toán.</span>
                </div>
              </div>
            )}
            <div className="cart-select-all">
              <label>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setAllCartSelected(!allSelected)}
                  disabled={selectableItems.length === 0}
                />
                <span>Chọn tất cả ({selectableItems.length} sản phẩm khả dụng)</span>
              </label>
              <button type="button" className="link-danger" onClick={removeSelectedCartItems} disabled={selectedItems.length === 0}>Xóa mục đã chọn</button>
            </div>

            <div className="cart-items">
              {items.map((item) => {
                const currentState = item.out ? 'out' : item.preOrder && item.stock === 0 ? 'preorder' : item.stock <= 5 ? 'low' : 'in'
                const maxQty = item.preOrder ? Math.max(item.stock, 5) : Math.max(item.stock, 1)
                return (
                  <article key={item.variantId} className={`cart-item ${item.out ? 'is-out' : ''}`}>
                    <label className="cart-check">
                      <input
                        type="checkbox"
                        checked={item.selected && !item.out}
                        disabled={item.out}
                        onChange={() => toggleCartItem(item.variantId)}
                        aria-label={`Chọn ${item.name}`}
                      />
                    </label>
                    <Link to={`/products/${item.slug}?variant=${item.variantId}`} className="cart-image">
                      <img src={item.image} alt={item.name} />
                    </Link>
                    <div className="cart-info">
                      <div className="cart-name-row">
                        <Link to={`/products/${item.slug}?variant=${item.variantId}`}>{item.name}</Link>
                        <button type="button" className="cart-remove" onClick={() => setRemoveTarget(item)} aria-label="Xóa sản phẩm"><Trash2 size={16} /></button>
                      </div>
                      <div className="cart-meta">
                        <span>{item.brand} · Model: {item.model}</span>
                        <span>{item.ramGB}GB RAM · {storageLabel(item.storageGB)} SSD · {item.variantName}</span>
                      </div>
                      <div className="cart-flags">
                        <span className={`stock-badge ${currentState}`}><i />{item.out ? 'Tạm hết hàng' : item.preOrder && item.stock === 0 ? 'Đặt trước' : item.stock <= 5 ? `Sắp hết hàng (còn ${item.stock})` : 'Còn hàng'}</span>
                        {item.priceChanged && <span className="flag-flag warning">⚠ Giá vừa cập nhật</span>}
                        {item.lowStock && !item.out && <span className={`flag-flag ${item.stock <= 5 ? 'danger' : 'warning'}`}>{item.stock <= 5 ? `🔥 Sắp hết: chỉ còn ${item.stock} sản phẩm` : `⚠ Sắp hết hàng (còn ${item.stock} sản phẩm)`}</span>}
                        {item.restocked && <span className="flag-flag success">✨ Đã có hàng trở lại</span>}
                      </div>
                      <div className="cart-line-bottom">
                        <div className="cart-price-block">
                          <span className="cart-unit">{formatPrice(item.price)}</span>
                          {item.priceChanged && <span className="cart-old-price">{formatPrice(item.addedPrice)}</span>}
                        </div>
                        <div className="qty-control small">
                          <button type="button" onClick={() => decrement(item)} disabled={item.out} aria-label="Giảm"><Minus size={14} /></button>
                          <input
                            type="number"
                            value={item.quantity}
                            min={1}
                            max={maxQty}
                            disabled={item.out}
                            onChange={(e) => updateCartQty(item.variantId, Math.max(1, Math.min(maxQty, Number(e.target.value) || 1)))}
                            aria-label="Số lượng"
                          />
                          <button type="button" onClick={() => updateCartQty(item.variantId, item.quantity + 1)} disabled={item.out || item.quantity >= maxQty} aria-label="Tăng"><Plus size={14} /></button>
                        </div>
                        <div className="cart-line-total">
                          <small>Thành tiền</small>
                          <strong>{formatPrice(item.price * item.quantity)}</strong>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>

          <aside className="cart-summary">
            <div className="summary-card">
              <h2>Tóm tắt đơn hàng</h2>
              <div className="summary-row"><span>Sản phẩm đã chọn</span><strong>{selectedCount} máy</strong></div>
              <div className="summary-row"><span>Tạm tính</span><strong>{formatPrice(subtotal)}</strong></div>
              <div className="summary-divider" />
              <div className="summary-total"><span>Tổng tạm tính</span><strong>{formatPrice(subtotal)}</strong></div>
              <p className="summary-note">Chưa bao gồm phí vận chuyển. Phí giao hàng sẽ được tính ở bước thanh toán.</p>
              {priceChangedSelected && (
                <label className="confirm-price">
                  <input type="checkbox" checked={priceConfirmed} onChange={(e) => setPriceConfirmed(e.target.checked)} />
                  <span>Tôi đã xem và xác nhận mức giá mới cập nhật trong giỏ hàng</span>
                </label>
              )}
              <button type="button" className="btn btn-primary checkout-btn" onClick={goCheckout} disabled={selectedItems.length === 0}>
                Tiến hành thanh toán ({selectedCount})
              </button>
              <Link to="/products" className="continue-link"><ChevronLeft size={14} /> Tiếp tục mua sắm</Link>
              <div className="summary-perks">
                <span><ShieldCheck size={14} /> Bảo hành chính hãng</span>
                <span><Truck size={14} /> Miễn phí giao tiêu chuẩn</span>
                <span><RefreshCw size={14} /> Đổi trả trong 7 ngày</span>
              </div>
            </div>
          </aside>

          <div className="mobile-cart-bar">
            <label>
              <input type="checkbox" checked={allSelected} onChange={() => setAllCartSelected(!allSelected)} /> Tất cả
            </label>
            <div>
              <small>Tạm tính</small>
              <strong>{formatPrice(subtotal)}</strong>
            </div>
            <button type="button" className="btn btn-primary" onClick={goCheckout} disabled={selectedItems.length === 0}>Thanh toán ({selectedCount})</button>
          </div>
        </div>
      )}

      <Modal open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} title="Xóa sản phẩm khỏi giỏ hàng?" size="sm">
        {removeTarget && (
          <div className="confirm-remove">
            <p>Bạn có chắc muốn xóa <strong>{removeTarget.name}</strong> ({removeTarget.variantName}) khỏi giỏ hàng không?</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setRemoveTarget(null)}>Hủy</button>
              <button type="button" className="btn btn-danger" onClick={() => { removeCartItem(removeTarget.variantId); setRemoveTarget(null); toast('Đã xóa sản phẩm khỏi giỏ hàng.', 'info') }}>
                <Check size={15} /> Xóa sản phẩm
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
