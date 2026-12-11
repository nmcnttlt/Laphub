import {
  ArrowRight,
  Bell,
  ChevronDown,
  Gift,
  Gamepad2,
  Home,
  Info,
  LogOut,
  Mail,
  Menu,
  Moon,
  Package,
  Search,
  ShoppingCart,
  Sparkles,
  Sun,
  Tag,
  User,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { activeCategoryGroups, formatPrice, initials, ORDER_STATUS_LABEL } from '../lib/format'
import { filtersFromParams } from '../lib/filters'
import { countActiveFilters, searchProducts } from '../lib/search'
import { useApp } from '../store/AppContext'
import { useClickOutside } from '../lib/hooks'
import { Logo } from './Logo'
import { NeedsQuizModal } from './NeedsQuiz'

const NOTIFICATION_ICON = {
  promotion: Gift,
  system: Info,
  order: Package,
  price: Tag,
}

export function Header({ onOpenFilters, filterOpen = false }: { onOpenFilters: () => void; filterOpen?: boolean }) {
  const {
    products,
    settings,
    categories,
    user,
    isAdmin,
    isStaff,
    notifications,
    unreadNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    cartCount,
    logout,
    theme,
    setTheme,
    toast,
  } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const params = new URLSearchParams(location.search)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [quizOpen, setQuizOpen] = useState(false)

  const searchRef = useClickOutside<HTMLDivElement>(() => setSuggestOpen(false))
  const mobileSearchRef = useClickOutside<HTMLDivElement>(() => setMobileOpen(false), mobileOpen)
  const notifRef = useClickOutside<HTMLDivElement>(() => setNotifOpen(false), notifOpen)
  const accountRef = useClickOutside<HTMLDivElement>(() => setAccountOpen(false), accountOpen)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const searchMatches = useMemo(
    () => (debouncedQuery.length >= 2 ? searchProducts(products, debouncedQuery, products.length) : []),
    [debouncedQuery, products],
  )
  const suggestions = searchMatches.slice(0, 5)
  const visibleCategoryGroups = activeCategoryGroups(categories)

  const activeFilterCount = useMemo(() => {
    const isGameResults = /^\/games\/[^/]+\/compatible-laptops$/.test(location.pathname)
    if (location.pathname !== '/products' && !isGameResults) return 0
    return countActiveFilters(filtersFromParams(new URLSearchParams(location.search)))
  }, [location.pathname, location.search])

  const currentProductCategory = useMemo(() => {
    const match = location.pathname.match(/^\/products\/([^/]+)$/)
    if (!match) return null
    const slug = decodeURIComponent(match[1])
    return products.find((product) => product.slug === slug)?.category ?? null
  }, [location.pathname, products])

  const activeCategories = useMemo(() => {
    const fromUrl = new URLSearchParams(location.search).getAll('category').flatMap((value) => value.split(',')).filter(Boolean)
    if (fromUrl.length) return new Set(fromUrl)
    return new Set(currentProductCategory ? [currentProductCategory] : [])
  }, [currentProductCategory, location.search])

  const isCategoryActive = (value: string) => value.split(',').some((category) => activeCategories.has(category))
  const isPromoActive = location.pathname === '/products' && params.get('promo') === '1'

  const closeSearch = () => {
    setSuggestOpen(false)
    setMobileOpen(false)
    inputRef.current?.blur()
  }

  const submitSearch = () => {
    if (!query.trim()) return
    navigate(`/products?q=${encodeURIComponent(query.trim())}`)
    closeSearch()
  }

  const openGameFinder = () => {
    navigate('/game-filtering')
    setSuggestOpen(false)
    setMobileOpen(false)
  }

  const clearSearch = () => {
    setQuery('')
    setDebouncedQuery('')
    inputRef.current?.focus()
  }

  const searchDropdown = (
    <div className="search-suggest" role="listbox">
      {debouncedQuery.length < 2 ? (
        <div className="search-hint">
          <div className="suggest-head">Tìm kiếm laptop</div>
          <p>Nhập tên laptop, thương hiệu, model hoặc CPU/GPU để xem gợi ý.</p>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="suggest-empty">Không tìm thấy sản phẩm phù hợp</div>
      ) : (
        <>
          <div className="suggest-head">Kết quả tìm kiếm</div>
          {suggestions.map((p) => (
            <Link key={p.id} to={`/products/${p.slug}`} className="suggest-item" onClick={closeSearch}>
              <img src={p.images[0]} alt="" />
              <span>
                <strong>{p.name}</strong>
                <small>{p.cpu.model} · {p.gpu.model}</small>
              </span>
              <em>{formatPrice(p.price)}</em>
            </Link>
          ))}
          <button type="button" className="suggest-all" onClick={submitSearch}>
            Xem tất cả {searchMatches.length} kết quả cho “{debouncedQuery}”
          </button>
        </>
      )}
      <button type="button" className="game-finder-entry" onClick={openGameFinder}>
        <span className="gf-icon"><Gamepad2 size={22} /></span>
        <span>
          <strong>GAME FINDER</strong>
          <small>Tìm laptop dựa trên những game bạn chơi</small>
        </span>
        <ArrowRight size={17} />
      </button>
    </div>
  )

  return (
    <header className="site-header">
      <div className="header-brand">
        <div className="container header-brand-inner">
          <Logo />
          <span className="brand-tagline">Your Laptop. Your Choice.</span>
          <div className="brand-utility">
            <a href={`tel:${settings.hotline.replace(/\s/g, '')}`} className="brand-hotline"><span>Hotline</span> {settings.hotline}</a>
            <span className="dot-divider header-theme-divider" />
            <div className="header-theme-switch" role="group" aria-label="Giao diện sáng tối">
              <button type="button" className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')} title="Giao diện sáng" aria-label="Giao diện sáng">
                <Sun size={14} />
              </button>
              <button type="button" className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')} title="Giao diện tối" aria-label="Giao diện tối">
                <Moon size={14} />
              </button>
            </div>
            {(isAdmin || isStaff) && (
              <>
                <span className="dot-divider" />
                <Link to="/admin" className="admin-top-link">Quản trị</Link>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="header-main">
        <div className="container header-main-inner">
          <button
            type="button"
            className={`icon-btn hamburger ${filterOpen ? 'is-open' : ''}`}
            onClick={onOpenFilters}
            aria-label="Mở bộ lọc sản phẩm"
          >
            {filterOpen ? <X size={22} /> : <Menu size={22} />}
            {activeFilterCount > 0 && <span className="filter-count-badge">{activeFilterCount}</span>}
          </button>
          <Link to="/" className="icon-btn home-btn" aria-label="Trang chủ" title="Trang chủ">
            <Home size={20} />
          </Link>

          <div className="search-shell" ref={searchRef}>
            <div className="search-box">
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setSuggestOpen(true)
                }}
                onFocus={() => setSuggestOpen(true)}
                onClick={() => setSuggestOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitSearch()
                  if (e.key === 'Escape') closeSearch()
                }}
                placeholder="Tìm kiếm laptop, thương hiệu, model..."
                aria-label="Tìm kiếm laptop"
              />
              {query && (
                <button type="button" className="search-clear" onClick={clearSearch} aria-label="Xóa từ khóa">
                  <X size={15} />
                </button>
              )}
              <button type="button" className="search-submit" onClick={submitSearch} aria-label="Tìm kiếm">
                <Search size={18} />
              </button>
            </div>
            {suggestOpen && searchDropdown}
          </div>

          <div className="header-actions">
            <div className="action-wrap" ref={notifRef}>
              <button
                type="button"
                className={`icon-btn header-icon ${notifOpen ? 'active' : ''}`}
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Thông báo"
                title="Thông báo"
              >
                <Bell size={20} />
                {unreadNotifications > 0 && <span className="badge-dot">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>}
              </button>
              {notifOpen && (
                <div className="dropdown notif-dropdown">
                  <div className="dropdown-head">
                    <strong>Thông báo</strong>
                    <button type="button" onClick={markAllNotificationsRead}>Đánh dấu đã đọc</button>
                  </div>
                  <div className="notif-list">
                    {notifications.slice(0, 8).map((n) => {
                      const Icon = NOTIFICATION_ICON[n.type]
                      const content = (
                        <>
                          <span className={`notif-icon ${n.type}`}><Icon size={15} /></span>
                          <span className="notif-text">
                            <strong>{n.title}</strong>
                            <small>{n.body}</small>
                            <em>{new Date(n.createdAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</em>
                          </span>
                        </>
                      )
                      return n.href ? (
                        <Link key={n.id} to={n.href} className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => { markNotificationRead(n.id); setNotifOpen(false) }}>
                          {content}
                        </Link>
                      ) : (
                        <button key={n.id} type="button" className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => markNotificationRead(n.id)}>
                          {content}
                        </button>
                      )
                    })}
                    {notifications.length === 0 && <div className="suggest-empty">Bạn chưa có thông báo nào.</div>}
                  </div>
                </div>
              )}
            </div>

            <Link to="/cart" className="icon-btn header-icon cart-icon" aria-label="Giỏ hàng" title="Giỏ hàng">
              <ShoppingCart size={20} />
              {cartCount > 0 && <span className="badge-count">{cartCount > 99 ? '99+' : cartCount}</span>}
            </Link>

            <div className="action-wrap account-wrap" ref={accountRef}>
              {user ? (
                <button type="button" className={`account-btn ${accountOpen ? 'active' : ''}`} onClick={() => setAccountOpen((v) => !v)}>
                  <span className="avatar">{initials(user.username)}</span>
                  <span className="account-name">{user.username}</span>
                  <ChevronDown size={14} />
                </button>
              ) : (
                <div className="auth-buttons">
                  <Link to="/auth?tab=login" className="btn btn-ghost btn-sm">Đăng nhập</Link>
                  <Link to="/auth?tab=register" className="btn btn-primary btn-sm">Đăng ký</Link>
                </div>
              )}
              {user && accountOpen && (
                <div className="dropdown account-dropdown">
                  <div className="account-head">
                    <span className="avatar lg">{initials(user.username)}</span>
                    <div>
                      <strong>{user.username}</strong>
                      <small>{user.email}</small>
                    </div>
                  </div>
                  <Link to="/profile?tab=info" onClick={() => setAccountOpen(false)}><User size={15} /> Hồ sơ cá nhân</Link>
                  <Link to="/profile?tab=orders" onClick={() => setAccountOpen(false)}><Package size={15} /> Đơn hàng của tôi</Link>
                  <Link to="/profile?tab=security" onClick={() => setAccountOpen(false)}><Mail size={15} /> Bảo mật tài khoản</Link>
                  {(isAdmin || isStaff) && <Link to="/admin" onClick={() => setAccountOpen(false)}><Sparkles size={15} /> Trang quản trị</Link>}
                  <button type="button" className="dropdown-logout" onClick={() => { logout(); setAccountOpen(false); navigate('/'); toast('Đã đăng xuất khỏi tài khoản.', 'info') }}>
                    <LogOut size={15} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>

            {!user && (
              <Link to="/auth?tab=login" className="icon-btn header-icon mobile-account" aria-label="Đăng nhập" title="Đăng nhập">
                <User size={20} />
              </Link>
            )}
          </div>

          <div className="mobile-search-shell" ref={mobileSearchRef}>
            <button
              type="button"
              className="icon-btn mobile-search-toggle"
              onClick={() => { setMobileOpen((v) => !v); setTimeout(() => inputRef.current?.focus(), 60) }}
              aria-label="Mở tìm kiếm"
            >
              {mobileOpen ? <X size={21} /> : <Search size={21} />}
            </button>
            {mobileOpen && (
              <div className="mobile-search">
                <div className="search-box">
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setSuggestOpen(true) }}
                    onKeyDown={(e) => e.key === 'Enter' && submitSearch()}
                    placeholder="Tìm kiếm laptop, thương hiệu, model..."
                    aria-label="Tìm kiếm laptop"
                  />
                  {query && <button type="button" className="search-clear" onClick={clearSearch} aria-label="Xóa từ khóa"><X size={15} /></button>}
                  <button type="button" className="search-submit" onClick={submitSearch} aria-label="Tìm kiếm"><Search size={18} /></button>
                </div>
                {searchDropdown}
              </div>
            )}
          </div>
        </div>
      </div>

      <nav className="header-cats" aria-label="Danh mục sản phẩm">
        <div className="container header-cats-inner">
          <Link to="/products?promo=1" className={`cat-link promo ${isPromoActive ? 'active' : ''}`}>
            Khuyến mãi
          </Link>
          {visibleCategoryGroups.map((cat) => (
            <Link
              key={cat.value}
              to={`/products?category=${cat.value}`}
              className={`cat-link ${isCategoryActive(cat.value) ? 'active' : ''}`}
            >
              {cat.short}
            </Link>
          ))}
          <Link to="/products" className={`cat-link all ${!params.get('category') && !isPromoActive && location.pathname === '/products' ? 'active' : ''}`}>
            Tất cả laptop
          </Link>
          <span className="cat-spacer" />
          <button type="button" className="cat-quiz-btn" onClick={() => setQuizOpen(true)}>
            <Sparkles size={14} /> Tư vấn chọn máy
          </button>
        </div>
      </nav>
      {quizOpen && <NeedsQuizModal open onClose={() => setQuizOpen(false)} />}
    </header>
  )
}

export function CompactHeader({ backTo = '/', backLabel = 'Quay lại cửa hàng', title }: { backTo?: string; backLabel?: string; title?: string }) {
  return (
    <header className="compact-header">
      <div className="container compact-header-inner">
        <Logo />
        {title && <span className="compact-title">{title}</span>}
        <Link to={backTo} className="compact-back">
          ‹ {backLabel}
        </Link>
      </div>
    </header>
  )
}

export function OrderStatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status.toLowerCase()}`}>{ORDER_STATUS_LABEL[status] ?? status}</span>
}
