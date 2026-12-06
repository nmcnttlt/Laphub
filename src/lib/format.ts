export function formatPrice(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return 'Liên hệ'
  return new Intl.NumberFormat('vi-VN').format(value) + 'đ'
}

export function formatCompact(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.0', '')} tỷ`
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}tr`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function storageLabel(gb: number): string {
  return gb >= 1024 ? `${+(gb / 1024).toFixed(gb % 1024 === 0 ? 0 : 1)}TB` : `${gb}GB`
}

export function formatAddress(address: { streetAddress: string; ward: string; district: string; province: string }): string {
  return [address.streetAddress, address.ward, address.district, address.province]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ')
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'LH'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function discountPercent(price: number, original: number | null): number {
  if (!original || original <= price) return 0
  return Math.round(((original - price) / original) * 100)
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  READY_TO_SHIP: 'Sẵn sàng giao',
  SHIPPING: 'Đang giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
}

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  UNPAID: 'Chưa thanh toán',
  PENDING: 'Đang chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  REFUND_PENDING: 'Chờ hoàn tiền',
  REFUNDED: 'Đã hoàn tiền',
}

export const CATEGORY_GROUPS = [
  { value: 'gaming', label: 'Laptop Gaming', short: 'Gaming', slugs: ['gaming'] },
  { value: 'office,study', label: 'Laptop Học tập - Văn phòng', short: 'Học tập - Văn phòng', slugs: ['office', 'study'] },
  { value: 'graphics,workstation', label: 'Laptop Workstation', short: 'Workstation', slugs: ['graphics', 'workstation'] },
] as const

export function activeCategoryGroups(categories: { slug: string; order: number }[]) {
  return CATEGORY_GROUPS.map((group) => {
    const members = categories.filter((category) => (group.slugs as readonly string[]).includes(category.slug))
    return {
      group,
      complete: members.length === group.slugs.length,
      order: members.length ? Math.min(...members.map((category) => category.order)) : Number.MAX_SAFE_INTEGER,
    }
  })
    .filter((item) => item.complete)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.group)
}

export const CATEGORY_LABEL: Record<string, string> = {
  gaming: 'Laptop Gaming',
  office: 'Laptop Văn phòng',
  graphics: 'Laptop Đồ họa',
  study: 'Laptop Học tập',
  workstation: 'Laptop Workstation',
}

export const COMPAT_LABEL: Record<string, string> = {
  MEETS_RECOMMENDED: 'Đạt cấu hình khuyến nghị',
  MEETS_MINIMUM: 'Đạt cấu hình tối thiểu',
  BELOW_MINIMUM: 'Dưới cấu hình tối thiểu',
  INSUFFICIENT_DATA: 'Chưa đủ dữ liệu đánh giá',
}

export function orderCode(): string {
  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `LH${ymd}-${String(Math.floor(Math.random() * 9000) + 1000)}`
}

export function randomToken(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function hashPassword(password: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x1000193
  const salted = `laphub::${password}`
  for (let i = 0; i < salted.length; i++) {
    h1 ^= salted.charCodeAt(i)
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= salted.charCodeAt(i) + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

export function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
}

export function isPhoneValid(phone: string): boolean {
  const normalized = phone.replace(/[\s.-]/g, '')
  return /^0\d{9}$/.test(normalized) || /^\+84\d{9}$/.test(normalized)
}

export const SHIPMENT_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  READY_FOR_PICKUP: 'Sẵn sàng lấy hàng',
  PICKED_UP: 'Đã lấy hàng',
  IN_TRANSIT: 'Đang vận chuyển',
  OUT_FOR_DELIVERY: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  DELIVERY_FAILED: 'Giao thất bại',
  RETURNING: 'Đang hoàn hàng',
  RETURNED: 'Đã hoàn hàng',
}

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  PENDING_VERIFICATION: 'Chờ xác minh',
  SUSPENDED: 'Tạm khóa',
  DISABLED: 'Vô hiệu hóa',
  DELETED: 'Đã xóa',
}

export const INVITATION_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Chờ chấp nhận',
  ACCEPTED: 'Đã chấp nhận',
  REVOKED: 'Đã thu hồi',
  EXPIRED: 'Hết hạn',
}

export const ROLE_LABEL: Record<string, string> = {
  CUSTOMER: 'Khách hàng',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị',
}

export const STOCK_MOVEMENT_LABEL: Record<string, string> = {
  STOCK_IN: 'Nhập kho',
  STOCK_OUT: 'Xuất kho',
  ADJUSTMENT: 'Điều chỉnh',
  ORDER_RESERVED: 'Giữ hàng',
  ORDER_RELEASED: 'Giải phóng',
  ORDER_DEDUCTED: 'Trừ kho',
  ORDER_RETURNED: 'Hoàn kho',
}
