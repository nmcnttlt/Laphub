import { Check, Cpu, Gamepad2, HardDrive, Monitor, Plus, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Product } from '../types'
import { formatPrice } from '../lib/format'
import { discountOf, originalPriceOf, priceLabel, productReviews, reviewSummary } from '../lib/product'
import { stockState } from '../lib/search'
import { useApp } from '../store/AppContext'
import { Stars } from './Stars'

export function StockBadge({ product, small = false }: { product: Product; small?: boolean }) {
  const state = stockState(product)
  const map = {
    in: { label: 'Còn hàng', cls: 'in' },
    low: { label: product.stock > 0 ? `Sắp hết (còn ${product.stock})` : 'Sắp hết', cls: 'low' },
    preorder: { label: 'Đặt trước', cls: 'pre' },
    out: { label: 'Hết hàng', cls: 'out' },
  }
  const item = map[state]
  return (
    <span className={`stock-badge ${item.cls} ${small ? 'small' : ''}`}>
      <i />
      {item.label}
    </span>
  )
}

export function ProductCard({ product, gameContext }: { product: Product; gameContext?: { slug: string; name: string } }) {
  const { compareIds, toggleCompare, toast, addToCart, getVariantStock, reviews: allReviews } = useApp()
  const selected = compareIds.includes(product.id)
  const atLimit = compareIds.length >= 4 && !selected
  const price = priceLabel(product)
  const discount = discountOf(product)
  const originalPrice = originalPriceOf(product)
  const state = stockState(product)
  const variant = product.variants.find((v) => getVariantStock(product, v) > 0) ?? product.variants.find((v) => (v.status ?? 'ACTIVE') === 'ACTIVE') ?? product.variants[0]
  const ramGB = variant?.ramGB ?? product.ramGB
  const storageGB = variant?.storageGB ?? product.storageGB
  const storageText = storageGB >= 1024 ? `${+(storageGB / 1024).toFixed(storageGB % 1024 === 0 ? 0 : 1)}TB` : `${storageGB}GB`
  const summary = reviewSummary(productReviews(product, allReviews))
  const rating = summary.count ? summary.average : product.rating
  const reviewCount = summary.count || product.reviewCount

  const addCompare = () => {
    if (atLimit) {
      toast('Chỉ có thể so sánh tối đa 4 sản phẩm.', 'error')
      return
    }
    const result = toggleCompare(product.id)
    if (!result.ok) toast(result.message, 'error')
    else toast(selected ? 'Đã bỏ sản phẩm khỏi danh sách so sánh.' : 'Đã thêm sản phẩm vào danh sách so sánh.', 'info')
  }

  const quickAdd = () => {
    if (!variant) return
    if (state === 'out') {
      toast('Sản phẩm tạm hết hàng.', 'error')
      return
    }
    const result = addToCart(product, variant, 1)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const detailHref = gameContext ? `/products/${product.slug}?game=${gameContext.slug}&variant=${variant?.id ?? ''}` : `/products/${product.slug}`

  return (
    <article className={`product-card ${state === 'out' ? 'is-out' : ''}`}>
      {discount > 0 && <span className="discount-flag">-{discount}%</span>}
      <div className="product-card-top">
        <StockBadge product={product} />
      </div>
      <Link to={detailHref} className="product-media" aria-label={product.name}>
        <img src={product.images[0]} alt={product.name} loading="lazy" />
      </Link>
      <div className="product-brand">{product.brand}</div>
      <Link to={detailHref} className="product-name">
        {product.name}
      </Link>
      {reviewCount > 0 && (
        <div className="product-rating">
          <Stars value={rating} size={12} />
          <span>{rating.toFixed(1)}</span>
          <span className="muted">({reviewCount})</span>
        </div>
      )}

      <div className="spec-box">
        <div className="spec-row">
          <Cpu size={13} />
          <span className="spec-label">CPU</span>
          <span className="spec-value" title={product.cpu.model}>{product.cpu.model.replace(/^(Intel|AMD|Apple)\s+/i, '')}</span>
        </div>
        <div className="spec-row">
          <Gamepad2 size={13} />
          <span className="spec-label">GPU</span>
          <span className="spec-value" title={product.gpu.model}>{product.gpu.model.replace(/^(NVIDIA|AMD)\s+(GeForce|Radeon)\s+/i, '')}</span>
        </div>
        <div className="spec-row two-col">
          <span><HardDrive size={13} /> {ramGB}GB RAM</span>
          <span>{storageText} SSD</span>
        </div>
        <div className="spec-row">
          <Monitor size={13} />
          <span className="spec-value">{product.screenInch ? `${product.screenInch}"` : product.specs.screenSize} {product.refreshHz ? `${product.refreshHz}Hz` : product.resolution}</span>
        </div>
      </div>

      <div className="product-price">
        {originalPrice && discount > 0 && (
          <div className="price-line"><span className="price-old">{formatPrice(originalPrice)}</span></div>
        )}
        <div className="price-now">
          {price.hasRange ? `${formatPrice(price.min)} – ${formatPrice(price.max)}` : formatPrice(price.min)}
        </div>
      </div>

      <div className="product-actions">
        <button type="button" className={`btn btn-ghost btn-sm compare-btn ${selected ? 'selected' : ''}`} onClick={addCompare} disabled={atLimit}>
          {selected ? <Check size={14} /> : <Plus size={14} />}
          {selected ? 'Đã chọn' : 'So sánh'}
        </button>
        <button type="button" className="btn btn-primary btn-sm detail-btn" onClick={quickAdd} disabled={state === 'out'}>
          <ShoppingCart size={14} />
          Thêm vào giỏ
        </button>
      </div>
    </article>
  )
}
