import { ArrowLeft, Check, ChevronDown, Gamepad2, HardDrive, SearchX, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Pagination } from '../components/Pagination'
import { StockBadge } from '../components/ProductCard'
import { CATEGORY_LABEL, COMPAT_LABEL, formatPrice, storageLabel } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { FILTER_KEY_LABEL, filterTagLabel, filtersFromParams, filtersToParams } from '../lib/filters'
import { countActiveFilters, filterProducts, PRICE_MAX, type FilterState } from '../lib/search'
import { evaluateProductForGames } from '../lib/compat'
import { useApp } from '../store/AppContext'
import type { CompatStatus, Game, MultiGameVariant, ProductMultiGameResult } from '../types'

const PAGE_SIZE = 20

type CompatMode = 'minimum' | 'recommended' | 'below' | 'insufficient' | 'all'
type ResultSort = 'best' | 'price-asc' | 'price-desc' | 'name-asc' | 'most'

interface GameResultEntry extends ProductMultiGameResult {
  displayVariants: MultiGameVariant[]
  bestMatching: MultiGameVariant
  bestMatchingStatus: CompatStatus
}

const STATUS_RANK: Record<CompatStatus, number> = {
  MEETS_RECOMMENDED: 0,
  MEETS_MINIMUM: 1,
  BELOW_MINIMUM: 2,
  INSUFFICIENT_DATA: 3,
}

function statusClass(status: CompatStatus) {
  return status.toLowerCase().replace(/_/g, '-')
}

function bestOfVariants(variants: MultiGameVariant[]): MultiGameVariant {
  return [...variants].sort((a, b) => {
    if (b.counts.minimumMetCount !== a.counts.minimumMetCount) return b.counts.minimumMetCount - a.counts.minimumMetCount
    if (b.counts.recommendedMetCount !== a.counts.recommendedMetCount) return b.counts.recommendedMetCount - a.counts.recommendedMetCount
    return STATUS_RANK[a.aggregate.status] - STATUS_RANK[b.aggregate.status]
  })[0]
}

export function GameFilteringResultsPage() {
  const { products, games, brands, compareIds, toggleCompare, toast } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { slug } = useParams()
  const rawGames = slug ?? params.get('games') ?? ''
  const gameSlugs = useMemo(() => rawGames.split(',').map((slug) => slug.trim()).filter(Boolean), [rawGames])
  const uniqueSlugs = useMemo(() => [...new Set(gameSlugs)], [gameSlugs])
  const selectedGames = useMemo(
    () => uniqueSlugs.map((slug) => games.find((game) => game.slug === slug)).filter((game): game is Game => Boolean(game)),
    [games, uniqueSlugs],
  )
  const invalidGames = uniqueSlugs.length === 0 || uniqueSlugs.length > 5 || uniqueSlugs.length !== gameSlugs.length || uniqueSlugs.some((slug) => !games.find((game) => game.slug === slug && game.active))

  const filters = useMemo(() => filtersFromParams(params), [params])
  const sort = (params.get('sort') as ResultSort) || 'best'
  const compatMode = (params.get('compat') as CompatMode) || 'minimum'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [sortOpen, setSortOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  usePageTitle(selectedGames.length ? `Laptop tương thích ${selectedGames.map((g) => g.name).join(', ')}` : 'Kết quả Game Finder')

  useEffect(() => {
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 300)
    return () => window.clearTimeout(timer)
  }, [params])

  const evaluated = useMemo<GameResultEntry[]>(() => {
    if (invalidGames || !selectedGames.length) return []
    const catalogFiltered = filterProducts(products, filters)
    return catalogFiltered
      .map((product) => {
        const evaluation = evaluateProductForGames(product, selectedGames)
        const displayVariants = evaluation.variants.filter((variant) => {
          if (filters.rams.length && !filters.rams.includes(variant.variant.ramGB)) return false
          if (filters.storages.length && !filters.storages.includes(variant.variant.storageGB)) return false
          if (variant.variant.price < filters.priceMin || variant.variant.price > filters.priceMax) return false
          if (compatMode === 'recommended') return variant.aggregate.status === 'MEETS_RECOMMENDED'
          if (compatMode === 'below') return variant.aggregate.status === 'BELOW_MINIMUM'
          if (compatMode === 'insufficient') return variant.aggregate.status === 'INSUFFICIENT_DATA'
          if (compatMode === 'all') return true
          return variant.aggregate.status === 'MEETS_RECOMMENDED' || variant.aggregate.status === 'MEETS_MINIMUM'
        })
        if (!displayVariants.length) return null
        const bestMatching = bestOfVariants(displayVariants)
        return {
          ...evaluation,
          displayVariants,
          bestMatching,
          bestMatchingStatus: bestMatching.aggregate.status,
        }
      })
      .filter((entry): entry is GameResultEntry => Boolean(entry))
  }, [compatMode, filters, invalidGames, products, selectedGames])

  const eligible = useMemo(() => {
    switch (compatMode) {
      case 'recommended':
        return evaluated.filter((entry) => entry.bestMatchingStatus === 'MEETS_RECOMMENDED')
      case 'below':
        return evaluated.filter((entry) => entry.bestMatchingStatus === 'BELOW_MINIMUM')
      case 'insufficient':
        return evaluated.filter((entry) => entry.bestMatchingStatus === 'INSUFFICIENT_DATA')
      case 'all':
        return evaluated
      default:
        return evaluated.filter((entry) => entry.bestMatchingStatus === 'MEETS_RECOMMENDED' || entry.bestMatchingStatus === 'MEETS_MINIMUM')
    }
  }, [compatMode, evaluated])

  const sorted = useMemo(() => {
    const list = [...eligible]
    switch (sort) {
      case 'price-asc':
        return list.sort((a, b) => a.bestMatching.variant.price - b.bestMatching.variant.price)
      case 'price-desc':
        return list.sort((a, b) => b.bestMatching.variant.price - a.bestMatching.variant.price)
      case 'name-asc':
        return list.sort((a, b) => a.product.name.localeCompare(b.product.name, 'vi'))
      case 'most':
        return list.sort((a, b) =>
          b.bestMatching.counts.minimumMetCount - a.bestMatching.counts.minimumMetCount ||
          b.bestMatching.counts.recommendedMetCount - a.bestMatching.counts.recommendedMetCount ||
          STATUS_RANK[a.bestMatchingStatus] - STATUS_RANK[b.bestMatchingStatus],
        )
      default:
        return list.sort((a, b) =>
          STATUS_RANK[a.bestMatchingStatus] - STATUS_RANK[b.bestMatchingStatus] ||
          b.bestMatching.counts.recommendedMetCount - a.bestMatching.counts.recommendedMetCount ||
          a.bestMatching.variant.price - b.bestMatching.variant.price,
        )
    }
  }, [eligible, sort])

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const filterCount = countActiveFilters(filters)
  const hasMinimumResults = useMemo(
    () => evaluated.some((entry) => entry.bestMatchingStatus === 'MEETS_RECOMMENDED' || entry.bestMatchingStatus === 'MEETS_MINIMUM'),
    [evaluated],
  )
  const storageData = selectedGames.filter((game) => game.minimum.storageGB)
  const totalStorage = storageData.reduce((sum, game) => sum + (game.minimum.storageGB ?? 0), 0)
  const missingStorage = selectedGames.length - storageData.length
  const changeGamesHref = `/game-filtering?games=${selectedGames.map((game) => game.slug).join(',')}`

  const navigateWith = (nextFilters: FilterState, extra: { sort?: ResultSort; page?: number; compat?: CompatMode } = {}) => {
    const next = filtersToParams(nextFilters)
    const nextSort = extra.sort ?? sort
    if (nextSort !== 'best') next.set('sort', nextSort)
    const nextCompat = extra.compat ?? compatMode
    if (nextCompat !== 'minimum') next.set('compat', nextCompat)
    const nextPage = extra.page ?? 1
    if (nextPage > 1) next.set('page', String(nextPage))
    navigate(`/games/${selectedGames.map((game) => game.slug).join(',') || slug}/compatible-laptops?${next.toString()}`)
  }

  const removeFilter = (key: keyof FilterState, value: string | number) => {
    if (key === 'priceMin' || key === 'priceMax') return
    const next: FilterState = {
      ...filters,
      [key]: (filters[key] as (string | number)[]).filter((item) => item !== value),
    } as FilterState
    navigateWith(next)
  }

  const clearFilters = () => {
    const next = filtersFromParams(new URLSearchParams())
    navigateWith(next)
  }

  const tags: { key: keyof FilterState; value: string | number; label: string }[] = []
  for (const [key, value] of Object.entries(filters)) {
    if (key === 'priceMin' || key === 'priceMax' || !Array.isArray(value)) continue
    for (const item of value) {
      tags.push({ key: key as keyof FilterState, value: item, label: filterTagLabel(key as keyof FilterState, item, (slug) => brands.find((b) => b.slug === slug)?.name ?? slug) })
    }
  }

  if (invalidGames) {
    return (
      <div className="container page-section">
        <EmptyState
          icon={<Gamepad2 size={32} />}
          title="Danh sách game không hợp lệ"
          description="Cần chọn từ 1 đến 5 game đang hoạt động, không trùng lặp. Vui lòng quay lại chọn game."
          action={<Link to={gameSlugs.length ? `/game-filtering?games=${gameSlugs.slice(0, 5).join(',')}` : '/game-filtering'} className="btn btn-primary">Chọn lại danh sách game</Link>}
        />
      </div>
    )
  }

  return (
    <div className="game-results-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Tìm laptop theo game', to: changeGamesHref }, { label: 'Kết quả tương thích' }]} />
        <div className="game-results-title">
          <div>
            <span className="eyebrow"><Gamepad2 size={13} /> Kết quả Game Finder</span>
            <h1>Laptop tương thích với {selectedGames.length} game</h1>
            <p>Đối chiếu từng ProductVariant với yêu cầu Minimum và Recommended của tất cả game đã chọn.</p>
          </div>
          <Link to={changeGamesHref} className="btn btn-outline"><ArrowLeft size={15} /> Thay đổi danh sách game</Link>
        </div>
        <div className="selected-games-strip">
          {selectedGames.map((game) => (
            <div key={game.id} className="selected-game-tag">
              <img src={game.cover} alt="" />
              <span><strong>{game.name}</strong><small>{game.minimum.gpu || 'Chưa rõ GPU'} · {game.minimum.ramGB ? `${game.minimum.ramGB}GB RAM` : 'Chưa rõ RAM'}</small></span>
            </div>
          ))}
        </div>
        <div className="game-storage-note">
          <HardDrive size={15} />
          <span>
            Tổng dung lượng cài đặt ước tính: <strong>{totalStorage ? `${totalStorage}GB` : 'Chưa có dữ liệu'}</strong>
            {missingStorage > 0 && ` · ${missingStorage}/${selectedGames.length} game thiếu dữ liệu Storage`}
          </span>
          <span className="muted">Chỉ là dung lượng cài đặt tham khảo, không phải dung lượng SSD còn trống.</span>
        </div>
      </div>

      <div className="container">
        <div className="compat-result-bar">
          <div className="compat-filter-chips">
            {([
              ['minimum', 'Đạt Minimum tất cả game'],
              ['recommended', 'Đạt Recommended tất cả game'],
              ['below', 'Dưới Minimum'],
            ] as [CompatMode, string][]).map(([mode, label]) => (
              <button key={mode} type="button" className={compatMode === mode ? 'active' : ''} onClick={() => navigateWith(filters, { compat: mode })}>
                {label}
              </button>
            ))}
          </div>
          <span className="compat-result-count">{sorted.length} laptop</span>
        </div>

        {(sort === 'most' || compatMode === 'all') && (
          <div className="most-mode-note">
            <Sparkles size={15} />
            <span>{sort === 'most' ? 'Đang xem laptop đáp ứng nhiều game nhất.' : 'Đang hiển thị cả laptop dưới Minimum hoặc chưa đủ dữ liệu.'}</span>
          </div>
        )}

        <div className="toolbar game-results-toolbar">
          <div className="result-line">Tìm thấy <strong>{sorted.length}</strong> kết quả</div>
          <div className="filter-tags">
            {tags.map((tag) => (
              <span key={`${tag.key}-${tag.value}`} className="filter-tag">
                <span className="filter-tag-group">{FILTER_KEY_LABEL[tag.key]}:</span>
                {tag.label}
                <button type="button" onClick={() => removeFilter(tag.key, tag.value)} aria-label={`Bỏ lọc ${tag.label}`}><X size={12} /></button>
              </span>
            ))}
            {(filters.priceMin > 0 || filters.priceMax < PRICE_MAX) && (
              <span className="filter-tag">
                <span className="filter-tag-group">Giá:</span>
                {formatPrice(filters.priceMin)} – {filters.priceMax < PRICE_MAX ? formatPrice(filters.priceMax) : 'Không giới hạn'}
                <button type="button" onClick={() => navigateWith({ ...filters, priceMin: 0, priceMax: PRICE_MAX })} aria-label="Bỏ lọc giá"><X size={12} /></button>
              </span>
            )}
            {filterCount > 0 && <button type="button" className="clear-tags" onClick={clearFilters}>Xóa tất cả</button>}
          </div>
          <div className="sort-wrap">
            <button type="button" className={`sort-btn ${sortOpen ? 'open' : ''}`} onClick={() => setSortOpen((v) => !v)}>
              {{ best: 'Mức tương thích', 'price-asc': 'Giá tăng dần', 'price-desc': 'Giá giảm dần', 'name-asc': 'Xếp A-Z', most: 'Nhiều game nhất' }[sort]} <ChevronDown size={15} />
            </button>
            {sortOpen && (
              <>
                <button type="button" className="sort-overlay" onClick={() => setSortOpen(false)} aria-label="Đóng" />
                <div className="sort-menu">
                  <div className="sort-head">Sắp xếp</div>
                  {([['best', 'Mức tương thích'], ['price-asc', 'Giá tăng dần'], ['price-desc', 'Giá giảm dần'], ['name-asc', 'Xếp A-Z'], ['most', 'Nhiều game nhất']] as [ResultSort, string][]).map(([key, label]) => (
                    <button key={key} type="button" className={sort === key ? 'active' : ''} onClick={() => { setSortOpen(false); navigateWith(filters, { sort: key }) }}>
                      {sort === key && <span>✓</span>} {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => document.querySelector<HTMLButtonElement>('.hamburger')?.click()}>
            Bộ lọc laptop {filterCount > 0 ? `(${filterCount})` : ''}
          </button>
        </div>

        {!loading && totalPages > 1 && (
          <div className="game-grid-foot game-grid-foot-top">
            <span>Trang {currentPage}/{totalPages}</span>
            <Pagination page={currentPage} totalPages={totalPages} onChange={(next) => { navigateWith(filters, { page: next }); window.scrollTo({ top: 200, behavior: 'smooth' }) }} />
          </div>
        )}

        {loading ? (
          <div className="product-grid" aria-busy="true">
            {Array.from({ length: 20 }).map((_, index) => <div key={index} className="skeleton-card" />)}
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={<SearchX size={32} />}
            title={hasMinimumResults ? 'Không có laptop phù hợp với bộ lọc hiện tại' : 'Không có laptop đáp ứng Minimum của tất cả game'}
            description={hasMinimumResults
              ? 'Hãy bỏ bớt bộ lọc hoặc chọn nhóm tương thích khác.'
              : 'Bạn có thể xem những laptop đáp ứng nhiều game nhất, kể cả khi chưa đạt Minimum ở một vài game.'}
            action={hasMinimumResults
              ? <button type="button" className="btn btn-primary" onClick={clearFilters}>Xóa bộ lọc</button>
              : <button type="button" className="btn btn-primary" onClick={() => navigateWith(filters, { compat: 'all', sort: 'most' })}>Xem laptop đáp ứng nhiều game nhất</button>}
          />
        ) : (
          <>
            <div className="product-grid game-compat-grid">
              {visible.map((entry) => (
                <GameCompatCard key={entry.product.id} entry={entry} games={selectedGames} compared={compareIds.includes(entry.product.id)} onCompare={() => {
                  if (!compareIds.includes(entry.product.id) && compareIds.length >= 4) {
                    toast('Chỉ có thể so sánh tối đa 4 sản phẩm.', 'error')
                    return
                  }
                  toggleCompare(entry.product.id)
                }} />
              ))}
            </div>
            <p className="grid-count">Hiển thị {visible.length} / {sorted.length} laptop · Trang {currentPage}/{totalPages}</p>
            <Pagination page={currentPage} totalPages={totalPages} onChange={(next) => { navigateWith(filters, { page: next }); window.scrollTo({ top: 200, behavior: 'smooth' }) }} />
          </>
        )}

        <p className="game-disclaimer">Kết quả đối chiếu dựa trên dữ liệu cấu hình tham chiếu và yêu cầu do nhà phát hành công bố. Hiệu năng thực tế còn phụ thuộc TGP, tản nhiệt, driver và thiết lập đồ họa.</p>
      </div>
    </div>
  )
}

function GameCompatCard({ entry, games, compared, onCompare }: { entry: GameResultEntry; games: Game[]; compared: boolean; onCompare: () => void }) {
  const best = entry.bestMatching
  const product = entry.product
  const href = `/products/${product.slug}?variant=${best.variant.id}&game=${games[0]?.slug ?? ''}`
  return (
    <article className="game-compat-card">
      <div className="game-compat-head">
        <StockBadge product={product} />
        <button type="button" className={`btn btn-ghost btn-sm compare-btn ${compared ? 'selected' : ''}`} onClick={onCompare}>
          {compared ? <Check size={13} /> : null} {compared ? 'Đã chọn' : 'So sánh'}
        </button>
      </div>
      <Link to={href} className="game-compat-media"><img src={product.images[0]} alt={product.name} loading="lazy" /></Link>
      <div className="product-brand">{product.brand} · Model: {product.model}</div>
      <Link to={href} className="game-compat-name">{product.name}</Link>
      <div className="game-compat-best">
        <span className={`compat-badge ${statusClass(best.aggregate.status)}`}>{COMPAT_LABEL[best.aggregate.status]}</span>
        <strong>{best.counts.minimumMetCount}/{best.counts.totalSelectedGames} game đạt tối thiểu</strong>
      </div>
      <div className="game-compat-games">
        {best.games.map(({ game, result }) => (
          <span key={game.id} className={`game-mini-result ${statusClass(result.status)}`} title={`${game.name}: ${COMPAT_LABEL[result.status]}`}>
            <img src={game.cover} alt="" />
            <i />
          </span>
        ))}
      </div>
      <div className="variant-compat-list">
        {entry.displayVariants.slice(0, 4).map((variant) => (
          <Link key={variant.variant.id} to={`/products/${product.slug}?variant=${variant.variant.id}&game=${games[0]?.slug ?? ''}`} className="variant-compat-row">
            <span>
              <strong>{variant.variant.name}</strong>
              <small>{variant.variant.ramGB}GB · {storageLabel(variant.variant.storageGB)} · {formatPrice(variant.variant.price)}</small>
            </span>
            <em className={`compat-badge ${statusClass(variant.aggregate.status)}`}>{COMPAT_LABEL[variant.aggregate.status]}</em>
          </Link>
        ))}
      </div>
      <div className="game-compat-foot">
        <div><small>Giá cấu hình tốt nhất</small><strong>{formatPrice(best.variant.price)}</strong></div>
        <Link to={href} className="btn btn-primary btn-sm">Xem chi tiết</Link>
      </div>
      <div className="game-compat-category">{CATEGORY_LABEL[product.category]}</div>
    </article>
  )
}
