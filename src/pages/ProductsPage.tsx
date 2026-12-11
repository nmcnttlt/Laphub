import { ChevronDown, Filter, RefreshCw, SearchX, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Pagination } from '../components/Pagination'
import { ProductCard } from '../components/ProductCard'
import { CATEGORY_LABEL, formatPrice } from '../lib/format'
import { discountOf } from '../lib/product'
import { FILTER_KEY_LABEL, filterTagLabel, filtersFromParams, filtersToParams } from '../lib/filters'
import { usePageTitle } from '../lib/hooks'
import { countActiveFilters, filterProducts, PRICE_MAX, sortProducts, type FilterState, type SortKey } from '../lib/search'
import { useApp } from '../store/AppContext'

const PAGE_SIZE = 20
const SORT_LABEL: Record<SortKey, string> = {
  default: 'Mặc định',
  'price-asc': 'Giá tăng dần',
  'price-desc': 'Giá giảm dần',
  'name-asc': 'Xếp A-Z',
}

function clone(f: FilterState): FilterState {
  return {
    ...f,
    brands: [...f.brands], categories: [...f.categories], cpus: [...f.cpus], gpus: [...f.gpus],
    rams: [...f.rams], storages: [...f.storages], availability: [...f.availability], oses: [...f.oses],
    screenSizes: [...f.screenSizes], resolutions: [...f.resolutions], refreshRates: [...f.refreshRates],
    panels: [...f.panels], touches: [...f.touches], colors: [...f.colors], weights: [...f.weights],
    batteries: [...f.batteries], materials: [...f.materials], ports: [...f.ports],
  }
}

export function ProductsPage() {
  const { products, brands } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const q = params.get('q') ?? ''
  const promoOnly = params.get('promo') === '1'
  const sort = (params.get('sort') as SortKey) || 'default'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(location.search)), [location.search])
  const [loading, setLoading] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)

  const categoryTitle = useMemo(() => {
    const key = [...filters.categories].sort().join(',')
    if (key === 'office,study' || key === 'office,office,study' || key === 'study,office') return 'Laptop Học tập - Văn phòng'
    if (key === 'graphics,workstation' || key === 'graphics,graphics,workstation' || key === 'workstation,graphics') return 'Laptop Workstation'
    if (filters.categories.length === 1) return CATEGORY_LABEL[filters.categories[0]] ?? 'Laptop'
    return null
  }, [filters.categories])

  const title = useMemo(() => {
    if (q) return `Kết quả tìm kiếm cho “${q}”`
    if (promoOnly) return 'Khuyến mãi'
    if (categoryTitle) return categoryTitle
    if (filters.brands.length === 1) return `Laptop ${brands.find((b) => b.slug === filters.brands[0])?.name ?? brands[0]}`
    if (countActiveFilters(filters) > 0) return 'Kết quả lọc sản phẩm'
    return 'Tất cả laptop'
  }, [q, filters, brands, categoryTitle, promoOnly])

  usePageTitle(title)

  const crumbs = useMemo(() => {
    const items = [{ label: 'Trang chủ', to: '/' }]
    if (q) return [...items, { label: 'Tìm kiếm' }]
    if (promoOnly) return [...items, { label: 'Khuyến mãi' }]
    if (categoryTitle) return [...items, { label: categoryTitle }]
    if (filters.brands.length === 1) {
      const brand = brands.find((b) => b.slug === filters.brands[0])
      return [...items, { label: 'Thương hiệu', to: '/products' }, { label: brand?.name ?? filters.brands[0] }]
    }
    return [...items, { label: 'Tất cả sản phẩm' }]
  }, [q, filters, brands, categoryTitle, promoOnly])

  const result = useMemo(() => {
    const list = filterProducts(products, filters, q).filter((product) => !promoOnly || discountOf(product) > 0)
    return sortProducts(list, sort)
  }, [products, filters, q, sort, promoOnly])

  const totalPages = Math.max(1, Math.ceil(result.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = result.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const filterCount = countActiveFilters(filters)

  useEffect(() => {
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 320)
    return () => window.clearTimeout(timer)
  }, [location.search])

  useEffect(() => {
    setSortOpen(false)
  }, [location.search])

  const navigateWith = (nextFilters: FilterState, extra: { sort?: SortKey; page?: number } = {}) => {
    const next = filtersToParams(nextFilters)
    if (q) next.set('q', q)
    if (promoOnly) next.set('promo', '1')
    const nextSort = extra.sort ?? sort
    if (nextSort !== 'default') next.set('sort', nextSort)
    const nextPage = extra.page ?? 1
    if (nextPage > 1) next.set('page', String(nextPage))
    navigate(`/products${next.toString() ? `?${next.toString()}` : ''}`)
  }

  const removeFilter = (key: keyof FilterState, value: string | number) => {
    if (key === 'priceMin' || key === 'priceMax') return
    const next = clone(filters)
    const target = next[key] as (string | number)[]
    const record = next as unknown as Record<string, unknown>
    record[key] = target.filter((v) => v !== value)
    navigateWith(next)
  }

  const clearAll = () => {
    const next = filtersFromParams(new URLSearchParams())
    navigateWith(next)
  }

  const changePage = (nextPage: number) => {
    navigateWith(filters, { page: nextPage })
    window.setTimeout(() => gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 20)
  }

  const tags: { key: keyof FilterState; value: string | number; label: string }[] = []
  for (const [key, value] of Object.entries(filters)) {
    if (key === 'priceMin' || key === 'priceMax') continue
    if (!Array.isArray(value)) continue
    for (const item of value) {
      tags.push({ key: key as keyof FilterState, value: item, label: filterTagLabel(key as keyof FilterState, item, (slug) => brands.find((b) => b.slug === slug)?.name ?? slug) })
    }
  }
  const priceTag = filters.priceMin > 0 || filters.priceMax < PRICE_MAX

  return (
    <div className="listing-page">
      <div className="container page-head listing-head">
        <Breadcrumb items={crumbs} />
        <div className="page-title-row">
          <div>
            <span className="eyebrow"><SlidersHorizontal size={13} /> Danh sách sản phẩm</span>
            <h1>{title}</h1>
          </div>
          <button type="button" className="btn btn-outline filter-mobile-btn" onClick={() => document.querySelector<HTMLButtonElement>('.hamburger')?.click()}>
            <Filter size={16} /> Bộ lọc {filterCount > 0 && <span className="count-pill">{filterCount}</span>}
          </button>
        </div>
      </div>

      <div className="container">
        <div className="toolbar">
          <div className="result-line">
            Tìm thấy <strong>{result.length}</strong> kết quả
          </div>
          <div className="filter-tags">
            {tags.map((tag) => (
              <span key={`${tag.key}-${tag.value}`} className="filter-tag">
                <span className="filter-tag-group">{FILTER_KEY_LABEL[tag.key]}:</span>
                {tag.label}
                <button type="button" onClick={() => removeFilter(tag.key, tag.value)} aria-label={`Bỏ lọc ${tag.label}`}><X size={12} /></button>
              </span>
            ))}
            {priceTag && (
              <span className="filter-tag">
                <span className="filter-tag-group">Giá:</span>
                {filters.priceMin > 0 ? formatPrice(filters.priceMin) : '0đ'} – {filters.priceMax < PRICE_MAX ? formatPrice(filters.priceMax) : 'Không giới hạn'}
                <button
                  type="button"
                  onClick={() => {
                    const next = clone(filters)
                    next.priceMin = 0
                    next.priceMax = PRICE_MAX
                    navigateWith(next)
                  }}
                  aria-label="Bỏ lọc giá"
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {(tags.length > 0 || priceTag) && (
              <button type="button" className="clear-tags" onClick={clearAll}>Xóa tất cả</button>
            )}
          </div>
          <div className="sort-wrap">
            <button type="button" className={`sort-btn ${sortOpen ? 'open' : ''}`} onClick={() => setSortOpen((v) => !v)} aria-expanded={sortOpen}>
              {SORT_LABEL[sort]} <ChevronDown size={15} />
            </button>
            {sortOpen && (
              <>
                <button type="button" className="sort-overlay" onClick={() => setSortOpen(false)} aria-label="Đóng" />
                <div className="sort-menu">
                  <div className="sort-head">Sắp xếp</div>
                  {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
                    <button key={key} type="button" className={sort === key ? 'active' : ''} onClick={() => navigateWith(filters, { sort: key })}>
                      {sort === key && <span>✓</span>} {SORT_LABEL[key]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div ref={gridRef} className="listing-grid-wrap">
          {loading ? (
            <div className="product-grid" aria-busy="true" aria-label="Đang tải sản phẩm">
              {Array.from({ length: 20 }).map((_, index) => <div key={index} className="skeleton-card" />)}
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<SearchX size={32} />}
              title={promoOnly ? 'Chưa có sản phẩm khuyến mãi' : 'Không tìm thấy laptop phù hợp với tiêu chí đã chọn'}
              description={
                promoOnly
                  ? 'Hiện chưa có sản phẩm nào được giảm giá so với giá niêm yết. Khi Admin điều chỉnh giá thấp hơn, sản phẩm sẽ tự động xuất hiện tại đây.'
                  : 'Hãy thử bỏ bớt bộ lọc hoặc tìm kiếm với từ khóa khác.'
              }
              action={
                promoOnly ? (
                  <button type="button" className="btn btn-primary" onClick={() => navigate('/products')}>Xem tất cả laptop</button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={clearAll}><RefreshCw size={15} /> Xóa bộ lọc</button>
                )
              }
            />
          ) : (
            <>
              <div className="product-grid listing-grid">
                {visible.map((product) => <ProductCard key={product.id} product={product} />)}
              </div>
              <p className="grid-count">Hiển thị {visible.length} / {result.length} sản phẩm · Trang {currentPage}/{totalPages}</p>
              <Pagination page={currentPage} totalPages={totalPages} onChange={changePage} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
