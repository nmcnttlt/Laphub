export type CategorySlug = 'gaming' | 'office' | 'graphics' | 'study' | 'workstation'

export interface CpuInfo {
  brand: string
  family: string
  model: string
  cores: number | null
  threads: number | null
}

export interface GpuInfo {
  brand: string
  model: string
  vram: number | null
}

export interface Variant {
  id: string
  name: string
  ramGB: number
  storageGB: number
  price: number
  originalPrice: number | null
  tag: string
  status?: 'ACTIVE' | 'DISABLED' | 'ARCHIVED'
  stock?: number
}

export interface Review {
  id: string
  productId?: string
  orderItemId?: string
  userId?: string
  name: string
  rating: number
  content: string
  date: string
  variant: string
  verified: boolean
}

export interface ProductSpecs {
  cpu: string
  gpu: string
  ram: string
  storage: string
  screen: string
  screenSize: string
  resolution: string
  refresh: string
  battery: string
  weight: string
  os: string
  ports: string
  wireless: string
  webcam: string
  keyboard: string
  audio: string
  security: string
  material: string
  dimensions: string
}

export interface Product {
  id: string
  slug: string
  name: string
  brand: string
  brandSlug: string
  model: string
  category: CategorySlug
  categories: CategorySlug[]
  price: number
  originalPrice: number | null
  discountPercent: number
  images: string[]
  stock: number
  rating: number
  reviewCount: number
  cpu: CpuInfo
  gpu: GpuInfo
  ramGB: number
  storageGB: number
  screenInch: number | null
  resolution: string
  refreshHz: number | null
  panel: string
  battery: string
  weight: string
  os: string
  material: string
  color: string
  ports: string
  wireless: string
  webcam: string
  keyboard: string
  audio: string
  security: string
  description: string
  highlights: string[]
  condition: string
  year: string
  preOrder: boolean
  expectedRestockDate: string | null
  specs: ProductSpecs
  variants: Variant[]
  reviews: Review[]
}

export interface Brand {
  slug: string
  name: string
  logo: string
  count: number
  featured: boolean
  featuredOrder: number
  description?: string
  status?: 'ACTIVE' | 'DISABLED'
}

export interface CategorySetting {
  slug: string
  label: string
  description: string
  status: 'ACTIVE' | 'DISABLED'
  order: number
}

export type CategoryView = CategorySetting & { count: number }

export interface GameRequirements {
  cpu: string
  gpu: string
  ramGB: number | null
  storageGB: number | null
  os: string
  directx: string
  notes: string
  source: string
  verifiedAt: string
}

export interface Game {
  id: string
  slug: string
  name: string
  cover: string
  minimum: GameRequirements
  recommended: GameRequirements | null
  active: boolean
  popularity: number
  developer?: string
  publisher?: string
  storeUrl?: string
  steamAppId?: string
  createdAt?: string
  updatedAt?: string
}

export interface GameVariantResult {
  game: Game
  result: CompatResult
}

export interface MultiGameVariant {
  variant: Variant
  games: GameVariantResult[]
  aggregate: CompatResult
  counts: AggregateCounts
}

export interface AggregateCounts {
  minimumMetCount: number
  recommendedMetCount: number
  belowMinimumCount: number
  insufficientDataCount: number
  totalSelectedGames: number
}

export interface ProductMultiGameResult {
  product: Product
  variants: MultiGameVariant[]
  best: CompatResult
  bestVariant: Variant
  bestCounts: AggregateCounts
  bestAggregateStatus: CompatStatus
}

export type CompatStatus = 'MEETS_RECOMMENDED' | 'MEETS_MINIMUM' | 'BELOW_MINIMUM' | 'INSUFFICIENT_DATA'

export interface CompatCheck {
  label: string
  required: string
  actual: string
  status: 'pass' | 'fail' | 'unknown' | 'info'
}

export interface CompatResult {
  status: CompatStatus
  level: number
  checks: CompatCheck[]
  missing: string[]
  reason: string
}

export interface CartItem {
  variantId: string
  productId: string
  slug: string
  name: string
  image: string
  brand: string
  model: string
  variantName: string
  sku: string
  cpu: string
  gpu: string
  ramGB: number
  storageGB: number
  price: number
  addedPrice: number
  quantity: number
  stock: number
  preOrder: boolean
  expectedRestockDate: string | null
  selected: boolean
  addedAt: string
}

export interface Address {
  id: string
  recipientName: string
  phoneNumber: string
  province: string
  district: string
  ward: string
  streetAddress: string
  isDefault: boolean
}

export type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN'
export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED' | 'DELETED'
export type ThemeMode = 'light' | 'dark'

export interface User {
  id: string
  username: string
  email: string
  phone: string
  passwordHash: string
  role: Role
  fullName: string
  addresses: Address[]
  createdAt: string
  updatedAt?: string
  status: AccountStatus
  emailVerifiedAt?: string | null
  lastLoginAt?: string | null
}

export interface AuthSession {
  userId: string
  expiresAt: string
  createdAt: string
}

export interface StaffInvitation {
  id: string
  userId: string
  email: string
  fullName: string
  token: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
  createdById: string
  createdAt: string
  updatedAt?: string
  expiresAt: string
}

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'READY_TO_SHIP'
  | 'SHIPPING'
  | 'COMPLETED'
  | 'CANCELLED'

export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED'

export interface OrderItem {
  productId: string
  variantId: string
  slug: string
  productName: string
  productImage: string
  variantName: string
  sku: string
  brand: string
  model: string
  cpu: string
  gpu: string
  ramGB: number
  storageGB: number
  keySpecifications: string
  unitPrice: number
  quantity: number
  subtotal: number
  isPreOrder: boolean
  expectedRestockDate: string | null
}

export type ShipmentStatus = 'PENDING' | 'READY_FOR_PICKUP' | 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'DELIVERY_FAILED' | 'RETURNING' | 'RETURNED'

export interface Shipment {
  status: ShipmentStatus
  assignedStaffId: string | null
  carrier: string
  trackingCode: string
  history: { status: ShipmentStatus; at: string; note?: string; staffId?: string | null }[]
}

export interface Order {
  id: string
  code: string
  userId: string | null
  guestEmail: string | null
  guestToken: string | null
  items: OrderItem[]
  subtotal: number
  shippingFee: number
  discount: number
  total: number
  shippingMethod: 'STANDARD' | 'EXPRESS'
  paymentMethod: 'COD' | 'QR'
  paymentStatus: PaymentStatus
  status: OrderStatus
  statusHistory: { status: OrderStatus; at: string; note?: string }[]
  shipment?: Shipment
  recipientName: string
  phone: string
  email: string
  address: string
  note: string
  createdAt: string
  updatedAt?: string
  completedAt?: string
  cancelledAt?: string
  cancelReason?: string
  reviewedItemIds?: string[]
  stockRestored?: boolean
  paymentSimulated?: boolean
  paymentToken?: string | null
  paymentFailureReason?: 'EXPIRED' | 'SIMULATED_FAILED' | 'CANCELLED'
  codCollectedBy?: string | null
  codCollectedAt?: string | null
  refundStatus?: 'PENDING' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED'
}

export interface NotificationItem {
  id: string
  title: string
  body: string
  type: 'promotion' | 'system' | 'order' | 'price'
  read: boolean
  createdAt: string
  updatedAt?: string
  href?: string

  userId?: string | null
  audience?: 'all' | 'customer' | 'staff'
}

export type ChatSender = 'customer' | 'staff' | 'system'
export type ConversationStatus = 'OPEN' | 'ASSIGNED' | 'CLOSED'

export interface ChatMessage {
  id: string
  conversationId: string
  from: ChatSender
  senderId: string | null
  senderName: string
  text: string
  at: string
  product?: { name: string; variant: string; price: number; slug: string; image: string }
}

export interface ChatConversation {
  id: string
  customerId: string | null
  guestKey: string | null
  customerName: string
  contact: string
  status: ConversationStatus
  assignedStaffId: string | null
  assignedStaffName: string | null
  createdAt: string
  updatedAt: string
  lastMessageAt: string
  lastMessagePreview: string
  unreadForCustomer: number
  unreadForStaff: number
  customerReadAt?: string | null
  staffReadAt?: string | null
}

export interface ToastItem {
  id: number
  message: string
  type: 'success' | 'error' | 'info'
}

export interface StockMovement {
  id: string
  productId: string
  productName: string
  variantId: string | null
  variantName: string | null
  sku: string | null
  movementType: 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT' | 'ORDER_RESERVED' | 'ORDER_RELEASED' | 'ORDER_DEDUCTED' | 'ORDER_RETURNED'
  quantityDelta: number
  quantityBefore: number
  quantityAfter: number
  reason: string
  actorUserId: string | null
  orderId?: string | null
  createdAt: string
}

export interface AuditLog {
  id: string
  actorUserId: string | null
  actorName: string
  targetUserId: string | null
  action: string
  entityType: string
  entityId: string
  metadata: string
  ipAddress: string
  createdAt: string
}

export interface SystemSettings {
  siteName: string
  slogan: string
  contactEmail: string
  hotline: string
  socialFacebook: string
  socialGithub: string
  codEnabled: boolean
  qrEnabled: boolean
  standardShippingEnabled: boolean
  expressShippingEnabled: boolean
  expressFee: number
  lowStockThreshold: number
}

export interface GuestCartStoredItem {
  variantId: string
  quantity: number
  unitPrice: number
  addedAt: string
}

export interface GuestCartStored {
  items: GuestCartStoredItem[]
  updatedAt: string
}

