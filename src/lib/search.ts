import type { Product, Variant } from '../types'
import { normalizeText } from './format'

export interface FilterState {
  brands: string[]
  categories: string[]
  cpus: string[]
  gpus: string[]
  rams: number[]
  storages: number[]
  priceMin: number
  priceMax: number
  availability: string[]
  screenSizes: string[]
  resolutions: string[]
  refreshRates: string[]
  panels: string[]
  touches: string[]
  colors: string[]
  weights: string[]
  batteries: string[]
  materials: string[]
  ports: string[]
}

export const PRICE_MAX = 260_000_000

export const emptyFilters: FilterState = {
  brands: [],
  categories: [],
  cpus: [],
  gpus: [],
  rams: [],
  storages: [],
  priceMin: 0,
  priceMax: PRICE_MAX,
  availability: [],
  screenSizes: [],
  resolutions: [],
  refreshRates: [],
  panels: [],
  touches: [],
  colors: [],
  weights: [],
  batteries: [],
  materials: [],
  ports: [],
}

export const FILTER_GROUP_META: { key: keyof FilterState; label: string }[] = [
  { key: 'brands', label: 'Thương hiệu' },
  { key: 'categories', label: 'Danh mục' },
  { key: 'cpus', label: 'CPU' },
  { key: 'gpus', label: 'Card đồ họa' },
  { key: 'rams', label: 'RAM' },
  { key: 'storages', label: 'Ổ cứng' },
  { key: 'availability', label: 'Tình trạng hàng' },
  { key: 'screenSizes', label: 'Kích thước màn hình' },
  { key: 'resolutions', label: 'Độ phân giải' },
  { key: 'refreshRates', label: 'Tần số quét' },
  { key: 'panels', label: 'Công nghệ màn hình' },
  { key: 'touches', label: 'Màn hình cảm ứng' },
  { key: 'colors', label: 'Màu sắc' },
  { key: 'weights', label: 'Khối lượng' },
  { key: 'batteries', label: 'Dung lượng pin' },
  { key: 'materials', label: 'Chất liệu vỏ' },
  { key: 'ports', label: 'Cổng kết nối' },
]

export function countActiveFilters(f: FilterState): number {
  let n = 0
  for (const [key, value] of Object.entries(f)) {
    if (key === 'priceMin' || key === 'priceMax') continue
    if (Array.isArray(value)) n += value.length
  }
  if (f.priceMin > 0) n++
  if (f.priceMax < PRICE_MAX) n++
  return n
}

export function productPriceRange(product: Product): { min: number; max: number } {
  const active = product.variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE')
  const source = active.length ? active : product.variants
  const prices = source.map((v) => v.price)
  return { min: Math.min(...prices), max: Math.max(...prices) }
}

export function productOriginalPrice(product: Product): number | null {
  const active = product.variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE')
  const source = active.length ? active : product.variants
  return source.find((v) => v.originalPrice)?.originalPrice ?? product.originalPrice
}

export function variantStock(product: Product, variant: Variant): number {
  if ((variant.status ?? 'ACTIVE') !== 'ACTIVE') return 0
  if (typeof variant.stock === 'number') return Math.max(0, variant.stock)
  // Fallback for data that has not been normalized with per-variant stock.
  if (product.stock === 0) return 0
  if (product.variants.length === 1) return product.stock
  const idx = product.variants.findIndex((v) => v.id === variant.id)
  if (idx === 0) return product.stock
  return Math.max(0, Math.min(product.stock, Math.round(product.stock * (idx === 1 ? 0.7 : 0.4))))
}

export function stockState(product: Product): 'in' | 'low' | 'out' | 'preorder' {
  const active = product.variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE')
  const stock = active.length ? active.reduce((sum, variant) => sum + Math.max(0, variant.stock ?? 0), 0) : product.stock
  if (stock === 0) return product.preOrder ? 'preorder' : 'out'
  if (stock <= 5) return 'low'
  return 'in'
}

function includesAny(value: string, selected: string[]): boolean {
  if (!selected.length) return true
  return selected.some((s) => normalizeText(value).includes(normalizeText(s)))
}

function matchesAdvanced(product: Product, f: FilterState): boolean {
  if (f.screenSizes.length) {
    const matched = f.screenSizes.some((s) => {
      const n = Number(s.replace(/[^\d.]/g, ''))
      if (!product.screenInch) return false
      return Math.abs(product.screenInch - n) < 0.35
    })
    if (!matched) return false
  }
  if (f.resolutions.length && !includesAny(product.resolution || product.specs.resolution, f.resolutions)) return false
  if (f.refreshRates.length && !f.refreshRates.some((r) => Number(r) === product.refreshHz)) return false
  if (f.panels.length && !includesAny(product.panel || product.specs.screen, f.panels)) return false
  if (f.touches.length) {
    const isTouch = /touch|cảm ứng/i.test(`${product.specs.screen} ${product.name}`)
    if (!f.touches.some((t) => (t === 'Có cảm ứng' ? isTouch : !isTouch))) return false
  }
  if (f.colors.length && !includesAny(product.color || product.material, f.colors)) return false
  if (f.weights.length) {
    const weight = Number(product.weight.replace(/[^\d.]/g, '')) || 0
    const ok = f.weights.some((w) => {
      if (w.includes('Dưới')) return weight > 0 && weight < 1.3
      if (w.includes('1.3')) return weight >= 1.3 && weight <= 1.8
      return weight > 1.8
    })
    if (!ok) return false
  }
  if (f.batteries.length) {
    const wh = Number(product.battery.replace(/[^\d.]/g, '')) || 0
    const ok = f.batteries.some((b) => {
      if (b.includes('Dưới')) return wh > 0 && wh < 60
      if (b.includes('60')) return wh >= 60 && wh <= 80
      return wh > 80
    })
    if (!ok) return false
  }
  if (f.materials.length && !includesAny(product.material, f.materials)) return false
  if (f.ports.length && !includesAny(product.ports, f.ports)) return false
  return true
}

export function filterProducts(products: Product[], f: FilterState, query = ''): Product[] {
  const q = normalizeText(query).replace(/\s+/g, '')
  const selectedCategories = f.categories.flatMap((value) => value.split(','))
  return products.filter((p) => {
    if (q) {
      const hay = normalizeText(
        [p.name, p.brand, p.model, p.cpu.model, p.gpu.model, p.cpu.brand, p.gpu.brand, ...p.variants.map((v) => v.name)].join(' '),
      ).replace(/\s+/g, '')
      if (!hay.includes(q)) return false
    }
    if (f.brands.length && !f.brands.includes(p.brandSlug)) return false
    if (selectedCategories.length && !p.categories.some((c) => selectedCategories.includes(c))) return false
    if (f.cpus.length && !includesAny(`${p.cpu.model} ${p.cpu.family}`, f.cpus)) return false
    if (f.gpus.length && !includesAny(`${p.gpu.model} ${p.gpu.brand}`, f.gpus)) return false
    if (f.availability.length) {
      const state = stockState(p)
      const ok = f.availability.some((a) => (a === 'Còn hàng' ? state === 'in' || state === 'low' : state === 'preorder'))
      if (!ok) return false
    }

    // Config filters must be satisfied by the same variant.
    const configActive = f.rams.length > 0 || f.storages.length > 0 || f.priceMin > 0 || f.priceMax < PRICE_MAX
    const matchingVariants = p.variants.filter((v) => {
      if (f.rams.length && !f.rams.includes(v.ramGB)) return false
      if (f.storages.length && !f.storages.includes(v.storageGB)) return false
      if (v.price < f.priceMin || v.price > f.priceMax) return false
      return true
    })
    if (configActive && matchingVariants.length === 0) return false
    if (!matchesAdvanced(p, f)) return false
    return true
  })
}

export type SortKey = 'default' | 'price-asc' | 'price-desc' | 'name-asc'

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const arr = [...products]
  switch (sort) {
    case 'price-asc':
      return arr.sort((a, b) => productPriceRange(a).min - productPriceRange(b).min)
    case 'price-desc':
      return arr.sort((a, b) => productPriceRange(b).min - productPriceRange(a).min)
    case 'name-asc':
      return arr.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    default:
      return arr.sort((a, b) => b.id.localeCompare(a.id))
  }
}

export function searchProducts(products: Product[], query: string, limit = 6): Product[] {
  const q = normalizeText(query).replace(/\s+/g, '')
  if (q.length < 2) return []
  const scored = products
    .map((p) => {
      const name = normalizeText(p.name).replace(/\s+/g, '')
      const model = normalizeText(p.model).replace(/\s+/g, '')
      const brand = normalizeText(p.brand)
      const specs = normalizeText(`${p.cpu.model} ${p.gpu.model}`).replace(/\s+/g, '')
      let score = 0
      if (name.includes(q)) score += 10
      if (model.includes(q)) score += 8
      if (brand.includes(q)) score += 5
      if (specs.includes(q)) score += 4
      return { p, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.p)
}

export function cpuFilterGroup(model: string): string {
  const s = model || ''
  if (/Apple\s*M\d/i.test(s)) return s.match(/Apple\s*M\d/i)?.[0].replace(/\s+/, ' ') ?? 'Apple M-series'
  if (/Ryzen\s*AI/i.test(s)) return 'AMD Ryzen AI'
  if (/Ryzen\s*[3579]/i.test(s)) return `AMD ${s.match(/Ryzen\s*[3579]/i)?.[0].replace(/\s+/, ' ')}`
  if (/Core\s*Ultra\s*(X?[3579])/i.test(s)) return `Intel ${s.match(/Core\s*Ultra\s*X?[3579]/i)?.[0].replace(/\s+/g, ' ')}`
  if (/Core\s*i[3579]/i.test(s)) return `Intel ${s.match(/Core\s*i[3579]/i)?.[0].replace(/\s+/, ' ')}`
  if (/Core\s*[3579]/i.test(s)) return `Intel ${s.match(/Core\s*[3579]/i)?.[0].replace(/\s+/, ' ')}`
  if (/Xeon/i.test(s)) return 'Intel Xeon'
  if (/Snapdragon/i.test(s)) return 'Snapdragon X'
  return ''
}

export function filterOptionValues(products: Product[]) {
  const sets: Record<string, Set<string>> = {
    cpus: new Set(),
    gpus: new Set(),
    colors: new Set(),
    materials: new Set(),
    ports: new Set(),
    resolutions: new Set(),
    panels: new Set(),
  }
  const rams = new Set<number>()
  const storages = new Set<number>()
  const refreshRates = new Set<number>()
  const screenSizes = new Set<string>()
  for (const p of products) {
    const cpuGroup = cpuFilterGroup(p.cpu.model)
    if (cpuGroup) sets.cpus.add(cpuGroup)
    const gpu = p.gpu.model.replace(/^NVIDIA\s+/i, '').replace(/^AMD\s+/i, '').replace(/^Intel\s+/i, 'Intel ').trim()
    if (gpu) sets.gpus.add(gpu)
    if (p.color) sets.colors.add(p.color)
    if (p.material) sets.materials.add(p.material.split('/')[0].trim())
    if (p.ports) {
      for (const port of ['Thunderbolt 4', 'USB-C', 'HDMI', 'LAN', 'SD Card', 'Jack 3.5mm']) {
        if (new RegExp(port.replace(' ', '\\s*'), 'i').test(p.ports)) sets.ports.add(port)
      }
    }
    if (p.resolution) sets.resolutions.add(p.resolution)
    if (p.panel) sets.panels.add(p.panel)
    p.variants.forEach((v) => {
      rams.add(v.ramGB)
      storages.add(v.storageGB)
    })
    if (p.refreshHz) refreshRates.add(p.refreshHz)
    if (p.screenInch) screenSizes.add(`${p.screenInch}"`)
  }
  return {
    cpus: [...sets.cpus].sort(),
    gpus: [...sets.gpus].filter(Boolean).sort(),
    colors: [...sets.colors].filter(Boolean).sort().slice(0, 12),
    materials: [...sets.materials].filter(Boolean).sort().slice(0, 10),
    ports: [...sets.ports],
    resolutions: [...sets.resolutions].filter(Boolean).sort(),
    panels: [...sets.panels].filter(Boolean),
    rams: [...rams].sort((a, b) => a - b),
    storages: [...storages].sort((a, b) => a - b),
    refreshRates: [...refreshRates].sort((a, b) => a - b),
    screenSizes: [...screenSizes].sort((a, b) => parseFloat(a) - parseFloat(b)),
  }
}
