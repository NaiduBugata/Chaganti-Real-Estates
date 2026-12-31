import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BookOpenCheck, FileStack, FileUp, Inbox, Megaphone, Share2 } from '../../components/ui/icons'
import PageHeader from '../../components/common/PageHeader'

/** Locker: one place for plans, plan requests, property sharing and advertisements. */
export default function Locker() {
  const { t } = useTranslation()
  const groups = [
    { title: 'locker.plans', items: [
      { to: '/plans', icon: FileStack, label: 'locker.my_plans' },
      { to: '/plans/new', icon: FileUp, label: 'locker.upload_plan' },
      { to: '/plans?tab=approved', icon: BookOpenCheck, label: 'locker.approved_plans' },
      { to: '/plans?tab=requests', icon: Inbox, label: 'locker.plan_requests' },
    ] },
    { title: 'locker.sharing', items: [
      { to: '/share', icon: Share2, label: 'home.share_property' },
      { to: '/share', icon: Megaphone, label: 'locker.ads' },
      { to: '/share?tab=buyers', icon: Share2, label: 'locker.share_buyers' },
    ] },
  ]
  return (
    <div className="stack lg">
      <PageHeader title={t('nav.locker')} back={false} />
      {groups.map((g) => (
        <section key={g.title} aria-label={t(g.title)}>
          <h3 className="ahome-title">{t(g.title)}</h3>
          <div className={`ahome-grid ${g.items.length === 4 ? 'g4' : ''}`}>
            {g.items.map((it) => (
              <Link key={it.label} to={it.to} className="ahome-tile"><span className="ahome-ico"><it.icon /></span><span className="ahome-label">{t(it.label)}</span></Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
