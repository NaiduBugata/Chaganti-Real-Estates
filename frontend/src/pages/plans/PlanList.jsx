import { useState } from 'react'
import { BookOpenCheck, Download, Eye, FileStack, Inbox, Lock, MapPin, Plus, Send, ShieldCheck } from '../../components/ui/icons'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import DocumentPreview from '../../components/common/DocumentPreview'
import LoadingSkeleton, { PageLoader } from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../context/ToastContext'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api, downloadFile } from '../../services/api'
import { bytes, date, dateTime, relative } from '../../utils/format'
import { useTranslation } from 'react-i18next'

const TABS = ['', 'draft', 'in_process', 'under_review', 'approved', 'rejected', 'resubmission']

function MyPlans() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q)
  const { data, error, loading, reload } = useFetch(() => api.get('/plans', { q: dq, status, category, page, page_size: 10 }), [dq, status, category, page])
  const columns = [
    { key: 'title', header: t('entities.plan'), render: (p) => <div><div className="cell-title">{p.title}</div><div className="cell-sub mono">{p.plan_ref}</div></div> },
    { key: 'category', header: t('fields.category'), render: (p) => label('plan_categories', p.category) },
    { key: 'location', header: t('fields.location'), render: (p) => <span className="small">{p.location || '—'}</span> },
    { key: 'version', header: t('fields.version'), render: (p) => <span>{t('plans.version_short', { version: p.current_version })}{p.approved_version ? <span className="xs muted"> · {t('plans.version_approved', { version: p.approved_version })}</span> : ''}</span> },
    { key: 'status', header: t('fields.status'), render: (p) => <StatusBadge status={p.status} /> },
    { key: 'updated', header: t('fields.updated'), render: (p) => <span className="small nowrap" title={date(p.updated_at)}>{relative(p.updated_at)}</span> },
  ]
  const counts = data?.status_counts || {}
  return (
    <div>
      <div className="card">
        <div className="toolbar">
          <div className="segmented">{TABS.map((v) => <button key={v} className={status === v ? 'active' : ''} onClick={() => { setStatus(v); setPage(1) }}>{v ? t(`status.${v}`) : t('common.all')}{v && counts[v] ? ` (${counts[v]})` : ''}</button>)}</div>
        </div>
        <div className="toolbar">
          <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('plans.search_placeholder')} />
          <select className="select" style={{ width: 230 }} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} aria-label={t('fields.category')}>
            <option value="">{t('plans.all_categories')}</option>{options('plan_categories').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(p) => navigate(`/plans/${p.id}`)}
            empty={<EmptyState icon={FileStack} title={t('plans.empty')} message={t('plans.empty_text')} action={<Link to="/plans/new" className="btn btn-primary btn-sm"><Plus /> {t('actions.upload_plan')}</Link>} />}
            mobileRender={(p) => (
              <>
                <div className="row between top"><Link to={`/plans/${p.id}`} className="cell-title">{p.title}</Link><StatusBadge status={p.status} /></div>
                <div className="small muted">{label('plan_categories', p.category)} · {t('plans.version_short', { version: p.current_version })} · {relative(p.updated_at)}</div>
              </>
            )} />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
    </div>
  )
}

/** Full details for the owner or an agent with an active grant; the backend checks access on every request. */
function PlanViewModal({ id, onClose }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  const toast = useToast()
  const { data, error, loading } = useFetch(() => api.get(`/plan-catalogue/${id}`), [id])
  const p = data?.plan
  return (
    <Modal open onClose={onClose} size="lg" title={p ? p.title : t('catalogue.plan')}
      footer={p && <button className="btn btn-primary" onClick={() => downloadFile(`${p.file_url}?download=true`, p.filename).catch(toast.error)}><Download /> {t('actions.download')}</button>}>
      {loading ? <PageLoader /> : error ? <ErrorState error={error} /> : (
        <div className="stack">
          <div className="row wrap"><span className="badge badge-muted plain mono">{p.plan_ref}</span><span className="badge badge-muted plain">{t('plans.version_short', { version: p.version })}</span>
            <span className={`badge plain ${p.access === 'owner' ? 'badge-primary' : 'badge-success'}`}>{p.access === 'owner' ? t('catalogue.your_plan') : t('catalogue.access_granted')}</span></div>
          <dl className="dl">
            <div><dt>{t('fields.category')}</dt><dd>{label('plan_categories', p.category)}</dd></div>
            <div><dt>{t('fields.location')}</dt><dd>{p.location || '—'}</dd></div>
            <div><dt>{t('catalogue.approved_on')}</dt><dd>{date(p.approved_at)}</dd></div>
            <div><dt>{t('plans.document')}</dt><dd className="small">{p.filename} · {bytes(p.size)}</dd></div>
            {p.description && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.description')}</dt><dd className="pre-wrap small">{p.description}</dd></div>}
          </dl>
          <DocumentPreview url={p.file_url} contentType={p.content_type} title={p.filename} />
        </div>
      )}
    </Modal>
  )
}

function RequestModal({ item, onClose, onDone }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    try { await api.post(`/plan-catalogue/${item.id}/request-view`, { reason: reason.trim() || null }); toast.success(t('catalogue.request_sent')); onDone(); onClose() }
    catch (e) { toast.error(e); if (e.code === 'REQUEST_PENDING' || e.code === 'ALREADY_GRANTED') { onDone(); onClose() } } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={t('catalogue.request_title')}
      footer={<><button className="btn btn-ghost" onClick={onClose}>{t('actions.cancel')}</button><button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? <span className="spinner" /> : <Send />} {t('catalogue.send_request')}</button></>}>
      <div className="stack">
        <p className="small">{t('catalogue.request_text', { title: item.title, ref: item.plan_ref, version: item.version })}</p>
        <div className="field">
          <label className="label" htmlFor="vr-reason">{t('catalogue.reason_optional')}</label>
          <textarea id="vr-reason" className="textarea" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="notice-strip"><ShieldCheck />{t('catalogue.request_scope')}</div>
      </div>
    </Modal>
  )
}

function Catalogue() {
  const { t } = useTranslation()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [view, setView] = useState(null)
  const [req, setReq] = useState(null)
  const dq = useDebounce(q)
  const { data, error, loading, reload } = useFetch(() => api.get('/plan-catalogue', { q: dq, category, page, page_size: 12 }), [dq, category, page])
  const action = (p) => {
    if (p.can_view) return <button className="btn btn-primary btn-sm" onClick={() => setView(p.id)}><Eye /> {t('catalogue.view')}</button>
    if (p.request_status === 'pending') return <span className="badge badge-warning">{t('catalogue.request_pending')}</span>
    return <button className="btn btn-secondary btn-sm" onClick={() => setReq(p)}><Lock /> {t('catalogue.request_to_view')}</button>
  }
  return (
    <div className="stack">
      <div className="card card-pad row wrap">
        <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('catalogue.search')} />
        <select className="select" style={{ width: 'auto' }} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} aria-label={t('fields.category')}>
          <option value="">{t('plans.all_categories')}</option>{options('plan_categories').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton card rows={3} /> : !data.items.length ? (
        <EmptyState icon={BookOpenCheck} title={dq || category ? t('catalogue.no_match') : t('catalogue.empty')} />
      ) : <>
        <div className="grid grid-3">
          {data.items.map((p) => (
            <div key={p.id} className="card card-pad stack sm catalogue-card">
              <div className="row between wrap">
                <span className="badge badge-muted plain mono">{p.plan_ref} · {t('plans.version_short', { version: p.version })}</span>
                {p.is_mine ? <span className="badge badge-primary plain">{t('catalogue.your_plan')}</span> : p.request_status && p.request_status !== 'pending' ? <StatusBadge status={p.request_status} label={t(`catalogue.request_statuses.${p.request_status}`)} /> : <StatusBadge status="approved" />}
              </div>
              <div className="cell-title">{p.title}</div>
              <div className="small muted">{label('plan_categories', p.category)}</div>
              <div className="small muted row" style={{ gap: 4 }}><MapPin size={13} />{p.location || t('catalogue.location_not_set')}</div>
              <div className="xs muted">{t('catalogue.approved_line', { date: date(p.approved_at) })}</div>
              {p.request_remarks && ['rejected', 'revoked'].includes(p.request_status) && <div className="xs muted">{t('plans.remarks_line', { text: p.request_remarks })}</div>}
              <div className="row end" style={{ marginTop: 'auto' }}>{action(p)}</div>
            </div>
          ))}
        </div>
        <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />
      </>}
      {view && <PlanViewModal id={view} onClose={() => setView(null)} />}
      {req && <RequestModal item={req} onClose={() => setReq(null)} onDone={() => reload(true)} />}
    </div>
  )
}

function MyRequests() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [view, setView] = useState(null)
  const { data, error, loading, reload } = useFetch(() => api.get('/plan-view-requests', { page }), [page])
  const columns = [
    { key: 'ref', header: t('view_requests.request_id'), render: (r) => <span className="mono small">{r.request_ref}</span> },
    { key: 'plan', header: t('entities.plan'), render: (r) => <div><div className="cell-title">{r.title}</div><div className="cell-sub mono">{r.plan_ref} · {t('plans.version_short', { version: r.version })}</div></div> },
    { key: 'date', header: t('view_requests.request_date'), render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
    { key: 'status', header: t('fields.status'), render: (r) => <StatusBadge status={r.status} label={t(`catalogue.request_statuses.${r.status}`)} /> },
    { key: 'remarks', header: t('admin.act.remarks'), render: (r) => <span className="small muted">{r.remarks || '—'}</span> },
    { key: 'act', header: '', align: 'right', render: (r) => r.status === 'approved' ? <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setView(r.submission_id) }}><Eye /> {t('catalogue.view')}</button> : null },
  ]
  return (
    <div className="card">
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <DataTable columns={columns} rows={data?.items} loading={loading}
          empty={<EmptyState icon={Inbox} title={t('catalogue.no_requests')} />}
          mobileRender={(r) => <><div className="row between"><strong>{r.title}</strong><StatusBadge status={r.status} label={t(`catalogue.request_statuses.${r.status}`)} /></div><div className="small muted">{r.request_ref} · {relative(r.created_at)}</div>{r.remarks && <div className="xs muted">{r.remarks}</div>}{r.status === 'approved' && <button className="btn btn-secondary btn-sm" onClick={() => setView(r.submission_id)}><Eye /> {t('catalogue.view')}</button>}</>} />
      )}
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      {view && <PlanViewModal id={view} onClose={() => { setView(null); reload(true) }} />}
    </div>
  )
}

const PLAN_TABS = [['mine', FileStack, 'catalogue.tabs.mine'], ['approved', BookOpenCheck, 'catalogue.tabs.approved'], ['requests', Inbox, 'catalogue.tabs.requests']]

export default function PlanList() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = PLAN_TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'mine'
  return (
    <div className="stack lg">
      <PageHeader title={t('nav.plans')} actions={<Link to="/plans/new" className="btn btn-primary"><Plus /> {t('actions.upload_plan')}</Link>} />
      <div className="tabs card" style={{ padding: '0 8px' }} role="tablist">
        {PLAN_TABS.map(([k, Icon, key]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setParams(k === 'mine' ? {} : { tab: k })}><Icon />{t(key)}</button>)}
      </div>
      {tab === 'mine' && <div className="notice-strip"><ShieldCheck />{t('plans.internal_notice')}</div>}
      {tab === 'mine' ? <MyPlans /> : tab === 'approved' ? <Catalogue /> : <MyRequests />}
    </div>
  )
}
