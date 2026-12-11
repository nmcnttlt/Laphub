import type { FilterState } from './search'
import { PRICE_MAX, emptyFilters } from './search'
import { CATEGORY_GROUPS } from './format'

export const FILTER_PARAM_KEYS: Record<string, keyof FilterState> = {
  brand: 'brands',
  category: 'categories',
  cpu: 'cpus',
  gpu: 'gpus',
  ram: 'rams',
  storage: 'storages',
  avail: 'availability',
  os: 'oses',
  screen: 'screenSizes',
  res: 'resolutions',
  refresh: 'refreshRates',
  panel: 'panels',
  touch: 'touches',
  color: 'colors',
  weight: 'weights',
  battery: 'batteries',
  material: 'materials',
  port: 'ports',
}

const ARRAY_KEYS = Object.entries(FILTER_PARAM_KEYS)

export function filtersFromParams(params: URLSearchParams): FilterState {
  const filters: FilterState = { ...emptyFilters, brands: [], categories: [], cpus: [], gpus: [], rams: [], storages: [], availability: [], oses: [], screenSizes: [], resolutions: [], refreshRates: [], panels: [], touches: [], colors: [], weights: [], batteries: [], materials: [], ports: [] }
  for (const [param, key] of ARRAY_KEYS) {
    const values = params.getAll(param)
    if (!values.length) continue
    const target = filters as unknown as Record<string, string[] | number[]>
    if (key === 'rams' || key === 'storages' || key === 'refreshRates') {
      target[key] = values.map(Number).filter((n) => Number.isFinite(n))
    } else {
      target[key] = values
    }
  }
  const min = Number(params.get('min'))
  const max = Number(params.get('max'))
  filters.priceMin = Number.isFinite(min) && min > 0 ? min : 0
  filters.priceMax = Number.isFinite(max) && max > 0 && max < PRICE_MAX ? max : PRICE_MAX
  return filters
}

export function filtersToParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams()
  for (const [param, key] of ARRAY_KEYS) {
    const value = filters[key]
    if (!Array.isArray(value)) continue
    for (const item of value) params.append(param, String(item))
  }
  if (filters.priceMin > 0) params.set('min', String(filters.priceMin))
  if (filters.priceMax < PRICE_MAX) params.set('max', String(filters.priceMax))
  return params
}

export function filterTagLabel(key: keyof FilterState, value: string | number, brandName: (slug: string) => string): string {
  switch (key) {
    case 'brands':
      return brandName(String(value))
    case 'categories': {
      const group = CATEGORY_GROUPS.find((item) => item.value === String(value))
      if (group) return group.label
      return { gaming: 'Gaming', office: 'Văn phòng', graphics: 'Đồ họa', study: 'Học tập', workstation: 'Workstation' }[String(value)] ?? String(value)
    }
    case 'rams':
      return `RAM ${value}GB`
    case 'storages':
      return `SSD ${Number(value) >= 1024 ? `${Number(value) / 1024}TB` : `${value}GB`}`
    case 'refreshRates':
      return `${value}Hz`
    case 'screenSizes':
      return `Màn ${value}`
    case 'availability':
      return String(value)
    default:
      return String(value)
  }
}

export const FILTER_KEY_LABEL: Partial<Record<keyof FilterState, string>> = {
  brands: 'Thương hiệu',
  categories: 'Danh mục',
  cpus: 'CPU',
  gpus: 'GPU',
  rams: 'RAM',
  storages: 'Ổ cứng',
  availability: 'Tình trạng',
  oses: 'Hệ điều hành',
  screenSizes: 'Kích thước',
  resolutions: 'Độ phân giải',
  refreshRates: 'Tần số quét',
  panels: 'Tấm nền',
  touches: 'Cảm ứng',
  colors: 'Màu sắc',
  weights: 'Khối lượng',
  batteries: 'Pin',
  materials: 'Chất liệu',
  ports: 'Cổng kết nối',
}
