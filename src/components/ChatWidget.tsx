import { Headphones, MessageCircle, Minus, Send, ShoppingCart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice, isEmailValid, isPhoneValid } from '../lib/format'
import { useApp } from '../store/AppContext'

export function ChatWidget() {
  const {
    user,
    chatOpen,
    setChatOpen,
    myChatConversation,
    myChatMessages,
    chatIdentity,
    setChatIdentity,
    chatProduct,
    setChatProduct,
    sendChatMessage,
    chatUnread,
    markConversationRead,
    toast,
  } = useApp()
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const conversationId = myChatConversation?.id

  useEffect(() => {
    if (!chatOpen) return
    if (conversationId) markConversationRead(conversationId, 'customer')
    const timer = window.setTimeout(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }), 80)
    return () => window.clearTimeout(timer)
  }, [chatOpen, conversationId, myChatMessages.length, markConversationRead])

  useEffect(() => {
    if (user && user.role !== 'ADMIN' && user.role !== 'STAFF' && !chatIdentity) {
      setChatIdentity({ name: user.fullName, contact: user.email, guestKey: `user-${user.id}` })
    }
  }, [user, chatIdentity, setChatIdentity])

  if (user?.role === 'ADMIN' || user?.role === 'STAFF') return null

  const identity = chatIdentity ?? (user ? { name: user.fullName, contact: user.email, guestKey: `user-${user.id}` } : null)

  const startChat = () => {
    if (!name.trim() || !contact.trim()) {
      toast('Vui lòng nhập tên và email/số điện thoại để bắt đầu tư vấn.', 'error')
      return
    }
    if (!isEmailValid(contact) && !isPhoneValid(contact)) {
      toast('Email hoặc số điện thoại chưa đúng định dạng.', 'error')
      return
    }
    setChatIdentity({
      name: name.trim(),
      contact: contact.trim(),
      guestKey: chatIdentity?.guestKey ?? `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    })
  }

  const submit = () => {
    if (!text.trim()) return
    sendChatMessage(text)
    setText('')
  }

  const lastMessage = myChatMessages[myChatMessages.length - 1]
  const waitingForStaff = myChatConversation?.status === 'OPEN' && lastMessage?.from === 'customer'
  const statusLabel = myChatConversation?.status === 'CLOSED'
    ? 'Hội thoại đã đóng'
    : myChatConversation?.status === 'ASSIGNED'
      ? 'Nhân viên đang hỗ trợ'
      : waitingForStaff
        ? 'Đang chờ nhân viên phân công'
        : 'Hỗ trợ trong trình duyệt demo'

  return (
    <>
      <button
        type="button"
        className={`chat-fab ${chatOpen ? 'open' : ''}`}
        onClick={() => setChatOpen(!chatOpen)}
        aria-label={chatOpen ? 'Thu nhỏ tư vấn' : 'Mở tư vấn sản phẩm'}
      >
        {chatOpen ? <Minus size={22} /> : <MessageCircle size={23} />}
        {!chatOpen && chatUnread > 0 && <span className="chat-badge">{chatUnread > 9 ? '9+' : chatUnread}</span>}
      </button>

      {chatOpen && (
        <div className="chat-widget" role="dialog" aria-label="Tư vấn sản phẩm LapHub">
          <div className="chat-head">
            <span className="chat-head-icon"><Headphones size={19} /></span>
            <div>
              <strong>Tư vấn sản phẩm LapHub</strong>
              <small className={waitingForStaff ? 'waiting' : myChatConversation?.status === 'ASSIGNED' ? 'online' : ''}>{statusLabel}</small>
            </div>
            <button type="button" className="icon-btn" onClick={() => setChatOpen(false)} aria-label="Thu nhỏ"><Minus size={17} /></button>
          </div>

          {!identity ? (
            <div className="chat-identity">
              <div className="chat-welcome">
                <MessageCircle size={30} />
                <strong>Chào mừng bạn đến với LapHub!</strong>
                <p>Vui lòng nhập thông tin để nhân viên tư vấn hỗ trợ bạn tốt nhất.</p>
              </div>
              <label>
                <span>Tên hiển thị *</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" />
              </label>
              <label>
                <span>Email hoặc số điện thoại *</span>
                <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="0901 234 567 / tenban@gmail.com" />
              </label>
              <button type="button" className="btn btn-primary" onClick={startChat}>Bắt đầu tư vấn</button>
              <p className="chat-login-hint">Đã có tài khoản? <Link to="/auth?tab=login" onClick={() => setChatOpen(false)}>Đăng nhập ngay</Link></p>
            </div>
          ) : (
            <>
              {chatProduct && (
                <div className="chat-product">
                  <img src={chatProduct.image} alt="" />
                  <div>
                    <small>Đang xem sản phẩm</small>
                    <strong>{chatProduct.name}</strong>
                    <span>{chatProduct.variant} · {formatPrice(chatProduct.price)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sendChatMessage(`Tôi quan tâm sản phẩm ${chatProduct.name} – ${chatProduct.variant}.`, chatProduct)
                      setChatProduct(null)
                    }}
                  >
                    Gửi cho tư vấn
                  </button>
                </div>
              )}
              <div className="chat-list" ref={listRef}>
                <div className="chat-system">Hội thoại được lưu trên trình duyệt demo này. ADMIN/STAFF có thể xem và trả lời trong trang quản trị.</div>
                {myChatMessages.length === 0 && (
                  <div className="chat-empty">
                    <MessageCircle size={22} />
                    <p>Chưa có tin nhắn. Hãy đặt câu hỏi để bắt đầu hội thoại.</p>
                  </div>
                )}
                {myChatMessages.map((message) => {
                  if (message.from === 'system') {
                    return (
                      <div key={message.id} className="chat-msg system">
                        <span className="chat-from">{message.senderName}</span>
                        <div className="chat-bubble">{message.text}</div>
                        <time>{new Date(message.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time>
                      </div>
                    )
                  }
                  return (
                    <div key={message.id} className={`chat-msg ${message.from === 'customer' ? 'user' : 'staff'}`}>
                      <span className="chat-from">{message.from === 'customer' ? 'Bạn' : message.senderName}</span>
                      {message.product ? (
                        <Link to={`/products/${message.product.slug}`} className="chat-product-msg" onClick={() => setChatOpen(false)}>
                          <img src={message.product.image} alt="" />
                          <span>
                            <strong>{message.product.name}</strong>
                            <small>{message.product.variant} · {formatPrice(message.product.price)}</small>
                          </span>
                          <ShoppingCart size={14} />
                        </Link>
                      ) : null}
                      <div className="chat-bubble">{message.text}</div>
                      <time>{new Date(message.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time>
                    </div>
                  )
                })}
              </div>
              {myChatConversation?.status === 'CLOSED' && (
                <div className="chat-closed-note">Hội thoại đã được nhân viên đóng. Gửi tin nhắn mới để mở lại.</div>
              )}
              <div className="chat-compose">
                <div className="compose-row">
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    placeholder="Nhập câu hỏi cần tư vấn..."
                    aria-label="Nội dung tin nhắn"
                  />
                  <button type="button" className="send-btn" onClick={submit} aria-label="Gửi"><Send size={17} /></button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
