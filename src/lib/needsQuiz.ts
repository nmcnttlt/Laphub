import type { Product } from '../types'
import { filtersFromParams } from './filters'
import { emptyFilters, filterProducts, PRICE_MAX, type FilterState } from './search'

export type QuizQuestionId = 'purpose' | 'budget' | 'priority' | 'screen' | 'os'

export interface QuizOption {
  value: string
  label: string
}

export interface QuizQuestion {
  id: QuizQuestionId
  title: string
  options: QuizOption[]
}

export type QuizAnswers = Partial<Record<QuizQuestionId, string>>

export const NEEDS_QUESTIONS: QuizQuestion[] = [
  {
    id: 'purpose',
    title: 'Mục đích sử dụng chính của bạn là gì?',
    options: [
      { value: 'study', label: 'Học tập / Văn phòng cơ bản (Word, Excel, lướt web)' },
      { value: 'programming', label: 'Lập trình / Kỹ thuật' },
      { value: 'design', label: 'Thiết kế đồ họa / Dựng video' },
      { value: 'gaming', label: 'Chơi game' },
    ],
  },
  {
    id: 'budget',
    title: 'Ngân sách dự kiến của bạn ở mức nào?',
    options: [
      { value: 'under15', label: 'Dưới 15 triệu' },
      { value: '15to20', label: '15 – 20 triệu' },
      { value: '20to30', label: '20 – 30 triệu' },
      { value: 'over30', label: 'Trên 30 triệu' },
    ],
  },
  {
    id: 'priority',
    title: 'Yếu tố nào bạn ưu tiên nhất?',
    options: [
      { value: 'thin', label: 'Mỏng nhẹ, dễ mang đi lại' },
      { value: 'battery', label: 'Pin trâu, dùng lâu ít phải sạc' },
      { value: 'performance', label: 'Cấu hình mạnh, tản nhiệt tốt' },
      { value: 'display', label: 'Màn hình đẹp, độ phủ màu cao' },
    ],
  },
  {
    id: 'screen',
    title: 'Bạn thích kích thước màn hình cỡ nào?',
    options: [
      { value: 'small', label: 'Nhỏ gọn (13 – 14 inch)' },
      { value: 'standard', label: 'Tiêu chuẩn (15.6 inch)' },
      { value: 'wide', label: 'Rộng rãi (16 inch trở lên)' },
    ],
  },
  {
    id: 'os',
    title: 'Bạn có ưu tiên hệ điều hành nào không?',
    options: [
      { value: 'windows', label: 'Windows' },
      { value: 'macos', label: 'macOS' },
      { value: 'any', label: 'Không quan trọng, máy hợp nhu cầu là được' },
    ],
  },
]

const cloneFilters = (): FilterState => filtersFromParams(new URLSearchParams())

export function buildQuizFilters(answers: QuizAnswers): FilterState {
  const filters = cloneFilters()
  const purpose = answers.purpose
  const budget = answers.budget
  const priority = answers.priority
  const screen = answers.screen
  const os = answers.os

  if (purpose === 'study') filters.categories = ['office', 'study']
  if (purpose === 'programming') filters.rams = [16, 24, 32, 36, 48, 64, 128]
  if (purpose === 'design') {
    filters.categories = ['graphics', 'workstation', 'gaming']
    filters.rams = [16, 24, 32, 36, 48, 64, 128]
  }
  if (purpose === 'gaming') filters.categories = ['gaming']

  if (budget === 'under15') {
    filters.priceMin = 0
    filters.priceMax = 15_000_000
  } else if (budget === '15to20') {
    filters.priceMin = 15_000_000
    filters.priceMax = 20_000_000
  } else if (budget === '20to30') {
    filters.priceMin = 20_000_000
    filters.priceMax = 30_000_000
  } else if (budget === 'over30') {
    filters.priceMin = 30_000_000
    filters.priceMax = PRICE_MAX
  }

  if (priority === 'thin') filters.weights = ['Dưới 1.3kg', '1.3 – 1.8kg']
  if (priority === 'battery') filters.batteries = ['60 – 80Wh', 'Trên 80Wh']
  if (priority === 'performance') filters.rams = [...new Set([...filters.rams, 16, 24, 32, 36, 48, 64, 128])].sort((a, b) => a - b)
  if (priority === 'display') filters.refreshRates = ['120', '144', '165', '180', '240', '300']

  if (screen === 'small') filters.screenSizes = ['13"', '13.3"', '13.4"', '13.6"', '14"', '14.2"']
  if (screen === 'standard') filters.screenSizes = ['15.6"']
  if (screen === 'wide') filters.screenSizes = ['16"', '16.1"', '16.2"', '18"']

  if (os === 'windows') filters.oses = ['Windows']
  if (os === 'macos') filters.oses = ['macOS']

  return filters
}

export function resolveQuizFilters(answers: QuizAnswers, products: Product[]): { filters: FilterState; matchCount: number; relaxed: boolean } {
  const strict = buildQuizFilters(answers)
  const without = (keys: (keyof FilterState)[]) => {
    const next = { ...strict }
    const record = next as unknown as Record<string, unknown[]>
    for (const key of keys) {
      if (Array.isArray(next[key])) record[String(key)] = []
    }
    return next
  }
  const candidates: FilterState[] = [
    strict,
    without(['screenSizes']),
    without(['oses']),
    without(['weights', 'batteries', 'refreshRates', 'rams']),
    without(['screenSizes', 'oses']),
    without(['screenSizes', 'weights', 'batteries', 'refreshRates', 'rams']),
    without(['oses', 'weights', 'batteries', 'refreshRates', 'rams']),
    without(['screenSizes', 'oses', 'weights', 'batteries', 'refreshRates', 'rams']),
    { ...without(['screenSizes', 'oses', 'weights', 'batteries', 'refreshRates', 'rams']), priceMin: 0, priceMax: PRICE_MAX },
    { ...cloneFilters(), categories: strict.categories },
    emptyFilters,
  ]
  for (let index = 0; index < candidates.length; index++) {
    const filters = candidates[index]
    const count = filterProducts(products, filters).length
    if (count > 0) return { filters, matchCount: count, relaxed: index > 0 }
  }
  return { filters: emptyFilters, matchCount: filterProducts(products, emptyFilters).length, relaxed: true }
}
