import { ChevronDown, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { activeCategoryGroups, formatCompact, formatPrice } from '../lib/format'
import { filtersFromParams, filtersToParams } from '../lib/filters'
import { countActiveFilters, emptyFilters, filterOptionValues, filterProducts, PRICE_MAX, type FilterState } from '../lib/search'
import { useLockBody } from '../lib/hooks'
import { useApp } from '../store/AppContext'

const QUICK_PRICES = [
  { label: 'Dưới 15 triệu', min: 0, max: 15_000_000 },
  { label: '15 – 20 triệu', min: 15_000_000, max: 20_000_000 },
  { label: '20 – 25 triệu', min: 20_000_000, max: 25_000_000 },
  { label: '25 – 35 triệu', min: 25_000_000, max: 35_000_000 },
  { label: '35 – 50 triệu', min: 35_000_000, max: 50_000_000 },
  { label: 'Trên 50 triệu', min: 50_000_000, max: PRICE_MAX },
]

const WEIGHT_OPTIONS = ['Dưới 1.3kg', '1.3 – 1.8kg', 'Trên 1.8kg']
const BATTERY_OPTIONS = ['Dưới 60Wh', '60 – 80Wh', 'Trên 80Wh']
const TOUCH_OPTIONS = ['Có cảm ứng', 'Không cảm ứng']
const AVAILABILITY = ['Còn hàng', 'Đặt trước']

function cloneFilters(f: FilterState): FilterState {
  return {
    ...f,
    brands: [...f.brands],
    categories: [...f.categories],
    cpus: [...f.cpus],
    gpus: [...f.gpus],
    rams: [...f.rams],
    storages: [...f.storages],
    availability: [...f.availability],
    oses: [...f.oses],
    screenSizes: [...f.screenSizes],
    resolutions: [...f.resolutions],
    refreshRates: [...f.refreshRates],
    panels: [...f.panels],
    touches: [...f.touches],
    colors: [...f.colors],
    weights: [...f.weights],
    batteries: [...f.batteries],
    materials: [...f.materials],
    ports: [...f.ports],
  }
}

export function FilterDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { products, brands, categories } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<FilterState>(() => cloneFilters(emptyFilters))
  const [advanced, setAdvanced] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const options = useMemo(() => filterOptionValues(products), [products])
  useLockBody(open)
  const isGameResults = /^\/games\/[^/]+\/compatible-laptops$/.test(location.pathname)
  const visibleCategoryGroups = activeCategoryGroups(categories)

  useEffect(() => {
    if (!open) return
    const params = new URLSearchParams(location.search)
    const supportsFilters = location.pathname === '/products' || isGameResults
    setDraft(supportsFilters ? filtersFromParams(params) : cloneFilters(emptyFilters))
    setAdvanced(false)
    setExpandedGroups({})
  }, [open, location.pathname, location.search, isGameResults])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const previewCount = useMemo(() => {
    if (location.pathname === '/products') {
      const params = new URLSearchParams(location.search)
      return filterProducts(products, draft, params.get('q') || '').length
    }
    return filterProducts(products, draft).length
  }, [draft, products, location.pathname, location.search])

  if (!open) return null

  const toggle = (key: keyof FilterState, value: string | number) => {
    setDraft((prev) => {
      const target = prev[key] as (string | number)[]
      const exists = target.includes(value)
      return { ...prev, [key]: exists ? target.filter((v) => v !== value) : [...target, value] } as FilterState
    })
  }

  const isChecked = (key: keyof FilterState, value: string | number) => (draft[key] as (string | number)[]).includes(value)

  const apply = () => {
    const params = filtersToParams(draft)
    const current = new URLSearchParams(location.search)
    if (location.pathname === '/products') {
      const q = current.get('q')
      if (q) params.set('q', q)
    }
    if (isGameResults) {
      const compat = current.get('compat')
      if (compat) params.set('compat', compat)
      const sort = current.get('sort')
      if (sort) params.set('sort', sort)
      onClose()
      navigate(`${location.pathname}?${params.toString()}`)
      return
    }
    onClose()
    navigate(`/products${params.toString() ? `?${params.toString()}` : ''}`)
  }

  const reset = () => setDraft(cloneFilters(emptyFilters))

  const toggleExpanded = (key: string) => setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }))

  const setPriceRange = (min: number, max: number) => {
    const nextMin = Math.max(0, Math.min(min, PRICE_MAX))
    const nextMax = Math.max(0, Math.min(max, PRICE_MAX))
    setDraft((prev) => ({ ...prev, priceMin: Math.min(nextMin, nextMax), priceMax: Math.max(nextMin, nextMax) }))
  }

  const optionList = (
    key: keyof FilterState,
    values: (string | number)[],
    formatter?: (v: string | number) => string,
    limit?: number,
  ) => {
    const expanded = expandedGroups[key]
    const visible = expanded || !limit ? values : values.slice(0, limit)
    return (
      <>
        <div className="filter-options">
          {visible.map((value) => (
            <label key={String(value)} className={`filter-chip ${isChecked(key, value) ? 'checked' : ''}`}>
              <input type="checkbox" checked={isChecked(key, value)} onChange={() => toggle(key, value)} />
              <span>{formatter ? formatter(value) : String(value)}</span>
            </label>
          ))}
        </div>
        {limit && values.length > limit && (
          <button type="button" className={`show-more-options ${expanded ? 'open' : ''}`} onClick={() => toggleExpanded(key)}>
            {expanded ? 'Thu gọn' : `Xem thêm (${values.length - limit})`} <ChevronDown size={13} />
          </button>
        )}
      </>
    )
  }

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="filter-drawer" role="dialog" aria-modal="true" aria-label="Bộ lọc sản phẩm">
        <div className="drawer-head">
          <div>
            <span className="eyebrow">Tinh chỉnh nhanh</span>
            <h2><SlidersHorizontal size={19} /> Bộ lọc sản phẩm {countActiveFilters(draft) > 0 && <em className="drawer-count">{countActiveFilters(draft)}</em>}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng bộ lọc"><X size={20} /></button>
        </div>

        <div className="drawer-body">
          <section className="filter-group">
            <h3>Khoảng giá</h3>
            <div className="price-range-display">
              <strong>{formatPrice(draft.priceMin)}</strong>
              <span>—</span>
              <strong>{draft.priceMax >= PRICE_MAX ? 'Không giới hạn' : formatPrice(draft.priceMax)}</strong>
            </div>
            <div className="price-slider">
              <div className="price-slider-track" />
              <div
                className="price-slider-fill"
                style={{
                  left: `${(draft.priceMin / PRICE_MAX) * 100}%`,
                  right: `${100 - (draft.priceMax / PRICE_MAX) * 100}%`,
                }}
              />
              <input
                type="range"
                min={0}
                max={PRICE_MAX}
                step={500000}
                value={draft.priceMin}
                onChange={(e) => setPriceRange(Number(e.target.value), draft.priceMax)}
                aria-label="Giá thấp nhất"
              />
              <input
                type="range"
                min={0}
                max={PRICE_MAX}
                step={500000}
                value={draft.priceMax}
                onChange={(e) => setPriceRange(draft.priceMin, Number(e.target.value))}
                aria-label="Giá cao nhất"
              />
            </div>
            <div className="price-slider-labels"><span>0đ</span><span>{formatCompact(PRICE_MAX)}+</span></div>
            <div className="price-inputs">
              <label>
                <span>Từ</span>
                <input
                  type="number"
                  value={draft.priceMin || ''}
                  placeholder="0"
                  onChange={(e) => setPriceRange(Number(e.target.value) || 0, draft.priceMax)}
                />
              </label>
              <span className="price-sep">—</span>
              <label>
                <span>Đến</span>
                <input
                  type="number"
                  value={draft.priceMax === PRICE_MAX ? '' : draft.priceMax}
                  placeholder="260.000.000"
                  onChange={(e) => setPriceRange(draft.priceMin, Math.min(PRICE_MAX, Number(e.target.value) || PRICE_MAX))}
                />
              </label>
            </div>
            <div className="quick-prices">
              {QUICK_PRICES.map((range) => {
                const active = draft.priceMin === range.min && draft.priceMax === range.max
                return (
                  <button
                    key={range.label}
                    type="button"
                    className={`quick-price ${active ? 'active' : ''}`}
                    onClick={() => setPriceRange(active ? 0 : range.min, active ? PRICE_MAX : range.max)}
                  >
                    {range.label}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="filter-group">
            <h3>Thương hiệu</h3>
            <div className="brand-checks">
              {(expandedGroups.brands ? brands : brands.slice(0, 6)).map((brand) => (
                <label key={brand.slug} className={`brand-check ${isChecked('brands', brand.slug) ? 'checked' : ''}`}>
                  <input type="checkbox" checked={isChecked('brands', brand.slug)} onChange={() => toggle('brands', brand.slug)} />
                  <img src={brand.logo} alt="" />
                  <span>{brand.name}</span>
                  <em>{formatCompact(brand.count)}</em>
                </label>
              ))}
            </div>
            {brands.length > 6 && (
              <button type="button" className={`show-more-options ${expandedGroups.brands ? 'open' : ''}`} onClick={() => toggleExpanded('brands')}>
                {expandedGroups.brands ? 'Thu gọn' : `Xem thêm (${brands.length - 6})`} <ChevronDown size={13} />
              </button>
            )}
          </section>

          <section className="filter-group">
            <h3>Danh mục</h3>
            {optionList('categories', visibleCategoryGroups.map((group) => group.value), (v) => visibleCategoryGroups.find((group) => group.value === v)?.label ?? String(v))}
          </section>

          <section className="filter-group">
            <h3>CPU</h3>
            {optionList('cpus', options.cpus, undefined, 8)}
          </section>

          <section className="filter-group">
            <h3>RAM</h3>
            {optionList('rams', options.rams, (v) => `${v}GB`)}
          </section>

          <section className="filter-group">
            <h3>Ổ cứng</h3>
            {optionList('storages', options.storages, (v) => (Number(v) >= 1024 ? `${Number(v) / 1024}TB` : `${v}GB`))}
          </section>

          <section className="filter-group">
            <h3>Card đồ họa</h3>
            {optionList('gpus', options.gpus, undefined, 8)}
          </section>

          <section className="filter-group">
            <h3>Tình trạng hàng</h3>
            {optionList('availability', AVAILABILITY)}
          </section>

          <section className="filter-group advanced-group">
            <button type="button" className={`advanced-toggle ${advanced ? 'open' : ''}`} onClick={() => setAdvanced((v) => !v)}>
              <span>Bộ lọc nâng cao</span>
              <span className="advanced-note">10 thông số phụ</span>
              <ChevronDown size={17} />
            </button>
            {advanced && (
              <div className="advanced-body">
                <div className="filter-subgroup">
                  <h4>Kích thước màn hình</h4>
                  {optionList('screenSizes', options.screenSizes)}
                </div>
                <div className="filter-subgroup">
                  <h4>Độ phân giải</h4>
                  {optionList('resolutions', options.resolutions, undefined, 8)}
                </div>
                <div className="filter-subgroup">
                  <h4>Tần số quét</h4>
                  {optionList('refreshRates', options.refreshRates, (v) => `${v}Hz`)}
                </div>
                <div className="filter-subgroup">
                  <h4>Công nghệ màn hình</h4>
                  {optionList('panels', options.panels)}
                </div>
                <div className="filter-subgroup">
                  <h4>Màn hình cảm ứng</h4>
                  {optionList('touches', TOUCH_OPTIONS)}
                </div>
                <div className="filter-subgroup">
                  <h4>Màu sắc</h4>
                  {optionList('colors', options.colors, undefined, 6)}
                </div>
                <div className="filter-subgroup">
                  <h4>Khối lượng</h4>
                  {optionList('weights', WEIGHT_OPTIONS)}
                </div>
                <div className="filter-subgroup">
                  <h4>Dung lượng pin</h4>
                  {optionList('batteries', BATTERY_OPTIONS)}
                </div>
                <div className="filter-subgroup">
                  <h4>Chất liệu vỏ</h4>
                  {optionList('materials', options.materials, undefined, 6)}
                </div>
                <div className="filter-subgroup">
                  <h4>Cổng kết nối</h4>
                  {optionList('ports', options.ports, undefined, 6)}
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="drawer-foot">
          <button type="button" className="btn btn-ghost" onClick={reset}>
            <RotateCcw size={15} /> Đặt lại
          </button>
          <button type="button" className="btn btn-primary apply-btn" onClick={apply}>
            Áp dụng ({previewCount} máy)
          </button>
        </div>
      </aside>
    </div>
  )
}
