export type ShopSection =
  | 'reviews'
  | 'priceOverrides'
  | 'statuses'
  | 'variantStatuses'
  | 'stockDelta'
  | 'brands'
  | 'categories'
  | 'settings'
  | 'games'
  | 'customProducts'
  | 'deletedProducts'

export interface ShopSectionData<T = unknown> {
  updatedAt: string
  data: T
}

export type ShopState = Partial<Record<ShopSection, ShopSectionData>>

const SHOP_STATE_API = '/api/shop-state'

export async function pullShopState(): Promise<ShopState | null> {
  try {
    const response = await fetch(SHOP_STATE_API, { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    return data && typeof data === 'object' ? (data as ShopState) : null
  } catch {
    return null
  }
}

export async function pushShopState(state: ShopState): Promise<void> {
  try {
    await fetch(SHOP_STATE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    })
  } catch {

  }
}
