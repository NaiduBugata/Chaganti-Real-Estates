import { Apartment, CalendarClock, Handshake, FileText, HelpCircle, LayoutDashboard, LogOut, Settings, Share2, Store, UserRound, Users } from '../ui/icons'
import { NavLink } from 'react-router-dom'
import SidebarBrand from './SidebarBrand'
import { useTranslation } from 'react-i18next'

export default function Sidebar({ collapsed, mobile, onToggle, user, onNavigate, onLogout }) {
  const { t } = useTranslation()
  const main = [
    { to: '/dashboard', mod: 'dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
    { to: '/properties', mod: 'properties', icon: Apartment, label: t('nav.properties') },
    { to: '/sellers', mod: 'sellers', icon: Store, label: t('nav.sellers') },
    { to: '/buyers', mod: 'buyers', icon: Users, label: t('nav.buyers') },
    { to: '/plans', mod: 'plans', icon: FileText, label: t('nav.plans') },
    { to: '/share', mod: 'share', icon: Share2, label: t('nav.share') },
    { to: '/follow-ups', mod: 'followups', icon: CalendarClock, label: t('nav.followups') },
    { to: '/deals', mod: 'deals', icon: Handshake, label: t('nav.deals') },
  ]
  const secondary = [
    { to: '/profile', mod: 'profile', icon: UserRound, label: t('nav.profile') },
    { to: '/settings', mod: 'profile', icon: Settings, label: t('nav.settings') },
    { to: '/help', mod: 'profile', icon: HelpCircle, label: t('nav.help') },
  ]
  const link = (it) => (
    <NavLink key={it.to} to={it.to} className={({ isActive }) => `nav-link mod-${it.mod} ${isActive ? 'active' : ''}`} onClick={onNavigate} data-tip={it.label} aria-label={it.label}>
      <><span className="nav-ind" aria-hidden="true" /><span className="nav-ico"><it.icon /></span><span className="hide-collapsed">{it.label}</span></>
    </NavLink>
  )
  return (
    <aside className="sidebar" aria-label={t('nav.main_navigation')}>
      <SidebarBrand subtitle={undefined} collapsed={collapsed} mobile={mobile} onToggle={onToggle} />
      <nav className="sidebar-nav">
        <div className="nav-group">
        {main.map(link)}
        </div>
        <div className="nav-group nav-account">
        <div className="nav-label hide-collapsed">{t('nav.account')}</div>
        {secondary.map(link)}
        <button className="nav-link" onClick={onLogout} data-tip={t('nav.logout')} aria-label={t('nav.logout')}><span className="nav-ico"><LogOut /></span><span className="hide-collapsed">{t('nav.logout')}</span></button>
        </div>
      </nav>
    </aside>
  )
}

