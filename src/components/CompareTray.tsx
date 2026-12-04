import { ChevronLeft, ChevronRight, GitCompareArrows, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { formatPrice } from '../lib/format'
import { priceLabel } from '../lib/product'
import { useApp } from '../store/AppContext'

export function CompareTray() {
  const { compareIds, allProducts, removeCompare, clearCompare } = useApp()
  const [collapsed, setCollapsed] = useState(false)
  const prevCount = useRef(compareIds.length)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (compareIds.length > prevCount.current) setCollapsed(false)
    prevCount.current = compareIds.length
  }, [compareIds.length])

  useEffect(() => {
    const shouldOpen = location.pathname === '/products' || /^\/games\/[^/]+\/compatible-laptops$/.test(location.pathname)
    setCollapsed(!shouldOpen)
  }, [location.pathname])

  const items = useMemo(
    () => compareIds.map((id) => allProducts.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [compareIds, allProducts],
  )

  if (!items.length || location.pathname === '/compare') return null
  const detailOverlay = /^\/products\/[^/]+$/.test(location.pathname) && !collapsed

  return (
    <>
      {detailOverlay && <button type="button" className="compare-backdrop" onClick={() => setCollapsed(true)} aria-label="Đóng khay so sánh" />}
      <div className={`compare-tray ${collapsed ? 'collapsed' : ''}`}>
      <button type="button" className="compare-tab" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Mở khay so sánh' : 'Thu gọn khay so sánh'}>
        {collapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        <span>So sánh ({items.length}/4)</span>
      </button>
      <div className="compare-panel">
        <div className="compare-head">
          <strong><GitCompareArrows size={16} /> So sánh ({items.length}/4)</strong>
          <button type="button" className="icon-btn" onClick={() => setCollapsed(true)} aria-label="Thu gọn"><ChevronRight size={16} /></button>
        </div>
        <div className="compare-items">
          {items.map((product) => {
            const price = priceLabel(product)
            return (
              <div key={product.id} className="compare-item">
                <Link to={`/products/${product.slug}`} className="compare-thumb"><img src={product.images[0]} alt="" /></Link>
                <div className="compare-info">
                  <Link to={`/products/${product.slug}`}>{product.name}</Link>
                  <span>{price.hasRange ? `${formatPrice(price.min)} – ${formatPrice(price.max)}` : formatPrice(price.min)}</span>
                </div>
                <button type="button" className="icon-btn" onClick={() => removeCompare(product.id)} aria-label={`Bỏ ${product.name}`}><X size={14} /></button>
              </div>
            )
          })}
          {Array.from({ length: 4 - items.length }).map((_, index) => (
            <div key={`empty-${index}`} className="compare-empty">
              <span><Plus size={13} /> Còn trống {4 - items.length - index} vị trí</span>
            </div>
          ))}
        </div>
        <div className="compare-actions">
          <button type="button" className="clear-compare" onClick={clearCompare}><Trash2 size={13} /> Xóa tất cả</button>
          <button type="button" className="btn btn-primary" disabled={items.length < 2} onClick={() => navigate('/compare')}>
            So sánh ngay ({items.length})
          </button>
          {items.length < 2 && <small>Chọn thêm ít nhất 1 sản phẩm để so sánh</small>}
        </div>
      </div>
    </div>
    </>
  )
}
