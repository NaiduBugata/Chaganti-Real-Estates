import { Compass, ShieldX } from '../components/ui/icons'
import { Link } from 'react-router-dom'
import ThemeToggle from '../components/ui/ThemeToggle'
import { useTranslation } from 'react-i18next'

function Shell({ icon: Icon, code, title, message }) {
  const { t } = useTranslation()
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ position: 'fixed', top: 16, right: 16 }}><ThemeToggle bordered /></div>
      <div className="card card-pad" style={{ maxWidth: 440, textAlign: 'center' }}>
        <div className="state" style={{ padding: 12 }}>
          <div className="state-icon"><Icon /></div>
          <div className="muted mono">{code}</div>
          <h2 style={{ color: 'var(--text-primary)' }}>{title}</h2>
          <p className="small">{message}</p>
          <div className="row" style={{ marginTop: 10 }}>
            <Link to="/" className="btn btn-primary">{t('errors_page.home')}</Link>
            <button className="btn btn-secondary" onClick={() => window.history.back()}>{t('errors_page.back')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function NotFound() {
  const { t } = useTranslation()
  return <Shell icon={Compass} code="404" title={t('errors_page.not_found_title')} message={t('errors_page.not_found_message')} />
}
export function Unauthorized() {
  const { t } = useTranslation()
  return <Shell icon={ShieldX} code="403" title={t('errors_page.forbidden_title')} message={t('errors_page.forbidden_message')} />
}
