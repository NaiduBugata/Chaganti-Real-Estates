import { BadgeCheck, CheckCircle2, ChevronRight, Eye, FileCheck2, FileSearch, FileX2, KeyRound, ShieldCheck, UserCheck, UserX, Users, UsersGear } from '../../components/ui/icons'
import { Link } from 'react-router-dom'
import DashboardCard from '../../components/common/DashboardCard'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import StatusBadge from '../../components/ui/StatusBadge'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { relative } from '../../utils/format'
import { useTranslation } from 'react-i18next'

export default function AdminDashboard() {
  const { t } = useTranslation()
  const { data, error, loading, reload } = useFetch(() => api.get('/admin/dashboard'))
  if (error) return <ErrorState error={error} onRetry={reload} />
  const c = data?.cards || {}
  const card = (to, icon, key, value, mod) => <DashboardCard to={to} icon={icon} name={t(`admin.dash.${key}`)} value={value ?? 0} mod={mod} loading={loading} />
  return (
    <div className="stack lg">
      {(data?.pending_recovery_requests > 0 || data?.pending_identity_changes > 0) && (
        <div className="row wrap">
          {data.pending_recovery_requests > 0 && <Link to="/admin/agents?tab=recovery" className="badge badge-warning" style={{ padding: '6px 12px' }}><KeyRound size={13} /> {t('admin.dash.recovery_count', { count: data.pending_recovery_requests })}</Link>}
          {data.pending_identity_changes > 0 && <Link to="/admin/agents?status=identity_change" className="badge badge-info" style={{ padding: '6px 12px' }}>{t('admin.dash.identity_count', { count: data.pending_identity_changes })}</Link>}
        </div>
      )}
      <div className="welcome">
        <div>
          <h2 style={{ color: '#fff' }}>{t('admin.dash.title')}</h2>
          <div className="welcome-meta row" style={{ gap: 6 }}><ShieldCheck size={15} /> {t('admin.dash.subtitle')}</div>
        </div>
        <div className="row wrap">
          <Link to="/admin/agents" className="btn btn-secondary btn-sm"><UsersGear /> {t('admin.dash.review_agents')}</Link>
          <Link to="/admin/plan-approvals" className="btn btn-secondary btn-sm"><BadgeCheck /> {t('admin.dash.review_plans')}</Link>
        </div>
      </div>
      <section className="stack sm">
        <h3 className="section-label">{t('admin.dash.agents_section')}</h3>
        <div className="kpi-grid">
          {card('/admin/agents', Users, 'registered_agents', c.registered_agents, 'buyers')}
          {card('/admin/agents?status=approved', UserCheck, 'approved_agents', c.approved_agents, 'dashboard')}
          {card('/admin/agents', UsersGear, 'pending_registrations', c.pending_registrations, 'followups')}
          {card('/admin/agents?status=suspended', UserX, 'suspended_agents', data?.suspended_agents, data?.suspended_agents ? 'alerts' : 'profile')}
        </div>
      </section>
      <section className="stack sm">
        <h3 className="section-label">{t('admin.dash.plans_section')}</h3>
        <div className="kpi-grid">
          {card('/admin/plan-approvals?status=pending', FileSearch, 'plans_under_review', c.plans_under_review, 'plans')}
          {card('/admin/plan-approvals?status=approved', CheckCircle2, 'approved_plans', c.approved_plans, 'dashboard')}
          {card('/admin/plan-approvals?status=rejected', FileX2, 'rejected_plans', c.rejected_plans, 'alerts')}
          {card('/admin/plan-view-requests?status=pending', Eye, 'pending_view_requests', c.pending_view_requests, 'share')}
        </div>
      </section>
      <div className="grid grid-2">
        <div className="card mod-plans">
          <div className="card-header"><span className="section-title"><span className="section-ico"><FileCheck2 weight="duotone" /></span>{t('admin.dash.plans_awaiting')}</span><Link to="/admin/plan-approvals" className="small row">{t('common.view_all')} <ChevronRight size={14} /></Link></div>
          {!data ? null : data.recent_submissions.length === 0 ? <EmptyState icon={CheckCircle2} title={t('admin.dash.nothing_pending')} /> : data.recent_submissions.map((x) => (
            <Link key={x.id} to={`/admin/plan-approvals/${x.id}`} className="list-row">
              <div className="list-icon"><FileCheck2 /></div>
              <div className="grow"><div className="small truncate" style={{ fontWeight: 600 }}>{x.title} <span className="muted">{t('plans.version_short', { version: x.version })}</span></div><div className="xs muted">{x.agent_ref} · {relative(x.submitted_at)}</div></div>
              <StatusBadge status={x.status} />
            </Link>
          ))}
        </div>
        <div className="card mod-share">
          <div className="card-header"><span className="section-title"><span className="section-ico"><Eye weight="duotone" /></span>{t('admin.dash.view_requests_awaiting')}</span><Link to="/admin/plan-view-requests" className="small row">{t('common.view_all')} <ChevronRight size={14} /></Link></div>
          {!data ? null : data.recent_view_requests.length === 0 ? <EmptyState icon={CheckCircle2} title={t('admin.dash.nothing_pending')} /> : data.recent_view_requests.map((x) => (
            <Link key={x.id} to={`/admin/plan-view-requests/${x.id}`} className="list-row">
              <div className="list-icon"><Eye /></div>
              <div className="grow"><div className="small truncate" style={{ fontWeight: 600 }}>{x.title} <span className="muted mono">{x.plan_ref}</span></div><div className="xs muted">{x.requester_name} · {x.requester_ref} · {relative(x.created_at)}</div></div>
              <StatusBadge status={x.status} />
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

