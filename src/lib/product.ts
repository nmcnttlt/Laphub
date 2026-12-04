import type { Game, Product, Review, Variant } from '../types'
import { normalizeText } from './format'
import { productPriceRange, productOriginalPrice, variantStock } from './search'

export function getProduct(products: Product[], slug: string): Product | undefined {
  return products.find((p) => p.slug === slug)
}

export function getVariant(product: Product, variantId?: string | null): Variant {
  if (variantId) {
    const found = product.variants.find((v) => v.id === variantId)
    if (found && (found.status ?? 'ACTIVE') === 'ACTIVE') return found
  }
  const inStock = product.variants.find((v) => variantStock(product, v) > 0)
  const active = product.variants.find((v) => (v.status ?? 'ACTIVE') === 'ACTIVE')
  return inStock ?? active ?? product.variants[0]
}

export function priceLabel(product: Product): { min: number; max: number; hasRange: boolean } {
  const range = productPriceRange(product)
  return { ...range, hasRange: range.min !== range.max }
}

export function originalPriceOf(product: Product): number | null {
  return productOriginalPrice(product)
}

export function discountOf(product: Product): number {
  const current = productPriceRange(product).min
  const original = productOriginalPrice(product)
  if (!original || original <= current) return 0
  return Math.round(((original - current) / original) * 100)
}

export function maxDiscountOf(product: Product): number {
  let best = 0
  for (const v of product.variants) {
    if ((v.status ?? 'ACTIVE') !== 'ACTIVE') continue
    if (v.originalPrice && v.originalPrice > v.price) {
      best = Math.max(best, Math.round(((v.originalPrice - v.price) / v.originalPrice) * 100))
    }
  }
  return best
}

export function productReviews(product: Product, added: Review[]): Review[] {
  const extra = added.filter((r) => r.productId === product.id)
  return [...extra, ...product.reviews]
}

export function reviewSummary(reviews: Review[]): {
  average: number
  count: number
  distribution: Record<number, number>
} {
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let sum = 0
  for (const review of reviews) {
    const rating = Math.max(1, Math.min(5, Math.round(review.rating)))
    distribution[rating] += 1
    sum += rating
  }
  return {
    average: reviews.length ? Math.round((sum / reviews.length) * 10) / 10 : 0,
    count: reviews.length,
    distribution,
  }
}

export function searchGames(games: Game[], query: string, limit = 6): Game[] {
  const q = normalizeText(query)
  if (!q) return games.filter((g) => g.active).sort((a, b) => b.popularity - a.popularity).slice(0, limit)
  return games
    .filter((g) => g.active)
    .map((g) => ({ g, score: normalizeText(g.name).includes(q) ? 10 + (normalizeText(g.name).startsWith(q) ? 5 : 0) : 0 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.g.popularity - a.g.popularity)
    .slice(0, limit)
    .map((x) => x.g)
}

export function gameDataState(game: Game): 'full' | 'partial' | 'empty' {
  const min = game.minimum
  const core = [min.cpu, min.gpu].filter(Boolean).length
  if (min.gpu && min.cpu && (min.ramGB || min.storageGB)) return 'full'
  if (core > 0 || min.ramGB) return 'partial'
  return 'empty'
}

export function specsForVariant(product: Product, variant: Variant) {
  return {
    cpu: product.cpu.model,
    gpu: product.gpu.model,
    ram: `${variant.ramGB}GB ${product.specs.ram.match(/DDR\d[^,;]*/i)?.[0] ?? ''}`.trim(),
    storage: `${variant.storageGB}GB ${product.specs.storage.match(/NVMe|SSD/i)?.[0] ?? ''}`.trim(),
    screen: `${product.screenInch ? `${product.screenInch}"` : product.specs.screenSize} ${product.resolution}${product.refreshHz ? ` ${product.refreshHz}Hz` : ''}`,
    battery: product.battery,
    weight: product.weight,
  }
}

export function cleanSpecText(raw: string | null | undefined): string {
  if (!raw) return '—'
  return raw
    .split(/Nhu cầu sử dụng|Dung lượng pin|Thời lượng pin|Chuẩn LAN|Chuẩn WIFI/i)[0]
    .trim()
    .replace(/\s{2,}/g, ' ')
}
