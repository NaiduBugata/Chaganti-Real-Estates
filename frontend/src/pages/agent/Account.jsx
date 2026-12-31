import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, HelpCircle, LogOut, Mail, Phone, Settings, UserRound } from '../../components/ui/icons'
import PageHeader from '../../components/common/PageHeader'
import Avatar from '../../components/ui/Avatar'
import { useAuth } from '../../context/AuthContext'
import { displayName } from '../../utils/displayName'
import { displayPhone } from '../../utils/phone'

/** Account: profile summary plus profile, settings, help and logout. */
export default function Account() {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const doLogout = async () => { await logout(); navigate('/login', { replace: true }) }
  const links = [
    { to: '/profile', icon: UserRound, label: 'nav.my_profile' },
    { to: '/settings', icon: Settings, label: 'nav.settings' },
    { to: '/help', icon: HelpCircle, label: 'nav.help' },
  ]
  return (
    <div className="stack lg acct">
      <PageHeader title={t('nav.account')} back={false} />
      <section className="card acct-card">
        <Avatar name={user.full_name} src={user.photo_url} size="lg" />
        <div className="acct-info">
          <strong className="acct-name">{displayName(user)}</strong>
          {user.agent_ref && <span className="muted small num">{user.agent_ref}</span>}
          {user.mobile && <span className="acct-meta num"><Phone /> {displayPhone(user.mobile)}</span>}
          {user.email && <span className="acct-meta"><Mail /> {user.email}</span>}
        </div>
      </section>
      <nav className="card acct-list" aria-label={t('nav.account')}>
        {links.map((it) => (
          <Link key={it.to} to={it.to} className="acct-row"><span className="acct-ico"><it.icon /></span><span>{t(it.label)}</span><ChevronRight className="acct-chev" /></Link>
        ))}
        <button type="button" className="acct-row acct-logout" onClick={doLogout}><span className="acct-ico"><LogOut /></span><span>{t('nav.logout')}</span></button>
      </nav>
    </div>
  )
}
