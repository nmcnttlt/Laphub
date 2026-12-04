import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ChatWidget } from './ChatWidget'
import { CompareTray } from './CompareTray'
import { FilterDrawer } from './FilterDrawer'
import { Footer } from './Footer'
import { Header } from './Header'
import { ToastHost } from './ToastHost'

export function Layout() {
  const [filterOpen, setFilterOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setFilterOpen(false)
  }, [location.pathname])

  return (
    <div className="app-shell">
      <Header onOpenFilters={() => setFilterOpen(true)} filterOpen={filterOpen} />
      <main className="site-main">
        <Outlet />
      </main>
      <Footer />
      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)} />
      <CompareTray />
      <ChatWidget />
      <ToastHost />
    </div>
  )
}
