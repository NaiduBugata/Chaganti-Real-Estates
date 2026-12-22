import { useState } from 'react'
import { Ban, CalendarRange, History, MessageSquareWarning, RotateCcw, UserRound } from '../../components/ui/icons'
import Avatar from '../../components/ui/Avatar'
import { useParams } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import StatusBadge from '../../components/ui/StatusBadge'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { date, dateTime } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'
import { stateLabel } from '../../constants/locations'
import { byLabel } from '../../utils/notifications'

export default function AgentDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const toast = useToast()
  const [action, setAction] = useState(null)
  const { data, error, loading, reload, setData } = useFetch(() => api.get(`/admin/agents/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const a = data.agent
  const s = a.status
  const ACTIONS = {
    suspend: { title: t('admin.act.suspend_agent'), label: t('admin.act.suspend'), danger: true, reason: true, message: t('admin.act.suspend_msg'), run: (r) => api.post(`/admin/agents/${id}/suspend`, { reason: r }) },
    reactivate: { title: t('admin.act.reactivate_agent'), label: t('admin.act.reactivate'), message: t('admin.act.reactivate_msg', { name: a.full_name }), run: () => api.post(`/admin/agents/${id}/reactivate`) },
    id_approve: { title: t('admin.act.id_approve_title'), label: t('admin.act.approve_change'), reason: true, reasonOptional: true, reasonLabel: t('admin.act.remarks_optional'), message: t('admin.act.id_approve_msg'), run: (r) => api.post(`/admin/agents/${id}/identity-change/approve`, { remarks: r || null }) },
    id_reject: { title: t('admin.act.id_reject_title'), label: t('admin.act.reject_change'), danger: true, reason: true, reasonOptional: true, reasonLabel: t('admin.act.remarks'), message: t('admin.act.id_reject_msg'), run: (r) => api.post(`/admin/agents/${id}/identity-change/reject`, { remarks: r || null }) },
  }
  const cfg = action && ACTIONS[action]
  return (
    <div className="stack lg">
      <PageHeader title={a.full_name} crumbs={[{ label: t('nav.registered_agents'), to: '/admin/agents' }, { label: a.agent_ref }]}
        actions={<>
          {s === 'approved' && <button className="btn btn-danger" onClick={() => setAction('suspend')}><Ban /> {t('admin.act.suspend')}</button>}
          {s === 'suspended' && <button className="btn btn-primary" onClick={() => setAction('reactivate')}><RotateCcw /> {t('admin.act.reactivate')}</button>}
        </>} />
      <div className="card card-pad stack">
        <div className="detail-hero">
          <Avatar name={a.full_name} src={a.photo_url} size="lg" />
          <div className="grow">
            {a.display_name_te && <div className="hero-line">{a.display_name_te}</div>}
            <div className="row wrap" style={{ marginTop: 8 }}>
              <StatusBadge status={s} label={t(`admin.account_status.${s}`)} />
              <span className="badge badge-muted plain mono">{a.agent_ref}</span>
            </div>
          </div>
        </div>
        {s === 'suspended' && a.reason && <div className="alert alert-danger"><MessageSquareWarning /><span className="alert-body">{a.reason}</span></div>}
        <dl className="dl">
          <div><dt>{t('fields.mobile')}</dt><dd>{displayPhone(a.mobile)}</dd></div>
          <div><dt>{t('fields.email')}</dt><dd>{a.email}</dd></div>
          <div><dt>{t('fields.alt_mobile')}</dt><dd>{a.alt_mobile ? displayPhone(a.alt_mobile) : '—'}</dd></div>
          <div><dt>{t('fields.agency_name')}</dt><dd>{a.agency_name || '—'}</dd></div>
          <div><dt>{t('fields.district')}</dt><dd>{a.district || '—'}</dd></div>
          <div><dt>{t('fields.city_mandal')}</dt><dd>{a.city || '—'}</dd></div>
          <div><dt>{t('fields.state')}</dt><dd>{stateLabel(a.state) || '—'}</dd></div>
          <div><dt>{t('fields.years_experience')}</dt><dd>{a.years_experience != null ? t('admin.years', { count: a.years_experience }) : '—'}</dd></div>
          <div><dt>{t('fields.rera')}</dt><dd>{a.rera_number || '—'}</dd></div>
          <div><dt>{t('admin.registered_on')}</dt><dd>{dateTime(a.registered_at)}</dd></div>
          <div><dt>{t('admin.last_login')}</dt><dd>{a.last_login_at ? dateTime(a.last_login_at) : '—'}</dd></div>
          <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.office_address')}</dt><dd>{a.office_address || '—'}</dd></div>
        </dl>
      </div>
      <div className="card card-pad stack">
        <h3 className="section-title"><CalendarRange />{t('admin.subscription')}</h3>
        <dl className="dl">
          <div><dt>{t('fields.status')}</dt><dd><StatusBadge status={a.subscription_status} label={t(`admin.subscription_status.${a.subscription_status}`)} /></dd></div>
          <div><dt>{t('admin.subscription_type')}</dt><dd>{a.subscription_type ? t(`admin.subscription_types.${a.subscription_type}`) : '—'}</dd></div>
          <div><dt>{t('admin.started_on')}</dt><dd>{a.subscription_started_at ? date(a.subscription_started_at) : '—'}</dd></div>
          <div><dt>{t('admin.expiry_date')}</dt><dd>{a.subscription_expires_at ? date(a.subscription_expires_at) : '—'}</dd></div>
        </dl>
      </div>
      {a.identity_change && (
        <div className="card card-pad stack">
          <div className="row between wrap"><h3 className="section-title"><UserRound />{t('admin.identity_request')}</h3><StatusBadge status={a.identity_change.status} /></div>
          <dl className="dl">{Object.entries(a.identity_change.requested || {}).map(([k, v]) => <div key={k}><dt>{t('admin.new_field', { field: t(`fields.${k}`) })}</dt><dd>{v}</dd></div>)}<div><dt>{t('admin.requested')}</dt><dd>{dateTime(a.identity_change.requested_at)}</dd></div></dl>
          {a.identity_change.status === 'pending' && <div className="row"><button className="btn btn-primary btn-sm" onClick={() => setAction('id_approve')}>{t('admin.act.approve_change')}</button><button className="btn btn-danger-outline btn-sm" onClick={() => setAction('id_reject')}>{t('admin.act.reject_change')}</button></div>}
        </div>
      )}
      <div className="card">
        <div className="card-header"><span className="section-title"><History />{t('admin.account_history')}</span></div>
        <div className="card-body">
          <div className="timeline">
            {data.history.length === 0 && <p className="small muted">{t('admin.no_history')}</p>}
            {data.history.map((h, i) => (
              <div key={i} className="timeline-item">
                <div className="row between wrap"><span className="row"><strong className="small">{t(`history_actions.${h.action}`, { defaultValue: h.action })}</strong>{h.status && <StatusBadge status={h.status} />}</span><span className="xs muted">{dateTime(h.created_at)} · {byLabel(h.by)}</span></div>
                {h.remarks && <div className="small muted pre-wrap">{h.remarks}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
      {cfg && <ConfirmDialog open title={cfg.title} confirmLabel={cfg.label} danger={cfg.danger} message={cfg.message || t('admin.act.confirm')} requireReason={!!cfg.reason}
        reasonOptional={cfg.reasonOptional} reasonLabel={cfg.reasonLabel || t('common.reason')} onClose={() => setAction(null)}
        onConfirm={async (r) => { const d = await cfg.run(r); setData(d); toast.success(t('admin.act.saved')) }} />}
    </div>
  )
}

