import { createContext, useCallback, useContext, useState } from 'react'
import ToastNotification from '../components/ui/ToastNotification'
import i18n from '../i18n'

const ToastContext = createContext(null)
let seq = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const push = useCallback((type, message) => {
    const id = ++seq
    setToasts((t) => [...t.slice(-3), { id, type, message }])
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500)
  }, [dismiss])
  const toast = {
    success: (m) => push('success', m),
    error: (m) => push('error', typeof m === 'string' ? m : m?.message || i18n.t('errors.GENERIC')),
    info: (m) => push('info', m),
  }
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastNotification toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
