import type { CartItem, GuestCartStored, Product, Variant } from '../types'
import { variantStock } from '../lib/search'
import { PRODUCTS, load, toCartItem } from './data'

export const GUEST_CART_KEY = 'laphub_guest_cart_v1'
const ACCOUNT_CART_PREFIX = 'laphub_account_cart_v1_'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

function catalog(): Product[] {
  const custom = load<Product[]>('customProducts', [])
  const deleted = load<string[]>('deletedProducts', [])
  return [...custom, ...PRODUCTS].filter((product) => !deleted.includes(product.id))
}

function findVariant(variantId: string): { product: Product; variant: Variant } | null {
  for (const product of catalog()) {
    const variant = product.variants.find((item) => item.id === variantId)
    if (variant) return { product, variant }
  }
  return null
}

function hydrate(items: GuestCartStored['items']): CartItem[] {
  const cart: CartItem[] = []
  for (const item of items) {
    const found = findVariant(item.variantId)
    if (!found) continue
    const cartItem = toCartItem(found.product, found.variant, Math.max(1, Math.round(item.quantity)))
    cart.push({
      ...cartItem,
      addedPrice: item.unitPrice || found.variant.price,
      addedAt: item.addedAt || new Date().toISOString(),
      selected: cartItem.stock > 0 || cartItem.preOrder,
    })
  }
  return cart
}

function serialize(cart: CartItem[], now = new Date().toISOString()): GuestCartStored {
  return {
    items: cart.map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: item.addedPrice,
      addedAt: item.addedAt,
    })),
    updatedAt: now,
  }
}

function readStorage(key: string): GuestCartStored | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GuestCartStored
    if (!parsed || !Array.isArray(parsed.items)) return null
    return parsed
  } catch {
    return null
  }
}

function isExpired(stored: GuestCartStored): boolean {
  const updated = new Date(stored.updatedAt).getTime()
  if (Number.isNaN(updated)) return true
  return Date.now() - updated > MAX_AGE_MS
}

export function loadGuestCart(): CartItem[] {
  const stored = readStorage(GUEST_CART_KEY)
  if (!stored) return []
  if (isExpired(stored)) {
    clearGuestCart()
    return []
  }
  return hydrate(stored.items)
}

export function saveGuestCart(items: CartItem[]): void {
  if (!items.length) {
    clearGuestCart()
    return
  }
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(serialize(items)))
  } catch {

  }
}

export function clearGuestCart(): void {
  try {
    localStorage.removeItem(GUEST_CART_KEY)
  } catch {

  }
}

export function loadAccountCart(userId: string): CartItem[] {
  const stored = readStorage(ACCOUNT_CART_PREFIX + userId)
  if (!stored || isExpired(stored)) return []
  return hydrate(stored.items)
}

export function saveAccountCart(userId: string, items: CartItem[]): void {
  try {
    if (!items.length) {
      localStorage.removeItem(ACCOUNT_CART_PREFIX + userId)
      return
    }
    localStorage.setItem(ACCOUNT_CART_PREFIX + userId, JSON.stringify(serialize(items)))
  } catch {

  }
}

export function mergeCarts(accountCart: CartItem[], guestCart: CartItem[], products: Product[]): CartItem[] {
  const result = accountCart.map((item) => ({ ...item }))
  for (const guest of guestCart) {
    const existing = result.find((item) => item.variantId === guest.variantId)
    const product = products.find((p) => p.id === guest.productId)
    const variant = product?.variants.find((v) => v.id === guest.variantId)
    const available = product && variant ? variantStock(product, variant) : guest.stock
    const max = guest.preOrder ? Math.min(5, Math.max(available, 5)) : available
    if (existing) {
      existing.quantity = Math.max(1, Math.min(max || 1, existing.quantity + guest.quantity))
      existing.addedPrice = guest.addedPrice
      existing.addedAt = guest.addedAt
    } else {
      result.push({ ...guest, quantity: Math.max(1, Math.min(max || 1, guest.quantity)) })
    }
  }
  return result
}

export function migrateLegacyCart(): CartItem[] {
  try {
    const raw = localStorage.getItem('laphub:v1:cart')
    if (!raw) return []
    const parsed = JSON.parse(raw) as CartItem[]
    if (!Array.isArray(parsed)) return []
    const hydrated = hydrate(
      parsed.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: item.addedPrice ?? item.price,
        addedAt: item.addedAt ?? new Date().toISOString(),
      })),
    )
    localStorage.removeItem('laphub:v1:cart')
    return hydrated
  } catch {
    return []
  }
}
