import type { AggregateCounts, CompatCheck, CompatResult, CompatStatus, Game, MultiGameVariant, Product, ProductMultiGameResult, Variant } from '../types'
import { storageLabel } from './format'

const GPU_TABLE: [RegExp, number][] = [
  [/RTX\s*5090/i, 430], [/RTX\s*5080/i, 390], [/RTX\s*5070\s*Ti/i, 355], [/RTX\s*5070/i, 325], [/RTX\s*5060/i, 275], [/RTX\s*5050/i, 240],
  [/RTX\s*4090/i, 410], [/RTX\s*4080/i, 375], [/RTX\s*4070\s*Ti/i, 345], [/RTX\s*4070/i, 315], [/RTX\s*4060/i, 255], [/RTX\s*4050/i, 220],
  [/RTX\s*3080\s*Ti/i, 325], [/RTX\s*3080/i, 295], [/RTX\s*3070\s*Ti/i, 275], [/RTX\s*3070/i, 255], [/RTX\s*3060/i, 210], [/RTX\s*3050\s*Ti/i, 185], [/RTX\s*3050/i, 175],
  [/RTX\s*2080/i, 245], [/RTX\s*2070/i, 225], [/RTX\s*2060/i, 195],
  [/GTX\s*1660\s*Ti/i, 170], [/GTX\s*1660/i, 162], [/GTX\s*1650/i, 143], [/GTX\s*1080\s*Ti/i, 225], [/GTX\s*1080/i, 210], [/GTX\s*1070/i, 185], [/GTX\s*1060/i, 152], [/GTX\s*1050\s*Ti/i, 112], [/GTX\s*1050/i, 100], [/GTX\s*980/i, 150], [/GTX\s*970/i, 140], [/GTX\s*960/i, 110],
  [/RTX\s*PRO\s*5000/i, 335], [/RTX\s*PRO\s*4000/i, 300], [/RTX\s*PRO\s*3000/i, 255], [/RTX\s*PRO\s*2000/i, 225], [/RTX\s*PRO\s*1000/i, 185],
  [/RTX\s*5000/i, 335], [/RTX\s*4000/i, 300], [/RTX\s*3000/i, 255], [/RTX\s*2000/i, 225],
  [/T1200/i, 145], [/T2000/i, 165], [/T550/i, 110], [/P620/i, 115],
  [/RX\s*9070/i, 345], [/RX\s*9060/i, 285], [/RX\s*7900/i, 330], [/RX\s*7800/i, 300], [/RX\s*7700/i, 270], [/RX\s*7600/i, 240], [/RX\s*6800/i, 280], [/RX\s*6700/i, 250], [/RX\s*6600/i, 220], [/RX\s*6500/i, 170], [/RX\s*580/i, 145], [/RX\s*570/i, 135], [/RX\s*560/i, 120], [/RX\s*550/i, 100],
  [/Arc\s*A770/i, 200], [/Arc\s*A750/i, 190], [/Arc\s*A580/i, 170], [/Arc\s*A380/i, 140], [/Arc\s*140V/i, 150], [/Arc\s*130V/i, 130],
  [/Apple\s*M5\s*Max/i, 330], [/Apple\s*M5\s*Pro/i, 270], [/Apple\s*M5/i, 225], [/Apple\s*M4\s*Max/i, 300], [/Apple\s*M4\s*Pro/i, 250], [/Apple\s*M4/i, 205], [/Apple\s*M3/i, 180], [/Apple\s*M2/i, 165], [/Apple\s*M1/i, 150], [/Apple\s*GPU/i, 170],
  [/Adreno/i, 110], [/Radeon\s*Graphics/i, 105], [/Radeon/i, 110], [/Iris\s*Xe/i, 118], [/Intel\s*Graphics/i, 100], [/UHD/i, 82], [/Intel\s*Arc/i, 140],
]

const CPU_BASE: [RegExp, number][] = [
  [/i9/i, 165], [/i7/i, 130], [/i5/i, 100], [/i3/i, 65],
  [/Ryzen\s*9/i, 170], [/Ryzen\s*7/i, 135], [/Ryzen\s*5/i, 105], [/Ryzen\s*3/i, 70],
  [/Core\s*Ultra\s*9/i, 300], [/Core\s*Ultra\s*X7/i, 285], [/Core\s*Ultra\s*7/i, 265], [/Core\s*Ultra\s*5/i, 225],
  [/Core\s*9/i, 250], [/Core\s*7/i, 230], [/Core\s*5/i, 200], [/Core\s*3/i, 165],
  [/Apple\s*M5\s*Max/i, 350], [/Apple\s*M5\s*Pro/i, 315], [/Apple\s*M5/i, 280], [/Apple\s*M4/i, 245], [/Apple\s*M3/i, 215], [/Apple\s*M2/i, 190], [/Apple\s*M1/i, 165], [/A18/i, 175],
  [/Snapdragon\s*X2/i, 230], [/Snapdragon\s*X\s*Elite/i, 195], [/Snapdragon/i, 150],
  [/Celeron|Pentium|Athlon/i, 50],
]

export function gpuScore(raw: string): number | null {
  const s = (raw || '').replace(/[®™©]/g, '')
  if (!s.trim()) return null
  if (/^(any|không yêu cầu|khong yeu cau)$/i.test(s.trim())) return 0
  for (const [re, score] of GPU_TABLE) {
    if (re.test(s)) return score
  }
  const bare = s.trim().match(/^(\d{3,4})$/)
  if (bare) {
    const n = Number(bare[1])
    const prefix = n >= 2000 ? 'RTX ' : 'GTX '
    for (const [re, score] of GPU_TABLE) {
      if (re.test(prefix + bare[1])) return score
    }
  }
  if (/nvidia|geforce/i.test(s)) return 120
  if (/amd|radeon/i.test(s)) return 110
  if (/intel/i.test(s)) return 100
  return null
}

export function cpuScore(raw: string): number | null {
  const s = (raw || '').replace(/[®™©]/g, '')
  if (!s.trim()) return null
  if (/^(any|không yêu cầu|khong yeu cau)$/i.test(s.trim())) return 0
  let base = 0
  for (const [re, score] of CPU_BASE) {
    if (re.test(s)) { base = score; break }
  }
  if (!base) return null
  let bonus = 0
  const gen = s.match(/(?:i[3579]|Ryzen\s*[3579]|Core\s*(?:Ultra\s*)?[3579])[\s-]*(\d{3,5})/i)
  if (gen) {
    const num = Number(gen[1])
    if (/Ryzen/i.test(s)) {
      const series = num >= 9000 ? 9 : num >= 8000 ? 8 : num >= 7000 ? 7 : num >= 5000 ? 5 : num >= 3000 ? 3 : num >= 2000 ? 2 : 1
      bonus = series * 13
      if (num >= 100 && num < 1000) bonus = 22
      if (/AI\s*(?:MAX\+?|9|7|5)/i.test(s)) bonus += 35
    } else if (/Core\s*(?:Ultra\s*)?[3579]/i.test(s) && !/i[3579]/i.test(s)) {
      bonus = num >= 200 ? 25 : 10
    } else {
      const generation = Math.floor(num / 1000)
      bonus = generation >= 1 && generation <= 14 ? Math.max(0, (generation - 4) * 12) : 0
    }
  }
  if (/HX/i.test(s)) bonus += 35
  else if (/\bH\b/.test(s)) bonus += 15
  return base + bonus
}

function extractAlternatives(raw: string): string[] {
  if (!raw) return []
  return raw
    .split(/\s+(?:or|hoặc|hay)\s+|\s*\|\s*|\s*\/\s*(?=[A-Z])/i)
    .map((s) => s.trim())
    .filter(Boolean)
}

function bestThreshold(raw: string, scorer: (s: string) => number | null): number | null {
  const values = extractAlternatives(raw).map(scorer).filter((v): v is number => v != null)
  if (!values.length) return null
  return Math.min(...values)
}

function requirementSummary(raw: string): string {
  if (!raw) return 'Không công bố'
  const first = extractAlternatives(raw)[0] || raw
  return first.length > 70 ? first.slice(0, 70) + '…' : first
}

export interface CompatInput {
  cpu: string
  gpu: string
  ramGB: number
  storageGB: number
}

export function evaluateCompatibility(hw: CompatInput, game: Game, variantName?: string): CompatResult {
  const min = game.minimum
  const rec = game.recommended
  const checks: CompatCheck[] = []
  const missing: string[] = []
  let definitelyBelow = false

  const gpuMin = bestThreshold(min.gpu, gpuScore)
  const gpuRec = rec ? bestThreshold(rec.gpu, gpuScore) : null
  const cpuMin = bestThreshold(min.cpu, cpuScore)
  const cpuRec = rec ? bestThreshold(rec.cpu, cpuScore) : null
  const gpuActual = gpuScore(hw.gpu)
  const cpuActual = cpuScore(hw.cpu)

  const addCheck = (label: string, required: string, actual: string, pass: boolean | null) => {
    checks.push({
      label,
      required: required || 'Không công bố',
      actual,
      status: pass === null ? 'unknown' : pass ? 'pass' : 'fail',
    })
    if (pass === false) definitelyBelow = true
  }

  // GPU
  if (gpuMin == null) {
    missing.push('GPU')
    addCheck('Card đồ họa (GPU)', requirementSummary(min.gpu), hw.gpu, null)
  } else if (gpuActual == null) {
    missing.push('GPU')
    addCheck('Card đồ họa (GPU)', requirementSummary(min.gpu), hw.gpu, null)
  } else {
    addCheck('Card đồ họa (GPU)', requirementSummary(min.gpu), hw.gpu, gpuActual >= gpuMin)
  }

  // CPU
  if (cpuMin == null) {
    missing.push('CPU')
    addCheck('Bộ xử lý (CPU)', requirementSummary(min.cpu), hw.cpu, null)
  } else if (cpuActual == null) {
    missing.push('CPU')
    addCheck('Bộ xử lý (CPU)', requirementSummary(min.cpu), hw.cpu, null)
  } else {
    addCheck('Bộ xử lý (CPU)', requirementSummary(min.cpu), hw.cpu, cpuActual >= cpuMin)
  }

  // RAM
  if (min.ramGB == null) {
    missing.push('RAM')
    addCheck('Bộ nhớ RAM', 'Không công bố', `${hw.ramGB}GB`, null)
  } else {
    addCheck('Bộ nhớ RAM', `Tối thiểu ${min.ramGB}GB`, `${hw.ramGB}GB`, hw.ramGB >= min.ramGB)
  }

  // Storage
  if (min.storageGB == null) {
    missing.push('Lưu trữ')
    addCheck('Lưu trữ', 'Không công bố', storageLabel(hw.storageGB), null)
  } else {
    addCheck('Lưu trữ', `Tối thiểu ${Math.round(min.storageGB)}GB (tổng dung lượng)`, storageLabel(hw.storageGB), hw.storageGB >= min.storageGB * 0.9)
  }

  if (min.os) checks.push({ label: 'Hệ điều hành', required: min.os, actual: 'Windows 11 / macOS', status: 'info' })
  if (min.directx) checks.push({ label: 'DirectX', required: min.directx, actual: 'Tham khảo', status: 'info' })

  if (definitelyBelow) {
    return {
      status: 'BELOW_MINIMUM',
      level: 1,
      checks,
      missing,
      reason: 'Có thành phần đã kiểm chứng thấp hơn cấu hình tối thiểu của game.',
    }
  }

  if (missing.includes('GPU') && (cpuActual == null && min.ramGB == null)) {
    return {
      status: 'INSUFFICIENT_DATA',
      level: 0,
      checks,
      missing,
      reason: 'Thiếu dữ liệu GPU và chưa đủ thành phần cốt lõi để đánh giá đáng tin cậy.',
    }
  }
  if (missing.includes('GPU')) {
    return {
      status: 'INSUFFICIENT_DATA',
      level: 0,
      checks,
      missing,
      reason: 'Game chưa công bố model GPU tối thiểu nên chưa thể kết luận tương thích.',
    }
  }
  if (cpuActual == null && min.ramGB == null) {
    return {
      status: 'INSUFFICIENT_DATA',
      level: 0,
      checks,
      missing,
      reason: 'Thiếu dữ liệu CPU và RAM tối thiểu để đánh giá đáng tin cậy.',
    }
  }

  // Recommended comparison
  let allRecommendedPass = true
  let recommendedKnown = false
  if (rec) {
    if (gpuRec != null && gpuActual != null) {
      recommendedKnown = true
      if (gpuActual < gpuRec) allRecommendedPass = false
    }
    if (cpuRec != null && cpuActual != null) {
      recommendedKnown = true
      if (cpuActual < cpuRec) allRecommendedPass = false
    }
    if (rec.ramGB != null) {
      recommendedKnown = true
      if (hw.ramGB < rec.ramGB) allRecommendedPass = false
    }
    if (rec.storageGB != null) {
      recommendedKnown = true
      if (hw.storageGB < rec.storageGB * 0.9) allRecommendedPass = false
    }
  }

  if (rec && recommendedKnown && allRecommendedPass) {
    return {
      status: 'MEETS_RECOMMENDED',
      level: 3,
      checks,
      missing,
      reason: variantName
        ? `Cấu hình ${variantName} đáp ứng đầy đủ mức khuyến nghị của ${game.name}.`
        : `Cấu hình đáp ứng đầy đủ mức khuyến nghị của ${game.name}.`,
    }
  }

  return {
    status: 'MEETS_MINIMUM',
    level: 2,
    checks,
    missing,
    reason: `Cấu hình đạt mức tối thiểu của ${game.name}${rec && recommendedKnown ? ' nhưng chưa đạt một số tiêu chí khuyến nghị.' : ', chưa đủ dữ liệu để xác nhận mức khuyến nghị.'}`,
  }
}

export function evaluateVariant(product: Product, variant: Variant, game: Game): CompatResult {
  return evaluateCompatibility(
    { cpu: product.cpu.model, gpu: product.gpu.model, ramGB: variant.ramGB, storageGB: variant.storageGB },
    game,
    variant.name,
  )
}

export interface ProductCompat {
  product: Product
  variants: { variant: Variant; result: CompatResult }[]
  best: CompatResult
  bestVariant: Variant
}

export function evaluateProduct(product: Product, game: Game): ProductCompat {
  const variants = product.variants.map((variant) => ({ variant, result: evaluateVariant(product, variant, game) }))
  const order: Record<CompatStatus, number> = {
    MEETS_RECOMMENDED: 4,
    MEETS_MINIMUM: 3,
    BELOW_MINIMUM: 2,
    INSUFFICIENT_DATA: 1,
  }
  const sorted = [...variants].sort((a, b) => order[b.result.status] - order[a.result.status])
  return { product, variants, best: sorted[0].result, bestVariant: sorted[0].variant }
}

export function aggregateCompatibility(results: CompatResult[]): CompatStatus {
  if (!results.length) return 'INSUFFICIENT_DATA'
  if (results.some((result) => result.status === 'BELOW_MINIMUM')) return 'BELOW_MINIMUM'
  if (results.some((result) => result.status === 'INSUFFICIENT_DATA')) return 'INSUFFICIENT_DATA'
  if (results.every((result) => result.status === 'MEETS_RECOMMENDED')) return 'MEETS_RECOMMENDED'
  return 'MEETS_MINIMUM'
}

export function aggregateCounts(results: CompatResult[]): AggregateCounts {
  return {
    minimumMetCount: results.filter((r) => r.status === 'MEETS_MINIMUM' || r.status === 'MEETS_RECOMMENDED').length,
    recommendedMetCount: results.filter((r) => r.status === 'MEETS_RECOMMENDED').length,
    belowMinimumCount: results.filter((r) => r.status === 'BELOW_MINIMUM').length,
    insufficientDataCount: results.filter((r) => r.status === 'INSUFFICIENT_DATA').length,
    totalSelectedGames: results.length,
  }
}

export function evaluateVariantForGames(product: Product, variant: Variant, games: Game[]): MultiGameVariant {
  const gameResults = games.map((game) => ({ game, result: evaluateVariant(product, variant, game) }))
  const results = gameResults.map((entry) => entry.result)
  const aggregateStatus = aggregateCompatibility(results)
  const counts = aggregateCounts(results)
  const aggregateDetail = aggregateStatus === 'MEETS_RECOMMENDED'
    ? `Cấu hình ${variant.name} đáp ứng mức khuyến nghị của cả ${games.length} game.`
    : aggregateStatus === 'MEETS_MINIMUM'
      ? `Cấu hình ${variant.name} đạt tối thiểu cả ${games.length} game nhưng chưa đạt khuyến nghị ở một số game.`
      : aggregateStatus === 'BELOW_MINIMUM'
        ? `Cấu hình ${variant.name} thấp hơn cấu hình tối thiểu của ít nhất một game.`
        : `Chưa đủ dữ liệu để kết luận tương thích đầy đủ cho cấu hình ${variant.name}.`
  const mergedChecks: CompatCheck[] = []
  const mergedMissing = [...new Set(results.flatMap((r) => r.missing))]
  return {
    variant,
    games: gameResults,
    aggregate: {
      status: aggregateStatus,
      level: aggregateStatus === 'MEETS_RECOMMENDED' ? 3 : aggregateStatus === 'MEETS_MINIMUM' ? 2 : aggregateStatus === 'BELOW_MINIMUM' ? 1 : 0,
      checks: mergedChecks,
      missing: mergedMissing,
      reason: aggregateDetail,
    },
    counts,
  }
}

const AGGREGATE_RANK: Record<CompatStatus, number> = {
  MEETS_RECOMMENDED: 4,
  MEETS_MINIMUM: 3,
  BELOW_MINIMUM: 2,
  INSUFFICIENT_DATA: 1,
}

export function evaluateProductForGames(product: Product, games: Game[]): ProductMultiGameResult {
  const variants = product.variants.map((variant) => evaluateVariantForGames(product, variant, games))
  const sorted = [...variants].sort((a, b) => {
    if (b.counts.minimumMetCount !== a.counts.minimumMetCount) return b.counts.minimumMetCount - a.counts.minimumMetCount
    if (b.counts.recommendedMetCount !== a.counts.recommendedMetCount) return b.counts.recommendedMetCount - a.counts.recommendedMetCount
    return AGGREGATE_RANK[b.aggregate.status] - AGGREGATE_RANK[a.aggregate.status]
  })
  return {
    product,
    variants,
    best: sorted[0].aggregate,
    bestVariant: sorted[0].variant,
    bestCounts: sorted[0].counts,
    bestAggregateStatus: sorted[0].aggregate.status,
  }
}

export function aggregateProductCounts(list: ProductMultiGameResult[]) {
  return list.reduce(
    (acc, entry) => {
      acc[entry.bestAggregateStatus] = (acc[entry.bestAggregateStatus] || 0) + 1
      return acc
    },
    {} as Record<CompatStatus, number>,
  )
}

export function compatCounts(list: ProductCompat[]) {
  return list.reduce(
    (acc, x) => {
      acc[x.best.status] = (acc[x.best.status] || 0) + 1
      return acc
    },
    {} as Record<CompatStatus, number>,
  )
}
