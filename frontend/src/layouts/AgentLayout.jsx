import { KeyRound, UserRound, UserRoundPen } from '../components/ui/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Header from '../components/layout/Header'
import { PageHeaderProvider } from '../context/PageHeaderContext'
import Sidebar from '../components/layout/Sidebar'
import { useAuth } from '../context/AuthContext'
import { displayName } from '../utils/displayName'
import useShell from './useShell'
import moduleFor from './moduleFor'
import { useTranslation } from 'react-i18next'

const TITLES = [
  ['/dashboard', 'nav.dashboard'], ['/sellers', 'nav.sellers'], ['/properties', 'nav.properties'], ['/buyers', 'nav.buyers'], ['/plans', 'nav.plans'],
  ['/share', 'nav.share'], ['/follow-ups', 'nav.followups'], ['/notifications', 'nav.notifications'], ['/profile', 'nav.profile'], ['/settings', 'nav.settings'], ['/help', 'nav.help'],
]

export default function AgentLayout() {
  const { user, logout } = useAuth()
  const { t } = useTranslation()
  const shell = useShell('cre-sidebar')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const title = t(TITLES.find(([p]) => pathname.startsWith(p))?.[1] || 'app.name')
  const doLogout = async () => { await logout(); navigate('/login', { replace: true }) }
  return (
    <PageHeaderProvider>
    <div className={shell.cls}>
      <Sidebar collapsed={shell.collapsed} mobile={shell.mobile} onToggle={shell.toggle} user={user} onNavigate={shell.close} onLogout={doLogout} />
      {shell.mobileOpen && <div className="backdrop" onClick={shell.close} />}
      <div className="main">
        <Header title={title} mobile={shell.mobile} onToggleSidebar={shell.toggle}
          profile={{ name: displayName(user), subtitle: user.agent_ref, photo: user.photo_url, onLogout: doLogout,
            items: [
              { to: '/profile', icon: UserRound, label: t('nav.my_profile') },
              { to: '/profile?edit=1', icon: UserRoundPen, label: t('nav.edit_profile') },
              { to: '/settings?section=password', icon: KeyRound, label: t('nav.change_password') },
            ] }} />
        <main className={`content ${moduleFor(pathname)}`}><Outlet /></main>
      </div>
    </div>
    </PageHeaderProvider>
  )
}



