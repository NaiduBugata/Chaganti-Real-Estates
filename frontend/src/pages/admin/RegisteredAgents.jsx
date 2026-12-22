import { useState } from 'react'
import { KeyRound, Users, X } from '../../components/ui/icons'
import Avatar from '../../components/ui/Avatar'
import { useNavigate, useSearchParams } from 'react-router-dom'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { useToast } from '../../context/ToastContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { date, dateTime, relative } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'

function RecoveryRequests() {
  const { t } = useTranslation()
  const toast = useToast()
  const [code, setCode] = useState(null)
  const [issue, setIssue] = useState(null)
  const { data, error, loading, reload } = useFetch(() => api.get('/admin/password-recovery'))
  if (loading) return <div className="card-body"><LoadingSkeleton /></div>
  if (error) return <ErrorState error={error} onRetry={reload} />
  return (
    <div>
      <div className="card-body" style={{ paddingBottom: 0 }}><div className="notice-strip"><KeyRound />{t('admin.recovery.notice')}</div></div>
      {data.items.length === 0 ? <EmptyState icon={KeyRound} title={t('admin.recovery.empty')} /> : data.items.map((r) => (
        <div key={r.id} className="list-row" style={{ alignItems: 'flex-start' }}>
          <div className="list-icon"><KeyRound /></div>
          <div className="grow">
            <div className="row wrap"><strong>{r.full_name}</strong><span className="xs muted mono">{r.agent_ref}</span><StatusBadge status={r.status} /></div>
            <div className="small muted">{displayPhone(r.mobile)} · {r.email} · {t('admin.recovery.requested', { time: relative(r.created_at) })}</div>
            {r.message && <div className="small">“{r.message}”</div>}
            {r.code_expires_at && <div className="xs muted">{t('admin.recovery.code_expires', { date: dateTime(r.code_expires_at) })}</div>}
          </div>
          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={() => setIssue(r)}>{r.status === 'code_issued' ? t('admin.recovery.reissue') : t('admin.recovery.issue')}</button>
            <button className="icon-btn sm" title={t('actions.dismiss')} aria-label={t('actions.dismiss')} onClick={async () => { await api.post(`/admin/password-recovery/${r.id}/dismiss`); toast.info(t('admin.recovery.dismissed')); reload(true) }}><X /></button>
          </div>
        </div>
      ))}
      <ConfirmDialog open={!!issue} title={t('admin.recovery.issue_title')} confirmLabel={t('admin.recovery.issue_confirm')} onClose={() => setIssue(null)}
        message={t('admin.recovery.issue_message', { name: issue?.full_name })}
        onConfirm={async () => { const r = await api.post(`/admin/password-recovery/${issue.id}/issue-code`); setCode(r); reload(true) }} />
      <Modal open={!!code} onClose={() => setCode(null)} title={t('admin.recovery.code_title')} footer={<button className="btn btn-primary" onClick={() => setCode(null)}>{t('actions.done')}</button>}>
        {code && <div className="stack" style={{ textAlign: 'center' }}><div className="kbd" style={{ fontSize: '1.6rem', padding: '10px 16px', width: 'fit-content', margin: '0 auto' }}>{code.code}</div><p className="small muted">{t('admin.recovery.code_message')}</p><p className="xs muted">{t('admin.recovery.code_expires', { date: dateTime(code.expires_at) })}</p></div>}
      </Modal>
    </div>
  )
}

const STATUS = ['', 'approved', 'suspended', 'identity_change']

export default function RegisteredAgents() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const status = params.get('status') || ''
  const tab = params.get('tab') || 'agents'
  const [subscription, setSubscription] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q)
  const { data, error, loading, reload } = useFetch(() => (tab === 'agents' ? api.get('/admin/agents', { status, subscription, q: dq, page }) : Promise.resolve(null)), [status, subscription, dq, page, tab])
  const columns = [
    { key: 'name', header: t('admin.agent'), render: (a) => <div className="row"><Avatar name={a.full_name} src={a.photo_url} size="sm" /><div><div className="cell-title">{a.full_name}</div><div className="cell-sub mono">{a.agent_ref}</div></div></div> },
    { key: 'contact', header: t('fields.contact'), render: (a) => <div className="small"><div>{displayPhone(a.mobile)}</div><div className="muted">{a.email}</div></div> },
    { key: 'agency', header: t('fields.agency_name'), render: (a) => <span className="small">{a.agency_name || '—'}</span> },
    { key: 'loc', header: t('fields.location'), render: (a) => <span className="small">{[a.city, a.district].filter(Boolean).join(', ') || '—'}</span> },
    { key: 'registered', header: t('admin.registered_on'), render: (a) => <span className="small nowrap">{date(a.registered_at)}</span> },
    { key: 'status', header: t('fields.status'), render: (a) => <div className="row wrap" style={{ gap: 4 }}><StatusBadge status={a.status} label={t(`admin.account_status.${a.status}`)} />{a.identity_change_pending && <span className="badge badge-info plain">{t('admin.id_change')}</span>}</div> },
    { key: 'sub', header: t('admin.subscription'), render: (a) => <div className="small"><StatusBadge status={a.subscription_status} label={t(`admin.subscription_status.${a.subscription_status}`)} /><div className="xs muted nowrap">{a.subscription_expires_at ? t('admin.expires_on', { date: date(a.subscription_expires_at) }) : ''}</div></div> },
  ]
  return (
    <div>
      <PageHeader title={t('nav.registered_agents')} />
      <div className="card">
        <div className="tabs">
          <button className={`tab ${tab === 'agents' ? 'active' : ''}`} onClick={() => setParams({})}><Users />{t('nav.registered_agents')}</button>
          <button className={`tab ${tab === 'recovery' ? 'active' : ''}`} onClick={() => setParams({ tab: 'recovery' })}><KeyRound />{t('admin.recovery.tab')}</button>
        </div>
        {tab === 'recovery' ? <RecoveryRequests /> : (
          <>
            <div className="toolbar">
              <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('admin.search_agents')} />
              <div className="segmented">{STATUS.map((v) => <button key={v} className={status === v ? 'active' : ''} onClick={() => { setParams(v ? { status: v } : {}); setPage(1) }}>{v === '' ? t('common.all') : v === 'identity_change' ? t('admin.identity_changes') : t(`admin.account_status.${v}`)}</button>)}</div>
              <select className="select" style={{ width: 'auto' }} value={subscription} onChange={(e) => { setSubscription(e.target.value); setPage(1) }} aria-label={t('admin.subscription')}>
                <option value="">{t('admin.all_subscriptions')}</option>
                <option value="active">{t('admin.subscription_status.active')}</option>
                <option value="expired">{t('admin.subscription_status.expired')}</option>
              </select>
            </div>
            {error ? <ErrorState error={error} onRetry={reload} /> : (
              <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(a) => navigate(`/admin/agents/${a.id}`)}
                empty={<EmptyState icon={Users} title={t('admin.no_agents')} />}
                mobileRender={(a) => <div onClick={() => navigate(`/admin/agents/${a.id}`)} className="row"><Avatar name={a.full_name} src={a.photo_url} size="sm" /><div className="grow"><div className="row between"><strong>{a.full_name}</strong><StatusBadge status={a.status} label={t(`admin.account_status.${a.status}`)} /></div><div className="small muted">{a.agent_ref} · {displayPhone(a.mobile)} · {a.district || ''}</div></div></div>} />
            )}
            {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
          </>
        )}
      </div>
    </div>
  )
}
