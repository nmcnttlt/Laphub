import { Check, Gamepad2, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Pagination } from '../components/Pagination'
import { formatCompact } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { normalizeText } from '../lib/format'
import { useApp } from '../store/AppContext'
import type { Game } from '../types'

const PAGE_SIZE = 20
const MAX_GAMES = 5

export function GameFilteringPage() {
  usePageTitle('Tìm laptop theo game')
  const { games } = useApp()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const initialGames = (params.get('games') || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() => {
    const valid = initialGames.filter((slug, index) => initialGames.indexOf(slug) === index)
    return valid.slice(0, MAX_GAMES)
  })
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [loading, setLoading] = useState(false)
  const [footerVisible, setFooterVisible] = useState(false)
  const pageParam = params.get('page') ?? ''

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 280)
    return () => window.clearTimeout(timer)
  }, [debounced, pageParam])

  useEffect(() => {
    document.body.classList.add('game-filtering-open')
    const footer = document.querySelector('.site-footer')
    if (!footer) return () => document.body.classList.remove('game-filtering-open')
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting), { rootMargin: '0px 0px -20px' })
    observer.observe(footer)
    return () => {
      observer.disconnect()
      document.body.classList.remove('game-filtering-open')
    }
  }, [])

  const activeGames = useMemo(
    () => games.filter((game) => game.active).sort((a, b) => b.popularity - a.popularity),
    [games],
  )

  const filteredGames = useMemo(() => {
    if (!debounced) return activeGames
    const q = normalizeText(debounced)
    return activeGames.filter((game) => normalizeText(game.name).includes(q))
  }, [activeGames, debounced])

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE))
  const requestedPage = Math.max(1, Number(pageParam) || 1)
  const currentPage = Math.min(requestedPage, totalPages)
  const visibleGames = filteredGames.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selectedGames = selectedSlugs
    .map((slug) => activeGames.find((game) => game.slug === slug))
    .filter((game): game is Game => Boolean(game))
  const atLimit = selectedGames.length >= MAX_GAMES

  const changePage = (next: number) => {
    const nextParams = new URLSearchParams(params)
    if (next <= 1) nextParams.delete('page')
    else nextParams.set('page', String(next))
    setParams(nextParams)
    window.scrollTo({ top: 220, behavior: 'smooth' })
  }

  const resetPageParam = () => {
    if (!params.has('page')) return
    const nextParams = new URLSearchParams(params)
    nextParams.delete('page')
    setParams(nextParams, { replace: true })
  }

  const toggleGame = (game: Game) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(game.slug)) return prev.filter((slug) => slug !== game.slug)
      if (prev.length >= MAX_GAMES) return prev
      return [...prev, game.slug]
    })
  }

  const startSearch = () => {
    if (!selectedGames.length) return
    navigate(`/games/${selectedGames.map((game) => game.slug).join(',')}/compatible-laptops`)
  }

  return (
    <div className={`game-filtering-page ${footerVisible ? 'footer-visible' : ''}`}>
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Tìm laptop theo game' }]} />
        <div className="game-filtering-intro">
          <span className="eyebrow"><Gamepad2 size={13} /> Game Finder</span>
          <h1>Tìm laptop theo game</h1>
          <p>Chọn từ 1 đến 5 tựa game bạn muốn chơi. LapHub sẽ đối chiếu cấu hình từng phiên bản laptop với yêu cầu của tất cả game đã chọn.</p>
        </div>
        <div className="game-list-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); resetPageParam() }}
            placeholder="Tìm kiếm tên game..."
            aria-label="Tìm kiếm game theo tên"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); resetPageParam() }} aria-label="Xóa từ khóa game">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="container game-grid-section">
        <div className="game-grid-head">
          <h2>Danh sách game</h2>
          <span>{filteredGames.length} tựa game {debounced ? `khớp “${debounced}”` : 'đang hoạt động'}</span>
        </div>

        {!loading && totalPages > 1 && (
          <div className="game-grid-foot game-grid-foot-top">
            <span>Trang {currentPage}/{totalPages}</span>
            <Pagination page={currentPage} totalPages={totalPages} onChange={changePage} />
          </div>
        )}

        {loading ? (
          <div className="game-selection-grid" aria-busy="true">
            {Array.from({ length: 8 }).map((_, index) => <div key={index} className="game-card-skeleton" />)}
          </div>
        ) : activeGames.length === 0 ? (
          <EmptyState icon={<Gamepad2 size={32} />} title="Danh sách game hiện chưa có dữ liệu" description="ADMIN chưa thêm tựa game nào vào Game Finder. Vui lòng quay lại sau." />
        ) : filteredGames.length === 0 ? (
          <EmptyState
            icon={<Search size={30} />}
            title="Không tìm thấy game phù hợp"
            description={`Không có tựa game nào khớp với “${debounced}”.`}
            action={<button type="button" className="btn btn-primary" onClick={() => { setQuery(''); resetPageParam() }}>Xóa từ khóa</button>}
          />
        ) : (
          <>
            <div className="game-selection-grid">
              {visibleGames.map((game) => {
                const selected = selectedSlugs.includes(game.slug)
                const disabled = atLimit && !selected
                return (
                  <button
                    key={game.id}
                    type="button"
                    className={`game-card ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}
                    onClick={() => !disabled && toggleGame(game)}
                    aria-pressed={selected}
                    aria-label={`${selected ? 'Bỏ chọn' : 'Chọn'} game ${game.name}`}
                  >
                    <img src={game.cover} alt="" loading="lazy" />
                    <span className="game-card-name">{game.name}</span>
                    <span className="game-card-check">{selected ? <Check size={15} /> : null}</span>
                    {disabled && <span className="game-card-limit">Đã đủ 5 game</span>}
                  </button>
                )
              })}
            </div>
            <div className="game-grid-foot">
              <span>{formatCompact(filteredGames.length)} game</span>
              <Pagination page={currentPage} totalPages={totalPages} onChange={changePage} />
            </div>
          </>
        )}
      </div>

      <div className={`game-selection-tray ${footerVisible ? 'at-footer' : ''}`}>
        <div className="container game-tray-inner">
          <div className="game-tray-head">
            <strong>Đã chọn {selectedGames.length}/{MAX_GAMES} game</strong>
            {selectedGames.length > 0 && <button type="button" onClick={() => setSelectedSlugs([])}>Xóa tất cả</button>}
          </div>
          <div className="game-tray-chips">
            {selectedGames.map((game) => (
              <span key={game.id} className="game-tray-chip">
                <img src={game.cover} alt="" />
                {game.name}
                <button type="button" onClick={() => toggleGame(game)} aria-label={`Bỏ chọn ${game.name}`}><X size={12} /></button>
              </span>
            ))}
            {selectedGames.length === 0 && <span className="game-tray-empty">Chọn ít nhất 1 game để bắt đầu tìm laptop.</span>}
            {selectedGames.length < MAX_GAMES && <span className="game-tray-slots">Còn {MAX_GAMES - selectedGames.length} vị trí</span>}
          </div>
          <button type="button" className="btn btn-primary game-tray-cta" disabled={selectedGames.length === 0} onClick={startSearch}>
            <Search size={16} /> Tìm laptop tương thích
          </button>
          <Link to="/products" className="game-tray-skip">Tiếp tục mua sắm</Link>
        </div>
      </div>
    </div>
  )
}
