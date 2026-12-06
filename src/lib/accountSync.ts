import type { NotificationItem, StaffInvitation, User } from '../types'

const USERS_API = '/api/users'
const INVITATIONS_API = '/api/invitations'
const NOTIFICATIONS_API = '/api/notifications'

function userTime(user: User): number {
  const value = Date.parse(user.updatedAt ?? user.lastLoginAt ?? user.createdAt ?? '')
  return Number.isFinite(value) ? value : 0
}

function invitationTime(invitation: StaffInvitation): number {
  const value = Date.parse(invitation.updatedAt ?? invitation.createdAt ?? '')
  return Number.isFinite(value) ? value : 0
}

function notificationTime(notification: NotificationItem): number {
  const value = Date.parse(notification.updatedAt ?? notification.createdAt ?? '')
  return Number.isFinite(value) ? value : 0
}

function mergeById<T extends { id: string }>(local: T[], remote: T[], timeOf: (item: T) => number): T[] {
  const map = new Map(local.map((item) => [item.id, item]))
  for (const item of remote) {
    const current = map.get(item.id)
    if (!current || timeOf(item) >= timeOf(current)) map.set(item.id, item)
  }
  return [...map.values()]
}

function unchanged<T extends { id: string }>(left: T[], right: T[], timeOf: (item: T) => number): boolean {
  if (left.length !== right.length) return false
  const rightMap = new Map(right.map((item) => [item.id, item]))
  return left.every((item) => {
    const other = rightMap.get(item.id)
    return Boolean(other) && timeOf(item) === timeOf(other!)
  })
}

export function mergeUsers(local: User[], remote: User[]): User[] {
  return mergeById(local, remote, userTime)
}

export function usersUnchanged(left: User[], right: User[]): boolean {
  return unchanged(left, right, userTime)
}

export function mergeInvitations(local: StaffInvitation[], remote: StaffInvitation[]): StaffInvitation[] {
  return mergeById(local, remote, invitationTime)
}

export function invitationsUnchanged(left: StaffInvitation[], right: StaffInvitation[]): boolean {
  return unchanged(left, right, invitationTime)
}

export function mergeNotifications(local: NotificationItem[], remote: NotificationItem[]): NotificationItem[] {
  return mergeById(local, remote, notificationTime)
}

export function notificationsUnchanged(left: NotificationItem[], right: NotificationItem[]): boolean {
  return unchanged(left, right, notificationTime)
}

async function pullList<T>(url: string): Promise<T[] | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    return Array.isArray(data) ? (data as T[]) : null
  } catch {
    return null
  }
}

async function pushList<T>(url: string, items: T[]): Promise<void> {
  if (!items.length) return
  try {
    await fetch(`${url}/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    })
  } catch {

  }
}

export const pullSharedUsers = () => pullList<User>(USERS_API)
export const pushSharedUsers = (users: User[]) => pushList(USERS_API, users)
export const pullSharedInvitations = () => pullList<StaffInvitation>(INVITATIONS_API)
export const pushSharedInvitations = (invitations: StaffInvitation[]) => pushList(INVITATIONS_API, invitations)
export const pullSharedNotifications = () => pullList<NotificationItem>(NOTIFICATIONS_API)
export const pushSharedNotifications = (notifications: NotificationItem[]) => pushList(NOTIFICATIONS_API, notifications)
