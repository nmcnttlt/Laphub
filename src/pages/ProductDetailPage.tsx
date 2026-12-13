import {
  ArrowLeft,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Info,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { ProductCard } from '../components/ProductCard'
import { Stars } from '../components/Stars'
import { setStoredCheckout } from '../store/data'
import { useApp } from '../store/AppContext'
import { usePageTitle } from '../lib/hooks'
import { CATEGORY_LABEL, COMPAT_LABEL, formatDate, formatPrice, storageLabel } from '../lib/format'
import { evaluateVariantForGames } from '../lib/compat'
import { getVariant, productReviews, reviewSummary, cleanSpecText } from '../lib/product'
import { stockState } from '../lib/search'
import type { CompatResult, Review, Variant } from '../types'

const REVIEW_PAGE = 4

function statusClass(status: CompatResult['status']) {
  return status.toLowerCase().replace(/_/g, '-')
}

export function ProductDetailPage() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const {
    products,
    games,
    reviews: addedReviews,
    addToCart,
    toast,
    compareIds,
    toggleCompare,
    getVariantStock,
    setChatProduct,
    user,
  } = useApp()

  const product = products.find((p) => p.slug === slug)
  const gamesParam = params.get('games')
  const gameSlug = params.get('game')
  const selectedGames = useMemo(() => {
    const slugs = gamesParam
      ? gamesParam.split(',').map((item) => item.trim()).filter(Boolean)
      : gameSlug
        ? [gameSlug]
        : []
    return slugs.map((item) => games.find((game) => game.slug === item)).filter((game): game is (typeof games)[number] => Boolean(game))
  }, [gamesParam, gameSlug, games])
  const queryVariantId = params.get('variant')

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [activeImage, setActiveImage] = useState(0)
  const [lightbox, setLightbox] = useState(false)
  const [expandedSpecs, setExpandedSpecs] = useState(false)
  const [reviewFilter, setReviewFilter] = useState<number | 'all'>('all')
  const [reviewLimit, setReviewLimit] = useState(REVIEW_PAGE)
  const reviewsRef = useRef<HTMLDivElement>(null)

  usePageTitle(product?.name ?? 'Không tìm thấy sản phẩm')

  useEffect(() => {
    if (!product) return
    const next = getVariant(product, queryVariantId)
    setSelectedId(next.id)
    setQuantity(1)
    setActiveImage(0)
    setReviewFilter('all')
    setReviewLimit(REVIEW_PAGE)
  }, [product?.id, queryVariantId])

  const variant = product ? getVariant(product, selectedId ?? queryVariantId) : null
  const reviews = useMemo(() => (product ? productReviews(product, addedReviews) : []), [product, addedReviews])
  const summary = useMemo(() => reviewSummary(reviews), [reviews])
  const filteredReviews = useMemo(
    () => [...reviews].filter((r) => reviewFilter === 'all' || Math.round(r.rating) === reviewFilter),
    [reviews, reviewFilter],
  )
  const stock = product && variant ? getVariantStock(product, variant) : 0
  const state = product ? stockState({ ...product, stock }) : 'out'
  const gameResult = useMemo(
    () => (product && variant && selectedGames.length ? evaluateVariantForGames(product, variant, selectedGames) : null),
    [product, variant, selectedGames],
  )
  const gameStatus = gameResult?.aggregate.status
  const gameCounts = gameResult?.counts
  const related = useMemo(() => {
    if (!product || !variant) return []
    return products
      .filter((p) => p.id !== product.id)
      .map((p) => {
        const sameCategory = p.categories.some((c) => product.categories.includes(c))
        const diff = Math.abs(p.price - variant.price)
        const score = (sameCategory ? 10 : 0) + (diff <= 3_000_000 ? 8 : diff <= 8_000_000 ? 3 : 0) + (p.brand === product.brand ? 2 : 0)
        return { p, score, diff }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.diff - b.diff)
      .slice(0, 4)
      .map((x) => x.p)
  }, [products, product, variant])

  useEffect(() => {
    if (!product || !variant) return
    setChatProduct({
      name: product.name,
      variant: variant.name,
      price: variant.price,
      slug: product.slug,
      image: product.images[0],
    })
    return () => setChatProduct(null)
  }, [product, variant, setChatProduct])

  if (!product || !variant) {
    return (
      <div className="container page-section">
        <EmptyState
          icon={<Search size={32} />}
          title="Không tìm thấy sản phẩm"
          description="Sản phẩm có thể đã ngừng kinh doanh hoặc đường dẫn không còn tồn tại."
          action={<Link to="/products" className="btn btn-primary">Xem tất cả laptop</Link>}
        />
      </div>
    )
  }

  const available = state === 'out' ? 0 : state === 'low' ? stock : state === 'preorder' ? 5 : stock
  const maxQty = Math.max(1, Math.min(available || 5, 99))
  const isOut = state === 'out'
  const isPre = state === 'preorder'
  const images = product.images.length ? product.images : ['/images/laphub-mark.png']
  const compared = compareIds.includes(product.id)
  const listPrice = variant.originalPrice ?? product.originalPrice
  const discount = listPrice && listPrice > variant.price ? Math.round(((listPrice - variant.price) / listPrice) * 100) : 0

  const chooseVariant = (next: Variant) => {
    if ((next.status ?? 'ACTIVE') !== 'ACTIVE') {
      toast('Cấu hình này đang ngừng bán hoặc đã lưu trữ.', 'error')
      return
    }
    setSelectedId(next.id)
    setQuantity(1)
    setActiveImage(0)
    const nextParams = new URLSearchParams(params)
    nextParams.set('variant', next.id)
    setParams(nextParams, { replace: true })
  }

  const showImage = (index: number) => {
    setActiveImage((index + images.length) % images.length)
  }

  const requireLogin = () => {
    if (user) return true
    toast('Vui lòng đăng nhập để mua hàng.', 'error')
    return false
  }

  const add = () => {
    if (isOut) return
    const result = addToCart(product, variant, quantity)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const buyNow = () => {
    if (isOut || !requireLogin()) return
    setStoredCheckout([{ variantId: variant.id, quantity }])
    navigate('/checkout?mode=buynow')
  }

  const compare = () => {
    if (compareIds.length >= 4 && !compared) {
      toast('Chỉ có thể so sánh tối đa 4 sản phẩm.', 'error')
      return
    }
    const result = toggleCompare(product.id)
    if (!result.ok) toast(result.message, 'error')
    else toast(compared ? 'Đã bỏ sản phẩm khỏi danh sách so sánh.' : 'Đã thêm sản phẩm vào danh sách so sánh.', 'info')
  }

  const specRows: { label: string; value: ReactNode }[] = [
    { label: 'CPU', value: product.cpu.model },
    { label: 'GPU', value: product.gpu.model },
    { label: 'RAM', value: `${variant.ramGB}GB` },
    { label: 'Ổ cứng', value: `${storageLabel(variant.storageGB)} NVMe` },
    { label: 'Màn hình', value: `${product.screenInch ? `${product.screenInch}"` : product.specs.screenSize} ${product.resolution}${product.refreshHz ? ` ${product.refreshHz}Hz` : ''}` },
    { label: 'Pin', value: product.battery },
    { label: 'Trọng lượng', value: product.weight },
  ]

  const specGroups = [
    {
      title: 'Hiệu năng',
      rows: [
        ['CPU', product.specs.cpu || product.cpu.model],
        ['Số nhân / luồng', product.cpu.cores ? `${product.cpu.cores} nhân / ${product.cpu.threads ?? '—'} luồng` : '—'],
        ['Card đồ họa', product.specs.gpu || product.gpu.model],
        ['VRAM', product.gpu.vram ? `${product.gpu.vram}GB` : '—'],
      ],
    },
    {
      title: 'Bộ nhớ',
      rows: [
        ['RAM', `${variant.ramGB}GB · ${product.specs.ram}`],
        ['Ổ cứng', `${storageLabel(variant.storageGB)} · ${product.specs.storage}`],
      ],
    },
    {
      title: 'Màn hình',
      rows: [
        ['Kích thước', product.specs.screenSize || (product.screenInch ? `${product.screenInch} inch` : '—')],
        ['Độ phân giải', product.specs.resolution || product.resolution],
        ['Tần số quét', product.specs.refresh || (product.refreshHz ? `${product.refreshHz}Hz` : '—')],
        ['Công nghệ', product.specs.screen || product.panel || '—'],
      ],
    },
    {
      title: 'Thiết kế',
      rows: [
        ['Chất liệu', product.material || '—'],
        ['Kích thước', product.specs.dimensions || '—'],
        ['Trọng lượng', product.specs.weight || product.weight],
        ['Bàn phím', product.specs.keyboard || product.keyboard || '—'],
      ],
    },
    {
      title: 'Kết nối',
      rows: [
        ['Cổng I/O', product.specs.ports || product.ports || '—'],
        ['Wi-Fi / Bluetooth', product.specs.wireless || product.wireless || '—'],
        ['Webcam', product.specs.webcam || product.webcam || '—'],
        ['Âm thanh', product.specs.audio || product.audio || '—'],
      ],
    },
    {
      title: 'Pin & hệ điều hành',
      rows: [
        ['Pin', product.specs.battery || product.battery],
        ['Hệ điều hành', cleanSpecText(product.os || product.specs.os)],
        ['Bảo mật', product.specs.security || product.security || '—'],
      ],
    },
  ]

  const reviewBars = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: summary.distribution[rating],
    percent: summary.count ? (summary.distribution[rating] / summary.count) * 100 : 0,
  }))

  return (
    <div className="detail-page">
      <div className="container">
        <Breadcrumb
          items={[
            { label: 'Trang chủ', to: '/' },
            { label: CATEGORY_LABEL[product.category] ?? 'Laptop', to: `/products?category=${product.category}` },
            { label: product.name },
          ]}
        />
      </div>

      <div className="container detail-top">
        <div className="gallery">
          <div className="gallery-main">
            <img src={images[activeImage]} alt={product.name} onClick={() => setLightbox(true)} />
            <button type="button" className="gallery-arrow prev" onClick={() => showImage(activeImage - 1)} aria-label="Ảnh trước"><ChevronLeft size={20} /></button>
            <button type="button" className="gallery-arrow next" onClick={() => showImage(activeImage + 1)} aria-label="Ảnh sau"><ChevronRight size={20} /></button>
            <button type="button" className="gallery-zoom" onClick={() => setLightbox(true)} aria-label="Phóng to ảnh"><Search size={18} /></button>
            <span className="gallery-count">{activeImage + 1} / {images.length}</span>
          </div>
          <div className="gallery-thumbs">
            {images.map((image, index) => (
              <button key={image} type="button" className={index === activeImage ? 'active' : ''} onClick={() => setActiveImage(index)}>
                <img src={image} alt={`${product.name} ${index + 1}`} loading="lazy" />
              </button>
            ))}
          </div>
          <div className="gallery-perks">
            <span><ShieldCheck size={15} /> Bảo hành chính hãng</span>
            <span><Truck size={15} /> Giao nhanh toàn quốc</span>
            <span><BadgeCheck size={15} /> Đổi trả 7 ngày</span>
          </div>
        </div>

        <div className="detail-info">
          <div className="detail-brand-row">
            <Link to={`/products?brand=${product.brandSlug}`} className="brand-pill">{product.brand}</Link>
            <span className="model-pill">Model: {product.model}</span>
            {product.preOrder && <span className="pre-pill">Đặt trước</span>}
          </div>
          <h1>{product.name}</h1>
          {summary.count > 0 ? (
            <button type="button" className="rating-link" onClick={() => reviewsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <Stars value={summary.average} size={14} />
              <strong>{summary.average.toFixed(1)}</strong>
              <span>({summary.count} đánh giá)</span>
            </button>
          ) : (
            <span className="rating-link muted">Chưa có đánh giá</span>
          )}

          <div className="detail-price-box">
            <div className="detail-price-line">
              <span className="detail-price">{formatPrice(variant.price)}</span>
              {discount > 0 && <span className="detail-discount">-{discount}%</span>}
            </div>
            {discount > 0 && listPrice && (
              <div className="detail-old-line"><span className="price-old">Giá niêm yết: {formatPrice(listPrice)}</span></div>
            )}
            <div className="detail-stock-row">
              <span className={`stock-badge ${state}`}>
                <i />
                {state === 'in' ? 'Còn hàng' : state === 'low' ? `Sắp hết hàng (chỉ còn ${stock} máy)` : state === 'preorder' ? `Đặt trước · Dự kiến ${product.expectedRestockDate ? formatDate(product.expectedRestockDate) : 'có hàng'}` : 'Tạm hết hàng'}
              </span>
            </div>
            {isPre && <p className="pre-note"><Info size={14} /> Sản phẩm đang được mở đặt trước. LapHub sẽ liên hệ khi hàng về.</p>}
          </div>

          {gameResult && gameCounts && gameStatus && (
            <div className={`game-context game-${statusClass(gameStatus)}`}>
              <div className="game-context-head">
                <span className="multi-game-icon"><Gamepad2 size={20} /></span>
                <div>
                  <small>Đối chiếu Game Finder · {selectedGames.length} game</small>
                  <strong>{selectedGames.map((item) => item.name).join(' · ')}</strong>
                </div>
                <span className={`compat-badge ${statusClass(gameStatus)}`}>{COMPAT_LABEL[gameStatus]}</span>
              </div>
              <p>{gameResult.aggregate.reason}</p>
              <div className="multi-game-counts">
                <span><strong>{gameCounts.minimumMetCount}/{gameCounts.totalSelectedGames}</strong> đạt tối thiểu</span>
                <span><strong>{gameCounts.recommendedMetCount}</strong> đạt khuyến nghị</span>
                <span><strong>{gameCounts.belowMinimumCount}</strong> dưới tối thiểu</span>
                <span><strong>{gameCounts.insufficientDataCount}</strong> chưa đủ dữ liệu</span>
              </div>
              <div className="multi-game-results">
                {gameResult.games.map(({ game: selectedGame, result }) => (
                  <div key={selectedGame.id} className={`multi-game-row ${statusClass(result.status)}`}>
                    <img src={selectedGame.cover} alt="" />
                    <span><strong>{selectedGame.name}</strong><small>{result.reason}</small></span>
                    <em className={`compat-badge ${statusClass(result.status)}`}>{COMPAT_LABEL[result.status]}</em>
                  </div>
                ))}
              </div>
              <Link to={`/games/${selectedGames.map((item) => item.slug).join(',')}/compatible-laptops`} className="game-link">
                Xem toàn bộ laptop tương thích <ArrowLeft size={13} />
              </Link>
            </div>
          )}

          {product.variants.length > 1 && (
            <div className="variant-section">
              <div className="variant-head">
                <h3>Chọn cấu hình</h3>
                <span>{product.variants.length} phiên bản</span>
              </div>
              <div className="variant-list">
                {product.variants.map((item) => {
                  const itemStock = getVariantStock(product, item)
                  const itemDisabled = (item.status ?? 'ACTIVE') !== 'ACTIVE'
                  const itemState = itemDisabled || itemStock === 0 ? (product.preOrder && !itemDisabled ? 'preorder' : 'out') : itemStock <= 5 ? 'low' : 'in'
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`variant-card ${item.id === variant.id ? 'selected' : ''} ${itemState === 'out' ? 'disabled' : ''}`}
                      onClick={() => chooseVariant(item)}
                    >
                      <span className="variant-radio">{item.id === variant.id && <i />}</span>
                      <span className="variant-main">
                        <strong>{item.name}</strong>
                        <small>{product.cpu.model} · {item.ramGB}GB · {storageLabel(item.storageGB)} · {product.gpu.model}</small>
                      </span>
                      <span className="variant-side">
                        <strong>{formatPrice(item.price)}</strong>
                        {item.id === variant.id && <em>Đang chọn</em>}
                        {itemDisabled && <em className="out-label">{item.status === 'ARCHIVED' ? 'Lưu trữ' : 'Ngừng bán'}</em>}
                        {!itemDisabled && itemState === 'out' && <em className="out-label">Hết hàng</em>}
                        {!itemDisabled && itemState === 'preorder' && <em className="pre-label">Đặt trước</em>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="qty-row">
            <span className="qty-label">Số lượng</span>
            <div className="qty-control">
              <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1 || isOut} aria-label="Giảm số lượng"><Minus size={15} /></button>
              <input
                type="number"
                value={quantity}
                min={1}
                max={maxQty}
                onChange={(e) => setQuantity(Math.max(1, Math.min(maxQty, Number(e.target.value) || 1)))}
                disabled={isOut}
                aria-label="Số lượng"
              />
              <button type="button" onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))} disabled={quantity >= maxQty || isOut} aria-label="Tăng số lượng"><Plus size={15} /></button>
            </div>
            <span className="qty-max">{isOut ? 'Tạm hết hàng' : `Tối đa ${maxQty} máy`}</span>
          </div>

          <div className="detail-actions">
            <button type="button" className="btn btn-buy" onClick={buyNow} disabled={isOut}>
              <Zap size={18} /> {isPre ? 'Đặt trước ngay' : 'Mua ngay'}
            </button>
            <button type="button" className="btn btn-primary" onClick={add} disabled={isOut}>
              <ShoppingCart size={18} /> {isPre ? 'Thêm vào giỏ đặt trước' : 'Thêm vào giỏ hàng'}
            </button>
          </div>
          <button type="button" className={`btn btn-outline compare-full ${compared ? 'selected' : ''}`} onClick={compare}>
            {compared ? <Check size={16} /> : <Plus size={16} />} {compared ? 'Đã có trong danh sách so sánh' : 'Thêm vào so sánh'}
          </button>

          <div className="detail-promos">
            <div><Sparkles size={16} /><span><strong>Quà tặng hấp dẫn</strong><small>Balô, chuột gaming và gói vệ sinh máy</small></span></div>
            <div><ShieldCheck size={16} /><span><strong>Bảo hành tới 24 tháng</strong><small>Chính hãng, hỗ trợ 1 đổi 1 trong 7 ngày</small></span></div>
            <div><Truck size={16} /><span><strong>Miễn phí vận chuyển</strong><small>Giao tiêu chuẩn toàn quốc</small></span></div>
          </div>
        </div>
      </div>

      <div className="container detail-bottom">
        <div className="reviews-panel" ref={reviewsRef}>
          <div className="panel-head">
            <div>
              <span className="eyebrow"><Star size={13} /> Người mua thực tế</span>
              <h2>Đánh giá khách hàng</h2>
            </div>
            <span className="verified-note"><BadgeCheck size={14} /> Đánh giá đã xác thực</span>
          </div>
          {summary.count > 0 ? (
            <>
              <div className="review-overview">
                <div className="review-score">
                  <strong>{summary.average.toFixed(1)}</strong>
                  <Stars value={summary.average} size={16} />
                  <span>{summary.count} đánh giá</span>
                </div>
                <div className="review-bars">
                  {reviewBars.map((bar) => (
                    <button key={bar.rating} type="button" className={reviewFilter === bar.rating ? 'active' : ''} onClick={() => { setReviewFilter(bar.rating); setReviewLimit(REVIEW_PAGE) }}>
                      <span>{bar.rating}★</span>
                      <span className="bar"><i style={{ width: `${bar.percent}%` }} /></span>
                      <em>{bar.count}</em>
                    </button>
                  ))}
                </div>
              </div>
              <div className="review-filter">
                <button type="button" className={reviewFilter === 'all' ? 'active' : ''} onClick={() => setReviewFilter('all')}>Tất cả</button>
                {[5, 4, 3, 2, 1].map((star) => (
                  <button key={star} type="button" className={reviewFilter === star ? 'active' : ''} onClick={() => setReviewFilter(star)}>{star}★</button>
                ))}
              </div>
              <div className="review-list">
                {filteredReviews.slice(0, reviewLimit).map((review) => (
                  <ReviewItem key={review.id} review={review} />
                ))}
                {filteredReviews.length === 0 && <p className="muted center">Chưa có đánh giá nào ở mức {reviewFilter} sao.</p>}
              </div>
              {filteredReviews.length > reviewLimit && (
                <button type="button" className="btn btn-outline see-more-reviews" onClick={() => setReviewLimit((n) => n + REVIEW_PAGE)}>
                  Xem thêm đánh giá ({filteredReviews.length - reviewLimit}) <ChevronDown size={15} />
                </button>
              )}
            </>
          ) : (
            <EmptyState icon={<Star size={30} />} title="Chưa có đánh giá nào cho sản phẩm này" description="Hãy mua hàng và chia sẻ trải nghiệm của bạn với cộng đồng LapHub." />
          )}
        </div>

        <div className="detail-content-panel">
          <h3 className="spec-panel-title">Thông số kỹ thuật</h3>
          <div className="spec-content">
              <div className="spec-table">
                {specRows.map((row) => (
                  <div key={row.label} className="spec-table-row">
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </div>
                ))}
              </div>
              {!expandedSpecs ? (
                <button type="button" className="btn btn-ghost expand-specs" onClick={() => setExpandedSpecs(true)}>
                  Xem thêm thông số chi tiết <ChevronDown size={15} />
                </button>
              ) : (
                <div className="spec-groups">
                  {specGroups.map((group) => (
                    <div key={group.title} className="spec-group">
                      <h4>{group.title}</h4>
                      {group.rows.map(([label, value]) => (
                        <div key={label} className="spec-group-row">
                          <span>{label}</span>
                          <strong>{value || '—'}</strong>
                        </div>
                      ))}
                    </div>
                  ))}
                  <button type="button" className="btn btn-ghost expand-specs" onClick={() => setExpandedSpecs(false)}>
                    Thu gọn <ChevronDown size={15} className="flip" />
                  </button>
                </div>
              )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="container related-section">
          <div className="rail-head">
            <div>
              <span className="eyebrow"><Gamepad2 size={13} /> Cùng phân khúc</span>
              <h2>Sản phẩm tương tự</h2>
              <p>Cấu hình tương đồng và mức giá chênh lệch trong khoảng ±3 triệu đồng.</p>
            </div>
          </div>
          <div className="product-grid rail-grid">
            {related.map((item) => <ProductCard key={item.id} product={item} />)}
          </div>
        </section>
      )}

      <div className="mobile-buy-bar">
        <div>
          <strong>{formatPrice(variant.price)}</strong>
          <span>{variant.name}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={add} disabled={isOut}><ShoppingCart size={17} /> Thêm giỏ</button>
        <button type="button" className="btn btn-buy" onClick={buyNow} disabled={isOut}>Mua ngay</button>
      </div>

      <Modal open={lightbox} onClose={() => setLightbox(false)} title={product.name} size="lg">
        <div className="lightbox">
          <img src={images[activeImage]} alt={product.name} />
          <button type="button" className="gallery-arrow prev" onClick={() => showImage(activeImage - 1)} aria-label="Ảnh trước"><ChevronLeft size={22} /></button>
          <button type="button" className="gallery-arrow next" onClick={() => showImage(activeImage + 1)} aria-label="Ảnh sau"><ChevronRight size={22} /></button>
        </div>
        <div className="lightbox-thumbs">
          {images.map((image, index) => (
            <button key={image} type="button" className={index === activeImage ? 'active' : ''} onClick={() => setActiveImage(index)}>
              <img src={image} alt="" />
            </button>
          ))}
          <button type="button" className="lightbox-close" onClick={() => setLightbox(false)}><X size={15} /> Đóng</button>
        </div>
      </Modal>
    </div>
  )
}

function ReviewItem({ review }: { review: Review }) {
  return (
    <div className="review-item">
      <div className="review-user">
        <span className="avatar sm">{review.name.slice(0, 1).toUpperCase()}</span>
        <div>
          <strong>{review.name}</strong>
          {review.verified && <span className="verified"><BadgeCheck size={12} /> Đã mua hàng tại LapHub</span>}
        </div>
        <time>{review.date}</time>
      </div>
      <div className="review-meta">
        <Stars value={review.rating} size={12} />
        <span>Cấu hình: {review.variant}</span>
      </div>
      <p>{review.content}</p>
    </div>
  )
}
