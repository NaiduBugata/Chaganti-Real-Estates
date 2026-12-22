import { ChevronRight } from '../ui/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toneOf } from './DashboardCard'

/** Activity panel (approved design): icon + heading, "View all", thin divider, then rows or an empty state. */
export default function ActivityPanel({ title, icon: Icon, link, glass = 'sage', children }) {
  const { t } = useTranslation()
  const tone = toneOf(glass)
  return (
    <article className={`activity-panel glass-${glass} tone-${tone}`}>
      <header className={`activity-head panel-divider-${tone === 'brown' ? 'brown' : 'green'}`}>
        <span className="stat-title-wrap"><Icon className="stat-ico" /><h3 className="type-panel-heading truncate">{title}</h3></span>
        {link && <Link to={link} className="type-action view-all">{t('common.view_all')} <ChevronRight size={14} /></Link>}
      </header>
      <div className="activity-body">{children}</div>
    </article>
  )
}

/** One aligned row: outlined icon box, name and detail on the left, time on the right. */
export function ActivityRow({ to, icon: Icon, tone = 'green', name, detail, aside, badge }) {
  return (
    <Link to={to} className="activity-row">
      <span className={`${tone}-icon-box activity-ico`}><Icon size={18} /></span>
      <span className="activity-main"><span className="type-customer-name truncate">{name}</span>{detail && <span className="type-secondary truncate activity-detail">{detail}</span>}</span>
      <span className="activity-aside">{badge}{aside && <span className="type-secondary num">{aside}</span>}</span>
    </Link>
  )
}

export function ActivityEmpty({ icon: Icon, text, action }) {
  return <div className="activity-empty"><span className="row" style={{ gap: 8 }}><Icon size={18} className="stat-ico" /><span className="type-secondary" style={{ fontWeight: 500 }}>{text}</span></span>{action}</div>
}
