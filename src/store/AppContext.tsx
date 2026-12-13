import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  AccountStatus,
  Address,
  AuditLog,
  AuthSession,
  Brand,
  CartItem,
  CategorySetting,
  CategoryView,
  ChatConversation,
  ChatMessage,
  Game,
  GameRequirements,
  NotificationItem,
  Order,
  OrderStatus,
  Product,
  Review,
  ShipmentStatus,
  StaffInvitation,
  StockMovement,
  SystemSettings,
  ThemeMode,
  ToastItem,
  User,
  Variant,
} from '../types'
import { discountPercent, formatAddress, hashPassword, orderCode, randomToken, storageLabel } from '../lib/format'
import { variantStock } from '../lib/search'
import { mergeOrders, ordersUnchanged, pullSharedOrders, pushSharedOrders } from '../lib/orderSync'
import { chatUnchanged, mergeChatState, pullSharedChat, pushSharedChat, type ChatState } from '../lib/chatSync'
import { pullShopState, pushShopState, type ShopSection, type ShopState } from '../lib/shopSync'
import {
  invitationsUnchanged,
  mergeInvitations,
  mergeNotifications,
  mergeUsers,
  notificationsUnchanged,
  pullSharedInvitations,
  pullSharedNotifications,
  pullSharedUsers,
  pushSharedInvitations,
  pushSharedNotifications,
  pushSharedUsers,
  usersUnchanged,
} from '../lib/accountSync'
import {
  BRANDS,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  GAMES,
  PRODUCTS,
  distributeStock,
  load,
  makeSeedNotifications,
  makeSeedOrders,
  makeSeedUsers,
  makeOrderItem,
  normalizeOrders,
  save,
  toCartItem,
} from './data'
import {
  clearGuestCart,
  loadAccountCart,
  loadGuestCart,
  mergeCarts,
  migrateLegacyCart,
  saveAccountCart,
  saveGuestCart,
} from './cartStorage'

export type ProductStatus = 'PUBLISHED' | 'DRAFT' | 'DISABLED' | 'ARCHIVED'

function nextConversationTime(conversation: ChatConversation): string {
  const now = Date.now()
  const latest = Math.max(Date.parse(conversation.updatedAt) || 0, Date.parse(conversation.lastMessageAt) || 0)
  return new Date(latest >= now ? now : Math.max(now, latest + 1)).toISOString()
}

const STRONG_PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const USERNAME_RE = /^(?![.])(?!.*\.\.)[a-zA-Z0-9_.]{3,20}(?<![.])$/
const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'support', 'system', 'api'])

const UNSPECIFIED_REQUIREMENT = /^(tbd|tba|n\/a|unknown|chưa công bố|đang cập nhật|không rõ)$/i
const isBlankRequirement = (value?: string | null) => !String(value ?? '').trim() || UNSPECIFIED_REQUIREMENT.test(String(value).trim())
const isBlankNumber = (value?: number | null) => value == null || !Number.isFinite(value)

function mergeGameRequirements(current: GameRequirements, bundled: GameRequirements): GameRequirements {
  return {
    ...current,
    cpu: isBlankRequirement(current.cpu) ? bundled.cpu : current.cpu,
    gpu: isBlankRequirement(current.gpu) ? bundled.gpu : current.gpu,
    ramGB: isBlankNumber(current.ramGB) ? bundled.ramGB : current.ramGB,
    storageGB: isBlankNumber(current.storageGB) ? bundled.storageGB : current.storageGB,
    os: isBlankRequirement(current.os) ? bundled.os : current.os,
    directx: isBlankRequirement(current.directx) ? bundled.directx : current.directx,
  }
}

function repairGames(list: Game[]): Game[] {
  return list.map((game) => {
    const bundled = GAMES.find((item) => item.id === game.id || item.slug === game.slug)
    if (!bundled) return game
    const minimum = mergeGameRequirements(game.minimum, bundled.minimum)
    const recommended = game.recommended
      ? bundled.recommended
        ? mergeGameRequirements(game.recommended, bundled.recommended)
        : game.recommended
      : bundled.recommended
    if (JSON.stringify(minimum) === JSON.stringify(game.minimum) && JSON.stringify(recommended) === JSON.stringify(game.recommended)) return game
    return { ...game, minimum, recommended }
  })
}

export interface CreateProductInput {
  name: string
  brandSlug: string
  category: Product['category']
  model?: string
  price: number
  originalPrice?: number | null
  stock: number
  cpu: string
  gpu: string
  ramGB: number
  storageGB: number
  screenInch?: number | null
  resolution?: string
  refreshHz?: number | null
  images?: string[]
  description?: string
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function detectHardwareBrand(value: string): string {
  if (/nvidia|geforce|rtx|gtx/i.test(value)) return 'NVIDIA'
  if (/amd|radeon|rx\s?\d/i.test(value)) return 'AMD'
  if (/intel|iris|uhd|arc/i.test(value)) return 'Intel'
  if (/apple/i.test(value)) return 'Apple'
  return ''
}

function shortGpuName(value: string): string {
  return value.replace(/^(NVIDIA\s+GeForce|NVIDIA|AMD\s+Radeon|AMD|Intel|Apple)\s+/i, '').trim()
}

const normalizeEmail = (value: string) => value.trim().toLowerCase()
const normalizePhone = (value: string) => {
  const compact = value.replace(/[\s.\-()]/g, '')
  return compact.startsWith('+84') ? `0${compact.slice(3)}` : compact
}

const isCompletedAccount = (user: User) => user.status !== 'PENDING_VERIFICATION' && user.status !== 'DELETED'

const isEmailReserved = (users: User[], email: string, excludeId?: string) =>
  users.some((user) => user.id !== excludeId && isCompletedAccount(user) && normalizeEmail(user.email) === normalizeEmail(email))

const isPhoneReserved = (users: User[], phone: string, excludeId?: string) => {
  const normalized = normalizePhone(phone)
  return Boolean(normalized) && users.some(
    (user) => user.id !== excludeId && isCompletedAccount(user) && user.phone && normalizePhone(user.phone) === normalized,
  )
}

interface RegisterInput {
  username: string
  email: string
  password: string
  phone?: string
}

interface CreateOrderInput {
  items: CartItem[]
  recipientName: string
  phone: string
  email: string
  province: string
  district: string
  ward: string
  streetAddress: string
  note: string
  shippingMethod: 'STANDARD' | 'EXPRESS'
  paymentMethod: 'COD' | 'QR'
  fromCart: boolean
}

interface ChatIdentity {
  name: string
  contact: string
  guestKey: string
}

interface AppContextValue {
  products: Product[]
  allProducts: Product[]
  brands: Brand[]
  allBrands: Brand[]
  updateBrand: (slug: string, patch: Partial<Brand>) => void
  categories: CategoryView[]
  allCategories: CategoryView[]
  updateCategory: (slug: string, patch: Partial<CategorySetting>) => void
  settings: SystemSettings
  updateSettings: (patch: Partial<SystemSettings>) => void
  games: Game[]
  createGame: (game: Omit<Game, 'id'> & { id?: string }) => Game | null
  updateGame: (gameId: string, patch: Partial<Game>) => void
  toggleGameActive: (gameId: string) => void
  auditLogs: AuditLog[]
  stockMovements: StockMovement[]
  logAudit: (action: string, entityType: string, entityId: string, metadata?: Record<string, unknown>, targetUserId?: string | null) => void
  user: User | null
  users: User[]
  isAdmin: boolean
  isStaff: boolean
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  cart: CartItem[]
  cartCount: number
  cartSelectedCount: number
  cartSubtotal: number
  addToCart: (product: Product, variant: Variant, quantity: number) => { ok: boolean; message: string }
  updateCartQty: (variantId: string, quantity: number) => void
  removeCartItem: (variantId: string) => void
  toggleCartItem: (variantId: string) => void
  setAllCartSelected: (selected: boolean) => void
  removeSelectedCartItems: () => void
  clearCart: () => void
  compareIds: string[]
  toggleCompare: (productId: string) => { ok: boolean; message: string }
  removeCompare: (productId: string) => void
  clearCompare: () => void
  orders: Order[]
  myOrders: Order[]
  createOrder: (input: CreateOrderInput) => Order
  getOrderByCode: (code: string) => Order | undefined
  cancelOrder: (orderId: string, reason: string) => { ok: boolean; message: string }
  updateOrderStatus: (orderId: string, status: OrderStatus) => { ok: boolean; message: string }
  updateShipmentStatus: (orderId: string, status: ShipmentStatus, note?: string, staffId?: string | null) => { ok: boolean; message: string }
  assignOrderStaff: (orderId: string, staffId: string | null) => { ok: boolean; message: string }
  markOrderPaid: (orderId: string) => { ok: boolean; message: string }
  simulatePayment: (orderId: string, success: boolean) => { ok: boolean; message: string }
  expireOrder: (orderId: string) => void
  confirmCodPayment: (orderId: string) => { ok: boolean; message: string }
  completeRefund: (orderId: string) => { ok: boolean; message: string }
  reviews: Review[]
  addReview: (order: Order, itemId: string, rating: number, content: string) => { ok: boolean; message: string }
  login: (email: string, password: string, username?: string) => { ok: boolean; message: string; user?: User; requiresUsername?: boolean; candidates?: string[] }
  register: (input: RegisterInput) => Promise<{ ok: boolean; message: string; userId?: string; field?: 'email' | 'phone' | 'username' }>
  logout: () => void
  updateProfile: (username: string, phone: string) => { ok: boolean; message: string; field?: 'username' | 'phone' }
  changePassword: (current: string, next: string) => { ok: boolean; message: string }
  applyPasswordReset: (userId: string, newPassword: string) => void
  updateEmail: (newEmail: string) => { ok: boolean; message: string; field?: 'email' }
  deleteAccount: () => { ok: boolean; message: string }
  setUserStatus: (userId: string, status: AccountStatus) => { ok: boolean; message: string }
  staffInvitations: StaffInvitation[]
  inviteStaff: (userId: string) => { ok: boolean; message: string; invitation?: StaffInvitation }
  revokeStaffInvitation: (id: string) => { ok: boolean; message: string }
  acceptStaffInvitation: (token: string) => { ok: boolean; message: string; userId?: string }
  removeStaffRole: (userId: string) => { ok: boolean; message: string }
  addAddress: (address: Omit<Address, 'id'>) => void
  addAddressForUser: (userId: string, address: Omit<Address, 'id'>) => void
  updateAddress: (address: Address) => void
  deleteAddress: (id: string) => void
  setDefaultAddress: (id: string) => void
  getStock: (product: Product) => number
  getVariantStock: (product: Product, variant: Variant) => number
  productStatus: (productId: string) => ProductStatus
  setProductStatus: (productId: string, status: ProductStatus) => { ok: boolean; message: string }
  setVariantStatus: (productId: string, variantId: string, status: 'ACTIVE' | 'DISABLED' | 'ARCHIVED') => void
  adjustStock: (productId: string, delta: number, reason: string, variantId?: string | null) => void
  updateProductPrice: (productId: string, newPrice: number) => { ok: boolean; message: string }
  createProduct: (input: CreateProductInput) => { ok: boolean; message: string; product?: Product }
  deleteProduct: (productId: string) => { ok: boolean; message: string }
  notifications: NotificationItem[]
  unreadNotifications: number
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  toasts: ToastItem[]
  toast: (message: string, type?: ToastItem['type']) => void
  dismissToast: (id: number) => void
  chatOpen: boolean
  setChatOpen: (open: boolean) => void
  chatConversations: ChatConversation[]
  myChatConversation: ChatConversation | null
  myChatMessages: ChatMessage[]
  conversationMessages: (conversationId: string) => ChatMessage[]
  chatIdentity: ChatIdentity | null
  setChatIdentity: (identity: ChatIdentity) => void
  chatProduct: ChatMessage['product'] | null
  setChatProduct: (product: ChatMessage['product'] | null) => void
  sendChatMessage: (text: string, product?: ChatMessage['product']) => void
  sendStaffReply: (conversationId: string, text: string) => { ok: boolean; message: string }
  setConversationStatus: (conversationId: string, status: ChatConversation['status']) => { ok: boolean; message: string }
  assignConversation: (conversationId: string, staffId: string | null) => { ok: boolean; message: string }
  markConversationRead: (conversationId: string, role: 'customer' | 'staff') => void
  chatUnread: number
  staffChatUnread: number
}

const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>(() => {
    const stored = load<User[] | null>('users', null)
    const source = stored && stored.length ? stored : makeSeedUsers()
    return source.map((item) => {
      const legacyDemo = item.email === 'customer@laphub.vn' && !item.username
      const username = item.username || (item.email === 'nmcntt.hcmus@gmail.com' ? 'admin' : item.email.split('@')[0])
      return {
        ...item,
        username,
        fullName: username,
        status: item.status || 'ACTIVE',
        updatedAt: item.updatedAt ?? item.createdAt,
        emailVerifiedAt: item.emailVerifiedAt ?? item.createdAt,
        passwordHash: legacyDemo ? hashPassword('Customer@123') : item.passwordHash,
      }
    })
  })
  const [userId, setUserId] = useState<string | null>(() => {
    const session = load<AuthSession | null>('session', null)
    if (session && new Date(session.expiresAt).getTime() > Date.now()) return session.userId
    const legacy = load<string | null>('userId', null)
    if (legacy) {
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
      save('session', { userId: legacy, createdAt: new Date().toISOString(), expiresAt } satisfies AuthSession)
      return legacy
    }
    save('session', null)
    return null
  })
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const stored = load<ThemeMode>('theme', 'light')
    return stored === ('system' as ThemeMode) ? 'light' : stored
  })
  const [cart, setCart] = useState<CartItem[]>(() => {
    const session = load<AuthSession | null>('session', null)
    if (session && new Date(session.expiresAt).getTime() > Date.now()) {
      return loadAccountCart(session.userId)
    }
    const guest = loadGuestCart()
    if (guest.length) return guest
    return migrateLegacyCart()
  })
  const [compareIds, setCompareIds] = useState<string[]>(() => load<string[]>('compare', []))
  const [orders, setOrders] = useState<Order[]>(() => {
    const stored = load<Order[] | null>('orders', null)
    if (stored) return normalizeOrders(stored)
    const seeded = makeSeedOrders(PRODUCTS)
    save('orders', seeded)
    return seeded
  })
  const [reviews, setReviews] = useState<Review[]>(() => load<Review[]>('reviews', []))
  const [stockDelta, setStockDelta] = useState<Record<string, number>>(() => load<Record<string, number>>('stock', {}))
  const [priceOverrides, setPriceOverrides] = useState<Record<string, { price: number; originalPrice: number | null; updatedAt?: string }>>(() =>
    load<Record<string, { price: number; originalPrice: number | null; updatedAt?: string }>>('priceOverrides', {}),
  )
  const [statuses, setStatuses] = useState<Record<string, ProductStatus>>(() => load<Record<string, ProductStatus>>('statuses', {}))
  const [variantStatuses, setVariantStatuses] = useState<Record<string, 'ACTIVE' | 'DISABLED' | 'ARCHIVED'>>(() => load<Record<string, 'ACTIVE' | 'DISABLED' | 'ARCHIVED'>>('variantStatuses', {}))
  const [customProducts, setCustomProducts] = useState<Product[]>(() => load<Product[]>('customProducts', []))
  const [deletedProductIds, setDeletedProductIds] = useState<string[]>(() => load<string[]>('deletedProducts', []))
  const [brands, setBrands] = useState<Brand[]>(() => {
    const stored = load<Brand[] | null>('brands', null)
    const source = stored && stored.length ? stored : BRANDS
    return source.map((brand) => ({ ...brand, status: brand.status ?? 'ACTIVE' }))
  })
  const [categorySettings, setCategorySettings] = useState<CategorySetting[]>(() => {
    const stored = load<CategorySetting[] | null>('categories', null)
    return stored && stored.length ? stored : DEFAULT_CATEGORIES
  })
  const [settings, setSettings] = useState<SystemSettings>(() => {
    const stored = load<SystemSettings | null>('settings', null)
    if (!stored) return DEFAULT_SETTINGS
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      socialFacebook: stored.socialFacebook === 'https://www.facebook.com/' ? '' : stored.socialFacebook,
      socialGithub:
        !stored.socialGithub || stored.socialGithub === 'https://github.com/'
          ? 'https://github.com/nmcnttlt/Laphub'
          : stored.socialGithub,
    }
  })
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => load<AuditLog[]>('auditLogs', []))
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => load<StockMovement[]>('stockMovements', []))
  const [staffInvitations, setStaffInvitations] = useState<StaffInvitation[]>(() =>
    load<StaffInvitation[]>('invitations', []).map((invitation) => {
      const target = users.find((item) => item.id === invitation.userId) ?? users.find((item) => item.email.toLowerCase() === invitation.email.toLowerCase())
      return {
        ...invitation,
        userId: invitation.userId ?? target?.id ?? '',
        fullName: invitation.fullName ?? target?.fullName ?? invitation.email,
        updatedAt: invitation.updatedAt ?? invitation.createdAt,
      }
    }),
  )
  const [games, setGames] = useState<Game[]>(() => {
    const stored = load<Game[] | null>('games', null)
    return repairGames(stored && stored.length ? stored : GAMES)
  })
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    const stored = load<NotificationItem[] | null>('notifications', null)
    const source = stored && stored.length ? stored : makeSeedNotifications()
    return source
      .filter((notification) => notification.audience !== undefined || notification.userId !== undefined)
      .map((notification) => ({ ...notification, updatedAt: notification.updatedAt ?? notification.createdAt }))
  })
  const [shopVersions, setShopVersions] = useState<Partial<Record<ShopSection, string>>>({})
  const shopVersionsRef = useRef<Partial<Record<ShopSection, string>>>({})
  const markShopChange = useCallback((section: ShopSection) => {
    const next = { ...shopVersionsRef.current, [section]: new Date().toISOString() }
    shopVersionsRef.current = next
    setShopVersions(next)
  }, [])
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastId = useRef(1)
  const [chatOpen, setChatOpen] = useState(false)
  const initialChatRef = useRef<ChatState | null>(null)
  if (!initialChatRef.current) {
    const storedConversations = load<ChatConversation[]>('chatConversations', []).map((conversation) => {
      const legacyStatus = conversation.status as string
      return {
        ...conversation,
        status: legacyStatus === 'PENDING' ? (conversation.assignedStaffId ? 'ASSIGNED' : 'OPEN') : conversation.status,
        assignedStaffId: conversation.assignedStaffId ?? null,
        assignedStaffName: conversation.assignedStaffName ?? null,
      }
    })
    initialChatRef.current = mergeChatState(storedConversations, load<ChatMessage[]>('chatMessages', []), [], [])
  }
  const [chatConversations, setChatConversations] = useState<ChatConversation[]>(initialChatRef.current.conversations)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatRef.current.messages)
  const chatConversationsRef = useRef(chatConversations)
  const chatMessagesRef = useRef(chatMessages)
  const [chatIdentity, setChatIdentityState] = useState<ChatIdentity | null>(() => load<ChatIdentity | null>('chatIdentity', null))
  const [chatProduct, setChatProduct] = useState<ChatMessage['product'] | null>(null)
  const clearStaffAssignments = useCallback((staffId: string) => {
    const now = new Date().toISOString()
    setChatConversations((prev) =>
      prev.map((conversation) =>
        conversation.assignedStaffId === staffId
          ? {
              ...conversation,
              assignedStaffId: null,
              assignedStaffName: null,
              status: conversation.status === 'ASSIGNED' ? 'OPEN' : conversation.status,
              updatedAt: now,
            }
          : conversation,
      ),
    )
    setOrders((prev) =>
      prev.map((order) =>
        order.shipment?.assignedStaffId === staffId
          ? { ...order, shipment: { ...order.shipment, assignedStaffId: null }, updatedAt: now }
          : order,
      ),
    )
  }, [])
  const cartPersistReady = useRef(false)
  const restoredOrders = useRef<Set<string>>(new Set())
  const cartSignature = useMemo(
    () => cart.map((item) => `${item.variantId}:${item.quantity}:${item.addedPrice}:${item.addedAt}`).join('|'),
    [cart],
  )

  useEffect(() => save('users', users), [users])
  useEffect(() => save('theme', theme), [theme])
  useEffect(() => save('compare', compareIds), [compareIds])
  useEffect(() => save('orders', orders), [orders])
  useEffect(() => save('reviews', reviews), [reviews])
  useEffect(() => save('stock', stockDelta), [stockDelta])
  useEffect(() => save('priceOverrides', priceOverrides), [priceOverrides])
  useEffect(() => save('statuses', statuses), [statuses])
  useEffect(() => save('variantStatuses', variantStatuses), [variantStatuses])
  useEffect(() => save('customProducts', customProducts), [customProducts])
  useEffect(() => save('deletedProducts', deletedProductIds), [deletedProductIds])
  useEffect(() => save('brands', brands), [brands])
  useEffect(() => save('categories', categorySettings), [categorySettings])
  useEffect(() => save('settings', settings), [settings])
  useEffect(() => save('auditLogs', auditLogs), [auditLogs])
  useEffect(() => save('stockMovements', stockMovements), [stockMovements])
  useEffect(() => save('invitations', staffInvitations), [staffInvitations])
  useEffect(() => save('games', games), [games])
  useEffect(() => save('notifications', notifications), [notifications])
  useEffect(() => save('chatConversations', chatConversations), [chatConversations])
  useEffect(() => save('chatMessages', chatMessages), [chatMessages])
  useEffect(() => save('chatIdentity', chatIdentity), [chatIdentity])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullSharedOrders()
      if (cancelled || !remote) return
      setOrders((prev) => {
        const merged = normalizeOrders(mergeOrders(prev, remote))
        return ordersUnchanged(prev, merged) ? prev : merged
      })
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!orders.length) return
    const timer = window.setTimeout(() => void pushSharedOrders(orders), 500)
    return () => window.clearTimeout(timer)
  }, [orders])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullSharedUsers()
      if (cancelled || !remote) return
      setUsers((prev) => {
        const merged = mergeUsers(prev, remote.filter((user) => user.status !== 'PENDING_VERIFICATION'))
        return usersUnchanged(prev, merged) ? prev : merged
      })
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const sharedUsers = users.filter((user) => user.status !== 'PENDING_VERIFICATION')
    if (!sharedUsers.length) return
    const timer = window.setTimeout(() => void pushSharedUsers(sharedUsers), 500)
    return () => window.clearTimeout(timer)
  }, [users])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullSharedInvitations()
      if (cancelled || !remote) return
      setStaffInvitations((prev) => {
        const merged = mergeInvitations(prev, remote)
        return invitationsUnchanged(prev, merged) ? prev : merged
      })
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!staffInvitations.length) return
    const timer = window.setTimeout(() => void pushSharedInvitations(staffInvitations), 500)
    return () => window.clearTimeout(timer)
  }, [staffInvitations])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullSharedNotifications()
      if (cancelled || !remote) return
      setNotifications((prev) => {
        const merged = mergeNotifications(prev, remote)
        return notificationsUnchanged(prev, merged) ? prev : merged
      })
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!notifications.length) return
    const timer = window.setTimeout(() => void pushSharedNotifications(notifications), 500)
    return () => window.clearTimeout(timer)
  }, [notifications])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullShopState()
      if (cancelled || !remote) return
      const nextVersions = { ...shopVersionsRef.current }
      const applySection = <T,>(section: ShopSection, setter: (value: T) => void) => {
        const incoming = remote[section]
        if (!incoming || typeof incoming.updatedAt !== 'string') return
        const incomingTime = Date.parse(incoming.updatedAt)
        const currentTime = Date.parse(shopVersionsRef.current[section] ?? '') || 0
        if (!Number.isFinite(incomingTime) || incomingTime <= currentTime) return
        setter(incoming.data as T)
        nextVersions[section] = incoming.updatedAt
      }
      applySection<Review[]>('reviews', setReviews)
      applySection<Record<string, { price: number; originalPrice: number | null; updatedAt?: string }>>('priceOverrides', setPriceOverrides)
      applySection<Record<string, ProductStatus>>('statuses', setStatuses)
      applySection<Record<string, 'ACTIVE' | 'DISABLED' | 'ARCHIVED'>>('variantStatuses', setVariantStatuses)
      applySection<Product[]>('customProducts', setCustomProducts)
      applySection<string[]>('deletedProducts', setDeletedProductIds)
      applySection<Record<string, number>>('stockDelta', setStockDelta)
      applySection<Brand[]>('brands', setBrands)
      applySection<CategorySetting[]>('categories', setCategorySettings)
      applySection<SystemSettings>('settings', setSettings)
      applySection<Game[]>('games', (incoming) => setGames(repairGames(incoming)))
      if (JSON.stringify(nextVersions) !== JSON.stringify(shopVersionsRef.current)) {
        shopVersionsRef.current = nextVersions
        setShopVersions(nextVersions)
      }
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!Object.keys(shopVersions).length) return
    const timer = window.setTimeout(() => {
      const state: ShopState = {}
      for (const [section, updatedAt] of Object.entries(shopVersions) as [ShopSection, string][]) {
        let data: unknown
        switch (section) {
          case 'reviews':
            data = reviews
            break
          case 'priceOverrides':
            data = priceOverrides
            break
          case 'statuses':
            data = statuses
            break
          case 'variantStatuses':
            data = variantStatuses
            break
          case 'customProducts':
            data = customProducts
            break
          case 'deletedProducts':
            data = deletedProductIds
            break
          case 'stockDelta':
            data = stockDelta
            break
          case 'brands':
            data = brands
            break
          case 'categories':
            data = categorySettings
            break
          case 'settings':
            data = settings
            break
          case 'games':
            data = games
            break
          default:
            break
        }
        if (data !== undefined) state[section] = { updatedAt, data }
      }
      void pushShopState(state)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [shopVersions, reviews, priceOverrides, statuses, variantStatuses, stockDelta, customProducts, deletedProductIds, brands, categorySettings, settings, games])

  useEffect(() => {
    chatConversationsRef.current = chatConversations
  }, [chatConversations])

  useEffect(() => {
    chatMessagesRef.current = chatMessages
  }, [chatMessages])

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const remote = await pullSharedChat()
      if (cancelled || !remote) return
      const current: ChatState = { conversations: chatConversationsRef.current, messages: chatMessagesRef.current }
      const merged = mergeChatState(current.conversations, current.messages, remote.conversations, remote.messages)
      if (chatUnchanged(current, merged)) return
      chatConversationsRef.current = merged.conversations
      chatMessagesRef.current = merged.messages
      setChatConversations(merged.conversations)
      setChatMessages(merged.messages)
    }
    void pull()
    const timer = window.setInterval(() => void pull(), 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!chatConversations.length && !chatMessages.length) return
    const timer = window.setTimeout(() => void pushSharedChat(chatConversations, chatMessages), 500)
    return () => window.clearTimeout(timer)
  }, [chatConversations, chatMessages])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!event.key || !event.key.startsWith('laphub:v1:')) return
      const key = event.key.slice('laphub:v1:'.length)
      const parseStored = <T,>(fallback: T): T => {
        if (event.newValue == null) return fallback
        try {
          return JSON.parse(event.newValue) as T
        } catch {
          return fallback
        }
      }
      switch (key) {
        case 'users':
          setUsers(parseStored<User[]>(makeSeedUsers()))
          break
        case 'orders':
          setOrders(parseStored<Order[]>([]))
          break
        case 'reviews':
          setReviews(parseStored<Review[]>([]))
          break
        case 'notifications':
          setNotifications(parseStored<NotificationItem[]>([]))
          break
        case 'stock':
          setStockDelta(parseStored<Record<string, number>>({}))
          break
        case 'priceOverrides':
          setPriceOverrides(parseStored<Record<string, { price: number; originalPrice: number | null; updatedAt?: string }>>({}))
          break
        case 'statuses':
          setStatuses(parseStored<Record<string, ProductStatus>>({}))
          break
        case 'variantStatuses':
          setVariantStatuses(parseStored<Record<string, 'ACTIVE' | 'DISABLED' | 'ARCHIVED'>>({}))
          break
        case 'customProducts':
          setCustomProducts(parseStored<Product[]>([]))
          break
        case 'deletedProducts':
          setDeletedProductIds(parseStored<string[]>([]))
          break
        case 'brands':
          setBrands(parseStored<Brand[]>(BRANDS))
          break
        case 'categories':
          setCategorySettings(parseStored<CategorySetting[]>(DEFAULT_CATEGORIES))
          break
        case 'settings':
          setSettings(parseStored<SystemSettings>(DEFAULT_SETTINGS))
          break
        case 'auditLogs':
          setAuditLogs(parseStored<AuditLog[]>([]))
          break
        case 'stockMovements':
          setStockMovements(parseStored<StockMovement[]>([]))
          break
        case 'invitations':
          setStaffInvitations(parseStored<StaffInvitation[]>([]))
          break
        case 'games':
          setGames(repairGames(parseStored<Game[]>(GAMES)))
          break
        case 'chatConversations':
          setChatConversations(parseStored<ChatConversation[]>([]))
          break
        case 'chatMessages':
          setChatMessages(parseStored<ChatMessage[]>([]))
          break
        default:
          break
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  useEffect(() => {
    if (!cartPersistReady.current) {
      cartPersistReady.current = true
      return
    }
    if (userId) saveAccountCart(userId, cart)
    else saveGuestCart(cart)
  }, [cart, cartSignature, userId])

  useEffect(() => {
    if (!userId) return
    const check = () => {
      const session = load<AuthSession | null>('session', null)
      if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
        setUserId(null)
        save('session', null)
        save('userId', null)
        setCart(loadGuestCart())
        setChatIdentityState(null)
      }
    }
    const timer = window.setInterval(check, 60000)
    return () => window.clearInterval(timer)
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const session = load<AuthSession | null>('session', null)
    const target = users.find((u) => u.id === userId)
    const invalid = !session || new Date(session.expiresAt).getTime() <= Date.now() || !target || target.status !== 'ACTIVE'
    if (invalid) {
      setUserId(null)
      save('session', null)
      save('userId', null)
      setCart(loadGuestCart())
      setChatIdentityState(null)
    }
  }, [userId, users])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const setTheme = useCallback((next: ThemeMode) => setThemeState(next), [])

  const user = useMemo(() => users.find((u) => u.id === userId) ?? null, [users, userId])
  const isStaffMember = user?.role === 'ADMIN' || user?.role === 'STAFF'

  const allProducts = useMemo(
    () =>
      [...customProducts, ...PRODUCTS]
        .filter((p) => !deletedProductIds.includes(p.id))
        .map((p) => {
          const stock = Math.max(0, p.stock + (stockDelta[p.id] || 0))
          const variantStocks = distributeStock(stock, p.variants.length)
          const override = priceOverrides[p.id]
          const price = override?.price ?? p.price
          const originalPrice = override ? override.originalPrice : p.originalPrice
          return {
            ...p,
            price,
            originalPrice,
            discountPercent: discountPercent(price, originalPrice),
            stock,
            variants: p.variants.map((variant, index) => ({
              ...variant,
              price: override?.price ?? variant.price,
              originalPrice: override ? override.originalPrice : variant.originalPrice,
              status: variantStatuses[variant.id] ?? variant.status ?? 'ACTIVE',
              stock: variantStocks[index] ?? 0,
            })),
          }
        }),
    [customProducts, deletedProductIds, priceOverrides, stockDelta, variantStatuses],
  )

  const products = useMemo(
    () => allProducts.filter((p) => (statuses[p.id] || 'PUBLISHED') === 'PUBLISHED'),
    [allProducts, statuses],
  )

  useEffect(() => {
    setCart((prev) => {
      const valid = prev.filter((item) => allProducts.some((product) => product.id === item.productId))
      return valid.length === prev.length ? prev : valid
    })
  }, [allProducts])

  const allCategories = useMemo<CategoryView[]>(
    () =>
      [...categorySettings]
        .sort((a, b) => a.order - b.order)
        .map((category) => ({
          ...category,
          count: products.filter((p) => p.categories.includes(category.slug as Product['category'])).length,
        })),
    [categorySettings, products],
  )

  const categories = useMemo(() => allCategories.filter((category) => category.status === 'ACTIVE'), [allCategories])

  const activeBrands = useMemo(() => brands.filter((brand) => (brand.status ?? 'ACTIVE') === 'ACTIVE'), [brands])

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart])
  const cartSelectedCount = useMemo(() => cart.filter((i) => i.selected).reduce((s, i) => s + i.quantity, 0), [cart])
  const cartSubtotal = useMemo(
    () => cart.filter((i) => i.selected).reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  )

  const toast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = toastId.current++
    setToasts((prev) => [...prev, { id, message, type }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3800)
  }, [])

  const dismissToast = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])

  const getStock = useCallback((product: Product) => (product.variants.length ? product.variants.reduce((sum, variant) => sum + variantStock(product, variant), 0) : Math.max(0, product.stock)), [])
  const getVariantStock = useCallback((product: Product, variant: Variant) => variantStock(product, variant), [])

  const addToCart = useCallback(
    (product: Product, variant: Variant, quantity: number) => {
      if (user?.role === 'ADMIN' || user?.role === 'STAFF') {
        return { ok: false, message: 'Tài khoản quản trị/nhân viên không dùng để mua hàng. Vui lòng đăng nhập tài khoản khách hàng.' }
      }
      if ((variant.status ?? 'ACTIVE') !== 'ACTIVE') {
        return { ok: false, message: 'Cấu hình này đang ngừng bán. Vui lòng chọn cấu hình khác.' }
      }
      const stock = variantStock(product, variant)
      if (stock === 0 && !product.preOrder) {
        return { ok: false, message: 'Sản phẩm tạm hết hàng, vui lòng chọn cấu hình khác.' }
      }
      const max = product.preOrder && stock === 0 ? 5 : stock
      let capped = false
      setCart((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id)
        if (existing) {
          const nextQty = Math.min(max, existing.quantity + quantity)
          if (nextQty === existing.quantity) capped = true
          return prev.map((i) => (i.variantId === variant.id ? { ...i, quantity: nextQty, selected: stock > 0 || product.preOrder } : i))
        }
        const qty = Math.min(max, Math.max(1, quantity))
        if (qty < quantity) capped = true
        return [...prev, toCartItem(product, variant, qty)]
      })
      if (capped) return { ok: true, message: `Đã thêm vào giỏ. Số lượng được giới hạn theo tồn kho (${max}).` }
      return { ok: true, message: 'Đã thêm sản phẩm vào giỏ hàng.' }
    },
    [user],
  )

  const updateCartQty = useCallback(
    (variantId: string, quantity: number) => {
      setCart((prev) =>
        prev.map((item) => {
          if (item.variantId !== variantId) return item
          const product = allProducts.find((p) => p.id === item.productId)
          const variant = product?.variants.find((v) => v.id === variantId)
          const stock = product && variant ? variantStock(product, variant) : item.stock
          const max = item.preOrder ? Math.min(5, stock || 5) : stock
          const qty = Math.max(1, Math.min(Math.max(1, max), quantity))
          return { ...item, quantity: qty, stock }
        }),
      )
    },
    [allProducts],
  )

  const removeCartItem = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId))
  }, [])

  const toggleCartItem = useCallback((variantId: string) => {
    setCart((prev) => prev.map((i) => (i.variantId === variantId ? { ...i, selected: !i.selected } : i)))
  }, [])

  const setAllCartSelected = useCallback(
    (selected: boolean) => {
      setCart((prev) =>
        prev.map((item) => {
          const product = allProducts.find((p) => p.id === item.productId)
          const variant = product?.variants.find((v) => v.id === item.variantId)
          const stock = product && variant ? variantStock(product, variant) : item.stock
          return { ...item, stock, selected: selected && (stock > 0 || item.preOrder) }
        }),
      )
    },
    [allProducts],
  )

  const removeSelectedCartItems = useCallback(() => {
    setCart((prev) => prev.filter((i) => !i.selected))
  }, [])

  const clearCart = useCallback(() => setCart([]), [])

  const toggleCompare = useCallback((productId: string) => {
    let result = { ok: true, message: '' }
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId)
      if (prev.length >= 4) {
        result = { ok: false, message: 'Chỉ có thể so sánh tối đa 4 sản phẩm.' }
        return prev
      }
      return [...prev, productId]
    })
    return result
  }, [])

  const removeCompare = useCallback((productId: string) => setCompareIds((prev) => prev.filter((id) => id !== productId)), [])
  const clearCompare = useCallback(() => setCompareIds([]), [])

  const login = useCallback(
    (emailInput: string, password: string, username?: string) => {
      const email = emailInput.trim().toLowerCase()
      const matches = users.filter((u) => u.email.toLowerCase() === email && u.passwordHash === hashPassword(password))
      if (!matches.length) {
        return { ok: false, message: 'Email hoặc mật khẩu không chính xác.' }
      }
      const activeMatches = matches.filter((u) => u.status === 'ACTIVE')
      if (!activeMatches.length) {
        return { ok: false, message: 'Tài khoản chưa được xác minh hoặc đã bị khóa. Vui lòng liên hệ LapHub.' }
      }
      if (activeMatches.length > 1 && !username) {
        return {
          ok: false,
          message: 'Email này liên kết với nhiều tài khoản. Vui lòng chọn username.',
          requiresUsername: true,
          candidates: activeMatches.map((u) => u.username),
        }
      }
      const found = username ? activeMatches.find((u) => u.username.toLowerCase() === username.toLowerCase()) : activeMatches[0]
      if (!found) {
        return { ok: false, message: 'Username không thuộc email này hoặc mật khẩu không chính xác.' }
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === found.id ? { ...u, lastLoginAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : u,
        ),
      )
      setUserId(found.id)
      setChatIdentityState(null)
      const session: AuthSession = {
        userId: found.id,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      }
      save('session', session)
      save('userId', found.id)
      const guestItems = loadGuestCart()
      const accountCart = loadAccountCart(found.id)
      setCart(mergeCarts(accountCart, guestItems.length ? guestItems : cart, allProducts))
      clearGuestCart()
      return { ok: true, message: 'Đăng nhập thành công.', user: found }
    },
    [allProducts, cart, users],
  )

  const register = useCallback(
    async (input: RegisterInput): Promise<{ ok: boolean; message: string; userId?: string; field?: 'email' | 'phone' | 'username' }> => {
      const email = normalizeEmail(input.email)
      const username = input.username.trim()
      const phone = normalizePhone(input.phone ?? '')
      if (!EMAIL_RE.test(email)) return { ok: false, message: 'Email chưa đúng định dạng.', field: 'email' }
      if (!USERNAME_RE.test(username)) return { ok: false, message: 'Username chưa đúng định dạng.', field: 'username' }
      if (!phone) return { ok: false, message: 'Vui lòng nhập số điện thoại.', field: 'phone' }
      if (!STRONG_PASSWORD_RE.test(input.password)) return { ok: false, message: 'Mật khẩu chưa đáp ứng chính sách bảo mật.' }
      if (isEmailReserved(users, email)) {
        return {
          ok: false,
          message: 'Email này đã gắn với một tài khoản. Hãy xóa tài khoản đó hoặc đổi email trước khi đăng ký tài khoản mới.',
          field: 'email',
        }
      }
      if (isPhoneReserved(users, phone)) {
        return {
          ok: false,
          message: 'Số điện thoại này đã gắn với một tài khoản. Hãy xóa tài khoản đó hoặc đổi số điện thoại trước khi đăng ký tài khoản mới.',
          field: 'phone',
        }
      }
      const now = new Date().toISOString()
      const newUser: User = {
        id: `u-${Date.now()}`,
        username,
        email,
        phone,
        passwordHash: hashPassword(input.password),
        role: 'CUSTOMER',
        fullName: username,
        addresses: [],
        createdAt: now,
        updatedAt: now,
        status: 'ACTIVE',
        emailVerifiedAt: now,
      }
      setUsers((prev) => [
        ...prev.filter(
          (item) =>
            !(
              item.status === 'PENDING_VERIFICATION' &&
              (normalizeEmail(item.email) === email || (phone && normalizePhone(item.phone) === phone))
            ),
        ),
        newUser,
      ])
      sessionStorage.setItem('laphub:pendingUserId', newUser.id)
      return { ok: true, message: 'Tạo tài khoản thành công.', userId: newUser.id }
    },
    [users],
  )

  const logout = useCallback(() => {
    if (user) saveAccountCart(user.id, cart)
    setUserId(null)
    save('session', null)
    save('userId', null)
    setCart(loadGuestCart())
    setChatIdentityState(null)
  }, [cart, user])

  const updateUser = useCallback((id: string, updater: (u: User) => User) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...updater(u), updatedAt: new Date().toISOString() } : u)))
  }, [])

  const logAudit = useCallback(
    (action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}, targetUserId: string | null = null) => {
      const actor = users.find((u) => u.id === userId) ?? null
      const entry: AuditLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actorUserId: userId,
        actorName: actor?.fullName ?? 'Hệ thống',
        targetUserId,
        action,
        entityType,
        entityId,
        metadata: JSON.stringify(metadata),
        ipAddress: '127.0.0.1',
        createdAt: new Date().toISOString(),
      }
      setAuditLogs((prev) => [entry, ...prev].slice(0, 500))
    },
    [userId, users],
  )

  const updateProfile = useCallback(
    (username: string, phone: string): { ok: boolean; message: string; field?: 'username' | 'phone' } => {
      if (!user) return { ok: false, message: 'Vui lòng đăng nhập.' }
      const nextUsername = username.trim()
      if (!USERNAME_RE.test(nextUsername)) {
        return {
          ok: false,
          message: 'Username 3–20 ký tự, chỉ gồm chữ, số, dấu chấm hoặc gạch dưới.',
          field: 'username',
        }
      }
      if (RESERVED_USERNAMES.has(nextUsername.toLowerCase())) {
        return { ok: false, message: 'Username này dành riêng cho hệ thống.', field: 'username' }
      }
      const nextPhone = normalizePhone(phone)
      if (isPhoneReserved(users, nextPhone, user.id)) {
        return { ok: false, message: 'Số điện thoại đã được sử dụng bởi tài khoản khác.', field: 'phone' }
      }
      const now = new Date().toISOString()
      updateUser(user.id, (u) => ({ ...u, username: nextUsername, fullName: nextUsername, phone: nextPhone }))
      if (nextUsername !== user.username) {
        setChatConversations((prev) =>
          prev.map((conversation) => {
            const isCustomer = conversation.customerId === user.id
            const isAssignedStaff = conversation.assignedStaffId === user.id
            if (!isCustomer && !isAssignedStaff) return conversation
            return {
              ...conversation,
              customerName: isCustomer ? nextUsername : conversation.customerName,
              assignedStaffName: isAssignedStaff ? nextUsername : conversation.assignedStaffName,
              updatedAt: now,
            }
          }),
        )
        setChatMessages((prev) => prev.map((message) => (message.senderId === user.id ? { ...message, senderName: nextUsername } : message)))
        setStaffInvitations((prev) =>
          prev.map((invitation) => (invitation.userId === user.id ? { ...invitation, fullName: nextUsername, updatedAt: now } : invitation)),
        )
        setReviews((prev) => prev.map((review) => (review.userId === user.id ? { ...review, name: nextUsername } : review)))
      }
      return { ok: true, message: 'Đã lưu thay đổi thông tin cá nhân.' }
    },
    [setChatConversations, setChatMessages, setReviews, setStaffInvitations, user, users, updateUser],
  )

  const changePassword = useCallback(
    (current: string, next: string) => {
      if (!user) return { ok: false, message: 'Vui lòng đăng nhập.' }
      if (user.passwordHash !== hashPassword(current)) return { ok: false, message: 'Mật khẩu hiện tại không chính xác.' }
      if (!STRONG_PASSWORD_RE.test(next)) return { ok: false, message: 'Mật khẩu mới chưa đáp ứng chính sách bảo mật.' }
      if (hashPassword(next) === user.passwordHash) return { ok: false, message: 'Mật khẩu mới không được trùng mật khẩu hiện tại.' }
      updateUser(user.id, (u) => ({ ...u, passwordHash: hashPassword(next) }))
      setUserId(null)
      save('session', null)
      save('userId', null)
      setChatIdentityState(null)
      return { ok: true, message: 'Đã cập nhật mật khẩu. Vui lòng đăng nhập lại.' }
    },
    [user, updateUser],
  )

  const applyPasswordReset = useCallback(
    (targetUserId: string, next: string) => {
      updateUser(targetUserId, (u) => ({ ...u, passwordHash: hashPassword(next) }))
      if (targetUserId === userId) {
        setUserId(null)
        save('session', null)
        save('userId', null)
      }
    },
    [updateUser, userId],
  )

  const updateEmail = useCallback(
    (newEmailInput: string): { ok: boolean; message: string; field?: 'email' } => {
      if (!user) return { ok: false, message: 'Vui lòng đăng nhập.' }
      const newEmail = normalizeEmail(newEmailInput)
      if (!newEmail || !EMAIL_RE.test(newEmail)) return { ok: false, message: 'Email mới chưa đúng định dạng.', field: 'email' }
      if (newEmail === normalizeEmail(user.email)) return { ok: false, message: 'Email mới phải khác email hiện tại.', field: 'email' }
      if (isEmailReserved(users, newEmail, user.id)) {
        return { ok: false, message: 'Email mới đã được sử dụng bởi tài khoản khác.', field: 'email' }
      }
      updateUser(user.id, (u) => ({ ...u, email: newEmail }))
      logAudit('EMAIL_CHANGED', 'User', user.id, { oldEmail: user.email, newEmail }, user.id)
      return { ok: true, message: 'Đã cập nhật email đăng nhập.' }
    },
    [logAudit, updateUser, user, users],
  )

  const deleteAccount = useCallback(
    () => {
      if (!user) return { ok: false, message: 'Vui lòng đăng nhập.' }
      if (user.role === 'ADMIN' && users.filter((item) => item.role === 'ADMIN' && item.id !== user.id && item.status === 'ACTIVE').length === 0) {
        return { ok: false, message: 'Không thể xóa ADMIN đang hoạt động cuối cùng.' }
      }
      const deletedUserId = user.id
      const deletedEmail = user.email
      const conversationIds = new Set(
        chatConversations.filter((conversation) => conversation.customerId === deletedUserId).map((conversation) => conversation.id),
      )
      logAudit('ACCOUNT_DELETED', 'User', deletedUserId, { email: deletedEmail, role: user.role }, deletedUserId)
      if (user.role === 'STAFF' || user.role === 'ADMIN') clearStaffAssignments(deletedUserId)
      setUsers((prev) =>
        prev.map((item) =>
          item.id === deletedUserId ? { ...item, status: 'DELETED', updatedAt: new Date().toISOString() } : item,
        ),
      )
      setReviews((prev) => prev.filter((review) => review.userId !== deletedUserId))
      setNotifications((prev) => prev.filter((notification) => notification.userId !== deletedUserId))
      setChatConversations((prev) => prev.filter((conversation) => conversation.customerId !== deletedUserId))
      setChatMessages((prev) => prev.filter((message) => !conversationIds.has(message.conversationId)))
      localStorage.removeItem(`laphub_account_cart_v1_${deletedUserId}`)
      setUserId(null)
      save('session', null)
      save('userId', null)
      setCart(loadGuestCart())
      setChatIdentityState(null)
      return { ok: true, message: 'Tài khoản của bạn đã được xóa.' }
    },
    [chatConversations, clearStaffAssignments, logAudit, setCart, setChatConversations, setChatMessages, setNotifications, setReviews, setUserId, setUsers, user, users],
  )

  const setUserStatus = useCallback(
    (targetId: string, status: AccountStatus) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được thay đổi trạng thái tài khoản.' }
      const target = users.find((u) => u.id === targetId)
      if (!target) return { ok: false, message: 'Không tìm thấy tài khoản.' }
      if (target.id === user.id && status !== 'ACTIVE') return { ok: false, message: 'Bạn không thể tự khóa tài khoản đang đăng nhập.' }
      if (target.role === 'ADMIN' && status !== 'ACTIVE' && users.filter((u) => u.role === 'ADMIN' && u.status === 'ACTIVE').length <= 1) {
        return { ok: false, message: 'Không thể khóa ADMIN đang hoạt động cuối cùng.' }
      }
      updateUser(targetId, (u) => ({ ...u, status }))
      if (status !== 'ACTIVE' && (target.role === 'STAFF' || target.role === 'ADMIN')) {
        clearStaffAssignments(targetId)
      }
      if (targetId === userId && status !== 'ACTIVE') {
        setUserId(null)
        save('session', null)
        save('userId', null)
      }
      logAudit('ACCOUNT_STATUS_CHANGED', 'User', targetId, { oldStatus: target.status, newStatus: status }, targetId)
      return { ok: true, message: `Đã cập nhật trạng thái tài khoản sang ${status}.` }
    },
    [clearStaffAssignments, logAudit, updateUser, user, userId, users],
  )

  const inviteStaff = useCallback(
    (targetUserId: string) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được mời nhân viên.' }
      const target = users.find((item) => item.id === targetUserId)
      if (!target) return { ok: false, message: 'Không tìm thấy tài khoản khách hàng cần mời.' }
      if (target.role !== 'CUSTOMER') return { ok: false, message: 'Chỉ có thể mời tài khoản khách hàng.' }
      if (target.status !== 'ACTIVE') return { ok: false, message: 'Tài khoản này không ở trạng thái hoạt động.' }
      if (
        staffInvitations.some(
          (item) =>
            item.status === 'PENDING' &&
            (item.userId === target.id || item.email.toLowerCase() === target.email.toLowerCase()),
        )
      ) {
        return { ok: false, message: 'Tài khoản này đã có lời mời đang chờ.' }
      }
      const now = new Date().toISOString()
      const invitation: StaffInvitation = {
        id: `inv-${Date.now()}`,
        userId: target.id,
        email: target.email,
        fullName: target.fullName || target.email,
        token: randomToken(),
        status: 'PENDING',
        createdById: user.id,
        createdAt: now,
        updatedAt: now,
        expiresAt: new Date(Date.now() + 72 * 3600000).toISOString(),
      }
      setStaffInvitations((prev) => [invitation, ...prev])
      setNotifications((prev) => [
        {
          id: `n-staff-invite-${invitation.id}`,
          title: 'Lời mời trở thành nhân viên LapHub',
          body: `${user.fullName} đã mời bạn tham gia vận hành LapHub. Nhấn để xem và xác nhận lời mời.`,
          type: 'system',
          read: false,
          createdAt: now,
          updatedAt: now,
          href: `/staff-invite/${invitation.token}`,
          userId: target.id,
        },
        ...prev,
      ])
      logAudit('STAFF_INVITED', 'StaffInvitation', invitation.id, { email: target.email, userId: target.id })
      return { ok: true, message: `Đã gửi lời mời vào thông báo của ${target.fullName || target.email}.`, invitation }
    },
    [logAudit, staffInvitations, user, users],
  )

  const revokeStaffInvitation = useCallback(
    (id: string) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được thu hồi lời mời.' }
      const now = new Date().toISOString()
      setStaffInvitations((prev) =>
        prev.map((invitation) => (invitation.id === id ? { ...invitation, status: 'REVOKED', updatedAt: now } : invitation)),
      )
      setNotifications((prev) =>
        prev.map((notification) =>
          notification.id === `n-staff-invite-${id}`
            ? {
                ...notification,
                title: 'Lời mời nhân viên đã bị thu hồi',
                body: 'Lời mời trở thành nhân viên LapHub đã bị quản trị viên thu hồi.',
                read: true,
                updatedAt: now,
              }
            : notification,
        ),
      )
      logAudit('STAFF_INVITATION_REVOKED', 'StaffInvitation', id, {})
      return { ok: true, message: 'Đã thu hồi lời mời.' }
    },
    [logAudit, user],
  )

  const acceptStaffInvitation = useCallback(
    (token: string) => {
      const invitation = staffInvitations.find((i) => i.token === token && i.status === 'PENDING')
      if (!invitation) return { ok: false, message: 'Lời mời không hợp lệ hoặc đã được sử dụng.' }
      if (new Date(invitation.expiresAt).getTime() < Date.now()) return { ok: false, message: 'Lời mời đã hết hạn.' }
      if (!user) return { ok: false, message: 'Vui lòng đăng nhập bằng tài khoản được mời.' }
      const target = users.find((item) => item.id === invitation.userId) ?? users.find((item) => item.email.toLowerCase() === invitation.email.toLowerCase())
      if (!target) return { ok: false, message: 'Tài khoản được mời không còn tồn tại.' }
      if (target.id !== user.id) return { ok: false, message: `Lời mời này dành cho tài khoản ${invitation.email}.` }
      if (target.role === 'ADMIN') return { ok: false, message: 'Tài khoản quản trị không thể chuyển thành STAFF.' }
      if (target.role !== 'STAFF') {
        updateUser(target.id, (item) => ({ ...item, role: 'STAFF' }))
      }
      const now = new Date().toISOString()
      setStaffInvitations((prev) =>
        prev.map((item) => (item.id === invitation.id ? { ...item, status: 'ACCEPTED', updatedAt: now } : item)),
      )
      setNotifications((prev) =>
        prev.map((notification) =>
          notification.id === `n-staff-invite-${invitation.id}`
            ? {
                ...notification,
                title: 'Bạn đã trở thành nhân viên LapHub',
                body: 'Lời mời đã được xác nhận. Bạn có thể vào trang quản trị để bắt đầu làm việc.',
                href: '/admin?tab=dashboard',
                read: true,
                updatedAt: now,
              }
            : notification,
        ),
      )
      logAudit('STAFF_INVITATION_ACCEPTED', 'User', target.id, { email: invitation.email, invitationId: invitation.id }, target.id)
      return { ok: true, message: 'Bạn đã trở thành nhân viên LapHub.', userId: target.id }
    },
    [logAudit, staffInvitations, updateUser, user, users],
  )

  const removeStaffRole = useCallback(
    (targetUserId: string) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được gỡ quyền STAFF.' }
      const target = users.find((item) => item.id === targetUserId)
      if (!target) return { ok: false, message: 'Không tìm thấy tài khoản.' }
      if (target.role !== 'STAFF') return { ok: false, message: 'Tài khoản này không phải STAFF.' }
      updateUser(target.id, (item) => ({ ...item, role: 'CUSTOMER' }))
      clearStaffAssignments(target.id)
      const now = new Date().toISOString()
      setNotifications((prev) => [
        {
          id: `n-staff-removed-${target.id}-${Date.now()}`,
          title: 'Quyền nhân viên đã được gỡ',
          body: 'Tài khoản của bạn đã trở về Khách hàng. Bạn vẫn có thể tiếp tục mua sắm và sử dụng các tính năng dành cho khách hàng.',
          type: 'system',
          read: false,
          createdAt: now,
          updatedAt: now,
          href: '/profile?tab=info',
          userId: target.id,
        },
        ...prev,
      ])
      logAudit('STAFF_ROLE_REMOVED', 'User', target.id, { email: target.email }, target.id)
      return { ok: true, message: `Đã gỡ quyền STAFF của ${target.fullName || target.email}. Tài khoản đã trở về CUSTOMER.` }
    },
    [clearStaffAssignments, logAudit, updateUser, user, users],
  )

  const addAddress = useCallback(
    (address: Omit<Address, 'id'>) => {
      if (!user) return
      updateUser(user.id, (u) => {
        const isFirst = u.addresses.length === 0
        const newAddress: Address = {
          ...address,
          id: `addr-${Date.now()}`,
          isDefault: isFirst ? true : address.isDefault,
        }
        let addresses = isFirst ? [{ ...newAddress, isDefault: true }] : [...u.addresses, newAddress]
        if (address.isDefault && !isFirst) {
          addresses = addresses.map((a) => ({ ...a, isDefault: a.id === newAddress.id }))
        }
        return { ...u, addresses }
      })
      toast('Đã lưu địa chỉ giao hàng.')
    },
    [user, updateUser, toast],
  )

  const addAddressForUser = useCallback(
    (userId: string, address: Omit<Address, 'id'>) => {
      updateUser(userId, (u) => {
        const newAddress = { ...address, id: `addr-${Date.now()}`, isDefault: u.addresses.length === 0 ? true : address.isDefault }
        const addresses = newAddress.isDefault
          ? [...u.addresses.map((a) => ({ ...a, isDefault: false })), newAddress]
          : [...u.addresses, newAddress]
        return { ...u, addresses }
      })
    },
    [updateUser],
  )

  const updateAddress = useCallback(
    (address: Address) => {
      if (!user) return
      updateUser(user.id, (u) => {
        let addresses = u.addresses.map((a) => (a.id === address.id ? address : a))
        if (address.isDefault) addresses = addresses.map((a) => ({ ...a, isDefault: a.id === address.id }))
        return { ...u, addresses }
      })
      toast('Đã cập nhật địa chỉ.')
    },
    [user, updateUser, toast],
  )

  const deleteAddress = useCallback(
    (id: string) => {
      if (!user) return
      updateUser(user.id, (u) => {
        const target = u.addresses.find((a) => a.id === id)
        let addresses = u.addresses.filter((a) => a.id !== id)
        if (target?.isDefault && addresses.length) addresses = addresses.map((a, i) => ({ ...a, isDefault: i === 0 }))
        return { ...u, addresses }
      })
      toast('Đã xóa địa chỉ.')
    },
    [user, updateUser, toast],
  )

  const setDefaultAddress = useCallback(
    (id: string) => {
      if (!user) return
      updateUser(user.id, (u) => ({ ...u, addresses: u.addresses.map((a) => ({ ...a, isDefault: a.id === id })) }))
      toast('Đã đặt làm địa chỉ mặc định.')
    },
    [user, updateUser, toast],
  )

  const createOrder = useCallback(
    (input: CreateOrderInput) => {
      const subtotal = input.items.reduce((s, i) => s + i.price * i.quantity, 0)
      const shippingFee = input.shippingMethod === 'EXPRESS' ? settings.expressFee : 0
      const isQr = input.paymentMethod === 'QR'
      const now = new Date().toISOString()
      const shipmentStatus: ShipmentStatus = isQr ? 'PENDING' : 'PENDING'
      const order: Order = {
        id: `o-${Date.now()}`,
        code: orderCode(),
        userId: user?.id ?? null,
        guestEmail: user ? null : input.email,
        guestToken: user ? null : randomToken(),
        items: input.items.map(makeOrderItem),
        subtotal,
        shippingFee,
        discount: 0,
        total: subtotal + shippingFee,
        shippingMethod: input.shippingMethod,
        paymentMethod: input.paymentMethod,
        paymentStatus: isQr ? 'PENDING' : 'UNPAID',
        paymentToken: isQr ? randomToken() : null,
        status: isQr ? 'PENDING_PAYMENT' : 'CONFIRMED',
        statusHistory: [{ status: isQr ? 'PENDING_PAYMENT' : 'CONFIRMED', at: now }],
        shipment: {
          status: shipmentStatus,
          assignedStaffId: null,
          carrier: 'LapHub Express',
          trackingCode: `LHX${Date.now().toString().slice(-6)}`,
          history: [{ status: shipmentStatus, at: now, note: 'Đơn hàng mới được tạo' }],
        },
        recipientName: input.recipientName,
        phone: input.phone,
        email: input.email,
        address: formatAddress(input),
        note: input.note,
        createdAt: now,
        updatedAt: now,
      }
      setOrders((prev) => [order, ...prev])
      const movements: StockMovement[] = []
      for (const item of input.items) {
        if (item.preOrder) continue
        const product = allProducts.find((p) => p.id === item.productId)
        if (!product) continue
        const before = product.stock
        const after = Math.max(0, before - item.quantity)
        movements.push({
          id: `mv-${Date.now()}-${item.variantId}`,
          productId: product.id,
          productName: product.name,
          variantId: item.variantId,
          variantName: item.variantName,
          sku: item.sku,
          movementType: 'ORDER_RESERVED',
          quantityDelta: -item.quantity,
          quantityBefore: before,
          quantityAfter: after,
          reason: `Giữ hàng cho đơn ${order.code}`,
          actorUserId: user?.id ?? null,
          orderId: order.id,
          createdAt: now,
        })
      }
      if (movements.length) setStockMovements((prev) => [...movements, ...prev].slice(0, 1000))
      setStockDelta((prev) => {
        const next = { ...prev }
        for (const item of input.items) {
          if (!item.preOrder) next[item.productId] = (next[item.productId] || 0) - item.quantity
        }
        return next
      })
      markShopChange('stockDelta')
      if (input.fromCart) {
        const ids = new Set(input.items.map((i) => i.variantId))
        setCart((prev) => prev.filter((i) => !ids.has(i.variantId)))
      }
      const newNotifications: NotificationItem[] = []
      if (order.userId) {
        newNotifications.push({
          id: `n-order-${order.id}`,
          title: 'Đặt hàng thành công',
          body: `Đơn hàng ${order.code} đã được tạo. Tổng thanh toán ${new Intl.NumberFormat('vi-VN').format(order.total)}đ.`,
          type: 'order',
          read: false,
          createdAt: now,
          updatedAt: now,
          href: `/checkout/success/${order.code}`,
          userId: order.userId,
          audience: 'customer',
        })
      }
      newNotifications.push({
        id: `n-order-staff-${order.id}`,
        title: 'Đơn hàng mới cần xử lý',
        body: `${order.recipientName} vừa đặt đơn ${order.code} · ${new Intl.NumberFormat('vi-VN').format(order.total)}đ.`,
        type: 'order',
        read: false,
        createdAt: now,
        updatedAt: now,
        href: '/admin?tab=orders',
        userId: null,
        audience: 'staff',
      })
      setNotifications((prev) => [...newNotifications, ...prev])
      logAudit('ORDER_CREATED', 'Order', order.id, { code: order.code, total: order.total, paymentMethod: order.paymentMethod })
      return order
    },
    [allProducts, logAudit, markShopChange, settings.expressFee, user],
  )

  const getOrderByCode = useCallback((code: string) => orders.find((o) => o.code === code), [orders])

  const restoreStock = useCallback(
    (order: Order) => {
      if (order.id.startsWith('seed-') || order.stockRestored || restoredOrders.current.has(order.id)) return
      restoredOrders.current.add(order.id)
      const now = new Date().toISOString()
      const movements: StockMovement[] = []
      for (const item of order.items) {
        if (item.isPreOrder) continue
        const product = allProducts.find((p) => p.id === item.productId)
        if (!product) continue
        const before = product.stock
        const after = before + item.quantity
        movements.push({
          id: `mv-${Date.now()}-${item.variantId}-release-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          productName: product.name,
          variantId: item.variantId,
          variantName: item.variantName,
          sku: item.sku,
          movementType: 'ORDER_RELEASED',
          quantityDelta: item.quantity,
          quantityBefore: before,
          quantityAfter: after,
          reason: `Hoàn tồn kho cho đơn ${order.code}`,
          actorUserId: userId,
          orderId: order.id,
          createdAt: now,
        })
      }
      if (movements.length) setStockMovements((prev) => [...movements, ...prev].slice(0, 1000))
      setStockDelta((prev) => {
        const next = { ...prev }
        for (const item of order.items) {
          if (!item.isPreOrder) next[item.productId] = (next[item.productId] || 0) + item.quantity
        }
        return next
      })
      markShopChange('stockDelta')
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, stockRestored: true } : o)))
    },
    [allProducts, markShopChange, userId],
  )

  const cancelOrder = useCallback(
    (orderId: string, reason: string) => {
      const order = orders.find((o) => o.id === orderId)
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (!['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP'].includes(order.status)) {
        return { ok: false, message: 'Đơn hàng đã bàn giao vận chuyển hoặc đã kết thúc, không thể hủy.' }
      }
      const now = new Date().toISOString()
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'CANCELLED',
                paymentStatus: o.paymentStatus === 'PAID' ? 'REFUND_PENDING' : o.paymentStatus === 'PENDING' ? 'FAILED' : o.paymentStatus,
                statusHistory: [...o.statusHistory, { status: 'CANCELLED', at: now, note: reason }],
                refundStatus: o.paymentStatus === 'PAID' ? 'PENDING' : o.refundStatus,
                shipment: o.shipment ? { ...o.shipment, status: 'PENDING', history: [...o.shipment.history, { status: 'PENDING', at: now, note: 'Đơn bị hủy trước khi bàn giao' }] } : o.shipment,
                cancelledAt: now,
                cancelReason: reason,
                updatedAt: now,
              }
            : o,
        ),
      )
      restoreStock(order)
      logAudit('ORDER_CANCELLED', 'Order', orderId, { code: order.code, reason, oldStatus: order.status }, order.userId)
      return { ok: true, message: 'Đã hủy đơn hàng.' }
    },
    [logAudit, orders, restoreStock],
  )

  const shipmentStatusForOrder = (status: OrderStatus): ShipmentStatus => {
    switch (status) {
      case 'CONFIRMED':
      case 'PROCESSING':
        return 'PENDING'
      case 'READY_TO_SHIP':
        return 'READY_FOR_PICKUP'
      case 'SHIPPING':
        return 'IN_TRANSIT'
      case 'COMPLETED':
        return 'DELIVERED'
      default:
        return 'PENDING'
    }
  }

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được cập nhật trạng thái đơn hàng.' }
      const order = orders.find((o) => o.id === orderId)
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (user?.role === 'STAFF' && order.shipment?.assignedStaffId !== user.id) {
        return { ok: false, message: 'STAFF chỉ cập nhật đơn hàng được ADMIN phân công.' }
      }
      const flow: OrderStatus[] = ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPING', 'COMPLETED']
      const currentIdx = flow.indexOf(order.status)
      const nextIdx = flow.indexOf(status)
      if (currentIdx === -1 || nextIdx === -1 || nextIdx !== currentIdx + 1) {
        return { ok: false, message: 'Chuyển trạng thái không hợp lệ theo quy trình.' }
      }
      if (order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'PAID') {
        return { ok: false, message: 'Đơn QR chưa thanh toán không thể xác nhận.' }
      }
      const now = new Date().toISOString()
      const nextShipmentStatus = shipmentStatusForOrder(status)
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status,
                statusHistory: [...o.statusHistory, { status, at: now }],
                shipment: o.shipment
                  ? {
                      ...o.shipment,
                      status: nextShipmentStatus,
                      history: [...o.shipment.history, { status: nextShipmentStatus, at: now, note: `Cập nhật theo trạng thái đơn ${status}` }],
                    }
                  : o.shipment,
                completedAt: status === 'COMPLETED' ? now : o.completedAt,
                updatedAt: now,
              }
            : o,
        ),
      )
      logAudit('ORDER_STATUS_CHANGED', 'Order', orderId, { code: order.code, oldStatus: order.status, newStatus: status }, order.userId)
      return { ok: true, message: `Đã cập nhật trạng thái: ${status}` }
    },
    [isStaffMember, logAudit, orders, user],
  )

  const updateShipmentStatus = useCallback(
    (orderId: string, status: ShipmentStatus, note = '', staffId: string | null = null) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được cập nhật vận chuyển.' }
      const order = orders.find((o) => o.id === orderId)
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (user?.role === 'STAFF' && order.shipment?.assignedStaffId !== user.id) {
        return { ok: false, message: 'STAFF chỉ cập nhật vận đơn được ADMIN phân công.' }
      }
      const now = new Date().toISOString()
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId || !o.shipment) return o
          const shipmentDrivenStatus: OrderStatus | null =
            status === 'DELIVERED' ? 'COMPLETED'
              : status === 'RETURNED' ? 'CANCELLED'
                : ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED', 'RETURNING'].includes(status) ? 'SHIPPING'
                  : null
          const nextStatus = shipmentDrivenStatus && o.status !== 'COMPLETED' && o.status !== 'CANCELLED' ? shipmentDrivenStatus : o.status
          return {
            ...o,
            status: nextStatus,
            paymentStatus: nextStatus === 'CANCELLED' && o.paymentStatus === 'PAID' ? 'REFUND_PENDING' : o.paymentStatus,
            refundStatus: nextStatus === 'CANCELLED' && o.paymentStatus === 'PAID' ? 'PENDING' : o.refundStatus,
            statusHistory: nextStatus !== o.status ? [...o.statusHistory, { status: nextStatus, at: now, note: `Cập nhật theo vận đơn: ${status}` }] : o.statusHistory,
            shipment: {
              ...o.shipment,
              status,
              assignedStaffId: staffId ?? o.shipment.assignedStaffId,
              history: [...o.shipment.history, { status, at: now, note, staffId }],
            },
            completedAt: nextStatus === 'COMPLETED' ? now : o.completedAt,
            cancelledAt: nextStatus === 'CANCELLED' ? now : o.cancelledAt,
            cancelReason: nextStatus === 'CANCELLED' ? 'Giao hàng thất bại / hoàn hàng' : o.cancelReason,
            updatedAt: now,
          }
        }),
      )
      if (status === 'RETURNED' && order.status !== 'CANCELLED' && !order.stockRestored) restoreStock(order)
      logAudit('SHIPMENT_STATUS_CHANGED', 'Shipment', orderId, { code: order.code, status, note }, order.userId)
      return { ok: true, message: 'Đã cập nhật trạng thái vận chuyển.' }
    },
    [isStaffMember, logAudit, orders, restoreStock, user],
  )

  const assignOrderStaff = useCallback(
    (orderId: string, staffId: string | null) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được phân công nhân viên phụ trách đơn hàng.' }
      const order = orders.find((item) => item.id === orderId)
      if (!order || !order.shipment) return { ok: false, message: 'Không tìm thấy đơn hàng hoặc vận đơn.' }
      const staff = staffId ? users.find((item) => item.id === staffId && (item.role === 'STAFF' || item.role === 'ADMIN')) : null
      if (staffId && !staff) return { ok: false, message: 'Không tìm thấy nhân viên hợp lệ.' }
      const now = new Date().toISOString()
      setOrders((prev) =>
        prev.map((item) =>
          item.id === orderId && item.shipment
            ? {
                ...item,
                shipment: {
                  ...item.shipment,
                  assignedStaffId: staff?.id ?? null,
                  history: [
                    ...item.shipment.history,
                    { status: item.shipment.status, at: now, note: staff ? `Phân công cho ${staff.fullName}` : 'Bỏ phân công nhân viên', staffId: staff?.id ?? null },
                  ],
                },
                updatedAt: now,
              }
            : item,
        ),
      )
      logAudit('SHIPMENT_ASSIGNED', 'Shipment', orderId, { staffId: staff?.id ?? null, staffName: staff?.fullName ?? null, code: order.code }, order.userId)
      return { ok: true, message: staff ? `Đã phân công đơn ${order.code} cho ${staff.fullName}.` : `Đã bỏ phân công đơn ${order.code}.` }
    },
    [logAudit, orders, user, users],
  )

  const markOrderPaid = useCallback(
    (orderId: string) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được xác nhận thanh toán.' }
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (target.paymentMethod !== 'QR') return { ok: false, message: 'Đơn hàng này không dùng thanh toán QR.' }
      if (target.status !== 'PENDING_PAYMENT' || target.paymentStatus !== 'PENDING') {
        return { ok: false, message: 'Đơn hàng không ở trạng thái chờ xác nhận thanh toán QR.' }
      }
      const now = new Date().toISOString()
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus: 'PAID',
                status: 'CONFIRMED',
                statusHistory: [...o.statusHistory, { status: 'CONFIRMED', at: now, note: 'ADMIN xác nhận đã nhận thanh toán QR' }],
                updatedAt: now,
              }
            : o,
        ),
      )
      logAudit('PAYMENT_CONFIRMED', 'Payment', orderId, { code: target.code, method: target.paymentMethod, amount: target.total }, target.userId)
      return { ok: true, message: 'Đã xác nhận thanh toán QR cho đơn hàng.' }
    },
    [isStaffMember, logAudit, orders],
  )

  const simulatePayment = useCallback(
    (orderId: string, success: boolean) => {
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (target.paymentMethod !== 'QR') return { ok: false, message: 'Đơn hàng này không dùng thanh toán QR.' }
      if (target.status !== 'PENDING_PAYMENT' || target.paymentStatus !== 'PENDING') {
        return { ok: false, message: 'Đơn hàng không còn ở trạng thái chờ thanh toán.' }
      }
      const now = new Date().toISOString()
      if (success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  paymentStatus: 'PAID',
                  status: 'CONFIRMED',
                  paymentSimulated: true,
                  statusHistory: [...o.statusHistory, { status: 'CONFIRMED', at: now, note: 'Thanh toán mô phỏng thành công (demo)' }],
                  updatedAt: now,
                }
              : o,
          ),
        )
        logAudit('PAYMENT_SIMULATED', 'Payment', orderId, { code: target.code, result: 'SUCCESS', amount: target.total }, target.userId)
        return { ok: true, message: 'Đã ghi nhận thanh toán mô phỏng thành công.' }
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus: 'FAILED',
                status: 'CANCELLED',
                paymentSimulated: true,
                paymentFailureReason: 'SIMULATED_FAILED',
                statusHistory: [...o.statusHistory, { status: 'CANCELLED', at: now, note: 'Thanh toán mô phỏng thất bại (demo)' }],
                cancelledAt: now,
                cancelReason: 'Thanh toán mô phỏng thất bại',
                updatedAt: now,
              }
            : o,
        ),
      )
      restoreStock(target)
      logAudit('PAYMENT_SIMULATED', 'Payment', orderId, { code: target.code, result: 'FAILED', amount: target.total }, target.userId)
      return { ok: true, message: 'Đã ghi nhận thanh toán mô phỏng thất bại và hủy đơn hàng.' }
    },
    [logAudit, orders, restoreStock],
  )

  const expireOrder = useCallback(
    (orderId: string) => {
      const order = orders.find((o) => o.id === orderId)
      if (!order || order.status !== 'PENDING_PAYMENT' || order.paymentMethod !== 'QR' || order.paymentStatus !== 'PENDING') return
      const now = new Date().toISOString()
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId && o.status === 'PENDING_PAYMENT'
            ? {
                ...o,
                status: 'CANCELLED',
                paymentStatus: 'FAILED',
                paymentFailureReason: 'EXPIRED',
                statusHistory: [...o.statusHistory, { status: 'CANCELLED', at: now, note: 'QR hết hạn sau 5 phút' }],
                cancelledAt: now,
                cancelReason: 'QR hết hạn sau 5 phút',
                updatedAt: now,
              }
            : o,
        ),
      )
      restoreStock(order)
      logAudit('ORDER_EXPIRED', 'Order', orderId, { code: order.code, reason: 'QR hết hạn sau 5 phút' }, order.userId)
    },
    [logAudit, orders, restoreStock],
  )

  useEffect(() => {
    const sweep = () => {
      const now = Date.now()
      for (const order of orders) {
        if (
          order.paymentMethod === 'QR' &&
          order.status === 'PENDING_PAYMENT' &&
          order.paymentStatus === 'PENDING' &&
          now - new Date(order.createdAt).getTime() >= 5 * 60_000
        ) {
          expireOrder(order.id)
        }
      }
    }
    sweep()
    const timer = window.setInterval(sweep, 30000)
    return () => window.clearInterval(timer)
  }, [expireOrder, orders])

  const confirmCodPayment = useCallback(
    (orderId: string) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được xác nhận thu tiền COD.' }
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (target.paymentMethod !== 'COD') return { ok: false, message: 'Đơn hàng này không dùng COD.' }
      if (target.status !== 'COMPLETED') return { ok: false, message: 'Chỉ xác nhận COD sau khi đơn hàng đã hoàn tất.' }
      if (target.paymentStatus === 'PAID') return { ok: false, message: 'Đơn hàng đã được ghi nhận thanh toán.' }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'PAID', codCollectedBy: userId, codCollectedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : o)))
      logAudit('COD_COLLECTED', 'Payment', orderId, { code: target.code, amount: target.total, staffId: userId }, target.userId)
      return { ok: true, message: 'Đã xác nhận thu tiền COD.' }
    },
    [isStaffMember, logAudit, orders, userId],
  )

  const completeRefund = useCallback(
    (orderId: string) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được xử lý hoàn tiền.' }
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, message: 'Không tìm thấy đơn hàng.' }
      if (target.paymentStatus !== 'REFUND_PENDING') return { ok: false, message: 'Đơn hàng không ở trạng thái chờ hoàn tiền.' }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'REFUNDED', refundStatus: 'COMPLETED', updatedAt: new Date().toISOString() } : o)))
      logAudit('REFUND_COMPLETED', 'Refund', orderId, { code: target.code, amount: target.total }, target.userId)
      return { ok: true, message: 'Đã hoàn tất hoàn tiền cho đơn hàng.' }
    },
    [isStaffMember, logAudit, orders],
  )

  const addReview = useCallback(
    (order: Order, itemId: string, rating: number, content: string) => {
      if (order.status !== 'COMPLETED') return { ok: false, message: 'Chỉ có thể đánh giá đơn đã hoàn thành.' }
      if (order.paymentStatus !== 'PAID') return { ok: false, message: 'Đơn hàng chưa được thanh toán.' }
      if ((order.reviewedItemIds || []).includes(itemId)) return { ok: false, message: 'Sản phẩm này đã được đánh giá.' }
      const item = order.items.find((i) => i.variantId === itemId)
      if (!item) return { ok: false, message: 'Không tìm thấy sản phẩm trong đơn.' }
      const review: Review = {
        id: `rv-${Date.now()}`,
        name: user?.username || order.recipientName,
        userId: user?.id,
        rating,
        content,
        date: new Date().toLocaleDateString('vi-VN'),
        variant: item.variantName,
        verified: true,
        productId: item.productId,
      }
      setReviews((prev) => [review, ...prev])
      markShopChange('reviews')
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, reviewedItemIds: [...(o.reviewedItemIds || []), itemId] } : o)),
      )
      return { ok: true, message: 'Cảm ơn bạn đã gửi đánh giá!' }
    },
    [markShopChange, user],
  )

  const productStatus = useCallback((productId: string): ProductStatus => statuses[productId] || 'PUBLISHED', [statuses])
  const setProductStatus = useCallback(
    (productId: string, status: ProductStatus) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được đổi trạng thái sản phẩm.' }
      const product = allProducts.find((p) => p.id === productId)
      if (!product) return { ok: false, message: 'Không tìm thấy sản phẩm.' }
      if (status === 'PUBLISHED' && !product.variants.some((variant) => variant.status === 'ACTIVE')) {
        return { ok: false, message: 'Không thể PUBLISHED khi sản phẩm không có Variant ACTIVE.' }
      }
      setStatuses((prev) => ({ ...prev, [productId]: status }))
      markShopChange('statuses')
      logAudit('PRODUCT_STATUS_CHANGED', 'Product', productId, { oldStatus: statuses[productId] || 'PUBLISHED', newStatus: status, name: product?.name }, null)
      return { ok: true, message: `Đã chuyển ${product.name} sang ${status}.` }
    },
    [allProducts, isStaffMember, logAudit, markShopChange, statuses],
  )

  const setVariantStatus = useCallback(
    (productId: string, variantId: string, status: 'ACTIVE' | 'DISABLED' | 'ARCHIVED') => {
      if (!isStaffMember) return
      const product = allProducts.find((p) => p.id === productId)
      const variant = product?.variants.find((item) => item.id === variantId)
      setVariantStatuses((prev) => ({ ...prev, [variantId]: status }))
      markShopChange('variantStatuses')
      logAudit('VARIANT_STATUS_CHANGED', 'ProductVariant', variantId, { productId, productName: product?.name, variantName: variant?.name, status }, null)
    },
    [allProducts, isStaffMember, logAudit, markShopChange],
  )

  const adjustStock = useCallback(
    (productId: string, delta: number, reason: string, variantId: string | null = null) => {
      if (!isStaffMember) return
      const product = allProducts.find((p) => p.id === productId)
      if (!product || !delta) return
      const variant = variantId ? product.variants.find((v) => v.id === variantId) : null
      const before = product.stock
      const after = Math.max(0, before + delta)
      const actualDelta = after - before
      setStockDelta((prev) => ({ ...prev, [productId]: (prev[productId] || 0) + actualDelta }))
      markShopChange('stockDelta')
      const movement: StockMovement = {
        id: `mv-${Date.now()}`,
        productId,
        productName: product.name,
        variantId,
        variantName: variant?.name ?? null,
        sku: variant?.id.toUpperCase() ?? null,
        movementType: actualDelta >= 0 ? 'STOCK_IN' : 'STOCK_OUT',
        quantityDelta: actualDelta,
        quantityBefore: before,
        quantityAfter: after,
        reason,
        actorUserId: userId,
        createdAt: new Date().toISOString(),
      }
      setStockMovements((prev) => [movement, ...prev].slice(0, 1000))
      logAudit('STOCK_ADJUSTED', 'Inventory', variantId ?? productId, { productName: product.name, before, after, delta: actualDelta, reason })
    },
    [allProducts, isStaffMember, logAudit, markShopChange, userId],
  )

  const updateProductPrice = useCallback(
    (productId: string, newPriceInput: number) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được điều chỉnh giá sản phẩm.' }
      const base = allProducts.find((product) => product.id === productId)
      if (!base) return { ok: false, message: 'Không tìm thấy sản phẩm.' }
      const newPrice = Math.round(Number(newPriceInput))
      if (!Number.isFinite(newPrice) || newPrice <= 0) return { ok: false, message: 'Giá bán phải là số dương.' }
      const currentOverride = priceOverrides[productId]
      const currentPrice = currentOverride?.price ?? base.price
      const currentListPrice =
        currentOverride?.originalPrice ?? base.originalPrice ?? base.variants[0]?.originalPrice ?? currentPrice
      const listPrice = currentListPrice > currentPrice ? currentListPrice : currentPrice
      const originalPrice = newPrice < listPrice ? listPrice : null
      const percent = discountPercent(newPrice, originalPrice)
      setPriceOverrides((prev) => ({
        ...prev,
        [productId]: { price: newPrice, originalPrice, updatedAt: new Date().toISOString() },
      }))
      markShopChange('priceOverrides')
      logAudit('PRODUCT_PRICE_UPDATED', 'Product', productId, {
        productName: base.name,
        oldPrice: currentPrice,
        newPrice,
        originalPrice,
        discountPercent: percent,
      })
      return {
        ok: true,
        message:
          percent > 0
            ? `Đã cập nhật giá và thêm vào Khuyến mãi (giảm ${percent}%).`
            : 'Đã cập nhật giá niêm yết mới.',
      }
    },
    [allProducts, logAudit, markShopChange, priceOverrides, user],
  )

  const createProduct = useCallback(
    (input: CreateProductInput) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được thêm sản phẩm.' }
      const name = input.name.trim()
      const cpuModel = input.cpu.trim()
      const gpuModel = input.gpu.trim()
      const price = Math.round(Number(input.price))
      const stock = Math.round(Number(input.stock))
      const ramGB = Math.round(Number(input.ramGB))
      const storageGB = Math.round(Number(input.storageGB))
      const brand = brands.find((item) => item.slug === input.brandSlug)
      if (name.length < 3) return { ok: false, message: 'Tên sản phẩm cần ít nhất 3 ký tự.' }
      if (!brand) return { ok: false, message: 'Vui lòng chọn thương hiệu.' }
      if (!Number.isFinite(price) || price <= 0) return { ok: false, message: 'Giá bán phải là số dương.' }
      if (!Number.isFinite(stock) || stock < 0) return { ok: false, message: 'Tồn kho không hợp lệ.' }
      if (!Number.isFinite(ramGB) || ramGB <= 0) return { ok: false, message: 'Dung lượng RAM không hợp lệ.' }
      if (!Number.isFinite(storageGB) || storageGB <= 0) return { ok: false, message: 'Dung lượng lưu trữ không hợp lệ.' }
      if (!cpuModel) return { ok: false, message: 'Vui lòng nhập CPU.' }
      if (!gpuModel) return { ok: false, message: 'Vui lòng nhập GPU.' }
      const baseSlug = slugify(name)
      if (!baseSlug) return { ok: false, message: 'Tên sản phẩm chưa tạo được slug hợp lệ.' }
      let slug = baseSlug
      let suffix = 2
      while (allProducts.some((product) => product.slug === slug)) {
        slug = `${baseSlug}-${suffix}`
        suffix += 1
      }
      const listPrice = Math.round(Number(input.originalPrice))
      const originalPrice = Number.isFinite(listPrice) && listPrice > price ? listPrice : null
      const discount = discountPercent(price, originalPrice)
      const storageText = storageLabel(storageGB)
      const screenInch = input.screenInch != null && Number.isFinite(Number(input.screenInch)) ? Number(input.screenInch) : null
      const refreshHz = input.refreshHz != null && Number.isFinite(Number(input.refreshHz)) ? Number(input.refreshHz) : null
      const resolution = (input.resolution ?? '').trim() || '1920x1080'
      const images = (input.images ?? []).map((item) => item.trim()).filter(Boolean)
      const cpuFamily =
        cpuModel.match(/Core\s*Ultra\s*\d+/i)?.[0] ??
        cpuModel.match(/Core\s*i\d/i)?.[0] ??
        cpuModel.match(/Ryzen\s*(?:AI\s*)?\d+/i)?.[0] ??
        cpuModel.match(/Apple\s*M\d(?:\s*(?:Pro|Max))?/i)?.[0] ??
        ''
      const screenSummary = screenInch ? `${screenInch}"` : ''
      const variantName = `${cpuModel} / ${ramGB}GB / ${storageText} / ${shortGpuName(gpuModel)}`
      const product: Product = {
        id: `pc-${Date.now()}`,
        slug,
        name,
        brand: brand.name,
        brandSlug: brand.slug,
        model: (input.model ?? '').trim() || name,
        category: input.category,
        categories: [input.category],
        price,
        originalPrice,
        discountPercent: discount,
        images: images.length ? images : ['/images/product-placeholder.svg'],
        stock,
        rating: 0,
        reviewCount: 0,
        cpu: {
          brand: detectHardwareBrand(cpuModel),
          family: cpuFamily,
          model: cpuModel,
          cores: null,
          threads: null,
        },
        gpu: {
          brand: detectHardwareBrand(gpuModel),
          model: gpuModel,
          vram: Number(gpuModel.match(/(\d+)\s*GB/i)?.[1]) || null,
        },
        ramGB,
        storageGB,
        screenInch,
        resolution,
        refreshHz,
        panel: '',
        battery: '',
        weight: '',
        os: 'Windows 11',
        material: '',
        color: '',
        ports: '',
        wireless: '',
        webcam: '',
        keyboard: '',
        audio: '',
        security: '',
        description: (input.description ?? '').trim() || `${name} là laptop ${brand.name} với ${cpuModel}, ${gpuModel}, ${ramGB}GB RAM và SSD ${storageText}.`,
        highlights: [
          `CPU ${cpuModel}`,
          `GPU ${gpuModel}`,
          `${ramGB}GB RAM`,
          `${storageText} SSD`,
          ...(screenSummary ? [`${screenSummary}${refreshHz ? ` ${refreshHz}Hz` : ''}`] : []),
        ],
        condition: '',
        year: '',
        preOrder: false,
        expectedRestockDate: null,
        specs: {
          cpu: cpuModel,
          gpu: gpuModel,
          ram: `${ramGB}GB`,
          storage: `${storageText} SSD`,
          screen: screenSummary,
          screenSize: screenSummary,
          resolution,
          refresh: refreshHz ? `${refreshHz} Hz` : '',
          battery: '',
          weight: '',
          os: 'Windows 11',
          ports: '',
          wireless: '',
          webcam: '',
          keyboard: '',
          audio: '',
          security: '',
          material: '',
          dimensions: '',
        },
        variants: [
          {
            id: `${slug}-v1`,
            name: variantName,
            ramGB,
            storageGB,
            price,
            originalPrice,
            tag: 'Tiêu chuẩn',
            status: 'ACTIVE',
            stock,
          },
        ],
        reviews: [],
      }
      setCustomProducts((prev) => [product, ...prev])
      markShopChange('customProducts')
      logAudit('PRODUCT_CREATED', 'Product', product.id, {
        name: product.name,
        slug: product.slug,
        price: product.price,
        stock: product.stock,
        category: product.category,
      })
      return { ok: true, message: `Đã thêm sản phẩm ${product.name}.`, product }
    },
    [allProducts, brands, logAudit, markShopChange, user],
  )

  const deleteProduct = useCallback(
    (productId: string) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được xóa sản phẩm.' }
      const product = allProducts.find((item) => item.id === productId)
      if (!product) return { ok: false, message: 'Không tìm thấy sản phẩm.' }
      const isCustom = customProducts.some((item) => item.id === productId)
      if (isCustom) setCustomProducts((prev) => prev.filter((item) => item.id !== productId))
      else setDeletedProductIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]))
      setCart((prev) => prev.filter((item) => item.productId !== productId))
      setCompareIds((prev) => prev.filter((id) => id !== productId))
      markShopChange('customProducts')
      markShopChange('deletedProducts')
      logAudit('PRODUCT_DELETED', 'Product', productId, {
        name: product.name,
        slug: product.slug,
        price: product.price,
        wasCustom: isCustom,
      })
      return { ok: true, message: `Đã xóa sản phẩm ${product.name}.` }
    },
    [allProducts, customProducts, logAudit, markShopChange, user],
  )

  const createGame = useCallback(
    (input: Omit<Game, 'id'> & { id?: string }) => {
      if (user?.role !== 'ADMIN') return null
      const game: Game = {
        ...input,
        id: input.id ?? `g-${Date.now()}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      setGames((prev) => [game, ...prev])
      markShopChange('games')
      logAudit('GAME_CREATED', 'Game', game.id, { name: game.name, slug: game.slug })
      return game
    },
    [logAudit, markShopChange, user],
  )

  const updateGame = useCallback(
    (gameId: string, patch: Partial<Game>) => {
      if (user?.role !== 'ADMIN') return
      setGames((prev) => prev.map((game) => (game.id === gameId ? { ...game, ...patch, updatedAt: new Date().toISOString() } : game)))
      markShopChange('games')
      logAudit('GAME_UPDATED', 'Game', gameId, { fields: Object.keys(patch) })
    },
    [logAudit, markShopChange, user],
  )

  const toggleGameActive = useCallback(
    (gameId: string) => {
      if (user?.role !== 'ADMIN') return
      const game = games.find((g) => g.id === gameId)
      setGames((prev) => prev.map((item) => (item.id === gameId ? { ...item, active: !item.active, updatedAt: new Date().toISOString() } : item)))
      markShopChange('games')
      logAudit(game?.active ? 'GAME_DEACTIVATED' : 'GAME_ACTIVATED', 'Game', gameId, { name: game?.name })
    },
    [games, logAudit, markShopChange, user],
  )

  const updateBrand = useCallback(
    (slug: string, patch: Partial<Brand>) => {
      if (user?.role !== 'ADMIN') return
      setBrands((prev) => prev.map((brand) => (brand.slug === slug ? { ...brand, ...patch } : brand)))
      markShopChange('brands')
      logAudit('BRAND_UPDATED', 'Brand', slug, { fields: Object.keys(patch) })
    },
    [logAudit, markShopChange, user],
  )

  const updateCategory = useCallback(
    (slug: string, patch: Partial<CategorySetting>) => {
      if (user?.role !== 'ADMIN') return
      setCategorySettings((prev) => prev.map((category) => (category.slug === slug ? { ...category, ...patch } : category)))
      markShopChange('categories')
      logAudit('CATEGORY_UPDATED', 'Category', slug, { fields: Object.keys(patch) })
    },
    [logAudit, markShopChange, user],
  )

  const updateSettings = useCallback(
    (patch: Partial<SystemSettings>) => {
      if (user?.role !== 'ADMIN') return
      setSettings((prev) => ({ ...prev, ...patch }))
      markShopChange('settings')
      logAudit('SYSTEM_SETTINGS_UPDATED', 'SystemSettings', 'global', { fields: Object.keys(patch) })
    },
    [logAudit, markShopChange, user],
  )

  const myOrders = useMemo(() => (user ? orders.filter((o) => o.userId === user.id) : []), [orders, user])

  const visibleNotifications = useMemo(() => {
    return notifications.filter((notification) => {
      if (notification.userId && notification.userId !== user?.id) return false
      if (notification.userId && notification.userId === user?.id) return true
      const audience = notification.audience ?? 'all'
      if (audience === 'all') return true
      if (!user) return false
      if (audience === 'staff') return isStaffMember
      return user.role === 'CUSTOMER'
    })
  }, [isStaffMember, notifications, user])

  const notificationsUnread = useMemo(() => visibleNotifications.filter((n) => !n.read).length, [visibleNotifications])

  const markNotificationRead = useCallback((id: string) => {
    const now = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, updatedAt: now } : n)))
  }, [])
  const markAllNotificationsRead = useCallback(() => {
    const visibleIds = new Set(visibleNotifications.map((n) => n.id))
    const now = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => (visibleIds.has(n.id) ? { ...n, read: true, updatedAt: now } : n)))
  }, [visibleNotifications])

  const setChatIdentity = useCallback((identity: ChatIdentity) => setChatIdentityState(identity), [])

  const myChatConversation = useMemo(() => {
    if (user) return chatConversations.find((conversation) => conversation.customerId === user.id) ?? null
    if (chatIdentity) return chatConversations.find((conversation) => conversation.guestKey === chatIdentity.guestKey) ?? null
    return null
  }, [chatConversations, chatIdentity, user])

  const myChatMessages = useMemo(
    () => (myChatConversation ? chatMessages.filter((message) => message.conversationId === myChatConversation.id) : []),
    [chatMessages, myChatConversation],
  )

  const conversationMessages = useCallback(
    (conversationId: string) => chatMessages.filter((message) => message.conversationId === conversationId),
    [chatMessages],
  )

  const chatUnread = myChatConversation?.unreadForCustomer ?? 0
  const staffChatUnread = useMemo(() => {
    if (!isStaffMember) return 0
    const staffAccountIds = new Set(users.filter((item) => item.role === 'ADMIN' || item.role === 'STAFF').map((item) => item.id))
    const supportConversations = chatConversations.filter((conversation) => !conversation.customerId || !staffAccountIds.has(conversation.customerId))
    const visible = user?.role === 'ADMIN'
      ? supportConversations
      : supportConversations.filter((conversation) => conversation.assignedStaffId === user?.id)
    return visible.reduce((sum, conversation) => sum + conversation.unreadForStaff, 0)
  }, [chatConversations, isStaffMember, user, users])

  const markConversationRead = useCallback((conversationId: string, role: 'customer' | 'staff') => {
    setChatConversations((prev) =>
      prev.map((conversation) => {
        if (conversation.id !== conversationId) return conversation
        const nextCustomer = role === 'customer' ? 0 : conversation.unreadForCustomer
        const nextStaff = role === 'staff' ? 0 : conversation.unreadForStaff
        const nextAt = nextConversationTime(conversation)
        return {
          ...conversation,
          unreadForCustomer: nextCustomer,
          unreadForStaff: nextStaff,
          customerReadAt: role === 'customer' ? nextAt : conversation.customerReadAt ?? null,
          staffReadAt: role === 'staff' ? nextAt : conversation.staffReadAt ?? null,
          updatedAt: nextAt,
        }
      }),
    )
  }, [])

  const sendChatMessage = useCallback(
    (text: string, product?: ChatMessage['product']) => {
      const content = text.trim()
      if (!content) return
      const lastAt = myChatConversation
        ? Math.max(Date.parse(myChatConversation.lastMessageAt) || 0, Date.parse(myChatConversation.updatedAt) || 0)
        : 0
      const baseMs = Math.max(Date.now(), lastAt + 1)
      const systemAt = new Date(baseMs).toISOString()
      const now = new Date(baseMs + 1).toISOString()
      const conversationId = myChatConversation?.id ?? (user ? `conv-user-${user.id}` : chatIdentity ? `conv-guest-${chatIdentity.guestKey}` : `conv-${Date.now()}`)
      const customerName = user?.fullName || chatIdentity?.name || 'Khách vãng lai'
      const contact = user?.email || chatIdentity?.contact || ''

      if (!myChatConversation) {
        const conversation: ChatConversation = {
          id: conversationId,
          customerId: user?.id ?? null,
          guestKey: user ? null : chatIdentity?.guestKey ?? null,
          customerName,
          contact,
          status: 'OPEN',
          assignedStaffId: null,
          assignedStaffName: null,
          createdAt: systemAt,
          updatedAt: now,
          lastMessageAt: now,
          lastMessagePreview: content,
          unreadForCustomer: 0,
          unreadForStaff: 1,
        }
        setChatConversations((prev) => [conversation, ...prev])
        setChatMessages((prev) => [
          ...prev,
          {
            id: `cm-${Date.now()}-system`,
            conversationId,
            from: 'system',
            senderId: null,
            senderName: 'LapHub tự động',
            text: 'Tin nhắn tự động: Cảm ơn bạn đã liên hệ LapHub. Nhân viên hỗ trợ sẽ phản hồi trong thời gian sớm nhất. Hội thoại được lưu trên trình duyệt demo này.',
            at: systemAt,
          },
        ])
      }

      const message: ChatMessage = {
        id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        conversationId,
        from: 'customer',
        senderId: user?.id ?? null,
        senderName: customerName,
        text: content,
        at: now,
        product,
      }
      setChatMessages((prev) => [...prev, message])
      setChatConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                customerName,
                contact,
                status: conversation.status === 'CLOSED' ? (conversation.assignedStaffId ? 'ASSIGNED' : 'OPEN') : conversation.status,
                updatedAt: now,
                lastMessageAt: now,
                lastMessagePreview: content,
                unreadForStaff: conversation.unreadForStaff + 1,
              }
            : conversation,
        ),
      )
    },
    [chatIdentity, myChatConversation, user],
  )

  const sendStaffReply = useCallback(
    (conversationId: string, text: string) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được trả lời hội thoại.' }
      const content = text.trim()
      if (!content) return { ok: false, message: 'Vui lòng nhập nội dung phản hồi.' }
      const conversation = chatConversations.find((item) => item.id === conversationId)
      if (!conversation) return { ok: false, message: 'Không tìm thấy hội thoại.' }
      if (user?.role === 'STAFF' && conversation.assignedStaffId !== user.id) {
        return { ok: false, message: 'STAFF chỉ trả lời hội thoại được ADMIN phân công cho mình.' }
      }
      const lastAt = Math.max(Date.parse(conversation.lastMessageAt) || 0, Date.parse(conversation.updatedAt) || 0)
      const now = new Date(Math.max(Date.now(), lastAt + 1)).toISOString()
      const message: ChatMessage = {
        id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        conversationId,
        from: 'staff',
        senderId: user?.id ?? null,
        senderName: user?.fullName || 'Nhân viên LapHub',
        text: content,
        at: now,
      }
      setChatMessages((prev) => [...prev, message])
      setChatConversations((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                assignedStaffId: item.assignedStaffId ?? user?.id ?? null,
                assignedStaffName: item.assignedStaffName ?? user?.fullName ?? null,
                status: 'ASSIGNED',
                updatedAt: now,
                lastMessageAt: now,
                lastMessagePreview: content,
                unreadForCustomer: item.unreadForCustomer + 1,
              }
            : item,
        ),
      )
      logAudit('CHAT_STAFF_REPLY', 'ChatConversation', conversationId, { preview: content.slice(0, 80) }, conversation.customerId)
      return { ok: true, message: 'Đã gửi phản hồi tới khách hàng.' }
    },
    [chatConversations, isStaffMember, logAudit, user],
  )

  const setConversationStatus = useCallback(
    (conversationId: string, status: ChatConversation['status']) => {
      if (!isStaffMember) return { ok: false, message: 'Chỉ ADMIN hoặc STAFF được đổi trạng thái hội thoại.' }
      const conversation = chatConversations.find((item) => item.id === conversationId)
      if (!conversation) return { ok: false, message: 'Không tìm thấy hội thoại.' }
      if (user?.role === 'STAFF' && conversation.assignedStaffId !== user.id) {
        return { ok: false, message: 'STAFF chỉ thao tác hội thoại được ADMIN phân công cho mình.' }
      }
      setChatConversations((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                assignedStaffId: status === 'ASSIGNED' ? item.assignedStaffId ?? user?.id ?? null : item.assignedStaffId,
                assignedStaffName: status === 'ASSIGNED' ? item.assignedStaffName ?? user?.fullName ?? null : item.assignedStaffName,
                status,
                updatedAt: nextConversationTime(item),
              }
            : item,
        ),
      )
      logAudit('CHAT_STATUS_CHANGED', 'ChatConversation', conversationId, { status })
      return { ok: true, message: `Đã chuyển hội thoại sang ${status}.` }
    },
    [chatConversations, isStaffMember, logAudit, user],
  )

  const assignConversation = useCallback(
    (conversationId: string, staffId: string | null) => {
      if (user?.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN được phân công hội thoại.' }
      const conversation = chatConversations.find((item) => item.id === conversationId)
      if (!conversation) return { ok: false, message: 'Không tìm thấy hội thoại.' }
      const staff = staffId ? users.find((item) => item.id === staffId && (item.role === 'STAFF' || item.role === 'ADMIN')) : null
      if (staffId && !staff) return { ok: false, message: 'Không tìm thấy nhân viên hợp lệ.' }
      setChatConversations((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                assignedStaffId: staff?.id ?? null,
                assignedStaffName: staff?.fullName ?? null,
                status: item.status === 'CLOSED' ? 'CLOSED' : staff ? 'ASSIGNED' : 'OPEN',
                updatedAt: nextConversationTime(item),
              }
            : item,
        ),
      )
      logAudit('CHAT_ASSIGNED', 'ChatConversation', conversationId, { staffId: staff?.id ?? null, staffName: staff?.fullName ?? null })
      return { ok: true, message: staff ? `Đã phân công hội thoại cho ${staff.fullName}.` : 'Đã bỏ phân công hội thoại.' }
    },
    [chatConversations, logAudit, user, users],
  )

  const value: AppContextValue = {
    products,
    allProducts,
    brands: activeBrands,
    allBrands: brands,
    updateBrand,
    categories,
    allCategories,
    updateCategory,
    settings,
    updateSettings,
    games,
    createGame,
    updateGame,
    toggleGameActive,
    auditLogs,
    stockMovements,
    logAudit,
    user,
    users,
    isAdmin: user?.role === 'ADMIN',
    isStaff: user?.role === 'STAFF',
    theme,
    setTheme,
    cart,
    cartCount,
    cartSelectedCount,
    cartSubtotal,
    addToCart,
    updateCartQty,
    removeCartItem,
    toggleCartItem,
    setAllCartSelected,
    removeSelectedCartItems,
    clearCart,
    compareIds,
    toggleCompare,
    removeCompare,
    clearCompare,
    orders,
    myOrders,
    createOrder,
    getOrderByCode,
    cancelOrder,
    updateOrderStatus,
    updateShipmentStatus,
    assignOrderStaff,
    markOrderPaid,
    simulatePayment,
    expireOrder,
    confirmCodPayment,
    completeRefund,
    reviews,
    addReview,
    login,
    register,
    logout,
    updateProfile,
    changePassword,
    applyPasswordReset,
    updateEmail,
    deleteAccount,
    setUserStatus,
    staffInvitations,
    inviteStaff,
    revokeStaffInvitation,
    acceptStaffInvitation,
    removeStaffRole,
    addAddress,
    addAddressForUser,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    getStock,
    getVariantStock,
    productStatus,
    setProductStatus,
    setVariantStatus,
    adjustStock,
    updateProductPrice,
    createProduct,
    deleteProduct,
    notifications: visibleNotifications,
    unreadNotifications: notificationsUnread,
    markNotificationRead,
    markAllNotificationsRead,
    toasts,
    toast,
    dismissToast,
    chatOpen,
    setChatOpen,
    chatConversations,
    myChatConversation,
    myChatMessages,
    conversationMessages,
    chatIdentity,
    setChatIdentity,
    chatProduct,
    setChatProduct,
    sendChatMessage,
    sendStaffReply,
    setConversationStatus,
    assignConversation,
    markConversationRead,
    chatUnread,
    staffChatUnread,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
