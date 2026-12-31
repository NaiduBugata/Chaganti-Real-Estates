import { Link, useLocation } from 'react-router-dom'
import SidebarBrand from './SidebarBrand'
import { useTranslation } from 'react-i18next'
import { AGENT_NAV, sectionFor } from '../../layouts/agentNav'

/** Desktop agent sidebar: exactly the five primary sections. */
export default function Sidebar({ collapsed, mobile, onToggle, onNavigate }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const active = sectionFor(pathname)
  return (
    <aside className="sidebar agent-sidebar" aria-label={t('nav.main_navigation')}>
      <SidebarBrand subtitle={undefined} collapsed={collapsed} mobile={mobile} onToggle={onToggle} />
      <nav className="sidebar-nav">
        <div className="nav-group">
          {AGENT_NAV.map((it) => {
            const label = t(it.label)
            const on = active === it.key
            return (
              <Link key={it.key} to={it.to} className={`nav-link ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined} onClick={onNavigate} data-tip={label} aria-label={label} data-tour={it.key}>
                <span className="nav-ind" aria-hidden="true" /><span className="nav-ico"><it.icon /></span><span className="hide-collapsed">{label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </aside>
  )
}
