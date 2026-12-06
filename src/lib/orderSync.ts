import type { Order } from '../types'

const ORDER_API = '/api/orders'

function timeOf(order: Order): number {
  const value = Date.parse(order.updatedAt ?? order.createdAt ?? '')
  return Number.isFinite(value) ? value : 0
}

export function mergeOrders(local: Order[], remote: Order[]): Order[] {
  const map = new Map(local.map((order) => [order.id, order]))
  for (const order of remote) {
    const current = map.get(order.id)
    if (!current || timeOf(order) >= timeOf(current)) map.set(order.id, order)
  }
  return [...map.values()].sort((a, b) => timeOf(b) - timeOf(a))
}

export function ordersUnchanged(left: Order[], right: Order[]): boolean {
  if (left.length !== right.length) return false
  return left.every((order, index) => order.id === right[index]?.id && (order.updatedAt ?? order.createdAt) === (right[index]?.updatedAt ?? right[index]?.createdAt))
}

export async function pullSharedOrders(): Promise<Order[] | null> {
  try {
    const response = await fetch(ORDER_API, { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    return Array.isArray(data) ? (data as Order[]) : null
  } catch {
    return null
  }
}

export async function pushSharedOrders(orders: Order[]): Promise<void> {
  if (!orders.length) return
  try {
    await fetch(`${ORDER_API}/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orders),
    })
  } catch {

  }
}

export async function fetchSharedOrderByCode(code: string): Promise<Order | null> {
  const orders = await pullSharedOrders()
  return orders?.find((order) => order.code.toLowerCase() === code.toLowerCase()) ?? null
}

export async function saveSharedOrder(order: Order): Promise<boolean> {
  try {
    const response = await fetch(`${ORDER_API}/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([order]),
    })
    return response.ok
  } catch {
    return false
  }
}
