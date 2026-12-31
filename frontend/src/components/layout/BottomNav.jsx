import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AGENT_NAV, sectionFor } from '../../layouts/agentNav'

/** Fixed mobile/tablet navigation: the same five sections as the desktop sidebar. */
export default function BottomNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const active = sectionFor(pathname)
  return (
    <nav className="bottom-nav" aria-label={t('nav.main_navigation')}>
      {AGENT_NAV.map((it) => (
        <Link key={it.key} to={it.to} className={`bn-item ${active === it.key ? 'active' : ''}`} aria-current={active === it.key ? 'page' : undefined} data-tour={it.key}>
          <span className="bn-ico"><it.icon /></span>
          <span className="bn-label">{t(it.label)}</span>
        </Link>
      ))}
    </nav>
  )
}
