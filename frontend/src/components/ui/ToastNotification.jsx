import { CheckCircle2, Info, X, XCircle } from './icons'
import { useTranslation } from 'react-i18next'

const ICONS = { success: CheckCircle2, error: XCircle, info: Info }

export default function ToastNotification({ toasts, onDismiss }) {
  const { t } = useTranslation()
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.type] || Info
        return (
          <div key={toast.id} className={`toast ${toast.type}`}>
            <Icon />
            <div className="grow small">{toast.message}</div>
            <button className="icon-btn sm" onClick={() => onDismiss(toast.id)} aria-label={t('actions.dismiss')}><X /></button>
          </div>
        )
      })}
    </div>
  )
}
