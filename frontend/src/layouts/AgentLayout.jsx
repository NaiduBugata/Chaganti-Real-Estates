import { KeyRound, UserRound, UserRoundPen } from '../components/ui/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Header from '../components/layout/Header'
import { PageHeaderProvider } from '../context/PageHeaderContext'
import Sidebar from '../components/layout/Sidebar'
import BottomNav from '../components/layout/BottomNav'
import { CalculatorProvider, FloatingCalculatorButton } from '../components/common/FloatingCalculator'
import { AppTourProvider } from '../components/tour/AppTour'
import { useAuth } from '../context/AuthContext'
import { displayName } from '../utils/displayName'
import useShell from './useShell'
import moduleFor from './moduleFor'
import { useTranslation } from 'react-i18next'

const TITLES = [
  ['/home', 'nav.home'], ['/locker', 'nav.locker'], ['/account', 'nav.account'], ['/deals', 'nav.deals'], ['/dashboard', 'nav.dashboard'], ['/sellers', 'nav.sellers'], ['/properties', 'nav.properties'], ['/buyers', 'nav.buyers'], ['/plans', 'nav.plans'],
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
    <CalculatorProvider>
    <AppTourProvider>
    <div className={`${shell.cls} agent-shell ${shell.mobile ? 'has-bottom-nav' : ''}`}>
      {!shell.mobile && <Sidebar collapsed={shell.collapsed} mobile={false} onToggle={shell.toggle} />}
      <div className="main">
        <Header title={title} mobile={shell.mobile} onToggleSidebar={shell.mobile ? undefined : shell.toggle}
          profile={{ name: displayName(user), subtitle: user.agent_ref, photo: user.photo_url, onLogout: doLogout,
            items: [
              { to: '/profile', icon: UserRound, label: t('nav.my_profile') },
              { to: '/profile?edit=1', icon: UserRoundPen, label: t('nav.edit_profile') },
              { to: '/settings?section=password', icon: KeyRound, label: t('nav.change_password') },
            ] }} />
        <main className={`content ${moduleFor(pathname)}`}><Outlet /></main>
      </div>
      <FloatingCalculatorButton />
      {shell.mobile && <BottomNav />}
    </div>
    </AppTourProvider>
    </CalculatorProvider>
    </PageHeaderProvider>
  )
}



