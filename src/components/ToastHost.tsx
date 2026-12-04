import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useApp } from '../store/AppContext'

export function ToastHost() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="toast-host" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? XCircle : Info
        return (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <Icon size={18} />
            <span>{toast.message}</span>
            <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Đóng thông báo">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
