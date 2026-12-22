import { useState } from 'react'
import { Ban, CheckCircle2, History, ShieldCheck, XCircle } from '../../components/ui/icons'
import { Link, useParams } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import StatusBadge from '../../components/ui/StatusBadge'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { dateTime } from '../../utils/format'
import { useTranslation } from 'react-i18next'

export default function PlanViewRequestDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const toast = useToast()
  const [action, setAction] = useState(null)
  const { data, error, loading, reload, setData } = useFetch(() => api.get(`/admin/plan-view-requests/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const r = data.request
  const ACTIONS = {
    approve: { title: t('view_requests.approve_title'), label: t('admin.act.approve'), reason: true, optional: true, reasonLabel: t('admin.act.remarks_optional'), message: t('view_requests.approve_msg', { name: r.requester_name }), run: (x) => api.post(`/admin/plan-view-requests/${id}/approve`, { remarks: x || null }) },
    reject: { title: t('view_requests.reject_title'), label: t('admin.act.reject'), danger: true, reason: true, reasonLabel: t('admin.act.remarks'), message: t('view_requests.reject_msg'), run: (x) => api.post(`/admin/plan-view-requests/${id}/reject`, { reason: x }) },
    revoke: { title: t('view_requests.revoke_title'), label: t('view_requests.revoke'), danger: true, reason: true, reasonLabel: t('common.reason'), message: t('view_requests.revoke_msg'), run: (x) => api.post(`/admin/plan-view-requests/${id}/revoke`, { reason: x }) },
  }
  const cfg = action && ACTIONS[action]
  return (
    <div className="stack lg">
      <PageHeader title={r.title} crumbs={[{ label: t('nav.plan_view_requests'), to: '/admin/plan-view-requests' }, { label: r.request_ref }]}
        actions={<>
          {r.status === 'pending' && <button className="btn btn-danger-outline" onClick={() => setAction('reject')}><XCircle /> {t('admin.act.reject')}</button>}
          {r.status === 'pending' && <button className="btn btn-primary" onClick={() => setAction('approve')}><CheckCircle2 /> {t('admin.act.approve')}</button>}
          {r.status === 'approved' && <button className="btn btn-danger" onClick={() => setAction('revoke')}><Ban /> {t('view_requests.revoke')}</button>}
        </>} />
      <div className="grid grid-2">
        <div className="card card-pad stack">
          <div className="row wrap"><StatusBadge status={r.status} /><span className="badge badge-muted plain mono">{r.request_ref}</span></div>
          <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
            <div><dt>{t('view_requests.requesting_agent')}</dt><dd>{r.requester_name} <span className="mono muted small">({r.requester_ref})</span></dd></div>
            <div><dt>{t('entities.plan')}</dt><dd><Link to={`/admin/plan-approvals/${r.submission_id}`}>{r.title}</Link> <span className="mono muted small">{r.plan_ref} · {t('plans.version_short', { version: r.version })}</span></dd></div>
            <div><dt>{t('view_requests.request_date')}</dt><dd>{dateTime(r.created_at)}</dd></div>
            <div><dt>{t('view_requests.reason')}</dt><dd className="pre-wrap">{r.reason || '—'}</dd></div>
            {r.remarks && <div><dt>{t('admin.act.remarks')}</dt><dd className="pre-wrap">{r.remarks}</dd></div>}
            {r.decided_at && <div><dt>{t('view_requests.decided_at')}</dt><dd>{dateTime(r.decided_at)}</dd></div>}
          </dl>
          <div className="notice-strip"><ShieldCheck />{t('view_requests.scope_note')}</div>
        </div>
        <div className="card">
          <div className="card-header"><span className="section-title"><History />{t('view_requests.history')}</span></div>
          <div className="card-body"><div className="timeline">
            {data.history.map((h, i) => (
              <div key={i} className="timeline-item">
                <div className="row between wrap"><span className="row"><strong className="small">{t(`view_requests.actions.${h.action}`)}</strong><StatusBadge status={h.status} /></span><span className="xs muted">{dateTime(h.created_at)}</span></div>
                {h.by && <div className="xs muted">{h.by}</div>}
                {h.remarks && <div className="small muted pre-wrap">{h.remarks}</div>}
              </div>
            ))}
          </div></div>
        </div>
      </div>
      {cfg && <ConfirmDialog open title={cfg.title} confirmLabel={cfg.label} danger={cfg.danger} message={cfg.message} requireReason={cfg.reason}
        reasonOptional={cfg.optional} reasonLabel={cfg.reasonLabel} onClose={() => setAction(null)} onConfirm={async (x) => { setData(await cfg.run(x)); toast.success(t('admin.act.decision_recorded')) }} />}
    </div>
  )
}
