import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Apartment, Calculator, CalendarClock, CalendarPlus, ChevronRight, FileText, Handshake, LayoutDashboard, Share2, Store, UserPlus } from '../../components/ui/icons'
import AreaCalculator from '../../components/common/AreaCalculator'
import { useAuth } from '../../context/AuthContext'
import { displayName } from '../../utils/displayName'

/** Agent landing page: greeting, follow-up shortcut and the quick-action grid. */
export default function AgentHome() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [calc, setCalc] = useState(false)
  const tiles = [
    { to: '/properties/new', icon: Apartment, label: 'home.add_property' },
    { to: '/buyers/new', icon: UserPlus, label: 'home.add_buyer' },
    { to: '/sellers/new', icon: Store, label: 'home.add_seller' },
    { to: '/follow-ups?new=1', icon: CalendarPlus, label: 'home.add_followup' },
    { to: '/plans', icon: FileText, label: 'nav.plans' },
    { to: '/share', icon: Share2, label: 'home.share_property' },
    { to: '/deals', icon: Handshake, label: 'nav.deals' },
    { onClick: () => setCalc(true), icon: Calculator, label: 'areaCalc.open', tour: 'calc' },
    { to: '/dashboard', icon: LayoutDashboard, label: 'nav.dashboard' },
  ]
  return (
    <div className="ahome">
      <section className="ahome-hero card">
        <div className="ahome-greet">
          <h2>{t('home.hi', { name: displayName(user) })}</h2>
          <p>{t('home.tagline')}</p>
        </div>
        <Link to="/follow-ups" className="btn btn-primary ahome-fu"><CalendarClock /> {t('home.check_followups')} <ChevronRight /></Link>
      </section>

      <section aria-label={t('home.quick_actions')}>
        <h3 className="ahome-title">{t('home.quick_actions')}</h3>
        <div className="ahome-grid">
          {tiles.map((it) => {
            const body = <><span className="ahome-ico"><it.icon /></span><span className="ahome-label">{t(it.label)}</span></>
            return it.to
              ? <Link key={it.label} to={it.to} className="ahome-tile">{body}</Link>
              : <button key={it.label} type="button" className="ahome-tile" onClick={it.onClick} data-tour={it.tour}>{body}</button>
          })}
        </div>
      </section>
      <AreaCalculator open={calc} onClose={() => setCalc(false)} />
    </div>
  )
}
