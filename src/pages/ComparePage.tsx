import { ArrowLeft, ChevronDown, GitCompareArrows, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { StockBadge } from '../components/ProductCard'
import { CATEGORY_LABEL, formatPrice, storageLabel } from '../lib/format'
import { getVariant, priceLabel, cleanSpecText } from '../lib/product'
import { stockState, productPriceRange } from '../lib/search'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'
import type { Product } from '../types'

interface Row {
  label: string
  values: string[]
  info?: boolean
}

interface Group {
  id: string
  title: string
  rows: Row[]
}

function normalizeValue(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function ComparePage() {
  usePageTitle('So sánh sản phẩm')
  const { compareIds, allProducts, removeCompare, toggleCompare, toast, productStatus } = useApp()
  const navigate = useNavigate()
  const [highlight, setHighlight] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ overview: true, performance: true, screen: true })
  const [addOpen, setAddOpen] = useState(false)
  const [query, setQuery] = useState('')

  const items = useMemo(
    () => compareIds.map((id) => allProducts.find((p) => p.id === id)).filter((p): p is Product => Boolean(p)),
    [compareIds, allProducts],
  )

  const groups: Group[] = useMemo(() => {
    const values = (fn: (p: Product) => string) => items.map(fn)
    const variantFor = (p: Product) => getVariant(p)
    return [
      {
        id: 'overview',
        title: 'Tổng quan & giá bán',
        rows: [
          { label: 'Thương hiệu', values: values((p) => p.brand) },
          { label: 'Danh mục', values: values((p) => p.categories.map((c) => CATEGORY_LABEL[c]).join(', ')) },
          { label: 'Giá bán', values: values((p) => {
            const range = priceLabel(p)
            return range.hasRange ? `${formatPrice(range.min)} – ${formatPrice(range.max)}` : formatPrice(range.min)
          }) },
          { label: 'Tình trạng', values: values((p) => {
            const state = stockState(p)
            return state === 'in' ? 'Còn hàng' : state === 'low' ? `Sắp hết (${p.stock})` : state === 'preorder' ? 'Đặt trước' : 'Hết hàng'
          }) },
          { label: 'Tùy chọn RAM', values: values((p) => [...new Set(p.variants.map((v) => `${v.ramGB}GB`))].join(' / ')) },
          { label: 'Tùy chọn SSD', values: values((p) => [...new Set(p.variants.map((v) => storageLabel(v.storageGB)))].join(' / ')) },
        ],
      },
      {
        id: 'performance',
        title: 'Bộ vi xử lý (CPU) & đồ họa (GPU)',
        rows: [
          { label: 'CPU', values: values((p) => p.cpu.model) },
          { label: 'Số nhân / luồng', values: values((p) => (p.cpu.cores ? `${p.cpu.cores} nhân / ${p.cpu.threads ?? '—'} luồng` : '—')) },
          { label: 'Card đồ họa (GPU)', values: values((p) => p.gpu.model) },
          { label: 'VRAM', values: values((p) => (p.gpu.vram ? `${p.gpu.vram}GB` : '—')) },
        ],
      },
      {
        id: 'screen',
        title: 'Màn hình',
        rows: [
          { label: 'Kích thước', values: values((p) => (p.screenInch ? `${p.screenInch} inch` : p.specs.screenSize || '—')) },
          { label: 'Độ phân giải', values: values((p) => p.resolution || p.specs.resolution || '—') },
          { label: 'Tần số quét', values: values((p) => (p.refreshHz ? `${p.refreshHz}Hz` : p.specs.refresh || '—')) },
          { label: 'Tấm nền & độ phủ', values: values((p) => p.specs.screen || p.panel || '—') },
        ],
      },
      {
        id: 'memory',
        title: 'Bộ nhớ RAM & lưu trữ',
        rows: [
          { label: 'RAM chi tiết', values: items.map((p) => p.specs.ram || `${variantFor(p).ramGB}GB`) },
          { label: 'Ổ cứng chi tiết', values: items.map((p) => p.specs.storage || `${storageLabel(variantFor(p).storageGB)}`) },
          { label: 'Dải giá variant', values: items.map((p) => {
            const range = productPriceRange(p)
            return `${formatPrice(range.min)} – ${formatPrice(range.max)}`
          }) },
          { label: 'Số phiên bản cấu hình', values: items.map((p) => `${p.variants.length} phiên bản`) },
        ],
      },
      {
        id: 'design',
        title: 'Cổng kết nối, pin & thiết kế',
        rows: [
          { label: 'Cổng I/O', values: items.map((p) => p.ports || p.specs.ports || '—') },
          { label: 'Wi-Fi / Bluetooth', values: items.map((p) => p.wireless || p.specs.wireless || '—') },
          { label: 'Dung lượng pin', values: items.map((p) => p.battery || p.specs.battery || '—') },
          { label: 'Trọng lượng', values: items.map((p) => p.weight || p.specs.weight || '—') },
          { label: 'Chất liệu', values: items.map((p) => p.material || '—') },
          { label: 'Hệ điều hành', values: items.map((p) => cleanSpecText(p.os || p.specs.os)) },
        ],
      },
    ]
  }, [items])

  const availableToAdd = useMemo(
    () =>
      allProducts
        .filter((p) => !compareIds.includes(p.id) && productStatus(p.id) === 'PUBLISHED' && (!query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase())))
        .slice(0, 8),
    [allProducts, compareIds, query, productStatus],
  )

  const addProduct = (product: Product) => {
    if (compareIds.length >= 4) {
      toast('Chỉ có thể so sánh tối đa 4 sản phẩm.', 'error')
      return
    }
    toggleCompare(product.id)
    toast(`Đã thêm ${product.name} vào bảng so sánh.`, 'success')
  }

  return (
    <div className="compare-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'So sánh sản phẩm' }]} />
        <div className="compare-title-row">
          <button type="button" className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={15} /> Quay lại trang trước</button>
          <div className="page-title-row">
            <div>
              <span className="eyebrow"><GitCompareArrows size={13} /> Module 3.5</span>
              <h1>So sánh sản phẩm ({items.length}/4)</h1>
            </div>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="container page-section">
          <EmptyState
            icon={<GitCompareArrows size={34} />}
            title="Chưa có sản phẩm nào trong bảng so sánh"
            description="Thêm tối đa 4 laptop để đối chiếu cấu hình, màn hình, cổng kết nối và giá bán."
            action={<Link to="/products" className="btn btn-primary">Chọn laptop để so sánh</Link>}
          />
        </div>
      ) : (
        <div className="container compare-scroll">
          <div className={`compare-controls ${highlight ? 'on' : ''}`}>
            <label className={items.length < 2 ? 'disabled' : ''}>
              <input type="checkbox" checked={highlight} disabled={items.length < 2} onChange={(e) => setHighlight(e.target.checked)} />
              <span>Làm nổi bật điểm khác biệt</span>
            </label>
            {items.length < 2 && <small>Chọn thêm ít nhất 1 sản phẩm</small>}
          </div>

          <div className={`compare-table cols-${items.length}`}>
            <div className="compare-label-col">
              <div className="compare-sticky-cell">
                <span>Tùy chọn hiển thị</span>
                <label>
                  <input type="checkbox" checked={highlight} disabled={items.length < 2} onChange={(e) => setHighlight(e.target.checked)} />
                  Làm nổi bật
                </label>
              </div>
            </div>
            {items.map((product) => {
              const range = priceLabel(product)
              return (
                <div key={product.id} className="compare-product-col">
                  <button type="button" className="compare-remove" onClick={() => removeCompare(product.id)} aria-label={`Bỏ ${product.name}`}><X size={15} /></button>
                  <Link to={`/products/${product.slug}`} className="compare-product-img"><img src={product.images[0]} alt={product.name} /></Link>
                  <StockBadge product={product} small />
                  <Link to={`/products/${product.slug}`} className="compare-product-name">{product.name}</Link>
                  <strong className="compare-price">{range.hasRange ? `${formatPrice(range.min)} – ${formatPrice(range.max)}` : formatPrice(range.min)}</strong>
                  <Link to={`/products/${product.slug}`} className="btn btn-primary btn-sm">Xem chi tiết</Link>
                </div>
              )
            })}
            {Array.from({ length: 4 - items.length }).map((_, index) => (
              <div key={`add-${index}`} className="compare-product-col compare-add-col">
                <button type="button" className="add-compare-btn" onClick={() => setAddOpen(true)} disabled={items.length >= 4}>
                  <Plus size={18} />
                  <span>Thêm sản phẩm</span>
                  <small>Còn trống {4 - items.length - index} vị trí</small>
                </button>
              </div>
            ))}
          </div>

          {groups.map((group) => {
            const open = openGroups[group.id]
            return (
              <div key={group.id} className="compare-group">
                <button type="button" className="compare-group-head" onClick={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}>
                  <span>{group.title}</span>
                  <ChevronDown size={17} className={open ? 'open' : ''} />
                </button>
                {open && (
                  <div className="compare-group-body">
                    {group.rows.map((row) => {
                      const diff = new Set(row.values.map(normalizeValue)).size > 1
                      return (
                        <div key={row.label} className={`compare-row ${highlight && diff ? 'diff' : ''}`}>
                          <div className="compare-row-label">{row.label}</div>
                          {row.values.map((value, index) => (
                            <div key={`${row.label}-${items[index]?.id ?? index}`} className="compare-row-value">{value || '—'}</div>
                          ))}
                          {Array.from({ length: 4 - items.length }).map((_, index) => <div key={`empty-${index}`} className="compare-row-value muted">—</div>)}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Chọn thêm laptop để so sánh">
        <div className="add-compare-modal">
          <div className="modal-search">
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nhập tên laptop cần tìm để thêm nhanh..." autoFocus />
          </div>
          <p className="muted">Còn trống {4 - items.length}/4 vị trí</p>
          <div className="add-compare-list">
            {availableToAdd.map((product) => (
              <div key={product.id} className="add-compare-item">
                <img src={product.images[0]} alt="" />
                <div>
                  <strong>{product.name}</strong>
                  <span>{product.cpu.model} · {product.gpu.model}</span>
                  <em>{formatPrice(product.price)}</em>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => addProduct(product)}>+ Thêm</button>
              </div>
            ))}
            {availableToAdd.length === 0 && <p className="muted center">Không còn sản phẩm phù hợp để thêm.</p>}
          </div>
        </div>
      </Modal>
    </div>
  )
}
