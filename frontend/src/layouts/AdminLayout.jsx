import { KeyRound, Settings, ShieldCheck } from '../components/ui/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AdminSidebar from '../components/layout/AdminSidebar'
import Header from '../components/layout/Header'
import { PageHeaderProvider } from '../context/PageHeaderContext'
import { useAdminAuth } from '../context/AdminAuthContext'
import useShell from './useShell'
import moduleFor from './moduleFor'
import { useTranslation } from 'react-i18next'

const TITLES = [['/admin/dashboard', 'nav.admin_dashboard'], ['/admin/agents', 'nav.registered_agents'], ['/admin/plan-approvals', 'nav.plan_approvals'],
  ['/admin/plan-view-requests', 'nav.plan_view_requests'], ['/admin/approval-history', 'nav.approval_history'], ['/admin/settings', 'nav.account_settings']]

export default function AdminLayout() {
  const { admin, logout } = useAdminAuth()
  const { t } = useTranslation()
  const shell = useShell('cre-admin-sidebar')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const title = t(TITLES.find(([p]) => pathname.startsWith(p))?.[1] || 'nav.admin')
  const doLogout = async () => { await logout(); navigate('/admin/login', { replace: true }) }
  return (
    <PageHeaderProvider>
    <div className={shell.cls}>
      <AdminSidebar collapsed={shell.collapsed} mobile={shell.mobile} onToggle={shell.toggle} admin={admin} onNavigate={shell.close} onLogout={doLogout} />
      {shell.mobileOpen && <div className="backdrop" onClick={shell.close} />}
      <div className="main">
        <Header admin title={title} mobile={shell.mobile} onToggleSidebar={shell.toggle}
          profile={{ name: admin.full_name, subtitle: admin.email, avatarIcon: ShieldCheck, onLogout: doLogout,
            items: [{ to: '/admin/settings', icon: Settings, label: t('nav.account_settings') }, { to: '/admin/settings?section=password', icon: KeyRound, label: t('nav.change_password') }] }} />
        <main className={`content ${moduleFor(pathname)}`}><Outlet /></main>
      </div>
    </div>
    </PageHeaderProvider>
  )
}



