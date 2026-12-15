import react from '@vitejs/plugin-react'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import nodemailer from 'nodemailer'
import { defineConfig, loadEnv, type Plugin } from 'vite'

type SharedOrder = Record<string, unknown> & { id?: string; createdAt?: string; updatedAt?: string }
type SharedRecord = Record<string, unknown> & { id?: string; createdAt?: string; updatedAt?: string; lastLoginAt?: string | null }

function sharedApiPlugin(env: Record<string, string>): Plugin {
  const dataDir = path.resolve(process.cwd(), '.laphub-data')
  const file = path.join(dataDir, 'orders.json')
  const chatFile = path.join(dataDir, 'chat.json')
  const shopFile = path.join(dataDir, 'shop-state.json')
  const collections = [
    { base: '/api/users', file: path.join(dataDir, 'users.json') },
    { base: '/api/invitations', file: path.join(dataDir, 'invitations.json') },
    { base: '/api/notifications', file: path.join(dataDir, 'notifications.json') },
  ]
  const usersFile = path.join(dataDir, 'users.json')
  const otpChallenges = new Map<
    string,
    {
      purpose: string
      username: string
      email: string
      userId: string | null
      salt: string
      codeHash: string
      expiresAt: number
      attempts: number
      lastSentAt: number
    }
  >()
  const actionTokens = new Map<string, { purpose: string; username: string; email: string; userId: string | null; expiresAt: number }>()
  const normalizeEmail = (value: string) => value.trim().toLowerCase()
  const EMAIL_FROM = env.EMAIL_FROM || 'nmcntt.hcmus@gmail.com'
  let mailer: ReturnType<typeof nodemailer.createTransport> | null = null

  const getMailer = (): ReturnType<typeof nodemailer.createTransport> | null => {
    if (mailer) return mailer
    if (env.CF_API_TOKEN) {
      mailer = nodemailer.createTransport({
        host: 'smtp.mx.cloudflare.net',
        port: 465,
        secure: true,
        auth: { user: 'api_token', pass: env.CF_API_TOKEN },
      })
      return mailer
    }
    const smtpHost = env.EMAIL_SMTP_HOST || (env.EMAIL_SMTP_USER || env.EMAIL_SMTP_PASSWORD ? 'smtp.gmail.com' : '')
    if (smtpHost) {
      const isGmail = smtpHost === 'smtp.gmail.com'
      const port = Number(env.EMAIL_SMTP_PORT || (isGmail ? 465 : 587))
      const smtpUser = env.EMAIL_SMTP_USER || EMAIL_FROM
      const smtpPassword = env.EMAIL_SMTP_PASSWORD || ''
      mailer = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: env.EMAIL_SMTP_SECURE ? env.EMAIL_SMTP_SECURE === 'true' : isGmail || port === 465,
        auth: smtpUser && smtpPassword ? { user: smtpUser, pass: smtpPassword } : undefined,
      })
      return mailer
    }
    return null
  }

  const hashOtp = (salt: string, code: string) => crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex')
  const otpKey = (purpose: string, email: string) => `${purpose}:${normalizeEmail(email)}`
  const findUserByEmail = (email: string) => {
    const target = normalizeEmail(email)
    if (!target) return null
    const users = readCollection(usersFile) as Record<string, unknown>[]
    return (
      users
        .filter(
          (user) =>
            normalizeEmail(String(user.email ?? '')) === target &&
            user.status !== 'DELETED' &&
            user.status !== 'PENDING_VERIFICATION',
        )
        .sort((a, b) => {
          const time = (item: Record<string, unknown>) =>
            Date.parse(String(item.updatedAt ?? item.lastLoginAt ?? item.createdAt ?? '')) || 0
          return time(b) - time(a)
        })[0] ?? null
    )
  }
  const isEmailAlreadyUsed = (email: string) => {
    const target = normalizeEmail(email)
    const users = readCollection(usersFile) as Record<string, unknown>[]
    return users.some(
      (user) =>
        normalizeEmail(String(user.email ?? '')) === target &&
        user.status !== 'DELETED' &&
        user.status !== 'PENDING_VERIFICATION',
    )
  }
  const purposeLabel: Record<string, string> = {
    REGISTER: 'Xác minh email đăng ký',
    PASSWORD_RESET: 'Đặt lại mật khẩu',
    ACCOUNT_DELETE: 'Xác nhận xóa tài khoản',
  }
  const buildOtpEmail = (code: string, purpose: string) => {
    const title = purposeLabel[purpose] ?? 'Mã xác minh LapHub'
    const intro =
      purpose === 'REGISTER'
        ? 'Cảm ơn bạn đã đăng ký tài khoản LapHub. Nhập mã xác minh bên dưới để hoàn tất đăng ký.'
        : purpose === 'PASSWORD_RESET'
          ? 'Bạn đã yêu cầu đặt lại mật khẩu LapHub. Nhập mã xác minh bên dưới để tiếp tục.'
          : 'Bạn đã yêu cầu xóa tài khoản LapHub. Nhập mã xác minh bên dưới để xác nhận thao tác.'
    const html = `<!doctype html><html lang="vi"><body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111827;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:32px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;"><tr><td align="center" style="padding:8px 0 24px;"><div style="font-size:34px;font-weight:800;letter-spacing:-1px;color:#111827;">Lap<span style="color:#4f6df5;">Hub</span></div></td></tr><tr><td align="center" style="padding-bottom:18px;"><h1 style="margin:0;font-size:24px;line-height:1.35;color:#111827;">${title}</h1></td></tr><tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px;"><p style="margin:0 0 14px;font-size:15px;line-height:1.7;">Xin chào,</p><p style="margin:0 0 14px;font-size:15px;line-height:1.7;">${intro}</p><p style="margin:0 0 18px;font-size:15px;line-height:1.7;">Mã xác minh có hiệu lực trong <strong>5 phút</strong>.</p><div style="margin:24px 0;padding:16px 20px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;display:inline-block;font-size:38px;font-weight:800;letter-spacing:10px;color:#111827;">${code}</div><p style="margin:18px 0 0;font-size:13px;line-height:1.7;color:#6b7280;">Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này. Không chia sẻ mã với bất kỳ ai.</p><p style="margin:10px 0 0;font-size:13px;line-height:1.7;color:#6b7280;">Vui lòng không trả lời email này.</p></td></tr><tr><td align="center" style="padding:20px 0 0;font-size:12px;color:#9ca3af;">Đội ngũ LapHub</td></tr></table></td></tr></table></body></html>`
    const text = `${title}\n\nXin chào,\n${intro}\n\nMã xác minh: ${code}\nMã có hiệu lực trong 5 phút.\n\nNếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này. Không chia sẻ mã với bất kỳ ai.\n\nĐội ngũ LapHub`
    return { html, text, subject: `${title} - LapHub` }
  }
  const readCollection = (collectionFile: string): SharedRecord[] => {
    try {
      const parsed = JSON.parse(fs.readFileSync(collectionFile, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const writeCollection = (collectionFile: string, items: SharedRecord[]) => {
    fs.mkdirSync(dataDir, { recursive: true })
    fs.writeFileSync(collectionFile, JSON.stringify(items))
  }

  const collectionTimestamp = (item: SharedRecord) => {
    const value = Date.parse(String(item.updatedAt ?? item.lastLoginAt ?? item.createdAt ?? ''))
    return Number.isFinite(value) ? value : 0
  }

  const upsertCollectionItem = (items: SharedRecord[], incoming: SharedRecord) => {
    if (typeof incoming.id !== 'string' || !incoming.id) return
    const index = items.findIndex((item) => item.id === incoming.id)
    if (index === -1) {
      items.unshift(incoming)
      return
    }
    if (collectionTimestamp(incoming) >= collectionTimestamp(items[index])) items[index] = incoming
  }

  type ShopSection = { updatedAt?: string; data?: unknown }
  type ShopState = Record<string, ShopSection>

  const readShopState = (): ShopState => {
    try {
      const parsed = JSON.parse(fs.readFileSync(shopFile, 'utf8'))
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as ShopState) : {}
    } catch {
      return {}
    }
  }

  const writeShopState = (state: ShopState) => {
    fs.mkdirSync(dataDir, { recursive: true })
    fs.writeFileSync(shopFile, JSON.stringify(state))
  }

  const mergeShopState = (current: ShopState, incoming: ShopState): ShopState => {
    const next: ShopState = { ...current }
    for (const [key, section] of Object.entries(incoming)) {
      if (!section || typeof section !== 'object' || typeof section.updatedAt !== 'string') continue
      const currentSection = current[key]
      const currentTime = Date.parse(String(currentSection?.updatedAt ?? '')) || 0
      const incomingTime = Date.parse(section.updatedAt) || 0
      if (incomingTime > currentTime) next[key] = section
    }
    return next
  }

  const LEGACY_TEST_ORDER_IDS = new Set(['o-ui-check'])
  const LEGACY_TEST_ORDER_CODES = new Set(['LH20261205-9999'])
  const isLegacyTestOrder = (order: SharedOrder) =>
    LEGACY_TEST_ORDER_IDS.has(String(order.id ?? '')) || LEGACY_TEST_ORDER_CODES.has(String(order.code ?? ''))

  const readOrders = (): SharedOrder[] => {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
      return Array.isArray(parsed) ? parsed.filter((order) => !isLegacyTestOrder(order)) : []
    } catch {
      return []
    }
  }

  const writeOrders = (orders: SharedOrder[]) => {
    fs.mkdirSync(dataDir, { recursive: true })
    fs.writeFileSync(file, JSON.stringify(orders))
  }

  const timestamp = (order: SharedOrder) => {
    const value = Date.parse(String(order.updatedAt ?? order.createdAt ?? ''))
    return Number.isFinite(value) ? value : 0
  }

  const upsert = (orders: SharedOrder[], incoming: SharedOrder) => {
    if (!incoming.id || isLegacyTestOrder(incoming)) return orders
    const index = orders.findIndex((order) => order.id === incoming.id)
    if (index === -1) {
      orders.unshift(incoming)
      return orders
    }
    if (timestamp(incoming) >= timestamp(orders[index])) orders[index] = incoming
    return orders
  }

  type SharedChat = { conversations: Record<string, unknown>[]; messages: Record<string, unknown>[] }

  const readChat = (): SharedChat => {
    try {
      const parsed = JSON.parse(fs.readFileSync(chatFile, 'utf8')) as SharedChat
      const now = Date.now()
      return {
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations.map((conversation) => sanitizeConversation(conversation, now)) : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages.map((message) => sanitizeMessage(message, now)) : [],
      }
    } catch {
      return { conversations: [], messages: [] }
    }
  }

  const clampTimestamp = (value: unknown, now: number) => {
    const parsed = Date.parse(String(value ?? ''))
    if (!Number.isFinite(parsed)) return value
    return new Date(Math.min(parsed, now)).toISOString()
  }

  const sanitizeConversation = (item: Record<string, unknown>, now: number) => {
    const next = { ...item }
    for (const key of ['createdAt', 'updatedAt', 'lastMessageAt', 'customerReadAt', 'staffReadAt']) {
      if (key in next) next[key] = clampTimestamp(next[key], now)
    }
    return next
  }

  const sanitizeMessage = (item: Record<string, unknown>, now: number) => {
    const next = { ...item }
    if ('at' in next) next.at = clampTimestamp(next.at, now)
    return next
  }

  const writeChat = (chat: SharedChat) => {
    const now = Date.now()
    const sanitized: SharedChat = {
      conversations: chat.conversations.map((conversation) => sanitizeConversation(conversation, now)),
      messages: chat.messages.map((message) => sanitizeMessage(message, now)),
    }
    fs.mkdirSync(dataDir, { recursive: true })
    fs.writeFileSync(chatFile, JSON.stringify(sanitized))
  }

  const chatTimestamp = (item: Record<string, unknown>) => {
    const value = Date.parse(String(item.updatedAt ?? item.lastMessageAt ?? item.createdAt ?? ''))
    return Number.isFinite(value) ? Math.min(value, Date.now()) : 0
  }

  const upsertConversation = (list: Record<string, unknown>[], incoming: Record<string, unknown>) => {
    if (typeof incoming.id !== 'string') return
    const safeIncoming = sanitizeConversation(incoming, Date.now())
    const index = list.findIndex((item) => item.id === safeIncoming.id)
    if (index === -1) list.unshift(safeIncoming)
    else if (chatTimestamp(safeIncoming) >= chatTimestamp(list[index])) list[index] = safeIncoming
  }

  const upsertMessage = (list: Record<string, unknown>[], incoming: Record<string, unknown>) => {
    if (typeof incoming.id !== 'string') return
    const safeIncoming = sanitizeMessage(incoming, Date.now())
    const index = list.findIndex((item) => item.id === safeIncoming.id)
    if (index === -1) list.push(safeIncoming)
    else list[index] = safeIncoming
  }

  const readBody = async (req: IncomingMessage) => {
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 2_000_000) throw new Error('Payload too large')
    }
    return raw
  }

  const sendJson = (res: ServerResponse, status: number, value: unknown) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(value))
  }

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const validPurposes = new Set(['REGISTER', 'PASSWORD_RESET', 'ACCOUNT_DELETE'])

    if (url.pathname === '/api/otp/request') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, message: 'Method not allowed' })
        return
      }
      try {
        const parsed = JSON.parse(await readBody(req)) as { email?: string; purpose?: string; username?: string }
        const email = normalizeEmail(String(parsed.email ?? ''))
        const purpose = String(parsed.purpose ?? '').toUpperCase()
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !validPurposes.has(purpose)) {
          sendJson(res, 400, { ok: false, message: 'Dữ liệu yêu cầu OTP không hợp lệ.' })
          return
        }
        const key = otpKey(purpose, email)
        const now = Date.now()
        const existing = otpChallenges.get(key)
        const genericMessage =
          purpose === 'REGISTER'
            ? 'Đã gửi mã OTP tới email đăng ký.'
            : 'Nếu email tồn tại, mã OTP đã được gửi tới email đăng ký.'
        if (existing && now - existing.lastSentAt < 60_000) {
          sendJson(res, 200, { ok: true, message: genericMessage })
          return
        }
        let userId: string | null = null
        let username = String(parsed.username ?? '').trim()
        if (purpose === 'REGISTER') {
          if (isEmailAlreadyUsed(email)) {
            sendJson(res, 400, { ok: false, message: 'Email này đã gắn với một tài khoản.' })
            return
          }
        } else {
          const user = findUserByEmail(email)
          if (!user) {
            sendJson(res, 200, { ok: true, message: genericMessage })
            return
          }
          userId = String(user.id ?? '')
          username = String(user.username ?? username)
        }
        const transporter = getMailer()
        if (!transporter) {
          if (purpose === 'REGISTER') {
            sendJson(res, 503, { ok: false, message: 'Chưa cấu hình dịch vụ gửi email.' })
            return
          }
          sendJson(res, 200, { ok: true, message: genericMessage })
          return
        }
        const code = String(crypto.randomInt(100000, 1000000))
        const salt = crypto.randomBytes(16).toString('hex')
        const challenge = {
          purpose,
          username,
          email,
          userId,
          salt,
          codeHash: hashOtp(salt, code),
          expiresAt: now + 5 * 60_000,
          attempts: 0,
          lastSentAt: now,
        }
        const emailContent = buildOtpEmail(code, purpose)
        try {
          await transporter.sendMail({
            from: `LapHub <${EMAIL_FROM}>`,
            to: email,
            subject: emailContent.subject,
            text: emailContent.text,
            html: emailContent.html,
          })
          otpChallenges.set(key, challenge)
          sendJson(res, 200, { ok: true, message: genericMessage })
        } catch (error) {
          console.error('OTP delivery failed:', error instanceof Error ? error.message : error)
          if (purpose === 'REGISTER') {
            sendJson(res, 502, { ok: false, message: 'Không gửi được email xác minh. Vui lòng thử lại.' })
            return
          }
          sendJson(res, 200, { ok: true, message: genericMessage })
        }
      } catch {
        sendJson(res, 400, { ok: false, message: 'Dữ liệu yêu cầu OTP không hợp lệ.' })
      }
      return
    }

    if (url.pathname === '/api/otp/verify') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, message: 'Method not allowed' })
        return
      }
      try {
        const parsed = JSON.parse(await readBody(req)) as { email?: string; otp?: string; purpose?: string }
        const email = normalizeEmail(String(parsed.email ?? ''))
        const otp = String(parsed.otp ?? '').trim()
        const purpose = String(parsed.purpose ?? '').toUpperCase()
        if (!email || !validPurposes.has(purpose) || !/^\d{6}$/.test(otp)) {
          sendJson(res, 400, { ok: false, message: 'Mã OTP không đúng.', reason: 'INVALID' })
          return
        }
        const key = otpKey(purpose, email)
        const challenge = otpChallenges.get(key)
        if (!challenge) {
          sendJson(res, 400, { ok: false, message: 'Mã OTP không đúng hoặc chưa được yêu cầu.', reason: 'INVALID' })
          return
        }
        if (Date.now() > challenge.expiresAt) {
          otpChallenges.delete(key)
          sendJson(res, 400, { ok: false, message: 'Mã OTP đã hết hạn.', reason: 'EXPIRED' })
          return
        }
        if (challenge.attempts >= 5) {
          sendJson(res, 400, { ok: false, message: 'Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu mã mới.', reason: 'LOCKED' })
          return
        }
        const actualHash = Buffer.from(hashOtp(challenge.salt, otp), 'hex')
        const expectedHash = Buffer.from(challenge.codeHash, 'hex')
        if (actualHash.length !== expectedHash.length || !crypto.timingSafeEqual(actualHash, expectedHash)) {
          challenge.attempts += 1
          otpChallenges.set(key, challenge)
          sendJson(res, 400, { ok: false, message: 'Mã OTP không đúng.', reason: 'INVALID' })
          return
        }
        otpChallenges.delete(key)
        const actionToken = crypto.randomBytes(32).toString('hex')
        actionTokens.set(actionToken, {
          purpose: challenge.purpose,
          username: challenge.username,
          email: challenge.email,
          userId: challenge.userId,
          expiresAt: Date.now() + 10 * 60_000,
        })
        sendJson(res, 200, {
          ok: true,
          message: 'Xác minh OTP thành công.',
          purpose: challenge.purpose,
          username: challenge.username,
          email: challenge.email,
          userId: challenge.userId,
          actionToken,
        })
      } catch {
        sendJson(res, 400, { ok: false, message: 'Mã OTP không đúng.', reason: 'INVALID' })
      }
      return
    }

    if (url.pathname === '/api/shop-state') {
      if (req.method === 'GET') {
        sendJson(res, 200, readShopState())
        return
      }
      if (req.method === 'POST') {
        try {
          const incoming = JSON.parse(await readBody(req)) as ShopState
          const merged = mergeShopState(readShopState(), incoming)
          writeShopState(merged)
          sendJson(res, 200, { ok: true, sections: Object.keys(merged).length })
        } catch {
          sendJson(res, 400, { ok: false, message: 'Invalid JSON' })
        }
        return
      }
      sendJson(res, 405, { ok: false, message: 'Method not allowed' })
      return
    }

    const collection = collections.find((item) => url.pathname === item.base || url.pathname === `${item.base}/bulk`)
    if (collection) {
      if (req.method === 'GET' && url.pathname === collection.base) {
        sendJson(res, 200, readCollection(collection.file))
        return
      }
      if (req.method === 'POST' && (url.pathname === collection.base || url.pathname === `${collection.base}/bulk`)) {
        try {
          const parsed = JSON.parse(await readBody(req)) as SharedRecord | SharedRecord[]
          const incoming = Array.isArray(parsed) ? parsed : [parsed]
          const items = readCollection(collection.file)
          for (const item of incoming) {
            if (item && typeof item === 'object') upsertCollectionItem(items, item)
          }
          writeCollection(collection.file, items)
          sendJson(res, 200, { ok: true, count: items.length })
        } catch {
          sendJson(res, 400, { ok: false, message: 'Invalid JSON' })
        }
        return
      }
      sendJson(res, 405, { ok: false, message: 'Method not allowed' })
      return
    }

    if (url.pathname === '/api/chat') {
      if (req.method === 'GET') {
        sendJson(res, 200, readChat())
        return
      }
      if (req.method === 'POST') {
        try {
          const incoming = JSON.parse(await readBody(req)) as SharedChat
          const chat = readChat()
          for (const conversation of Array.isArray(incoming.conversations) ? incoming.conversations : []) {
            if (conversation && typeof conversation === 'object') upsertConversation(chat.conversations, conversation)
          }
          for (const message of Array.isArray(incoming.messages) ? incoming.messages : []) {
            if (message && typeof message === 'object') upsertMessage(chat.messages, message)
          }
          writeChat(chat)
          sendJson(res, 200, { ok: true, conversations: chat.conversations.length, messages: chat.messages.length })
        } catch {
          sendJson(res, 400, { ok: false, message: 'Invalid JSON' })
        }
        return
      }
      sendJson(res, 405, { ok: false, message: 'Method not allowed' })
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/webhook/sepay') {
      try {
        const authHeader = String(req.headers.authorization || '')
        const expected = `Apikey ${env.SEPAY_API_KEY || ''}`

        if (!env.SEPAY_API_KEY || authHeader !== expected) {
          sendJson(res, 401, { success: false, message: 'Unauthorized' })
          return
        }

        const body = JSON.parse(await readBody(req))
        const code = String(body.code || '')
        const content = String(body.content || '')
        const amount = Number(body.transferAmount || 0)
        const transferType = body.transferType

        if (transferType !== 'in') {
          sendJson(res, 200, { success: true })
          return
        }

        const orders = readOrders()
        const order = orders.find((o) =>
          String(o.code || '') === code || content.includes(String(o.code || ''))
        )

        if (
          order &&
          order.paymentStatus === 'PENDING' &&
          amount >= Number(order.total || 0)
        ) {
          const now = new Date().toISOString()
          order.paymentStatus = 'PAID'
          order.status = 'CONFIRMED'
          order.updatedAt = now
          order.paymentSimulated = false
          const statusHistory = Array.isArray(order.statusHistory) ? (order.statusHistory as Record<string, unknown>[]) : []
          statusHistory.push({
            status: 'CONFIRMED',
            at: now,
            note: 'Thanh toán xác nhận qua SePay',
          })
          order.statusHistory = statusHistory
          writeOrders(orders)
        }

        sendJson(res, 200, { success: true })
      } catch {
        sendJson(res, 400, { success: false })
      }
      return
    }

    if (!url.pathname.startsWith('/api/orders')) {
      next()
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/orders') {
      sendJson(res, 200, readOrders())
      return
    }

    if (req.method === 'POST' && (url.pathname === '/api/orders' || url.pathname === '/api/orders/bulk')) {
      try {
        const parsed = JSON.parse(await readBody(req)) as SharedOrder | SharedOrder[]
        const incoming = Array.isArray(parsed) ? parsed : [parsed]
        const orders = readOrders()
        for (const order of incoming) {
          if (order && typeof order === 'object') upsert(orders, order)
        }
        writeOrders(orders)
        sendJson(res, 200, { ok: true, orders: orders.length })
      } catch {
        sendJson(res, 400, { ok: false, message: 'Invalid JSON' })
      }
      return
    }

    const match = url.pathname.match(/^\/api\/orders\/([^/]+)$/)
    if (match && (req.method === 'PUT' || req.method === 'PATCH')) {
      try {
        const incoming = JSON.parse(await readBody(req)) as SharedOrder
        if (!incoming.id) incoming.id = decodeURIComponent(match[1])
        const orders = readOrders()
        upsert(orders, incoming)
        writeOrders(orders)
        sendJson(res, 200, { ok: true })
      } catch {
        sendJson(res, 400, { ok: false, message: 'Invalid JSON' })
      }
      return
    }

    if (match && req.method === 'DELETE') {
      const id = decodeURIComponent(match[1])
      const orders = readOrders().filter((order) => order.id !== id)
      writeOrders(orders)
      sendJson(res, 200, { ok: true })
      return
    }

    sendJson(res, 405, { ok: false, message: 'Method not allowed' })
  }

  return {
    name: 'laphub-shared-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), sharedApiPlugin(env)],
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('react-router')) return 'react'
            if (id.includes('lucide-react')) return 'icons'
            return undefined
          },
        },
      },
    },
  }
})
