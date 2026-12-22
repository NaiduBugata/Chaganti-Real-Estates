import { CalendarClock, FileText, Share2, Store, Users } from '../../components/ui/icons'
import DashboardCard from '../../components/common/DashboardCard'
import ActivityPanel, { ActivityEmpty, ActivityRow } from '../../components/common/ActivityPanel'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import StatusBadge from '../../components/ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { istDateTime, relative } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'
import { displayName } from '../../utils/displayName'

export default function Dashboard() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { data, error, loading, reload } = useFetch(() => api.get('/agent/dashboard'))
  if (error) return <ErrorState error={error} onRetry={reload} />
  const c = data?.counts || {}
  const hour = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }))
  const greet = t(hour < 12 ? 'dashboard.good_morning' : hour < 17 ? 'dashboard.good_afternoon' : 'dashboard.good_evening', { name: displayName(user).split(' ')[0] })
  const overdue = c.overdue_follow_ups || 0
  return (
    <div className="dash">
      <section className="banner-corporate-green dash-banner" aria-label={greet}>
        <h2 className="type-page-heading">{greet}</h2>
      </section>

      <section className="dash-stats" aria-label={t('dashboard.summary')}>
        <DashboardCard to="/sellers" glass="sage" icon={Store} name={t('nav.sellers')} value={c.sellers ?? 0} description={t('dashboard.desc.sellers')} loading={loading} />
        <DashboardCard to="/buyers" glass="sand" icon={Users} name={t('nav.buyers')} value={c.buyers ?? 0} description={t('dashboard.desc.buyers')} loading={loading} />
        <DashboardCard to="/plans" glass="ivory" icon={FileText} name={t('nav.plans')} value={c.plans ?? 0} description={t('dashboard.desc.plans')} loading={loading} />
        <DashboardCard to="/share" glass="muted-green" icon={Share2} name={t('nav.share')} value={c.properties ?? 0} description={t('dashboard.desc.share')} loading={loading} />
        <DashboardCard to={overdue ? '/follow-ups?view=overdue' : '/follow-ups?view=upcoming'} glass="taupe" icon={CalendarClock} name={t('nav.followups')} value={c.follow_ups ?? 0}
          description={<span className="stat-desc-row"><span>{t('dashboard.desc.followups')}</span>{overdue > 0 && <span className="badge badge-pastdue">{t('dashboard.overdue_count', { count: overdue })}</span>}</span>} loading={loading} />
      </section>

      <section className="dash-panels" aria-label={t('dashboard.recent_activity')}>
        <ActivityPanel glass="sage" title={t('dashboard.upcoming_followups')} icon={CalendarClock} link="/follow-ups">
          {loading ? <LoadingSkeleton card={false} rows={3} /> : data.upcoming_follow_ups.length === 0
            ? <ActivityEmpty icon={CalendarClock} text={t('dashboard.no_followups')} />
            : data.upcoming_follow_ups.map((f) => (
              <ActivityRow key={f.id} to={`/follow-ups?open=${f.id}`} icon={CalendarClock} name={f.title} detail={f.related_name || null}
                aside={istDateTime(f.due_at)} badge={f.overdue ? <StatusBadge status="overdue" /> : null} />
            ))}
        </ActivityPanel>
        <ActivityPanel glass="sand" title={t('dashboard.recent_sellers')} icon={Store} link="/sellers">
          {loading ? <LoadingSkeleton card={false} rows={3} /> : data.recent_sellers.length === 0
            ? <ActivityEmpty icon={Store} text={t('sellers.empty_title')} />
            : data.recent_sellers.map((s) => (
              <ActivityRow key={s.id} to={`/sellers/${s.id}`} tone="brown" icon={Store} name={s.full_name} detail={displayPhone(s.mobile)} aside={relative(s.created_at)} />
            ))}
        </ActivityPanel>
        <ActivityPanel glass="taupe" title={t('dashboard.recent_buyers')} icon={Users} link="/buyers">
          {loading ? <LoadingSkeleton card={false} rows={3} /> : data.recent_buyers.length === 0
            ? <ActivityEmpty icon={Users} text={t('buyers.empty_title')} />
            : data.recent_buyers.map((b) => (
              <ActivityRow key={b.id} to={`/buyers/${b.id}`} tone="brown" icon={Users} name={b.full_name} detail={displayPhone(b.mobile)} aside={relative(b.created_at)} />
            ))}
        </ActivityPanel>
        <ActivityPanel glass="sage" title={t('dashboard.plan_updates')} icon={FileText} link="/plans">
          {loading ? <LoadingSkeleton card={false} rows={3} /> : data.plan_updates.length === 0
            ? <ActivityEmpty icon={FileText} text={t('dashboard.no_plans')} />
            : data.plan_updates.map((p) => (
              <ActivityRow key={p.id} to={`/plans/${p.id}`} icon={FileText} name={p.title}
                detail={t('plans.version_short', { version: p.current_version })} aside={relative(p.updated_at)} badge={<StatusBadge status={p.status} />} />
            ))}
        </ActivityPanel>
      </section>
    </div>
  )
}
