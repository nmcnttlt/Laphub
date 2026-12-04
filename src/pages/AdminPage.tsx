import {
  Ban,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Copy,
  Gamepad2,
  History,
  Inbox,
  LayoutDashboard,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Tags,
  UserCog,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '../components/Breadcrumb'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { OrderStatusPill } from '../components/Header'
import { Pagination } from '../components/Pagination'
import { CATEGORY_GROUPS, CATEGORY_LABEL, formatCompact, formatDate, formatDateTime, formatPrice, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, storageLabel } from '../lib/format'
import { usePageTitle } from '../lib/hooks'
import { useApp, type ProductStatus } from '../store/AppContext'
import { stockState } from '../lib/search'
import type { Game, Order, Product } from '../types'

type AdminTab = 'dashboard' | 'products' | 'orders' | 'support' | 'inventory' | 'users' | 'games' | 'catalog' | 'audit' | 'settings'

const NAV: { id: AdminTab; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'orders', label: 'Đơn hàng', icon: ClipboardList },
  { id: 'support', label: 'Hỗ trợ khách hàng', icon: MessageCircle },
  { id: 'inventory', label: 'Tồn kho', icon: Boxes },
  { id: 'users', label: 'Người dùng', icon: Users },
  { id: 'games', label: 'Game Finder', icon: Gamepad2, adminOnly: true },
  { id: 'catalog', label: 'Danh mục & Brand', icon: Tags, adminOnly: true },
  { id: 'audit', label: 'Audit log', icon: History },
  { id: 'settings', label: 'Cấu hình', icon: Settings },
]

const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  PUBLISHED: 'Đang bán',
  DRAFT: 'Bản nháp',
  DISABLED: 'Tạm ngưng',
  ARCHIVED: 'Lưu trữ',
}

const CONVERSATION_STATUS_LABEL: Record<'OPEN' | 'ASSIGNED' | 'CLOSED', string> = {
  OPEN: 'Đang mở',
  ASSIGNED: 'Đã phân công',
  CLOSED: 'Đã đóng',
}

const FLOW: Order['status'][] = ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPING', 'COMPLETED']

function nextStatus(status: Order['status']): Order['status'] | null {
  const index = FLOW.indexOf(status)
  if (index < 0 || index >= FLOW.length - 1) return null
  return FLOW[index + 1]
}

export function AdminPage() {
  const {
    user, isAdmin, orders, allProducts, users, games, productStatus, setProductStatus, setVariantStatus, adjustStock, getVariantStock, getStock,
    updateOrderStatus, updateShipmentStatus, assignOrderStaff, markOrderPaid, confirmCodPayment, completeRefund, cancelOrder, updateGame, toggleGameActive, toast,
    allBrands, allCategories, updateBrand, updateCategory, settings, updateSettings, auditLogs, stockMovements,
    staffInvitations, inviteStaff, revokeStaffInvitation, setUserStatus, logAudit, createGame,
    chatConversations, conversationMessages, sendStaffReply, setConversationStatus, assignConversation, markConversationRead, staffChatUnread,
  } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const initialTab = (NAV.find((n) => n.id === params.get('tab'))?.id ?? 'dashboard') as AdminTab
  const [tab, setTab] = useState<AdminTab>(initialTab)
  const [todayLabel] = useState(() => new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }))
  usePageTitle('Quản trị LapHub')

  useEffect(() => {
    if (!user) navigate(`/auth?tab=login&returnUrl=${encodeURIComponent(location.pathname + location.search)}`, { replace: true })
  }, [user, navigate, location.pathname, location.search])

  useEffect(() => {
    setTab((NAV.find((n) => n.id === params.get('tab'))?.id ?? 'dashboard') as AdminTab)
  }, [params])

  const [productSearch, setProductSearch] = useState('')
  const [productFilter, setProductFilter] = useState<'all' | ProductStatus>('all')
  const [productBrand, setProductBrand] = useState('all')
  const [productCategory, setProductCategory] = useState('all')
  const [productSort, setProductSort] = useState('default')
  const [productPage, setProductPage] = useState(1)
  const [stockTarget, setStockTarget] = useState<Product | null>(null)
  const [stockDelta, setStockDelta] = useState(10)
  const [stockReason, setStockReason] = useState('')

  const [orderSearch, setOrderSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState<'all' | Order['status']>('all')
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | Order['paymentStatus']>('all')
  const [orderFrom, setOrderFrom] = useState('')
  const [orderTo, setOrderTo] = useState('')
  const [orderPage, setOrderPage] = useState(1)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [staffReply, setStaffReply] = useState('')

  const [inventorySearch, setInventorySearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [movementSearch, setMovementSearch] = useState('')

  const [userSearch, setUserSearch] = useState('')
  const [userKind, setUserKind] = useState<'customers' | 'staff' | 'invitations'>('customers')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteResult, setInviteResult] = useState<string>('')
  const [auditSearch, setAuditSearch] = useState('')
  const [auditAction, setAuditAction] = useState('all')
  const [gameSearch, setGameSearch] = useState('')
  const [gameTarget, setGameTarget] = useState<Game | null>(null)
  const [gameCreateOpen, setGameCreateOpen] = useState(false)
  const [gameForm, setGameForm] = useState({
    name: '', slug: '', cover: '', developer: '', publisher: '', storeUrl: '', steamAppId: '', active: true,
    cpu: '', gpu: '', ramGB: '', storageGB: '', recCpu: '', recGpu: '', recRamGB: '', recStorageGB: '',
    source: '', verifiedAt: '',
  })
  const [settingsForm, setSettingsForm] = useState(settings)

  useEffect(() => {
    setSettingsForm(settings)
  }, [settings])

  useEffect(() => {
    setOrderPage(1)
  }, [orderSearch, orderFilter, orderPaymentFilter, orderFrom, orderTo])

  const changeTab = (next: AdminTab) => {
    setTab(next)
    navigate(`/admin?tab=${next}`)
  }

  const roleOrders = useMemo(
    () => (user?.role === 'STAFF' ? orders.filter((order) => order.shipment?.assignedStaffId === user.id) : orders),
    [orders, user],
  )
  const revenueOrders = roleOrders.filter((o) => o.paymentStatus === 'PAID' || o.paymentStatus === 'REFUND_PENDING')
  const refundedTotal = roleOrders.filter((o) => o.paymentStatus === 'REFUNDED').reduce((sum, o) => sum + o.total, 0)
  const revenue = revenueOrders.reduce((sum, o) => sum + o.total, 0)
  const pendingOrders = roleOrders.filter((o) => ['PENDING_PAYMENT', 'CONFIRMED'].includes(o.status)).length
  const lowStock = allProducts.filter((p) => p.stock <= settings.lowStockThreshold).length
  const customers = users.filter((u) => u.role === 'CUSTOMER').length
  const codUncollected = roleOrders.filter((o) => o.paymentMethod === 'COD' && o.status === 'COMPLETED' && o.paymentStatus === 'UNPAID')
  const selectedOrder = roleOrders.find((o) => o.id === selectedOrderId) ?? null

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    date.setHours(0, 0, 0, 0)
    const next = new Date(date)
    next.setDate(next.getDate() + 1)
    const dayOrders = roleOrders.filter((o) => {
      const created = new Date(o.createdAt)
      return created >= date && created < next && (o.paymentStatus === 'PAID' || o.paymentStatus === 'REFUND_PENDING')
    })
    return {
      label: date.toLocaleDateString('vi-VN', { weekday: 'short' }),
      date: `${date.getDate()}/${date.getMonth() + 1}`,
      revenue: dayOrders.reduce((sum, o) => sum + o.total, 0),
      count: dayOrders.length,
    }
  })
  const maxDayRevenue = Math.max(...days.map((d) => d.revenue), 1)

  const filteredProducts = useMemo(() => {
    const list = allProducts.filter((p) => {
      if (productSearch && !p.name.toLowerCase().includes(productSearch.toLowerCase())) return false
      if (productFilter !== 'all' && productStatus(p.id) !== productFilter) return false
      if (productBrand !== 'all' && p.brandSlug !== productBrand) return false
      if (productCategory !== 'all') {
        const group = CATEGORY_GROUPS.find((item) => item.value === productCategory)
        if (!group || !p.categories.some((category) => (group.slugs as readonly string[]).includes(category))) return false
      }
      return true
    })
    switch (productSort) {
      case 'name':
        return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      case 'price-asc':
        return list.sort((a, b) => a.price - b.price)
      case 'price-desc':
        return list.sort((a, b) => b.price - a.price)
      default:
        return list
    }
  }, [allProducts, productSearch, productFilter, productBrand, productCategory, productSort, productStatus])
  const productPages = Math.max(1, Math.ceil(filteredProducts.length / 15))
  const visibleProducts = filteredProducts.slice((Math.min(productPage, productPages) - 1) * 15, Math.min(productPage, productPages) * 15)

  const filteredOrders = useMemo(
    () => roleOrders.filter((o) => {
      const search = orderSearch.toLowerCase()
      const matchSearch = !orderSearch || [o.code, o.recipientName, o.email, o.phone].join(' ').toLowerCase().includes(search)
      const matchPayment = orderPaymentFilter === 'all' || o.paymentStatus === orderPaymentFilter
      const created = new Date(o.createdAt)
      const matchFrom = !orderFrom || created >= new Date(`${orderFrom}T00:00:00`)
      const matchTo = !orderTo || created <= new Date(`${orderTo}T23:59:59`)
      return matchSearch && matchPayment && matchFrom && matchTo && (orderFilter === 'all' || o.status === orderFilter)
    }),
    [roleOrders, orderSearch, orderFilter, orderPaymentFilter, orderFrom, orderTo],
  )
  const orderPages = Math.max(1, Math.ceil(filteredOrders.length / 15))
  const visibleOrders = filteredOrders.slice((Math.min(orderPage, orderPages) - 1) * 15, Math.min(orderPage, orderPages) * 15)

  const inventoryList = useMemo(
    () => allProducts.filter((p) => (!inventorySearch || p.name.toLowerCase().includes(inventorySearch.toLowerCase())) && (!lowOnly || p.stock <= settings.lowStockThreshold)),
    [allProducts, inventorySearch, lowOnly, settings.lowStockThreshold],
  )
  const filteredMovements = useMemo(
    () => stockMovements.filter((m) => !movementSearch || `${m.productName} ${m.sku ?? ''} ${m.reason}`.toLowerCase().includes(movementSearch.toLowerCase())).slice(0, 40),
    [movementSearch, stockMovements],
  )

  const filteredUsers = useMemo(
    () => users.filter((u) => {
      const matchesSearch = !userSearch || `${u.username} ${u.fullName} ${u.email} ${u.phone}`.toLowerCase().includes(userSearch.toLowerCase())
      if (!matchesSearch) return false
      if (userKind === 'customers') return u.role === 'CUSTOMER'
      if (userKind === 'staff') return u.role === 'STAFF' || u.role === 'ADMIN'
      return false
    }),
    [users, userSearch, userKind],
  )

  const filteredGames = useMemo(
    () => games.filter((g) => !gameSearch || `${g.name} ${g.slug} ${g.developer ?? ''}`.toLowerCase().includes(gameSearch.toLowerCase())),
    [games, gameSearch],
  )

  const filteredAuditLogs = useMemo(
    () => auditLogs.filter((log) => {
      const matchesSearch = !auditSearch || `${log.action} ${log.actorName} ${log.entityType} ${log.entityId} ${log.metadata}`.toLowerCase().includes(auditSearch.toLowerCase())
      const matchesAction = auditAction === 'all' || log.action === auditAction
      return matchesSearch && matchesAction
    }).slice(0, 200),
    [auditLogs, auditAction, auditSearch],
  )
  const auditActions = useMemo(() => [...new Set(auditLogs.map((log) => log.action))].sort(), [auditLogs])

  const categoryGroups = useMemo(
    () =>
      CATEGORY_GROUPS.map((group) => {
        const members = allCategories.filter((category) => (group.slugs as readonly string[]).includes(category.slug))
        return {
          ...group,
          members,
          count: members.reduce((sum, category) => sum + category.count, 0),
          status: members.length && members.every((category) => category.status === 'ACTIVE') ? 'ACTIVE' : 'DISABLED',
          order: members.length ? Math.min(...members.map((category) => category.order)) : 0,
        }
      }),
    [allCategories],
  )

  const categoryGroupLabel = (slug: string) =>
    CATEGORY_GROUPS.find((group) => (group.slugs as readonly string[]).includes(slug))?.label ?? CATEGORY_LABEL[slug] ?? slug

  const visibleConversations = useMemo(
    () => (user?.role === 'STAFF' ? chatConversations.filter((conversation) => conversation.assignedStaffId === user.id) : chatConversations),
    [chatConversations, user],
  )
  const sortedConversations = useMemo(
    () => [...visibleConversations].sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt)),
    [visibleConversations],
  )
  const selectedConversation = visibleConversations.find((conversation) => conversation.id === selectedConversationId) ?? null
  const supportMessages = selectedConversation ? conversationMessages(selectedConversation.id) : []
  const assignableStaff = users.filter((item) => item.role === 'STAFF' || item.role === 'ADMIN')

  const selectConversation = (conversationId: string) => {
    setSelectedConversationId(conversationId)
    setStaffReply('')
    markConversationRead(conversationId, 'staff')
  }

  const submitStaffReply = () => {
    if (!selectedConversation) return
    const result = sendStaffReply(selectedConversation.id, staffReply)
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) setStaffReply('')
  }

  const changeConversationStatus = (status: 'OPEN' | 'ASSIGNED' | 'CLOSED') => {
    if (!selectedConversation) return
    const result = setConversationStatus(selectedConversation.id, status)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const changeConversationAssignment = (staffId: string) => {
    if (!selectedConversation) return
    const result = assignConversation(selectedConversation.id, staffId || null)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const openGame = (game: Game) => {
    setGameTarget(game)
    setGameCreateOpen(false)
    setGameForm({
      name: game.name,
      slug: game.slug,
      cover: game.cover,
      developer: game.developer ?? '',
      publisher: game.publisher ?? '',
      storeUrl: game.storeUrl ?? '',
      steamAppId: game.steamAppId ?? '',
      cpu: game.minimum.cpu,
      gpu: game.minimum.gpu,
      ramGB: game.minimum.ramGB ? String(game.minimum.ramGB) : '',
      storageGB: game.minimum.storageGB ? String(game.minimum.storageGB) : '',
      recCpu: game.recommended?.cpu ?? '',
      recGpu: game.recommended?.gpu ?? '',
      recRamGB: game.recommended?.ramGB ? String(game.recommended.ramGB) : '',
      recStorageGB: game.recommended?.storageGB ? String(game.recommended.storageGB) : '',
      source: game.minimum.source ?? '',
      verifiedAt: game.minimum.verifiedAt ?? '',
      active: game.active,
    })
  }

  const openCreateGame = () => {
    setGameTarget(null)
    setGameCreateOpen(true)
    setGameForm({
      name: '', slug: '', cover: '', developer: '', publisher: '', storeUrl: '', steamAppId: '',
      cpu: '', gpu: '', ramGB: '', storageGB: '', recCpu: '', recGpu: '', recRamGB: '', recStorageGB: '',
      source: '', verifiedAt: new Date().toISOString().slice(0, 10), active: true,
    })
  }

  const saveGame = () => {
    if (!gameForm.name.trim() || !gameForm.slug.trim()) {
      toast('Vui lòng nhập tên và slug game.', 'error')
      return
    }
    if (games.some((game) => game.slug === gameForm.slug.trim() && game.id !== gameTarget?.id)) {
      toast('Slug game đã tồn tại.', 'error')
      return
    }
    const minimum = {
      cpu: gameForm.cpu,
      gpu: gameForm.gpu,
      ramGB: gameForm.ramGB ? Number(gameForm.ramGB) : null,
      storageGB: gameForm.storageGB ? Number(gameForm.storageGB) : null,
      os: gameTarget?.minimum.os ?? '',
      directx: gameTarget?.minimum.directx ?? '',
      notes: gameTarget?.minimum.notes ?? '',
      source: gameForm.source,
      verifiedAt: gameForm.verifiedAt,
    }
    const recommended = {
      cpu: gameForm.recCpu,
      gpu: gameForm.recGpu,
      ramGB: gameForm.recRamGB ? Number(gameForm.recRamGB) : null,
      storageGB: gameForm.recStorageGB ? Number(gameForm.recStorageGB) : null,
      os: gameTarget?.recommended?.os ?? '',
      directx: gameTarget?.recommended?.directx ?? '',
      notes: gameTarget?.recommended?.notes ?? '',
      source: gameForm.source,
      verifiedAt: gameForm.verifiedAt,
    }
    if (gameCreateOpen) {
      const created = createGame({
        name: gameForm.name.trim(),
        slug: gameForm.slug.trim(),
        cover: gameForm.cover || '/images/laphub-mark.png',
        developer: gameForm.developer,
        publisher: gameForm.publisher,
        storeUrl: gameForm.storeUrl,
        steamAppId: gameForm.steamAppId,
        active: gameForm.active,
        popularity: 1,
        minimum,
        recommended,
      })
      if (!created) {
        toast('Chỉ ADMIN được thêm game mới.', 'error')
        return
      }
      toast(`Đã thêm game ${created.name}.`, 'success')
      setGameCreateOpen(false)
    } else if (gameTarget) {
      updateGame(gameTarget.id, {
        name: gameForm.name.trim(),
        slug: gameForm.slug.trim(),
        cover: gameForm.cover,
        developer: gameForm.developer,
        publisher: gameForm.publisher,
        storeUrl: gameForm.storeUrl,
        steamAppId: gameForm.steamAppId,
        active: gameForm.active,
        minimum,
        recommended,
      })
      logAudit('GAME_REQUIREMENTS_UPDATED', 'GameRequirement', gameTarget.id, { name: gameForm.name })
      toast('Đã cập nhật dữ liệu game và yêu cầu cấu hình.', 'success')
      setGameTarget(null)
    }
  }

  const saveSettingsForm = () => {
    updateSettings(settingsForm)
    toast('Đã lưu cấu hình hệ thống.', 'success')
  }

  const submitInvite = () => {
    const result = inviteStaff(inviteEmail)
    if (!result.ok || !result.invitation) {
      toast(result.message, 'error')
      return
    }
    setInviteResult(`/staff-invite/${result.invitation.token}`)
    setInviteEmail('')
    toast(result.message, 'success')
  }

  const changeUserStatus = (targetId: string, status: 'ACTIVE' | 'SUSPENDED' | 'DISABLED') => {
    const result = setUserStatus(targetId, status)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const saveStock = () => {
    if (!stockTarget) return
    if (!stockDelta) {
      toast('Vui lòng nhập số lượng điều chỉnh khác 0.', 'error')
      return
    }
    if (!stockReason.trim()) {
      toast('Vui lòng nhập lý do điều chỉnh tồn kho.', 'error')
      return
    }
    adjustStock(stockTarget.id, stockDelta, stockReason.trim())
    toast(`Đã điều chỉnh tồn kho ${stockTarget.name}: ${stockDelta > 0 ? '+' : ''}${stockDelta} máy.`, 'success')
    setStockTarget(null)
    setStockDelta(10)
    setStockReason('')
  }

  const advanceOrder = (order: Order) => {
    const next = nextStatus(order.status)
    if (!next) return
    const result = updateOrderStatus(order.id, next)
    toast(result.message, result.ok ? 'success' : 'error')
  }

  const cancelSelectedOrder = () => {
    if (!selectedOrder) return
    if (!cancelReason.trim()) {
      toast('Vui lòng nhập lý do hủy đơn.', 'error')
      return
    }
    const result = cancelOrder(selectedOrder.id, cancelReason.trim())
    toast(result.message, result.ok ? 'success' : 'error')
    if (result.ok) setCancelReason('')
  }

  if (!user) return null
  const canManageAdmin = user.role === 'ADMIN' || user.role === 'STAFF'
  if (!canManageAdmin) {
    return (
      <div className="container page-section">
        <EmptyState icon={<ShieldCheck size={34} />} title="Bạn không có quyền truy cập trang quản trị" description="Trang này chỉ dành cho tài khoản ADMIN hoặc STAFF của LapHub." action={<Link to="/" className="btn btn-primary">Về trang chủ</Link>} />
      </div>
    )
  }
  const availableNav = NAV.filter((item) => !item.adminOnly || isAdmin)
  const requestedTab = NAV.find((item) => item.id === tab)
  if (requestedTab?.adminOnly && !isAdmin) {
    return (
      <div className="container page-section">
        <EmptyState icon={<ShieldCheck size={34} />} title="Chức năng chỉ dành cho ADMIN" description="Tài khoản STAFF không có quyền truy cập cấu hình này." action={<button type="button" className="btn btn-primary" onClick={() => changeTab('dashboard')}>Về tổng quan</button>} />
      </div>
    )
  }

  return (
    <div className="admin-page">
      <div className="container page-head admin-page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Quản trị' }, { label: NAV.find((n) => n.id === tab)?.label ?? '' }]} />
        <div className="admin-title-row">
          <div><span className="eyebrow"><ShieldCheck size={13} /> LapHub Admin</span><h1>Xin chào, {user.fullName}</h1><p>Hôm nay, {todayLabel}</p></div>
          <div className="admin-live"><span /> Hệ thống đang hoạt động</div>
        </div>
      </div>

      <div className="container admin-layout">
        <aside className="admin-nav">
          {availableNav.map((item) => (
            <button key={item.id} type="button" className={tab === item.id ? 'active' : ''} onClick={() => changeTab(item.id)}>
              <item.icon size={17} /> {item.label}
              {item.id === 'orders' && pendingOrders > 0 && <em>{pendingOrders}</em>}
              {item.id === 'support' && staffChatUnread > 0 && <em>{staffChatUnread}</em>}
            </button>
          ))}
          <div className="admin-nav-foot">
            <Link to="/" className="btn btn-outline btn-sm full">Về cửa hàng</Link>
          </div>
        </aside>

        <main className="admin-content">
          {tab === 'dashboard' && (
            <>
              <div className="stat-grid">
                {isAdmin && <div className="stat-card accent"><span><Wallet size={18} /></span><div><small>Doanh thu đã thanh toán</small><strong>{formatCompact(revenue)}</strong><em>{revenueOrders.length} payment đã thu · hoàn {formatCompact(refundedTotal)}</em></div></div>}
                <div className="stat-card"><span><ClipboardList size={18} /></span><div><small>Tổng đơn hàng</small><strong>{roleOrders.length}</strong><em>{pendingOrders} đơn cần xử lý</em></div></div>
                <div className="stat-card"><span><Users size={18} /></span><div><small>Khách hàng</small><strong>{customers}</strong><em>{users.length} tài khoản</em></div></div>
                <div className="stat-card"><span><Boxes size={18} /></span><div><small>Sản phẩm sắp hết</small><strong>{lowStock}</strong><em>tồn kho ≤ {settings.lowStockThreshold} máy</em></div></div>
              </div>

              <div className={`admin-dashboard-grid ${!isAdmin ? 'staff-grid' : ''}`}>
                {isAdmin && <section className="admin-panel chart-panel">
                  <div className="admin-panel-head"><div><h2><BarChart3 size={17} /> Doanh thu 7 ngày</h2><p>Payment đã thu trong 7 ngày gần nhất</p></div><span className="chart-total">{formatPrice(days.reduce((s, d) => s + d.revenue, 0))}</span></div>
                  <div className="bar-chart">
                    {days.map((day) => (
                      <div key={day.date} className="bar-col">
                        <span className="bar-value">{day.revenue ? formatCompact(day.revenue) : ''}</span>
                        <div className="bar-track"><i style={{ height: day.revenue ? `${Math.max(4, (day.revenue / maxDayRevenue) * 100)}%` : '0%' }} /></div>
                        <span className="bar-label">{day.label}<small>{day.date}</small></span>
                      </div>
                    ))}
                  </div>
                </section>}

                <section className="admin-panel">
                  <div className="admin-panel-head"><div><h2><Tags size={17} /> Danh mục sản phẩm</h2><p>Số mẫu máy theo nhóm danh mục</p></div></div>
                  <div className="settings-rows">
                    {categoryGroups.map((category) => (
                      <div key={category.value}>
                        <span>{category.label}</span>
                        <strong>{category.count} mẫu máy</strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="admin-panel">
                <div className="admin-panel-head"><div><h2><BarChart3 size={17} /> Phân bố đơn hàng theo trạng thái</h2><p>{roleOrders.length} đơn hàng trên hệ thống</p></div></div>
                <div className="status-distribution">
                  {Object.entries(ORDER_STATUS_LABEL).map(([status, label]) => {
                    const count = roleOrders.filter((order) => order.status === status).length
                    const percent = roleOrders.length ? (count / roleOrders.length) * 100 : 0
                    return (
                      <div key={status} className="distribution-row">
                        <span>{label}</span>
                        <span className="distribution-bar"><i className={`dist-${status.toLowerCase()}`} style={{ width: `${percent}%` }} /></span>
                        <strong>{count}</strong>
                      </div>
                    )
                  })}
                </div>
              </section>

              {codUncollected.length > 0 && (
                <section className="admin-panel warning-panel">
                  <div className="admin-panel-head"><div><h2><XCircle size={17} /> COD chưa đối soát</h2><p>{codUncollected.length} đơn đã giao thành công nhưng chưa xác nhận thu tiền</p></div></div>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Tổng tiền</th><th></th></tr></thead>
                      <tbody>
                        {codUncollected.map((order) => (
                          <tr key={order.id}>
                            <td>#{order.code}</td>
                            <td>{order.recipientName}</td>
                            <td>{formatPrice(order.total)}</td>
                            <td className="right"><button type="button" className="btn btn-outline btn-sm" onClick={() => { const result = confirmCodPayment(order.id); toast(result.message, result.ok ? 'success' : 'error') }}>Xác nhận thu tiền</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              <section className="admin-panel">
                <div className="admin-panel-head"><div><h2><ClipboardList size={17} /> Đơn hàng gần đây</h2><p>Cập nhật mới nhất từ cửa hàng</p></div><button type="button" className="btn btn-ghost btn-sm" onClick={() => changeTab('orders')}>Xem tất cả →</button></div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày đặt</th><th>Tổng tiền</th><th>Trạng thái</th><th></th></tr></thead>
                    <tbody>
                      {roleOrders.slice(0, 6).map((order) => (
                        <tr key={order.id}>
                          <td><strong>#{order.code}</strong></td>
                          <td>{order.recipientName}</td>
                          <td>{formatDate(order.createdAt)}</td>
                          <td>{formatPrice(order.total)}</td>
                          <td><OrderStatusPill status={order.status} /></td>
                          <td className="right"><button type="button" className="table-link" onClick={() => setSelectedOrderId(order.id)}>Xem</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {tab === 'products' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Package size={18} /> Quản lý sản phẩm</h2><p>{allProducts.length} sản phẩm · {allProducts.filter((p) => productStatus(p.id) === 'PUBLISHED').length} đang bán</p></div>
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={productSearch} onChange={(e) => { setProductSearch(e.target.value); setProductPage(1) }} placeholder="Tìm tên sản phẩm..." /></div>
                <select value={productFilter} onChange={(e) => { setProductFilter(e.target.value as 'all' | ProductStatus); setProductPage(1) }}>
                  <option value="all">Tất cả trạng thái</option>
                  {(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).map((status) => <option key={status} value={status}>{PRODUCT_STATUS_LABEL[status]}</option>)}
                </select>
                <select value={productBrand} onChange={(e) => { setProductBrand(e.target.value); setProductPage(1) }}>
                  <option value="all">Tất cả thương hiệu</option>
                  {allBrands.map((brand) => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}
                </select>
                <select value={productCategory} onChange={(e) => { setProductCategory(e.target.value); setProductPage(1) }}>
                  <option value="all">Tất cả danh mục</option>
                  {CATEGORY_GROUPS.map((group) => <option key={group.value} value={group.value}>{group.label}</option>)}
                </select>
                <select value={productSort} onChange={(e) => setProductSort(e.target.value)}>
                  <option value="default">Sắp xếp mặc định</option>
                  <option value="name">Tên A-Z</option>
                  <option value="price-asc">Giá tăng dần</option>
                  <option value="price-desc">Giá giảm dần</option>
                </select>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table product-admin-table">
                    <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá bán</th><th>Tồn kho</th><th>Trạng thái</th><th></th></tr></thead>
                    <tbody>
                      {visibleProducts.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <div className="table-product"><img src={product.images[0]} alt="" /><div><strong>{product.name}</strong><span>{product.brand} · {product.model}</span></div></div>
                          </td>
                          <td>{categoryGroupLabel(product.category)}</td>
                          <td><strong>{formatPrice(product.price)}</strong><small className="payment-method">{product.variants.length} cấu hình</small></td>
                          <td>
                            <span className={`stock-num ${getStock(product) === 0 ? 'out' : getStock(product) <= 5 ? 'low' : ''}`}>{getStock(product)}</span>
                            <button type="button" className="table-link" onClick={() => { setStockTarget(product); setStockDelta(product.stock === 0 ? 10 : 5) }}>Điều chỉnh</button>
                          </td>
                          <td>
                            <select
                              className={`status-select status-${(productStatus(product.id)).toLowerCase()}`}
                              value={productStatus(product.id)}
                              onChange={(e) => { const result = setProductStatus(product.id, e.target.value as ProductStatus); toast(result.message, result.ok ? 'success' : 'error') }}
                            >
                              {(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).filter((status) => isAdmin || ['PUBLISHED', 'DRAFT'].includes(status)).map((status) => <option key={status} value={status}>{PRODUCT_STATUS_LABEL[status]}</option>)}
                            </select>
                          </td>
                          <td className="right"><Link to={`/products/${product.slug}`} className="table-link">Xem</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibleProducts.length === 0 && <EmptyState icon={<Package size={28} />} title="Không tìm thấy sản phẩm phù hợp" />}
                <Pagination page={Math.min(productPage, productPages)} totalPages={productPages} onChange={setProductPage} />
              </div>
            </>
          )}

          {tab === 'orders' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><ClipboardList size={18} /> Quản lý đơn hàng</h2><p>{roleOrders.length} đơn hàng · {pendingOrders} đơn cần xử lý</p></div>
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Tìm mã đơn, tên, email, SĐT..." /></div>
                <select value={orderFilter} onChange={(e) => setOrderFilter(e.target.value as 'all' | Order['status'])}>
                  <option value="all">Tất cả trạng thái đơn</option>
                  {Object.entries(ORDER_STATUS_LABEL).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
                </select>
                <select value={orderPaymentFilter} onChange={(e) => setOrderPaymentFilter(e.target.value as 'all' | Order['paymentStatus'])}>
                  <option value="all">Tất cả thanh toán</option>
                  {Object.entries(PAYMENT_STATUS_LABEL).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
                </select>
                <label className="admin-date"><span>Từ</span><input type="date" value={orderFrom} onChange={(e) => setOrderFrom(e.target.value)} /></label>
                <label className="admin-date"><span>Đến</span><input type="date" value={orderTo} onChange={(e) => setOrderTo(e.target.value)} /></label>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày đặt</th><th>Sản phẩm</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th><th></th></tr></thead>
                    <tbody>
                      {visibleOrders.map((order) => (
                        <tr key={order.id}>
                          <td><strong>#{order.code}</strong></td>
                          <td><div className="customer-cell"><strong>{order.recipientName}</strong><span>{order.phone}</span></div></td>
                          <td>{formatDate(order.createdAt)}</td>
                          <td>{order.items.reduce((s, i) => s + i.quantity, 0)} máy</td>
                          <td><strong>{formatPrice(order.total)}</strong></td>
                          <td><span className={`payment-pill ${order.paymentStatus.toLowerCase()}`}>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</span><small className="payment-method">{order.paymentMethod}</small></td>
                          <td><OrderStatusPill status={order.status} /></td>
                          <td className="right"><button type="button" className="table-link" onClick={() => { setSelectedOrderId(order.id); setCancelReason('') }}>Xử lý</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredOrders.length === 0 && <EmptyState icon={<ClipboardList size={28} />} title="Không có đơn hàng phù hợp" />}
                <Pagination page={Math.min(orderPage, orderPages)} totalPages={orderPages} onChange={setOrderPage} />
              </div>
            </>
          )}

          {tab === 'support' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><MessageCircle size={18} /> Hộp thư hỗ trợ</h2><p>{visibleConversations.length} hội thoại · {staffChatUnread} tin chưa đọc</p></div>
              </div>
              <div className="support-layout">
                <aside className="admin-panel support-list-panel">
                  <div className="support-list">
                    {sortedConversations.map((conversation) => (
                      <button
                        key={conversation.id}
                        type="button"
                        className={`support-item ${selectedConversationId === conversation.id ? 'active' : ''} ${conversation.unreadForStaff > 0 ? 'unread' : ''}`}
                        onClick={() => selectConversation(conversation.id)}
                      >
                        <span className="support-avatar">{conversation.customerName.trim().charAt(0).toUpperCase() || 'K'}</span>
                        <span className="support-item-main">
                          <span className="support-item-top">
                            <strong>{conversation.customerName}</strong>
                            <time>{new Date(conversation.lastMessageAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
                          </span>
                          <small>{conversation.contact || 'Chưa có thông tin liên hệ'}</small>
                          <span className="support-preview">{conversation.lastMessagePreview || 'Chưa có tin nhắn'}</span>
                        </span>
                        {conversation.unreadForStaff > 0 && <em className="support-unread">{conversation.unreadForStaff}</em>}
                        <span className={`support-status ${conversation.status.toLowerCase()}`}>{CONVERSATION_STATUS_LABEL[conversation.status]}</span>
                      </button>
                    ))}
                    {sortedConversations.length === 0 && (
                      <EmptyState
                        icon={<Inbox size={26} />}
                        title={user?.role === 'STAFF' ? 'Chưa có hội thoại được phân công' : 'Chưa có hội thoại'}
                        description={user?.role === 'STAFF' ? 'ADMIN sẽ phân công hội thoại cho bạn khi cần hỗ trợ khách hàng.' : 'Tin nhắn từ khách hàng sẽ xuất hiện tại đây.'}
                      />
                    )}
                  </div>
                </aside>
                <section className="admin-panel support-thread">
                  {selectedConversation ? (
                    <>
                      <div className="support-thread-head">
                        <div>
                          <strong>{selectedConversation.customerName}</strong>
                          <span>{selectedConversation.contact || 'Chưa có thông tin liên hệ'} · {selectedConversation.customerId ? `Tài khoản ${selectedConversation.customerId}` : 'Khách vãng lai'}</span>
                          <span>Phụ trách: {selectedConversation.assignedStaffName ?? 'Chưa phân công'}</span>
                        </div>
                        <div className="support-thread-selects">
                          {isAdmin && (
                            <select
                              value={selectedConversation.assignedStaffId ?? ''}
                              onChange={(e) => changeConversationAssignment(e.target.value)}
                              aria-label="Phân công nhân viên"
                            >
                              <option value="">Chưa phân công</option>
                              {assignableStaff.map((staff) => (
                                <option key={staff.id} value={staff.id}>{staff.fullName} ({staff.role})</option>
                              ))}
                            </select>
                          )}
                          <select
                            value={selectedConversation.status}
                            onChange={(e) => changeConversationStatus(e.target.value as 'OPEN' | 'ASSIGNED' | 'CLOSED')}
                            aria-label="Trạng thái hội thoại"
                          >
                            <option value="OPEN">Đang mở</option>
                            <option value="ASSIGNED">Đã phân công</option>
                            <option value="CLOSED">Đã đóng</option>
                          </select>
                        </div>
                      </div>
                      <div className="support-messages">
                        {supportMessages.map((message) => (
                          <div key={message.id} className={`support-msg ${message.from}`}>
                            <span className="support-msg-from">
                              {message.from === 'customer' ? selectedConversation.customerName : message.from === 'staff' ? message.senderName : 'Hệ thống'}
                            </span>
                            <div className="support-msg-bubble">{message.text}</div>
                            <time>{new Date(message.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
                          </div>
                        ))}
                        {supportMessages.length === 0 && <div className="support-empty">Chưa có tin nhắn trong hội thoại này.</div>}
                      </div>
                      <div className="support-reply">
                        <textarea
                          value={staffReply}
                          onChange={(e) => setStaffReply(e.target.value)}
                          rows={2}
                          placeholder="Nhập phản hồi cho khách hàng..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submitStaffReply()
                          }}
                        />
                        <button type="button" className="btn btn-primary" onClick={submitStaffReply}><Send size={15} /> Gửi phản hồi</button>
                      </div>
                    </>
                  ) : (
                    <EmptyState icon={<Inbox size={28} />} title="Chọn một hội thoại" description="Chọn hội thoại bên trái để xem nội dung và trả lời khách hàng." />
                  )}
                </section>
              </div>
            </>
          )}

          {tab === 'inventory' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Boxes size={18} /> Quản lý tồn kho</h2><p>{lowStock} sản phẩm có tồn kho ≤ {settings.lowStockThreshold} máy</p></div>
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={inventorySearch} onChange={(e) => setInventorySearch(e.target.value)} placeholder="Tìm sản phẩm..." /></div>
                <label className="check-line"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Chỉ hiện sắp hết / hết hàng</label>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Sản phẩm</th><th>Trạng thái kho</th><th>Tồn kho hiện tại</th><th>Cập nhật gần nhất</th><th></th></tr></thead>
                    <tbody>
                      {inventoryList.map((product) => {
                        const state = stockState(product)
                        return (
                          <tr key={product.id}>
                            <td><div className="table-product"><img src={product.images[0]} alt="" /><div><strong>{product.name}</strong><span>{product.brand} · {product.model}</span></div></div></td>
                            <td><span className={`stock-badge ${state === 'preorder' ? 'pre' : state}`}>{state === 'in' ? 'Còn hàng' : state === 'low' ? 'Sắp hết' : state === 'preorder' ? 'Đặt trước' : 'Hết hàng'}</span></td>
                            <td><strong className={getStock(product) === 0 ? 'danger-text' : ''}>{getStock(product)} máy</strong></td>
                            <td>Phiên hiện tại</td>
                            <td className="right"><button type="button" className="btn btn-outline btn-sm" onClick={() => setStockTarget(product)}><Pencil size={13} /> Điều chỉnh</button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="admin-panel-head page-panel-head movement-head">
                <div><h2><History size={17} /> Lịch sử biến động kho</h2><p>{stockMovements.length} bản ghi · không thể sửa hoặc xóa</p></div>
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={movementSearch} onChange={(e) => setMovementSearch(e.target.value)} placeholder="Tìm sản phẩm, SKU, lý do..." /></div>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Thời điểm</th><th>Sản phẩm / Variant</th><th>Loại</th><th>Delta</th><th>Trước → Sau</th><th>Lý do</th><th>Người thực hiện</th></tr></thead>
                    <tbody>
                      {filteredMovements.map((movement) => (
                        <tr key={movement.id}>
                          <td>{formatDateTime(movement.createdAt)}</td>
                          <td><div className="customer-cell"><strong>{movement.productName}</strong><span>{movement.sku ?? movement.variantName ?? 'Tất cả cấu hình'}</span></div></td>
                          <td><span className="role-pill">{movement.movementType}</span></td>
                          <td><strong className={movement.quantityDelta >= 0 ? 'success-text' : 'danger-text'}>{movement.quantityDelta > 0 ? '+' : ''}{movement.quantityDelta}</strong></td>
                          <td>{movement.quantityBefore} → {movement.quantityAfter}</td>
                          <td>{movement.reason}</td>
                          <td>{users.find((u) => u.id === movement.actorUserId)?.fullName ?? 'Hệ thống'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredMovements.length === 0 && <EmptyState icon={<History size={28} />} title="Chưa có biến động kho nào" description="Các thao tác điều chỉnh tồn kho và giữ/hoàn hàng sẽ xuất hiện tại đây." />}
              </div>
            </>
          )}

          {tab === 'users' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Users size={18} /> Người dùng & nhân viên</h2><p>{customers} khách hàng · {users.filter((u) => u.role === 'STAFF').length} nhân viên</p></div>
                {isAdmin && <button type="button" className="btn btn-primary" onClick={() => { setInviteOpen(true); setInviteResult('') }}><UserCog size={16} /> Mời nhân viên</button>}
              </div>
              <div className="admin-toolbar">
                <div className="admin-user-tabs">
                  <button type="button" className={userKind === 'customers' ? 'active' : ''} onClick={() => setUserKind('customers')}>Khách hàng</button>
                  {isAdmin && <button type="button" className={userKind === 'staff' ? 'active' : ''} onClick={() => setUserKind('staff')}>Nhân viên</button>}
                  {isAdmin && <button type="button" className={userKind === 'invitations' ? 'active' : ''} onClick={() => setUserKind('invitations')}>Lời mời</button>}
                </div>
                {userKind !== 'invitations' && <div className="admin-search"><Search size={16} /><input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Tìm username, tên, email, SĐT..." /></div>}
              </div>
              {userKind === 'invitations' ? (
                <div className="admin-panel">
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Email</th><th>Trạng thái</th><th>Ngày tạo</th><th>Hết hạn</th><th>Liên kết mời</th><th></th></tr></thead>
                      <tbody>
                        {staffInvitations.map((invitation) => (
                          <tr key={invitation.id}>
                            <td><strong>{invitation.email}</strong></td>
                            <td><span className={`role-pill ${invitation.status === 'PENDING' ? 'active' : invitation.status === 'ACCEPTED' ? 'customer' : 'inactive'}`}>{invitation.status}</span></td>
                            <td>{formatDateTime(invitation.createdAt)}</td>
                            <td>{formatDateTime(invitation.expiresAt)}</td>
                            <td>{invitation.status === 'PENDING' ? <span className="invite-link">/staff-invite/{invitation.token.slice(0, 10)}…</span> : '—'}</td>
                            <td className="right">
                              {invitation.status === 'PENDING' && <>
                                <button type="button" className="table-link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/staff-invite/${invitation.token}`); toast('Đã sao chép liên kết mời.', 'success') }}>Sao chép</button>
                                <button type="button" className="table-link danger-text" onClick={() => { const r = revokeStaffInvitation(invitation.id); toast(r.message, r.ok ? 'success' : 'error') }}>Thu hồi</button>
                              </>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {staffInvitations.length === 0 && <EmptyState icon={<UserCog size={28} />} title="Chưa có lời mời nhân viên" action={isAdmin ? <button type="button" className="btn btn-primary" onClick={() => setInviteOpen(true)}>Mời nhân viên đầu tiên</button> : undefined} />}
                </div>
              ) : (
                <div className="admin-panel">
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Người dùng</th><th>Email</th><th>Số điện thoại</th><th>Vai trò</th><th>Trạng thái</th><th>Địa chỉ</th><th>Đơn hàng</th><th>Ngày tham gia</th>{isAdmin && <th></th>}</tr></thead>
                      <tbody>
                        {filteredUsers.map((item) => (
                          <tr key={item.id}>
                            <td><div className="customer-cell"><strong>{item.fullName}</strong><span>@{item.username} · {item.id}</span></div></td>
                            <td>{item.email}</td>
                            <td>{item.phone || '—'}</td>
                            <td><span className={`role-pill ${item.role.toLowerCase()}`}>{item.role}</span></td>
                            <td><span className={`role-pill ${item.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{item.status}</span></td>
                            <td>{item.addresses.length}</td>
                            <td>{roleOrders.filter((o) => o.userId === item.id).length}</td>
                            <td>{formatDate(item.createdAt)}</td>
                            {isAdmin && (
                              <td className="right">
                                {item.status === 'ACTIVE' ? (
                                  <button type="button" className="table-link danger-text" onClick={() => changeUserStatus(item.id, 'SUSPENDED')}>Khóa</button>
                                ) : (
                                  <button type="button" className="table-link" onClick={() => changeUserStatus(item.id, 'ACTIVE')}>Mở khóa</button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredUsers.length === 0 && <EmptyState icon={<Users size={28} />} title="Không có tài khoản phù hợp" />}
                </div>
              )}
            </>
          )}

          {tab === 'games' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Gamepad2 size={18} /> Game Finder</h2><p>{games.length} tựa game · {games.filter((g) => g.active).length} đang hoạt động</p></div>
                {isAdmin && <button type="button" className="btn btn-primary" onClick={openCreateGame}><Plus size={16} /> Thêm game</button>}
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={gameSearch} onChange={(e) => setGameSearch(e.target.value)} placeholder="Tìm tựa game..." /></div>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Game</th><th>Yêu cầu tối thiểu</th><th>Nguồn / xác minh</th><th>Trạng thái</th><th></th></tr></thead>
                    <tbody>
                      {filteredGames.map((game) => (
                        <tr key={game.id}>
                          <td><div className="table-product"><img src={game.cover} alt="" /><div><strong>{game.name}</strong><span>{game.slug}</span></div></div></td>
                          <td><div className="game-req-cell"><span>CPU: {game.minimum.cpu || '—'}</span><span>GPU: {game.minimum.gpu || '—'}</span><span>RAM: {game.minimum.ramGB ? `${game.minimum.ramGB}GB` : '—'} · SSD: {game.minimum.storageGB ? `${game.minimum.storageGB}GB` : '—'}</span></div></td>
                          <td><div className="game-req-cell"><span>{game.minimum.source || '—'}</span><span>{game.minimum.verifiedAt || '—'}</span></div></td>
                          <td><span className={`role-pill ${game.active ? 'active' : 'inactive'}`}>{game.active ? 'Hoạt động' : 'Tạm ẩn'}</span></td>
                          <td className="right">
                            <button type="button" className="table-link" onClick={() => openGame(game)}>Sửa</button>
                            <button type="button" className="table-link" onClick={() => { toggleGameActive(game.id); toast(game.active ? 'Đã tạm ẩn game.' : 'Đã kích hoạt game.', 'info') }}>{game.active ? 'Ẩn' : 'Bật'}</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'catalog' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Tags size={18} /> Danh mục & thương hiệu</h2><p>Bật/tắt hiển thị, chọn thương hiệu nổi bật và quản lý thứ tự</p></div>
              </div>
              <div className="settings-grid">
                <section className="admin-panel">
                  <h3>Danh mục sản phẩm</h3>
                  <div className="catalog-list">
                    {categoryGroups.map((group) => (
                      <div key={group.value} className="catalog-row">
                        <div><strong>{group.label}</strong><span>{group.count} sản phẩm · thứ tự {group.order}</span></div>
                        <select
                          value={group.status}
                          onChange={(e) => group.members.forEach((member) => updateCategory(member.slug, { status: e.target.value as 'ACTIVE' | 'DISABLED' }))}
                        >
                          <option value="ACTIVE">Đang hoạt động</option>
                          <option value="DISABLED">Tạm ẩn</option>
                        </select>
                        <div className="catalog-order">
                          <button type="button" onClick={() => group.members.forEach((member) => updateCategory(member.slug, { order: Math.max(0, member.order - 1) }))}>↑</button>
                          <button type="button" onClick={() => group.members.forEach((member) => updateCategory(member.slug, { order: member.order + 1 }))}>↓</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="admin-panel">
                  <h3>Thương hiệu</h3>
                  <div className="catalog-list">
                    {allBrands.map((brand) => (
                      <div key={brand.slug} className="catalog-row brand-catalog-row">
                        <img src={brand.logo} alt="" />
                        <div><strong>{brand.name}</strong><span>{brand.count} sản phẩm</span></div>
                        <label className="check-line"><input type="checkbox" checked={brand.featured} onChange={(e) => updateBrand(brand.slug, { featured: e.target.checked })} /> Nổi bật</label>
                        <select value={brand.status ?? 'ACTIVE'} onChange={(e) => updateBrand(brand.slug, { status: e.target.value as 'ACTIVE' | 'DISABLED' })}>
                          <option value="ACTIVE">Hoạt động</option>
                          <option value="DISABLED">Tạm ẩn</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {tab === 'audit' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><History size={18} /> Audit log</h2><p>{auditLogs.length} hoạt động quản trị đã ghi nhận · không thể sửa hoặc xóa</p></div>
              </div>
              <div className="admin-toolbar">
                <div className="admin-search"><Search size={16} /><input value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} placeholder="Tìm hành động, actor, đối tượng..." /></div>
                <select value={auditAction} onChange={(e) => setAuditAction(e.target.value)}>
                  <option value="all">Tất cả hành động</option>
                  {auditActions.map((action) => <option key={action} value={action}>{action}</option>)}
                </select>
              </div>
              <div className="admin-panel">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Thời điểm</th><th>Actor</th><th>Action</th><th>Đối tượng</th><th>Metadata</th><th>IP</th></tr></thead>
                    <tbody>
                      {filteredAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td>{formatDateTime(log.createdAt)}</td>
                          <td><div className="customer-cell"><strong>{log.actorName}</strong><span>{log.actorUserId ?? 'system'}</span></div></td>
                          <td><span className="role-pill">{log.action}</span></td>
                          <td><div className="customer-cell"><strong>{log.entityType}</strong><span>{log.entityId}</span></div></td>
                          <td><span className="audit-meta">{log.metadata}</span></td>
                          <td>{log.ipAddress}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredAuditLogs.length === 0 && <EmptyState icon={<History size={28} />} title="Chưa có audit log phù hợp" />}
              </div>
            </>
          )}

          {tab === 'settings' && (
            <>
              <div className="admin-panel-head page-panel-head">
                <div><h2><Settings size={18} /> Cấu hình hệ thống</h2><p>{isAdmin ? 'Thông tin hiển thị công khai và phương thức đang hỗ trợ' : 'Chế độ chỉ xem dành cho STAFF'}</p></div>
                {isAdmin && <button type="button" className="btn btn-primary" onClick={saveSettingsForm}>Lưu cấu hình</button>}
              </div>
              {!isAdmin && <div className="admin-readonly-note"><ShieldCheck size={16} /> STAFF chỉ được xem cấu hình. Chỉ ADMIN có quyền thay đổi System Settings.</div>}
              <fieldset className="settings-fieldset" disabled={!isAdmin}>
                <div className="settings-grid">
                <section className="admin-panel">
                  <h3>Thông tin cửa hàng</h3>
                  <div className="admin-form-stack">
                    <label className="field"><span>Tên website</span><input value={settingsForm.siteName} onChange={(e) => setSettingsForm((p) => ({ ...p, siteName: e.target.value }))} /></label>
                    <label className="field"><span>Slogan</span><input value={settingsForm.slogan} onChange={(e) => setSettingsForm((p) => ({ ...p, slogan: e.target.value }))} /></label>
                    <label className="field"><span>Hotline</span><input value={settingsForm.hotline} onChange={(e) => setSettingsForm((p) => ({ ...p, hotline: e.target.value }))} /></label>
                    <label className="field"><span>Email liên hệ</span><input value={settingsForm.contactEmail} onChange={(e) => setSettingsForm((p) => ({ ...p, contactEmail: e.target.value }))} /></label>
                  </div>
                </section>
                <section className="admin-panel">
                  <h3>Liên kết mạng xã hội</h3>
                  <div className="admin-form-stack">
                    <label className="field"><span>Facebook</span><input value={settingsForm.socialFacebook} onChange={(e) => setSettingsForm((p) => ({ ...p, socialFacebook: e.target.value }))} /></label>
                    <label className="field"><span>GitHub</span><input value={settingsForm.socialGithub} onChange={(e) => setSettingsForm((p) => ({ ...p, socialGithub: e.target.value }))} /></label>
                  </div>
                </section>
                <section className="admin-panel">
                  <h3>Thanh toán & vận chuyển</h3>
                  <div className="settings-rows">
                    <label className="settings-toggle"><span>Thanh toán COD</span><input type="checkbox" checked={settingsForm.codEnabled} onChange={(e) => setSettingsForm((p) => ({ ...p, codEnabled: e.target.checked }))} /></label>
                    <label className="settings-toggle"><span>Thanh toán QR mô phỏng</span><input type="checkbox" checked={settingsForm.qrEnabled} onChange={(e) => setSettingsForm((p) => ({ ...p, qrEnabled: e.target.checked }))} /></label>
                    <label className="settings-toggle"><span>Giao hàng tiêu chuẩn</span><input type="checkbox" checked={settingsForm.standardShippingEnabled} onChange={(e) => setSettingsForm((p) => ({ ...p, standardShippingEnabled: e.target.checked }))} /></label>
                    <label className="settings-toggle"><span>Giao hàng hỏa tốc</span><input type="checkbox" checked={settingsForm.expressShippingEnabled} onChange={(e) => setSettingsForm((p) => ({ ...p, expressShippingEnabled: e.target.checked }))} /></label>
                    <label className="settings-toggle"><span>Phí hỏa tốc (VND)</span><input type="number" value={settingsForm.expressFee} onChange={(e) => setSettingsForm((p) => ({ ...p, expressFee: Number(e.target.value) || 0 }))} /></label>
                    <label className="settings-toggle"><span>Ngưỡng sắp hết</span><input type="number" value={settingsForm.lowStockThreshold} onChange={(e) => setSettingsForm((p) => ({ ...p, lowStockThreshold: Number(e.target.value) || 0 }))} /></label>
                  </div>
                </section>
                <section className="admin-panel">
                  <h3>Quy tắc nghiệp vụ cố định</h3>
                  <div className="settings-rows">
                    <div><span>Giữ hàng QR</span><strong>5 phút</strong></div>
                    <div><span>Hủy đơn</span><strong>Trước khi bàn giao vận chuyển</strong></div>
                    <div><span>Đánh giá</span><strong>Đơn hoàn tất & đã thanh toán</strong></div>
                    <div><span>Hoàn tiền</span><strong>Toàn bộ, ADMIN xử lý</strong></div>
                    <div><span>Phiên bản dữ liệu</span><strong>LapHub demo v1</strong></div>
                  </div>
                </section>
              </div>
              </fieldset>
            </>
          )}
        </main>
      </div>

      <Modal open={inviteOpen} onClose={() => { setInviteOpen(false); setInviteResult('') }} title="Mời nhân viên STAFF" size="sm">
        <div className="invite-modal">
          <p className="muted">ADMIN tạo lời mời có thời hạn 72 giờ. Người nhận tự thiết lập username và mật khẩu, không dùng mật khẩu chung.</p>
          <label className="field"><span>Email nhân viên *</span><input value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="nhanvien@laphub.vn" /></label>
          <button type="button" className="btn btn-primary full" onClick={submitInvite}><UserCog size={16} /> Tạo lời mời</button>
          {inviteResult && (
            <div className="invite-result">
              <span>Liên kết onboarding (mô phỏng):</span>
              <code>{inviteResult}</code>
              <div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}${inviteResult}`); toast('Đã sao chép liên kết mời.', 'success') }}><Copy size={13} /> Sao chép</button>
                <Link to={inviteResult} className="btn btn-ghost btn-sm" onClick={() => setInviteOpen(false)}>Mở liên kết</Link>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal open={Boolean(stockTarget)} onClose={() => setStockTarget(null)} title="Điều chỉnh tồn kho">
        {stockTarget && (
          <div className="stock-modal">
            <div className="stock-product"><img src={stockTarget.images[0]} alt="" /><div><strong>{stockTarget.name}</strong><span>Tồn kho hiện tại: {stockTarget.stock} máy</span></div></div>
            <label className="field"><span>Số lượng điều chỉnh</span><input type="number" value={stockDelta} onChange={(e) => setStockDelta(Number(e.target.value))} /></label>
            <div className="stock-quick">
              {[-10, -5, -1, 1, 5, 10, 20].map((value) => <button key={value} type="button" className={stockDelta === value ? 'active' : ''} onClick={() => setStockDelta(value)}>{value > 0 ? `+${value}` : value}</button>)}
            </div>
            <p className="muted">Tồn kho sau điều chỉnh: <strong>{Math.max(0, stockTarget.stock + stockDelta)} máy</strong></p>
            <label className="field"><span>Lý do điều chỉnh *</span><textarea value={stockReason} onChange={(e) => setStockReason(e.target.value)} rows={2} placeholder="VD: Nhập thêm hàng từ nhà cung cấp..." /></label>
            <div className="variant-admin-list">
              <span className="variant-admin-title">Trạng thái cấu hình (Variant)</span>
              {stockTarget.variants.map((variant) => (
                <div key={variant.id} className="variant-admin-row">
                  <span>{variant.name} · {getVariantStock(stockTarget, variant)} máy</span>
                  <select
                    value={variant.status ?? 'ACTIVE'}
                    onChange={(e) => {
                      setVariantStatus(stockTarget.id, variant.id, e.target.value as 'ACTIVE' | 'DISABLED' | 'ARCHIVED')
                      toast(`Đã cập nhật trạng thái cấu hình ${variant.name}.`, 'success')
                    }}
                  >
                    <option value="ACTIVE">Đang bán</option>
                    <option value="DISABLED">Ngừng bán</option>
                    <option value="ARCHIVED">Lưu trữ</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={() => setStockTarget(null)}>Hủy</button><button type="button" className="btn btn-primary" onClick={saveStock}>Xác nhận điều chỉnh</button></div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(selectedOrder)} onClose={() => setSelectedOrderId(null)} title={selectedOrder ? `Đơn hàng #${selectedOrder.code}` : 'Chi tiết đơn hàng'} size="lg">
        {selectedOrder && (
          <div className="admin-order-modal">
            <div className="admin-order-top">
              <div><span>Khách hàng</span><strong>{selectedOrder.recipientName} · {selectedOrder.phone}</strong><small>{selectedOrder.email}</small></div>
              <div><span>Ngày đặt</span><strong>{formatDateTime(selectedOrder.createdAt)}</strong></div>
              <div><span>Thanh toán</span><strong>{selectedOrder.paymentMethod} · {PAYMENT_STATUS_LABEL[selectedOrder.paymentStatus]}</strong></div>
              {selectedOrder.codCollectedAt && (
                <div><span>Thu COD</span><strong>{users.find((item) => item.id === selectedOrder.codCollectedBy)?.fullName ?? selectedOrder.codCollectedBy} · {formatDateTime(selectedOrder.codCollectedAt)}</strong></div>
              )}
              {selectedOrder.refundStatus && (
                <div><span>Hoàn tiền</span><strong>{selectedOrder.refundStatus}</strong></div>
              )}
              <OrderStatusPill status={selectedOrder.status} />
            </div>
            <div className="admin-order-items">
              {selectedOrder.items.map((item) => (
                <div key={item.variantId} className="admin-order-item">
                  <img src={item.productImage} alt="" />
                  <div><strong>{item.productName}</strong><span>{item.ramGB}GB · {storageLabel(item.storageGB)} · {item.variantName} · SKU {item.sku ?? '—'}</span></div>
                  <span>x{item.quantity}</span>
                  <strong>{formatPrice(item.subtotal)}</strong>
                </div>
              ))}
            </div>
            <div className="admin-order-info">
              <span><strong>Địa chỉ:</strong> {selectedOrder.address}</span>
              <span><strong>Vận chuyển:</strong> {selectedOrder.shippingMethod === 'STANDARD' ? 'Tiêu chuẩn' : 'Hỏa tốc'} · {selectedOrder.shipment?.carrier ?? 'LapHub Express'} · {selectedOrder.shipment?.status ?? 'PENDING'}</span>
              {selectedOrder.note && <span><strong>Ghi chú:</strong> {selectedOrder.note}</span>}
              <span className="admin-order-total"><strong>Tổng:</strong> {formatPrice(selectedOrder.total)}</span>
            </div>
            <div className="admin-order-actions">
              {selectedOrder.status === 'PENDING_PAYMENT' && <button type="button" className="btn btn-primary btn-sm" onClick={() => { const result = markOrderPaid(selectedOrder.id); toast(result.message, result.ok ? 'success' : 'error') }}><CheckCircle2 size={14} /> Xác nhận thanh toán</button>}
              {selectedOrder.status !== 'CANCELLED' && selectedOrder.status !== 'COMPLETED' && selectedOrder.status !== 'PENDING_PAYMENT' && nextStatus(selectedOrder.status) && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => advanceOrder(selectedOrder)}>Chuyển sang: {ORDER_STATUS_LABEL[nextStatus(selectedOrder.status)!]}</button>
              )}
              {isAdmin && selectedOrder.shipment && (
                <select
                  className="shipment-select"
                  value={selectedOrder.shipment.assignedStaffId ?? ''}
                  onChange={(e) => {
                    const result = assignOrderStaff(selectedOrder.id, e.target.value || null)
                    toast(result.message, result.ok ? 'success' : 'error')
                  }}
                  aria-label="Phân công nhân viên phụ trách"
                >
                  <option value="">Chưa phân công</option>
                  {assignableStaff.map((staff) => (
                    <option key={staff.id} value={staff.id}>{staff.fullName} ({staff.role})</option>
                  ))}
                </select>
              )}
              {selectedOrder.shipment && (
                <select
                  className="shipment-select"
                  value={selectedOrder.shipment.status}
                  onChange={(e) => {
                    const result = updateShipmentStatus(selectedOrder.id, e.target.value as import('../types').ShipmentStatus, 'Cập nhật từ Admin', user.id)
                    toast(result.message, result.ok ? 'success' : 'error')
                  }}
                >
                  {['PENDING', 'READY_FOR_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED'].map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              )}
              {selectedOrder.paymentMethod === 'COD' && selectedOrder.status === 'COMPLETED' && selectedOrder.paymentStatus === 'UNPAID' && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { const result = confirmCodPayment(selectedOrder.id); toast(result.message, result.ok ? 'success' : 'error') }}><Wallet size={14} /> Xác nhận thu tiền</button>
              )}
              {selectedOrder.paymentStatus === 'REFUND_PENDING' && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { const result = completeRefund(selectedOrder.id); toast(result.message, result.ok ? 'success' : 'error') }}><RotateCcw size={14} /> Hoàn tiền</button>
              )}
              {['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP'].includes(selectedOrder.status) && (
                <div className="admin-cancel-box">
                  <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Lý do hủy đơn..." />
                  <button type="button" className="btn btn-danger btn-sm" onClick={cancelSelectedOrder}><Ban size={14} /> Hủy đơn</button>
                </div>
              )}
            </div>
            <div className="admin-order-history">
              <strong>Lịch sử trạng thái</strong>
              {selectedOrder.statusHistory.map((history, index) => (
                <div key={`${history.status}-${index}`}><span>{ORDER_STATUS_LABEL[history.status]}</span><em>{formatDateTime(history.at)}</em>{history.note && <small>{history.note}</small>}</div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(gameTarget) || gameCreateOpen} onClose={() => { setGameTarget(null); setGameCreateOpen(false) }} title={gameCreateOpen ? 'Thêm game mới' : 'Cập nhật game & yêu cầu cấu hình'} size="lg">
        {(gameTarget || gameCreateOpen) && (
          <div className="game-edit-modal">
            {gameTarget && <div className="stock-product"><img src={gameTarget.cover} alt="" /><div><strong>{gameTarget.name}</strong><span>{gameTarget.slug}</span></div></div>}
            <div className="form-row two">
              <label className="field"><span>Tên game *</span><input value={gameForm.name} onChange={(e) => setGameForm((p) => ({ ...p, name: e.target.value }))} /></label>
              <label className="field"><span>Slug *</span><input value={gameForm.slug} onChange={(e) => setGameForm((p) => ({ ...p, slug: e.target.value }))} placeholder="ten-game" /></label>
            </div>
            <label className="field"><span>Ảnh bìa (URL)</span><input value={gameForm.cover} onChange={(e) => setGameForm((p) => ({ ...p, cover: e.target.value }))} placeholder="/games/ten-game.jpg" /></label>
            <div className="form-row three">
              <label className="field"><span>Developer</span><input value={gameForm.developer} onChange={(e) => setGameForm((p) => ({ ...p, developer: e.target.value }))} /></label>
              <label className="field"><span>Publisher</span><input value={gameForm.publisher} onChange={(e) => setGameForm((p) => ({ ...p, publisher: e.target.value }))} /></label>
              <label className="field"><span>Steam App ID</span><input value={gameForm.steamAppId} onChange={(e) => setGameForm((p) => ({ ...p, steamAppId: e.target.value }))} /></label>
            </div>
            <label className="field"><span>Store URL</span><input value={gameForm.storeUrl} onChange={(e) => setGameForm((p) => ({ ...p, storeUrl: e.target.value }))} /></label>
            <div className="form-row two">
              <label className="field"><span>Nguồn cấu hình</span><input value={gameForm.source} onChange={(e) => setGameForm((p) => ({ ...p, source: e.target.value }))} /></label>
              <label className="field"><span>Ngày xác minh</span><input type="date" value={gameForm.verifiedAt} onChange={(e) => setGameForm((p) => ({ ...p, verifiedAt: e.target.value }))} /></label>
            </div>
            <div className="game-req-heading">Cấu hình tối thiểu</div>
            <div className="form-row two">
              <label className="field"><span>CPU tối thiểu</span><input value={gameForm.cpu} onChange={(e) => setGameForm((p) => ({ ...p, cpu: e.target.value }))} /></label>
              <label className="field"><span>GPU tối thiểu</span><input value={gameForm.gpu} onChange={(e) => setGameForm((p) => ({ ...p, gpu: e.target.value }))} /></label>
            </div>
            <div className="form-row two">
              <label className="field"><span>RAM tối thiểu (GB)</span><input type="number" value={gameForm.ramGB} onChange={(e) => setGameForm((p) => ({ ...p, ramGB: e.target.value }))} /></label>
              <label className="field"><span>Lưu trữ tối thiểu (GB)</span><input type="number" value={gameForm.storageGB} onChange={(e) => setGameForm((p) => ({ ...p, storageGB: e.target.value }))} /></label>
            </div>
            <div className="game-req-heading">Cấu hình khuyến nghị</div>
            <div className="form-row two">
              <label className="field"><span>CPU khuyến nghị</span><input value={gameForm.recCpu} onChange={(e) => setGameForm((p) => ({ ...p, recCpu: e.target.value }))} /></label>
              <label className="field"><span>GPU khuyến nghị</span><input value={gameForm.recGpu} onChange={(e) => setGameForm((p) => ({ ...p, recGpu: e.target.value }))} /></label>
            </div>
            <div className="form-row two">
              <label className="field"><span>RAM khuyến nghị (GB)</span><input type="number" value={gameForm.recRamGB} onChange={(e) => setGameForm((p) => ({ ...p, recRamGB: e.target.value }))} /></label>
              <label className="field"><span>Lưu trữ khuyến nghị (GB)</span><input type="number" value={gameForm.recStorageGB} onChange={(e) => setGameForm((p) => ({ ...p, recStorageGB: e.target.value }))} /></label>
            </div>
            <label className="check-line"><input type="checkbox" checked={gameForm.active} onChange={(e) => setGameForm((p) => ({ ...p, active: e.target.checked }))} /> Game đang hoạt động trên Game Finder</label>
            <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={() => { setGameTarget(null); setGameCreateOpen(false) }}>Hủy</button><button type="button" className="btn btn-primary" onClick={saveGame}>{gameCreateOpen ? 'Tạo game' : 'Lưu thay đổi'}</button></div>
          </div>
        )}
      </Modal>
    </div>
  )
}
