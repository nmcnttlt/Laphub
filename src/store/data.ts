import type { CartItem, CategorySetting, NotificationItem, Order, OrderItem, Product, SystemSettings, User, Variant } from '../types'
import { hashPassword } from '../lib/format'
import { SITE } from '../config'
import rawProducts from '../data/products.json'
import rawBrands from '../data/brands.json'
import rawGames from '../data/games.json'
import type { Brand, Game } from '../types'

export function distributeStock(total: number, count: number): number[] {
  const safeTotal = Math.max(0, Math.round(total))
  if (count <= 0) return []
  const base = Math.floor(safeTotal / count)
  const remainder = safeTotal % count
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0))
}

export const PRODUCTS = (rawProducts as unknown as Product[]).map((product) => {
  const stocks = distributeStock(product.stock, product.variants.length)
  return {
    ...product,
    variants: product.variants.map((variant, index) => ({
      ...variant,
      status: variant.status ?? 'ACTIVE',
      stock: stocks[index] ?? 0,
    })),
  }
})
export const BRANDS = rawBrands as unknown as Brand[]
export const GAMES = rawGames as unknown as Game[]

export const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  gaming: 'Laptop hiệu năng cao cho game thủ, màn hình tần số quét lớn và tản nhiệt mạnh.',
  office: 'Laptop mỏng nhẹ, bền bỉ, tối ưu cho công việc văn phòng và di chuyển.',
  graphics: 'Laptop cho thiết kế, dựng phim, đồ họa 3D và các tác vụ sáng tạo.',
  study: 'Laptop học tập cân bằng giữa hiệu năng, thời lượng pin và ngân sách.',
  workstation: 'Máy trạm di động cho kỹ thuật, CAD, AI và khối lượng công việc chuyên sâu.',
}

export const DEFAULT_CATEGORIES: CategorySetting[] = [
  { slug: 'gaming', label: 'Laptop Gaming', description: CATEGORY_DESCRIPTIONS.gaming, status: 'ACTIVE', order: 1 },
  { slug: 'office', label: 'Laptop Văn phòng', description: CATEGORY_DESCRIPTIONS.office, status: 'ACTIVE', order: 2 },
  { slug: 'graphics', label: 'Laptop Đồ họa', description: CATEGORY_DESCRIPTIONS.graphics, status: 'ACTIVE', order: 3 },
  { slug: 'study', label: 'Laptop Học tập', description: CATEGORY_DESCRIPTIONS.study, status: 'ACTIVE', order: 4 },
  { slug: 'workstation', label: 'Laptop Workstation', description: CATEGORY_DESCRIPTIONS.workstation, status: 'ACTIVE', order: 5 },
]

export const DEFAULT_SETTINGS: SystemSettings = {
  siteName: SITE.name,
  slogan: SITE.slogan,
  contactEmail: SITE.email,
  hotline: SITE.hotline,
  socialFacebook: '',
  socialGithub: 'https://github.com/nmcnttlt/Laphub',
  codEnabled: true,
  qrEnabled: true,
  standardShippingEnabled: true,
  expressShippingEnabled: true,
  expressFee: 50_000,
  lowStockThreshold: 5,
}

const PREFIX = 'laphub:v1:'
const KEYS = {
  users: PREFIX + 'users',
  userId: PREFIX + 'userId',
  session: PREFIX + 'session',
  theme: PREFIX + 'theme',
  cart: PREFIX + 'cart',
  compare: PREFIX + 'compare',
  orders: PREFIX + 'orders',
  notifications: PREFIX + 'notifications',
  reviews: PREFIX + 'reviews',
  stock: PREFIX + 'stock',
  priceOverrides: PREFIX + 'priceOverrides',
  statuses: PREFIX + 'statuses',
  variantStatuses: PREFIX + 'variantStatuses',
  customProducts: PREFIX + 'customProducts',
  deletedProducts: PREFIX + 'deletedProducts',
  brands: PREFIX + 'brands',
  categories: PREFIX + 'categories',
  settings: PREFIX + 'settings',
  auditLogs: PREFIX + 'auditLogs',
  stockMovements: PREFIX + 'stockMovements',
  invitations: PREFIX + 'invitations',
  games: PREFIX + 'games',
  chatConversations: PREFIX + 'chatConversations',
  chatMessages: PREFIX + 'chatMessages',
  chatIdentity: PREFIX + 'chatIdentity',
  checkout: PREFIX + 'checkout',
}

export function load<T>(key: keyof typeof KEYS, fallback: T): T {
  try {
    const raw = localStorage.getItem(KEYS[key])
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function save<T>(key: keyof typeof KEYS, value: T): void {
  try {
    const serialized = JSON.stringify(value)
    if (localStorage.getItem(KEYS[key]) === serialized) return
    localStorage.setItem(KEYS[key], serialized)
  } catch {

  }
}

export function clearKey(key: keyof typeof KEYS): void {
  try {
    localStorage.removeItem(KEYS[key])
  } catch {

  }
}

export function getStoredCheckout(): { variantId: string; quantity: number }[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEYS.checkout) || '[]')
  } catch {
    return []
  }
}

export function setStoredCheckout(items: { variantId: string; quantity: number }[]): void {
  sessionStorage.setItem(KEYS.checkout, JSON.stringify(items))
}

export function toCartItem(product: Product, variant: Variant, quantity: number): CartItem {
  return {
    variantId: variant.id,
    productId: product.id,
    slug: product.slug,
    name: product.name,
    image: product.images[0],
    brand: product.brand,
    model: product.model,
    variantName: variant.name,
    sku: variant.id.toUpperCase(),
    cpu: product.cpu.model,
    gpu: product.gpu.model,
    ramGB: variant.ramGB,
    storageGB: variant.storageGB,
    price: variant.price,
    addedPrice: variant.price,
    quantity,
    stock: product.stock,
    preOrder: product.preOrder,
    expectedRestockDate: product.expectedRestockDate,
    selected: true,
    addedAt: new Date().toISOString(),
  }
}

export function makeOrderItem(item: CartItem): OrderItem {
  return {
    productId: item.productId,
    variantId: item.variantId,
    slug: item.slug,
    productName: item.name,
    productImage: item.image,
    variantName: item.variantName,
    sku: item.sku,
    brand: item.brand,
    model: item.model,
    cpu: item.cpu,
    gpu: item.gpu,
    ramGB: item.ramGB,
    storageGB: item.storageGB,
    keySpecifications: `${item.cpu} / ${item.ramGB}GB / ${item.storageGB}GB / ${item.gpu}`,
    unitPrice: item.price,
    quantity: item.quantity,
    subtotal: item.price * item.quantity,
    isPreOrder: item.preOrder,
    expectedRestockDate: item.expectedRestockDate,
  }
}

const CATALOG_IMAGE_BY_SLUG = new Map(PRODUCTS.map((product) => [product.slug, product.images[0]]))
const CATALOG_IMAGE_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product.images[0]]))

export const PRODUCT_IMAGE_FALLBACK = '/images/product-placeholder.svg'

export function normalizeOrderItemImage(item: OrderItem): string {
  return CATALOG_IMAGE_BY_SLUG.get(item.slug) ?? CATALOG_IMAGE_BY_ID.get(item.productId) ?? item.productImage ?? PRODUCT_IMAGE_FALLBACK
}

export function normalizeOrder(order: Order): Order {
  return {
    ...order,
    items: order.items.map((item) => ({ ...item, productImage: normalizeOrderItemImage(item) })),
  }
}

const LEGACY_TEST_ORDER_IDS = new Set(['o-ui-check'])
const LEGACY_TEST_ORDER_CODES = new Set(['LH20261205-9999'])

export function isLegacyTestOrder(order: Order): boolean {
  return LEGACY_TEST_ORDER_IDS.has(order.id) || LEGACY_TEST_ORDER_CODES.has(order.code)
}

export function normalizeOrders(orders: Order[]): Order[] {
  return orders.filter((order) => !isLegacyTestOrder(order)).map(normalizeOrder)
}

export function makeSeedOrders(_products: Product[]): Order[] {
  return []
}

export function makeSeedUsers(): User[] {
  const adminPassword = (import.meta.env.VITE_INITIAL_ADMIN_PASSWORD as string | undefined) || 'Admin@12345'
  return [
    {
      id: 'u-admin',
      username: 'admin',
      email: 'admin@laphub.vn',
      phone: '0900000000',
      passwordHash: hashPassword(adminPassword),
      role: 'ADMIN',
      fullName: 'admin',
      addresses: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      status: 'ACTIVE',
      emailVerifiedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'u-demo',
      username: 'Violetta',
      email: 'customer@laphub.vn',
      phone: '0123456789',
      passwordHash: hashPassword('Customer@123'),
      role: 'CUSTOMER',
      fullName: 'Violetta',
      addresses: [
        {
          id: 'addr-violetta',
          recipientName: 'Violetta',
          phoneNumber: '0123456789',
          province: 'Thiên hà Milky Way',
          district: '',
          ward: 'Hệ Mặt Trời',
          streetAddress: 'Sao Hỏa',
          isDefault: true,
        },
      ],
      createdAt: '2026-02-01T00:00:00.000Z',
      status: 'ACTIVE',
      emailVerifiedAt: '2026-02-01T00:00:00.000Z',
    },
  ]
}

export function makeSeedNotifications(): NotificationItem[] {
  return []
}

const HISTORY_RESET_KEY = PREFIX + 'history-reset-first-deploy-2026-11-25'
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(HISTORY_RESET_KEY)) {
    for (const key of ['orders', 'notifications', 'reviews', 'chat', 'chatConversations', 'chatMessages', 'chatIdentity', 'auditLogs', 'stockMovements']) {
      localStorage.removeItem(PREFIX + key)
    }
    localStorage.setItem(HISTORY_RESET_KEY, '1')
  }
  localStorage.removeItem(PREFIX + 'chat')
} catch {

}

const SALES_RESET_KEY = PREFIX + 'sales-reset-stock-100-2026-12-01'
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(SALES_RESET_KEY)) {
    for (const key of ['orders', 'notifications', 'reviews', 'stock', 'stockMovements', 'auditLogs']) {
      localStorage.removeItem(PREFIX + key)
    }
    localStorage.setItem(SALES_RESET_KEY, '1')
  }
} catch {

}

const REMOVE_ACCOUNT_KEY = PREFIX + 'remove-account-dtrancgpt-2026-12-01'
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(REMOVE_ACCOUNT_KEY)) {
    const targetEmail = 'dtrancgpt@gmail.com'
    const rawUsers = localStorage.getItem(PREFIX + 'users')
    if (rawUsers) {
      const users = JSON.parse(rawUsers) as { id: string; email?: string }[]
      const targets = users.filter((item) => (item.email ?? '').toLowerCase() === targetEmail)
      if (targets.length) {
        const removedIds = new Set(targets.map((item) => item.id))
        localStorage.setItem(PREFIX + 'users', JSON.stringify(users.filter((item) => !removedIds.has(item.id))))

        for (const id of removedIds) {
          localStorage.removeItem(`laphub_account_cart_v1_${id}`)
        }

        const rawSession = localStorage.getItem(PREFIX + 'session')
        if (rawSession) {
          const session = JSON.parse(rawSession) as { userId?: string }
          if (session.userId && removedIds.has(session.userId)) {
            localStorage.removeItem(PREFIX + 'session')
            localStorage.removeItem(PREFIX + 'userId')
          }
        }

        const removeOwned = (key: string, field: string) => {
          const raw = localStorage.getItem(PREFIX + key)
          if (!raw) return
          const items = JSON.parse(raw) as Record<string, unknown>[]
          localStorage.setItem(PREFIX + key, JSON.stringify(items.filter((item) => !removedIds.has(String(item[field] ?? '')))))
        }
        removeOwned('orders', 'userId')
        removeOwned('reviews', 'userId')
        removeOwned('notifications', 'userId')

        const rawConversations = localStorage.getItem(PREFIX + 'chatConversations')
        if (rawConversations) {
          const conversations = JSON.parse(rawConversations) as { id: string; customerId?: string | null }[]
          const removedConversationIds = new Set(
            conversations.filter((conversation) => conversation.customerId && removedIds.has(conversation.customerId)).map((conversation) => conversation.id),
          )
          localStorage.setItem(
            PREFIX + 'chatConversations',
            JSON.stringify(conversations.filter((conversation) => !removedConversationIds.has(conversation.id))),
          )
          const rawMessages = localStorage.getItem(PREFIX + 'chatMessages')
          if (rawMessages) {
            const messages = JSON.parse(rawMessages) as { conversationId?: string }[]
            localStorage.setItem(PREFIX + 'chatMessages', JSON.stringify(messages.filter((message) => !message.conversationId || !removedConversationIds.has(message.conversationId))))
          }
        }
      }
    }
    localStorage.setItem(REMOVE_ACCOUNT_KEY, '1')
  }
} catch {

}
