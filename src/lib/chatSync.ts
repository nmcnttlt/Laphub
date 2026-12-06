import type { ChatConversation, ChatMessage } from '../types'

const CHAT_API = '/api/chat'

export interface ChatState {
  conversations: ChatConversation[]
  messages: ChatMessage[]
}

function boundedTime(value: string | null | undefined): number {
  const parsed = Date.parse(value ?? '')
  if (!Number.isFinite(parsed)) return 0
  return Math.min(parsed, Date.now())
}

function boundedIso(value: string | null | undefined): string | null {
  if (!value) return null
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return value
  return new Date(Math.min(parsed, Date.now())).toISOString()
}

function conversationTime(conversation: ChatConversation): number {
  return boundedTime(conversation.updatedAt ?? conversation.lastMessageAt ?? conversation.createdAt)
}

function messageTime(message: ChatMessage): number {
  return boundedTime(message.at)
}

function identityOf(conversation: ChatConversation): string {
  if (conversation.customerId) return `user:${conversation.customerId}`
  if (conversation.guestKey) return `guest:${conversation.guestKey}`
  return `id:${conversation.id}`
}

export function canonicalConversationId(conversation: ChatConversation): string {
  if (conversation.customerId) return `conv-user-${conversation.customerId}`
  if (conversation.guestKey) return `conv-guest-${conversation.guestKey}`
  return conversation.id
}

export function mergeChatState(
  localConversations: ChatConversation[],
  localMessages: ChatMessage[],
  remoteConversations: ChatConversation[],
  remoteMessages: ChatMessage[],
): ChatState {
  const byId = new Map<string, ChatConversation>()
  for (const conversation of [...localConversations, ...remoteConversations]) {
    const current = byId.get(conversation.id)
    if (!current || conversationTime(conversation) >= conversationTime(current)) byId.set(conversation.id, conversation)
  }

  const groups = new Map<string, ChatConversation[]>()
  for (const conversation of byId.values()) {
    const key = identityOf(conversation)
    const list = groups.get(key) ?? []
    list.push(conversation)
    groups.set(key, list)
  }

  const idMap = new Map<string, string>()
  const conversations: ChatConversation[] = []
  for (const group of groups.values()) {
    const sortedByCreated = [...group].sort((a, b) => boundedTime(a.createdAt) - boundedTime(b.createdAt))
    const primary = sortedByCreated[0]
    const latest = [...group].sort((a, b) => conversationTime(b) - conversationTime(a))[0]
    const mostRecentMessage = [...group].sort((a, b) => boundedTime(b.lastMessageAt) - boundedTime(a.lastMessageAt))[0]
    const latestReadAt = (key: 'customerReadAt' | 'staffReadAt') => {
      const raw = group.reduce<string | null>((latestValue, conversation) => {
        const value = conversation[key]
        if (!value) return latestValue
        if (!latestValue) return value
        return boundedTime(value) >= boundedTime(latestValue) ? value : latestValue
      }, null)
      return boundedIso(raw)
    }
    const canonicalId = canonicalConversationId(primary)
    const merged: ChatConversation = {
      ...latest,
      id: canonicalId,
      createdAt: boundedIso(primary.createdAt) ?? primary.createdAt,
      updatedAt: new Date(Math.max(...group.map(conversationTime))).toISOString(),
      lastMessageAt: boundedIso(mostRecentMessage.lastMessageAt) ?? mostRecentMessage.lastMessageAt,
      lastMessagePreview: mostRecentMessage.lastMessagePreview,
      customerName: latest.customerName,
      contact: latest.contact,
      status: latest.status,
      assignedStaffId: latest.assignedStaffId ?? group.find((item) => item.assignedStaffId)?.assignedStaffId ?? null,
      assignedStaffName: latest.assignedStaffName ?? group.find((item) => item.assignedStaffName)?.assignedStaffName ?? null,
      unreadForCustomer: Math.max(0, latest.unreadForCustomer),
      unreadForStaff: Math.max(0, latest.unreadForStaff),
      customerReadAt: latestReadAt('customerReadAt'),
      staffReadAt: latestReadAt('staffReadAt'),
    }
    conversations.push(merged)
    for (const conversation of group) idMap.set(conversation.id, canonicalId)
  }

  const messageMap = new Map<string, ChatMessage>()
  for (const message of [...localMessages, ...remoteMessages]) {
    const conversationId = idMap.get(message.conversationId) ?? message.conversationId
    messageMap.set(message.id, { ...message, conversationId, at: boundedIso(message.at) ?? message.at })
  }

  const seenSystem = new Set<string>()
  const messages = [...messageMap.values()]
    .sort((a, b) => messageTime(a) - messageTime(b))
    .filter((message) => {
      if (message.from !== 'system') return true
      if (seenSystem.has(message.conversationId)) return false
      seenSystem.add(message.conversationId)
      return true
    })

  const lastMessageByConversation = new Map<string, ChatMessage>()
  for (const message of messages) {
    const current = lastMessageByConversation.get(message.conversationId)
    if (!current || messageTime(message) >= messageTime(current)) lastMessageByConversation.set(message.conversationId, message)
  }
  for (const conversation of conversations) {
    const lastMessage = lastMessageByConversation.get(conversation.id)
    if (lastMessage) {
      conversation.lastMessageAt = lastMessage.at
      conversation.lastMessagePreview = lastMessage.text
    }
    const conversationMessages = messages.filter((message) => message.conversationId === conversation.id)
    const countAfter = (readAt: string | null | undefined, from: ChatMessage['from']) => {
      if (!readAt) return null
      const readTime = Date.parse(readAt)
      if (!Number.isFinite(readTime)) return null
      return conversationMessages.filter((message) => message.from === from && messageTime(message) > readTime).length
    }
    const staffUnread = countAfter(conversation.staffReadAt, 'customer')
    const customerUnread = countAfter(conversation.customerReadAt, 'staff')
    if (staffUnread !== null) conversation.unreadForStaff = staffUnread
    if (customerUnread !== null) conversation.unreadForCustomer = customerUnread
  }

  conversations.sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt))
  return { conversations, messages }
}

export function chatUnchanged(left: ChatState, right: ChatState): boolean {
  if (left.conversations.length !== right.conversations.length || left.messages.length !== right.messages.length) return false
  const conversationsSame = left.conversations.every((conversation, index) => {
    const other = right.conversations[index]
    return conversation.id === other?.id && conversation.updatedAt === other?.updatedAt
  })
  const messagesSame = left.messages.every((message, index) => message.id === right.messages[index]?.id && message.at === right.messages[index]?.at)
  return conversationsSame && messagesSame
}

export async function pullSharedChat(): Promise<ChatState | null> {
  try {
    const response = await fetch(CHAT_API, { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    return {
      conversations: Array.isArray(data.conversations) ? (data.conversations as ChatConversation[]) : [],
      messages: Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [],
    }
  } catch {
    return null
  }
}

export async function pushSharedChat(conversations: ChatConversation[], messages: ChatMessage[]): Promise<void> {
  if (!conversations.length && !messages.length) return
  try {
    await fetch(CHAT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversations, messages }),
    })
  } catch {

  }
}
