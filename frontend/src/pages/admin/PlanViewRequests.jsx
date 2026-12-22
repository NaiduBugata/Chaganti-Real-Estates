import { useState } from 'react'
import { Eye } from '../../components/ui/icons'
import { useNavigate, useSearchParams } from 'react-router-dom'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { dateTime, relative } from '../../utils/format'
import { useTranslation } from 'react-i18next'

const TABS = ['pending', 'approved', 'rejected', 'revoked', '']

export default function PlanViewRequests() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'pending'
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q)
  const { data, error, loading, reload } = useFetch(() => api.get('/admin/plan-view-requests', { status, q: dq, page }), [status, dq, page])
  const columns = [
    { key: 'ref', header: t('view_requests.request_id'), render: (r) => <span className="mono small">{r.request_ref}</span> },
    { key: 'agent', header: t('view_requests.requesting_agent'), render: (r) => <div className="small"><div>{r.requester_name}</div><div className="muted mono">{r.requester_ref}</div></div> },
    { key: 'plan', header: t('entities.plan'), render: (r) => <div><div className="cell-title">{r.title}</div><div className="cell-sub mono">{r.plan_ref} · {t('plans.version_short', { version: r.version })}</div></div> },
    { key: 'reason', header: t('view_requests.reason'), render: (r) => <span className="small muted">{r.reason || '—'}</span> },
    { key: 'date', header: t('view_requests.request_date'), render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
    { key: 'status', header: t('fields.status'), render: (r) => <StatusBadge status={r.status} /> },
  ]
  return (
    <div>
      <PageHeader title={t('nav.plan_view_requests')} />
      <div className="card">
        <div className="toolbar">
          <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('view_requests.search')} />
          <div className="segmented">{TABS.map((v) => <button key={v || 'all'} className={status === v ? 'active' : ''} onClick={() => { setParams({ status: v }); setPage(1) }}>{v ? t(`status.${v}`) : t('common.all')}{v && data?.status_counts?.[v] ? ` (${data.status_counts[v]})` : ''}</button>)}</div>
        </div>
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(r) => navigate(`/admin/plan-view-requests/${r.id}`)}
            empty={<EmptyState icon={Eye} title={t('view_requests.none')} />}
            mobileRender={(r) => <div onClick={() => navigate(`/admin/plan-view-requests/${r.id}`)}><div className="row between"><strong>{r.title}</strong><StatusBadge status={r.status} /></div><div className="small muted">{r.request_ref} · {r.requester_name} · {relative(r.created_at)}</div></div>} />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
    </div>
  )
}
