import { BadgeCheck, Eye, History, LayoutDashboard, LogOut, Settings, UsersGear } from '../ui/icons'
import { NavLink } from 'react-router-dom'
import SidebarBrand from './SidebarBrand'
import { useTranslation } from 'react-i18next'

export default function AdminSidebar({ collapsed, mobile, onToggle, admin, onNavigate, onLogout }) {
  const { t } = useTranslation()
  const items = [
    { to: '/admin/dashboard', mod: 'dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
    { to: '/admin/agents', mod: 'buyers', icon: UsersGear, label: t('nav.registered_agents') },
    { to: '/admin/plan-approvals', mod: 'plans', icon: BadgeCheck, label: t('nav.plan_approvals') },
    { to: '/admin/plan-view-requests', mod: 'share', icon: Eye, label: t('nav.plan_view_requests') },
    { to: '/admin/approval-history', mod: 'followups', icon: History, label: t('nav.approval_history') },
    { to: '/admin/settings', mod: 'profile', icon: Settings, label: t('nav.account_settings') },
  ]
  return (
    <aside className="sidebar" aria-label={t('nav.admin_navigation')}>
      <SidebarBrand subtitle={t('brand.admin_portal')} collapsed={collapsed} mobile={mobile} onToggle={onToggle} />
      <nav className="sidebar-nav">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} className={({ isActive }) => `nav-link mod-${it.mod} ${isActive ? 'active' : ''}`} onClick={onNavigate} data-tip={it.label} aria-label={it.label}>
            <><span className="nav-ind" aria-hidden="true" /><span className="nav-ico"><it.icon /></span><span className="hide-collapsed">{it.label}</span></>
          </NavLink>
        ))}
        <button className="nav-link" onClick={onLogout} data-tip={t('nav.logout')} aria-label={t('nav.logout')}><span className="nav-ico"><LogOut /></span><span className="hide-collapsed">{t('nav.logout')}</span></button>
      </nav>
    </aside>
  )
}

