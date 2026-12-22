import { ArrowUpRight } from '../ui/icons'
import { Link } from 'react-router-dom'

/** Module → approved glass surface. Sand, ivory and taupe surfaces use the walnut (brown) text tone. */
const GLASS = { dashboard: 'sage', properties: 'muted-green', sellers: 'sage', buyers: 'sand', plans: 'ivory', share: 'muted-green', followups: 'taupe', alerts: 'alert', profile: 'ivory' }
export const toneOf = (glass) => (['sand', 'ivory', 'taupe'].includes(glass) ? 'brown' : glass === 'alert' ? 'alert' : 'green')

/**
 * Statistics card (approved design): icon + title top-left, arrow top-right, value, supporting line,
 * on one tinted glass surface. `glass` picks the surface; otherwise it follows the module colour `mod`.
 */
export default function DashboardCard({ to, icon: Icon, name, value, total, description, extra, mod = 'dashboard', glass, tone: forced, loading }) {
  const g = glass || GLASS[forced === 'danger' ? 'alerts' : mod] || 'sage'
  const content = (
    <>
      <header className="stat-head">
        <span className="stat-title-wrap"><Icon className="stat-ico" /><h3 className="type-stat-title">{name}</h3></span>
        {to && <ArrowUpRight className="stat-arrow" />}
      </header>
      <div>
        {loading ? <span className="skeleton" style={{ display: 'inline-block', width: 56, height: 30 }} />
          : <p className="type-stat-value">{value ?? total}</p>}
        {description && <p className="type-secondary stat-desc">{description}</p>}
        {extra && !loading && <div className="stat-extra">{extra}</div>}
      </div>
    </>
  )
  const cls = `stat-card glass-${g} tone-${toneOf(g)}`
  return to ? <Link to={to} className={cls}>{content}</Link> : <div className={cls}>{content}</div>
}
