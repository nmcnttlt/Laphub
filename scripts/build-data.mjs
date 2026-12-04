import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DB = '/home/violette/Projects/Project-02/laphub-database'
const LAPTOP_DB = path.join(DB, 'laptop-model-database')
const GAME_DB = path.join(DB, 'game-database')
const PUBLIC = path.join(ROOT, 'public')
const DATA_OUT = path.join(ROOT, 'src', 'data')

const BRANDS = {
  asus: 'ASUS',
  acer: 'Acer',
  apple: 'Apple',
  dell: 'Dell',
  gigabyte: 'GIGABYTE',
  hp: 'HP',
  lenovo: 'Lenovo',
  lg: 'LG',
  msi: 'MSI',
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true })
}

function transliterate(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[’'"]/g, '')
    .replace(/®|™|©/g, '')
}

function slugify(str) {
  return transliterate(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
}

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

const NORM_LABELS = {
  cpu: ['cpu', 'bo xu ly', 'bo vi xu ly'],
  gpu: ['card do hoa', 'card vga', 'gpu', 'do hoa'],
  ram: ['ram', 'dung luong ram', 'bo nho ram'],
  storage: ['ssd', 'o cung', 'dung luong ssd', 'o cung ssd'],
  screenSize: ['kich thuoc man hinh'],
  screenTech: ['cong nghe man hinh'],
  resolution: ['do phan giai'],
  refresh: ['tan so quet'],
  panel: ['tam nen'],
  battery: ['pin', 'pin / sac'],
  weight: ['trong luong'],
  os: ['he dieu hanh', 'he dieu hanh / phan mem'],
  material: ['chat lieu / mau sac', 'chat lieu vo', 'mau sac', 'chat lieu', 'chat lieu vo (mat tren)', 'chat lieu vo (mat duoi)', 'chat lieu vo (man hinh)'],
  ports: ['cong ket noi', 'cong ket noi', 'cong ket noi'],
  wireless: ['ket noi khong day', 'chuan wifi/bluetooth'],
  webcam: ['webcam', 'camera'],
  keyboard: ['ban phim', 'den ban phim'],
  audio: ['am thanh'],
  security: ['bao mat'],
  dimensions: ['kich thuoc', 'kich thuoc may', 'kich thuoc, trong luong'],
  warranty: ['bao hanh'],
  usage: ['nhu cau su dung'],
  special: ['tinh nang dac biet', 'tinh nang'],
  condition: ['tinh trang'],
  origin: ['xuat xu'],
  year: ['nam san xuat'],
}

const LABEL_LOOKUP = new Map()
for (const [canonical, variants] of Object.entries(NORM_LABELS)) {
  for (const v of variants) {
    const key = transliterate(v).toLowerCase().replace(/[^a-z0-9/ ]+/g, '').replace(/\s+/g, ' ').trim()
    if (!LABEL_LOOKUP.has(key)) LABEL_LOOKUP.set(key, canonical)
  }
}

function normLabel(s) {
  return transliterate(s)
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseSpecText(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\t+$/g, '').trimEnd())
  const fields = {}
  let i = 0
  while (i < lines.length) {
    const raw = lines[i]
    const line = raw.trim()
    if (!line) { i++; continue }
    if (i === 0) { i++; continue } // title

    let label = null
    let value = ''

    if (line.includes('\t')) {
      const idx = line.indexOf('\t')
      label = line.slice(0, idx)
      value = line.slice(idx + 1)
    } else if (/^[^:：]{2,55}[:：]\s*/.test(line)) {
      const idx = line.search(/[:：]/)
      label = line.slice(0, idx)
      value = line.slice(idx + 1)
    } else if (/\s{2,}/.test(line)) {
      const idx = line.search(/\s{2,}/)
      label = line.slice(0, idx)
      value = line.slice(idx).trim()
    } else {
      const key = normLabel(line)
      if (LABEL_LOOKUP.has(key)) {
        label = line
        value = ''
      }
    }

    if (label) {
      const canonical = LABEL_LOOKUP.get(normLabel(label))
      if (canonical) {
        // collect continuation lines until the next known label
        let j = i + 1
        const parts = value ? [value.trim()] : []
        while (j < lines.length && j < i + 8) {
          const next = lines[j].trim()
          if (!next) { j++; if (parts.length) break; else continue }
          if (/^\d[\d.,]*\s*đ\s*[A-Za-z]?$/.test(next)) break
          if (!parts.length) {
            // value on the following line (some files use label/value on separate lines)
            parts.push(next)
            j++
            continue
          }
          let isLabel = false
          if (next.includes('\t') || /^[^:：]{2,55}[:：]\s*/.test(next) || /\s{2,}/.test(next)) {
            isLabel = true
          } else if (LABEL_LOOKUP.has(normLabel(next))) {
            isLabel = true
          }
          if (isLabel) break
          parts.push(next)
          j++
        }
        const combined = parts.join(' ').replace(/\s+/g, ' ').trim()
        if (!fields[canonical]) fields[canonical] = combined
        i = Math.max(i + 1, j)
        continue
      }
    }
    i++
  }

  const priceMatch = [...text.matchAll(/([\d][\d.,]*)\s*đ\s*[A-Za-z]?\s*$/gm)].pop()
  const price = priceMatch ? Number(priceMatch[1].replace(/[.,]/g, '')) : 0

  return { fields, price }
}

function parseRamGb(fields) {
  const raw = fields.ram || fields.storage || ''
  const m = raw.match(/(\d+)\s*(GB|TB)/i)
  if (!m) return null
  return m[2].toUpperCase() === 'TB' ? Number(m[1]) * 1024 : Number(m[1])
}

function parseStorageGb(fields) {
  const raw = [fields.storage, fields.ram, fields.screenTech].filter(Boolean).join(' ')
  const m = raw.match(/(\d+)\s*(GB|TB)/i)
  if (!m) return null
  return m[2].toUpperCase() === 'TB' ? Number(m[1]) * 1024 : Number(m[1])
}

function parseScreenInch(fields) {
  const raw = fields.screenSize || fields.screenTech || ''
  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*(?:inch|"|”)/i)
  return m ? Number(m[1].replace(',', '.')) : null
}

function parseRefresh(fields) {
  const raw = [fields.refresh, fields.screenTech].filter(Boolean).join(' ')
  const m = raw.match(/(\d{2,3})\s*Hz/i)
  return m ? Number(m[1]) : null
}

function parseResolution(fields) {
  const raw = [fields.resolution, fields.screenTech, fields.panel].filter(Boolean).join(' ')
  const m = raw.match(/(\d{3,4})\s*[x×]\s*(\d{3,4})/)
  if (m) return `${m[1]}x${m[2]}`
  if (/4K|UHD/i.test(raw)) return '4K'
  if (/2\.8K/i.test(raw)) return '2.8K'
  if (/3K/i.test(raw)) return '3K'
  if (/WQXGA/i.test(raw)) return 'WQXGA'
  if (/WUXGA/i.test(raw)) return 'WUXGA'
  if (/FHD\+/i.test(raw)) return 'FHD+'
  if (/FHD/i.test(raw)) return 'FHD'
  if (/QHD/i.test(raw)) return 'QHD'
  return ''
}

function parseBattery(fields) {
  const raw = fields.battery || ''
  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*Wh/i)
  return m ? `${m[1].replace(',', '.')}Wh` : ''
}

function parseWeight(fields) {
  const raw = [fields.weight, fields.dimensions].filter(Boolean).join(' ')
  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*kg/i)
  return m ? `${m[1].replace(',', '.')}kg` : ''
}

function cleanTitle(title) {
  let t = title.trim()
  const cut = t.search(/[(|]/)
  if (cut > 0) t = t.slice(0, cut).trim()
  t = t.replace(/\s*[-–—/]\s*$/, '').trim()
  return t
}

function applyFallbacks(fields, text, title) {
  const grab = (label) => {
    const m = text.match(new RegExp(`(?:^|\\n)\\s*${label}\\s+([^\\n]+)`, 'i'))
    return m ? m[1].trim() : ''
  }
  if (!fields.ram) fields.ram = grab('Dung lượng RAM') || grab('RAM')
  if (!fields.storage) fields.storage = grab('Dung lượng SSD') || grab('SSD')
  if (!fields.screenTech) fields.screenTech = grab('Màn hình')
  if (!fields.screenSize && fields.screenTech) fields.screenSize = fields.screenTech
  if (!fields.battery) fields.battery = grab('Pin')
  if (!fields.weight) fields.weight = grab('Trọng lượng')
  if (!fields.os) fields.os = grab('Hệ điều hành')
  if (!fields.ports) fields.ports = grab('Cổng kết nối')
  if (!fields.wireless) fields.wireless = grab('Kết nối không dây')
  if (!fields.webcam) fields.webcam = grab('Camera')
  if (!fields.audio) fields.audio = grab('Âm thanh')
  if (!fields.material) fields.material = grab('Chất liệu')
  if (/macbook|macbook air|imac/i.test(title)) {
    const chip = title.match(/(?:MacBook|Macbook)\s+(?:Air\s+|Pro\s+)?(M\d(?:\s*(?:Pro|Max|Ultra))?|A\d+\s*(?:Pro|Max)?)/i)?.[1] ||
      text.match(/Chip\s+(Apple\s+M\d(?:\s*(?:Pro|Max|Ultra))?)/i)?.[1] || 'Apple M-series'
    if (!fields.cpu) fields.cpu = /^Apple/i.test(chip) ? chip : `Apple ${chip}`
    if (!fields.gpu) fields.gpu = `Apple ${chip.replace(/^Apple\s+/i, '')} GPU`
  }
  if (!fields.gpu) {
    if (/apple/i.test(title)) fields.gpu = 'Apple GPU'
    else if (/amd|ryzen/i.test(fields.cpu || '')) fields.gpu = 'AMD Radeon Graphics'
    else fields.gpu = 'Intel Graphics'
  }
  return fields
}

function shortName(title) {
  let t = cleanTitle(title)
  t = t.replace(/^laptop\s+gaming\s+/i, '')
  t = t.replace(/^laptop\s+/i, '')
  t = t.replace(/^may\s+/i, '')
  return t.trim()
}

function extractModel(title, brandDisplay) {
  const clean = cleanTitle(title)
  const tokens = clean.split(/\s+/).filter(Boolean)
  for (let i = tokens.length - 1; i >= Math.max(0, tokens.length - 4); i--) {
    const tok = tokens[i].replace(/[()]/g, '')
    if (/[A-Za-z]/.test(tok) && /\d/.test(tok) && tok.length >= 4) {
      return tok
    }
  }
  return tokens[tokens.length - 1] || brandDisplay
}

function cpuInfo(raw) {
  const s = (raw || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim()
  const brand = /apple/i.test(s) ? 'Apple' : /qualcomm|snapdragon/i.test(s) ? 'Qualcomm' : /amd|ryzen|athlon/i.test(s) ? 'AMD' : /intel|core|celeron|pentium|ultra/i.test(s) ? 'Intel' : ''
  const family =
    s.match(/Ryzen\s*(?:AI\s*)?(?:MAX\+?|AI)?\s*(\d)/i)?.[0] ||
    s.match(/Core\s*(?:Ultra)?\s*(?:X)?\s*(\d)/i)?.[0] ||
    s.match(/Apple\s*M\d(?:\s*(?:Pro|Max|Ultra))?/i)?.[0] ||
    s.match(/Snapdragon[^,;(]*/i)?.[0] ||
    ''
  const model =
    s.match(/Intel\s+Core\s+(?:Ultra\s+)?[A-Za-z0-9+\- ]+?(?=\s*\(|\s+\d+(?:\.\d+)?\s*GHz|,|;|$)/i)?.[0] ||
    s.match(/AMD\s+Ryzen[^,;(]*/i)?.[0] ||
    s.match(/Ryzen[^,;(]*/i)?.[0] ||
    s.match(/Apple\s+M[^,;(]*/i)?.[0] ||
    s.match(/Snapdragon[^,;(]*/i)?.[0] ||
    s.split(/[(,;]/)[0]
  return {
    brand,
    family: family.trim(),
    model: (model || s.split(/[(,;]/)[0] || '').trim().slice(0, 90),
    cores: Number(s.match(/(\d+)\s*(?:nhân|cores?)/i)?.[1] || 0) || null,
    threads: Number(s.match(/(\d+)\s*(?:luồng|threads?)/i)?.[1] || 0) || null,
  }
}

function gpuInfo(raw) {
  const s = (raw || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim()
  const brand = /nvidia|geforce|rtx|gtx|quadro/i.test(s) ? 'NVIDIA' : /amd|radeon|rx\s*\d/i.test(s) ? 'AMD' : /apple/i.test(s) ? 'Apple' : /intel|arc|iris|uhd/i.test(s) ? 'Intel' : /qualcomm|adreno/i.test(s) ? 'Qualcomm' : ''
  const match =
    s.match(/(?:NVIDIA\s+)?(?:GeForce\s+)?(?:RTX|GTX)\s*(?:PRO\s*)?\d{3,4}(?:\s*(?:Ti|SUPER))?/i) ||
    s.match(/(?:AMD\s+)?Radeon\s*(?:RX\s*)?(?:PRO\s*)?\d{3,4}(?:\s*(?:M|S|XT|XTX))?/i) ||
    s.match(/Arc\s*[A-Z]?\d{3,4}/i) ||
    s.match(/Radeon\s*Graphics/i) ||
    s.match(/Intel\s*(?:Arc\s*)?(?:Graphics|Iris\s*Xe|UHD)/i) ||
    s.match(/Apple\s*GPU[^,;(]*/i) ||
    s.match(/Adreno[^,;(]*/i)
  const model = (match?.[0] || s.split(/[(,;]/)[0] || '').trim().slice(0, 60)
  const vram = Number(s.match(/(\d+)\s*GB\s*(?:GDDR|VRAM)/i)?.[1] || 0) || null
  return { brand, model, vram }
}

function inferTier(price, gpu, category) {
  if (category === 'gaming') return 'Gaming'
  if (category === 'workstation') return 'Workstation'
  if (gpu.brand === 'NVIDIA' || gpu.brand === 'AMD' && /RX/i.test(gpu.model)) return 'Đồ họa'
  if (price >= 45000000) return 'Đồ họa'
  return 'Văn phòng'
}

function buildVariants(product) {
  const storage = Number(product.storageGB) || 0
  return [
    {
      id: `${product.slug}-v1`,
      name: `${product.cpu.model} / ${product.ramGB}GB / ${storage >= 1024 ? storage / 1024 + 'TB' : storage + 'GB'} / ${shortGpu(product.gpu.model)}`,
      ramGB: product.ramGB,
      storageGB: storage,
      price: product.price,
      originalPrice: product.originalPrice,
      tag: 'Tiêu chuẩn',
      status: 'ACTIVE',
      stock: Math.max(0, Number(product.stock) || 0),
    },
  ]
}

function shortGpu(gpu) {
  if (!gpu) return 'Onboard'
  return gpu
    .replace(/NVIDIA\s+/i, '')
    .replace(/GeForce\s+/i, '')
    .replace(/\s+Laptop\s+GPU/i, '')
    .trim()
}

const PRODUCTS = []
const productDirs = []

for (const brandSlug of fs.readdirSync(LAPTOP_DB)) {
  const brandDir = path.join(LAPTOP_DB, brandSlug)
  if (!fs.statSync(brandDir).isDirectory()) continue
  for (const catDir of fs.readdirSync(brandDir)) {
    const catPath = path.join(brandDir, catDir)
    if (!fs.statSync(catPath).isDirectory() || catDir === 'brand_logo') continue
    for (const prodDir of fs.readdirSync(catPath)) {
      const prodPath = path.join(catPath, prodDir)
      const specPath = path.join(prodPath, 'tech-specs.txt')
      if (fs.existsSync(specPath)) productDirs.push({ brandSlug, catDir, prodDir, prodPath })
    }
  }
}

for (const item of productDirs) {
  const text = fs.readFileSync(path.join(item.prodPath, 'tech-specs.txt'), 'utf8')
  const title = text.split(/\r?\n/).find((l) => l.trim())?.trim() || item.prodDir
  const { fields, price } = parseSpecText(text)
  applyFallbacks(fields, text, title)
  if (!price) {
    console.warn('No price:', item.prodDir)
    continue
  }

  const brandSlug = item.brandSlug
  const brand = BRANDS[brandSlug] || brandSlug
  const rawName = shortName(title)
  const brandInName = new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(rawName)
  let displayName = brandInName ? rawName : `${brand} ${rawName}`
  displayName = displayName
    .replace(/thông số kỹ thuật.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  const brandPattern = new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
  if (brandPattern.test(displayName)) displayName = displayName.replace(brandPattern, brand)
  displayName = displayName.replace(/macbook/gi, 'MacBook')
  const model = extractModel(title, brand)
  const cpu = cpuInfo(fields.cpu)
  const gpu = gpuInfo(fields.gpu)
  const ramGB = parseRamGb(fields)
  const storageGB = parseStorageGb(fields)
  const screenInch = parseScreenInch(fields)
  const refreshHz = parseRefresh(fields)
  const resolution = parseResolution(fields)
  const battery = parseBattery(fields)
  const weight = parseWeight(fields)

  const baseSlug = slugify(displayName)
  let slug = baseSlug
  let n = 2
  while (PRODUCTS.some((p) => p.slug === slug)) slug = `${baseSlug}-${n++}`

  const h = hash(slug)
  const categoryFolder = item.catDir
  const categories = []
  if (categoryFolder === 'gaming') categories.push('gaming')
  else if (categoryFolder === 'workstation') categories.push('workstation')
  else {
    const tier = inferTier(price, gpu, categoryFolder)
    if (tier === 'Đồ họa') categories.push('graphics')
    else categories.push('office')
    if (price < 32000000 || /Aspire Lite|Vivobook|IdeaPad|240 G|Swift Air|Gram/i.test(displayName)) categories.push('study')
    if (price < 26000000 && !categories.includes('study')) categories.push('study')
    if (!categories.includes('office') && price < 30000000) categories.push('office')
  }
  if (categories.includes('graphics') && !categories.includes('office')) categories.push('office')

  const originalPrice = null
  const rating = 0
  const stock = 100
  const preOrder = false

  // copy images
  const imgDir = path.join(item.prodPath, 'image-materials')
  const outDir = path.join(PUBLIC, 'products', slug)
  ensureDir(outDir)
  const files = fs.readdirSync(imgDir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
  files.sort((a, b) => {
    const score = (f) => (/chinh-dien|gallery_01|_1_|main/i.test(f) ? -2 : /gallery/i.test(f) ? -1 : 0)
    return score(a) - score(b) || a.localeCompare(b)
  })
  const images = files.map((f, idx) => {
    const ext = path.extname(f).toLowerCase().replace('.jpeg', '.jpg')
    const outName = `${idx + 1}${ext}`
    fs.copyFileSync(path.join(imgDir, f), path.join(outDir, outName))
    return `/products/${slug}/${outName}`
  })

  const highlights = []
  if (cpu.model) highlights.push(`CPU ${cpu.model}`)
  if (gpu.model) highlights.push(`GPU ${gpu.model}`)
  if (ramGB) highlights.push(`${ramGB}GB RAM`)
  if (storageGB) highlights.push(`${storageGB >= 1024 ? storageGB / 1024 + 'TB' : storageGB + 'GB'} SSD`)
  if (screenInch) highlights.push(`${screenInch}" ${refreshHz ? refreshHz + 'Hz' : ''} ${/oled/i.test(fields.screenTech || '') ? 'OLED' : ''}`.trim())

  const description = [
    `${displayName} là lựa chọn ${categories.includes('gaming') ? 'gaming mạnh mẽ' : categories.includes('workstation') ? 'workstation chuyên nghiệp' : categories.includes('graphics') ? 'dành cho nhà sáng tạo' : 'linh hoạt cho học tập và làm việc'} đến từ ${brand}.`,
    `Máy được trang bị ${cpu.model || 'bộ xử lý hiện đại'}${gpu.model ? `, card đồ họa ${gpu.model}` : ''}${ramGB ? `, ${ramGB}GB RAM` : ''}${storageGB ? ` và ổ cứng SSD ${storageGB >= 1024 ? storageGB / 1024 + 'TB' : storageGB + 'GB'}` : ''}.`,
    `${screenInch ? `Màn hình ${screenInch} inch${resolution ? ` ${resolution}` : ''}${refreshHz ? ` tần số quét ${refreshHz}Hz` : ''} mang lại trải nghiệm hiển thị sắc nét.` : 'Thiết kế gọn nhẹ, hoàn thiện chắc chắn và thuận tiện mang theo.'}`,
    `Pin ${battery || 'dung lượng lớn'}${weight ? `, trọng lượng chỉ ${weight}` : ''}, phù hợp cho cả ngày dài sử dụng.`,
  ].join(' ')

  const product = {
    id: `p${String(PRODUCTS.length + 1).padStart(3, '0')}`,
    slug,
    name: displayName,
    brand,
    brandSlug,
    model,
    category: categories[0],
    categories,
    price,
    originalPrice,
    discountPercent: 0,
    images,
    stock,
    rating,
    reviewCount: 0,
    cpu,
    gpu,
    ramGB,
    storageGB,
    screenInch,
    resolution,
    refreshHz,
    panel: /OLED/i.test(fields.screenTech || fields.panel || '') ? 'OLED' : /IPS/i.test(fields.screenTech || fields.panel || '') ? 'IPS' : '',
    battery,
    weight,
    os: fields.os || '',
    material: fields.material || '',
    color: (fields.material || '').split('/').pop()?.trim() || '',
    ports: fields.ports || '',
    wireless: fields.wireless || '',
    webcam: fields.webcam || '',
    keyboard: fields.keyboard || '',
    audio: fields.audio || '',
    security: fields.security || '',
    description,
    highlights,
    condition: fields.condition || '',
    year: fields.year || '',
    preOrder,
    expectedRestockDate: preOrder ? '15/12/2026' : null,
    specs: {
      cpu: fields.cpu || '',
      gpu: fields.gpu || '',
      ram: fields.ram || '',
      storage: fields.storage || '',
      screen: fields.screenTech || '',
      screenSize: fields.screenSize || '',
      resolution: fields.resolution || '',
      refresh: fields.refresh || '',
      battery: fields.battery || '',
      weight: fields.weight || '',
      os: fields.os || '',
      ports: fields.ports || '',
      wireless: fields.wireless || '',
      webcam: fields.webcam || '',
      keyboard: fields.keyboard || '',
      audio: fields.audio || '',
      security: fields.security || '',
      material: fields.material || '',
      dimensions: fields.dimensions || '',
    },
  }
  product.variants = buildVariants(product)
  product.reviews = []
  product.reviewCount = 0
  PRODUCTS.push(product)
}

PRODUCTS.sort((a, b) => a.name.localeCompare(b.name, 'vi'))

// Brands with logo
ensureDir(path.join(PUBLIC, 'brands'))
const brands = []
for (const brandSlug of Object.keys(BRANDS)) {
  const logoDir = path.join(LAPTOP_DB, brandSlug, 'brand_logo')
  if (!fs.existsSync(logoDir)) continue
  const logoFile = fs.readdirSync(logoDir)[0]
  if (!logoFile) continue
  const ext = path.extname(logoFile).toLowerCase()
  fs.copyFileSync(path.join(logoDir, logoFile), path.join(PUBLIC, 'brands', `${brandSlug}${ext}`))
  const count = PRODUCTS.filter((p) => p.brandSlug === brandSlug).length
  brands.push({ slug: brandSlug, name: BRANDS[brandSlug], logo: `/brands/${brandSlug}${ext}`, count })
}
brands.sort((a, b) => b.count - a.count)
brands.forEach((b, i) => { b.featured = i < 6; b.featuredOrder = i })

// Games
function parseRequirements(text) {
  const s = text || ''
  const get = (...labels) => {
    for (const label of labels) {
      const re = new RegExp(`(?:^|\\n)\\s*${label}\\s*[:：]\\s*([^\\n]+)`, 'i')
      const m = s.match(re)
      if (m) return m[1].trim()
    }
    return ''
  }
  const ramRaw = get('Bộ nhớ', 'Memory', 'RAM')
  const ramGB = Number(ramRaw.match(/(\d+)\s*GB/i)?.[1] || 0) || null
  const storageRaw = get('Lưu trữ', 'Storage', 'Hard Drive')
  let storageGB = null
  const sm = storageRaw.match(/(\d+(?:[.,]\d+)?)\s*(GB|MB|TB)/i)
  if (sm) {
    const val = Number(sm[1].replace(',', '.'))
    storageGB = sm[2].toUpperCase() === 'TB' ? val * 1024 : sm[2].toUpperCase() === 'MB' ? 1 : val
  }
  return {
    cpu: get('Bộ xử lý', 'Processor', 'CPU'),
    gpu: get('Đồ họa', 'Graphics', 'Video Card'),
    ramGB,
    storageGB,
    os: get('HĐH', 'OS', 'Operating System'),
    directx: get('DirectX'),
    notes: get('Ghi chú thêm', 'Notes', 'Additional Notes'),
    source: 'Trang cửa hàng chính thức / nhà phát hành',
    verifiedAt: '2026-01-15',
  }
}

ensureDir(path.join(PUBLIC, 'games'))
const GAMES = []
const gameDirs = fs.readdirSync(GAME_DB).filter((d) => fs.statSync(path.join(GAME_DB, d)).isDirectory())
for (const dir of gameDirs) {
  const dirPath = path.join(GAME_DB, dir)
  const files = fs.readdirSync(dirPath)
  const coverDir = path.join(dirPath, 'game-cover')
  let cover = ''
  if (fs.existsSync(coverDir)) {
    const coverFile = fs.readdirSync(coverDir).find((f) => /\.(jpe?g|png|webp)$/i.test(f))
    if (coverFile) {
      const ext = path.extname(coverFile).toLowerCase().replace('.jpeg', '.jpg')
      const slug = slugify(dir)
      fs.copyFileSync(path.join(coverDir, coverFile), path.join(PUBLIC, 'games', `${slug}${ext}`))
      cover = `/games/${slug}${ext}`
    }
  }
  if (!cover) continue
  const minFile = files.find((f) => /^minimum/i.test(f) && f.endsWith('.txt'))
  const recFile = files.find((f) => /^recommended/i.test(f) && f.endsWith('.txt'))
  const minimum = minFile ? parseRequirements(fs.readFileSync(path.join(dirPath, minFile), 'utf8')) : null
  const recommended = recFile ? parseRequirements(fs.readFileSync(path.join(dirPath, recFile), 'utf8')) : null
  if (!minimum) continue
  GAMES.push({
    id: `g${String(GAMES.length + 1).padStart(3, '0')}`,
    slug: slugify(dir),
    name: dir,
    cover,
    minimum,
    recommended,
    active: true,
    popularity: (hash(dir) % 1000),
  })
}
GAMES.sort((a, b) => b.popularity - a.popularity)

ensureDir(DATA_OUT)
fs.writeFileSync(path.join(DATA_OUT, 'products.json'), JSON.stringify(PRODUCTS, null, 2))
fs.writeFileSync(path.join(DATA_OUT, 'brands.json'), JSON.stringify(brands, null, 2))
fs.writeFileSync(path.join(DATA_OUT, 'games.json'), JSON.stringify(GAMES, null, 2))

// copy shared assets
ensureDir(path.join(PUBLIC, 'images'))
fs.copyFileSync(path.join(DB, 'laphub_logo', 'laphub_logo.png'), path.join(PUBLIC, 'images', 'laphub-logo.png'))
const bannerSrc = path.join(DB, 'banner_materials')
ensureDir(path.join(PUBLIC, 'banners'))
for (const f of fs.readdirSync(bannerSrc).filter((f) => /\.(jpe?g|png)$/i.test(f))) {
  fs.copyFileSync(path.join(bannerSrc, f), path.join(PUBLIC, 'banners', f))
}

console.log(`Built ${PRODUCTS.length} products, ${brands.length} brands, ${GAMES.length} games.`)
console.log(`Images: ${PRODUCTS.reduce((s, p) => s + p.images.length, 0)}`)
