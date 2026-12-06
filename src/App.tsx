import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthPage } from './pages/AuthPage'
import { CartPage } from './pages/CartPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { GameFilteringPage } from './pages/GameFilteringPage'
import { GameFilteringResultsPage } from './pages/GameFilteringResultsPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrderSuccessPage } from './pages/OrderSuccessPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { ProductsPage } from './pages/ProductsPage'
import { ProfilePage } from './pages/ProfilePage'
import { SetupAddressPage } from './pages/SetupAddressPage'
import { AppProvider } from './store/AppContext'

const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })))
const ComparePage = lazy(() => import('./pages/ComparePage').then((module) => ({ default: module.ComparePage })))
const CookiePolicyPage = lazy(() => import('./pages/CookiePolicyPage').then((module) => ({ default: module.CookiePolicyPage })))
const StaffInvitePage = lazy(() => import('./pages/StaffInvitePage').then((module) => ({ default: module.StaffInvitePage })))
const PaymentConfirmPage = lazy(() => import('./pages/PaymentConfirmPage').then((module) => ({ default: module.PaymentConfirmPage })))

function GameFinderLegacyResultsRedirect() {
  const [params] = useSearchParams()
  const games = (params.get('games') ?? '').split(',').map((slug) => slug.trim()).filter(Boolean)
  if (!games.length) return <Navigate to="/game-filtering" replace />
  return <Navigate to={`/games/${games.join(',')}/compatible-laptops`} replace />
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<div className="route-loading">Đang tải trang…</div>}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="products" element={<ProductsPage />} />
              <Route path="products/:slug" element={<ProductDetailPage />} />
              <Route path="game-filtering" element={<GameFilteringPage />} />
              <Route path="game-filtering/results" element={<GameFinderLegacyResultsRedirect />} />
              <Route path="games/:slug/compatible-laptops" element={<GameFilteringResultsPage />} />
              <Route path="compare" element={<ComparePage />} />
              <Route path="cookie-policy" element={<CookiePolicyPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="profile/orders/:id" element={<ProfilePage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/setup-address" element={<SetupAddressPage />} />
            <Route path="/staff-invite/:token" element={<StaffInvitePage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/success/:orderCode" element={<OrderSuccessPage />} />
            <Route path="/payment-confirm/:orderCode" element={<PaymentConfirmPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  )
}
