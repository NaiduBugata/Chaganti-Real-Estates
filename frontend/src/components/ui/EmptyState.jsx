import { Inbox } from './icons'
import { useTranslation } from 'react-i18next'

export default function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  const { t } = useTranslation()
  return (
    <div className="state">
      <div className="state-icon"><Icon /></div>
      <h3>{title || t('states.empty_title')}</h3>
      {message && <p className="small" style={{ maxWidth: 420 }}>{message}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  )
}
