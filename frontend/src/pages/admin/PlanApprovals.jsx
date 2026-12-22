import { useState } from 'react'
import { FileCheck2 } from '../../components/ui/icons'
import { useNavigate, useSearchParams } from 'react-router-dom'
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
import { api } from '../../services/api'
import { dateTime, relative } from '../../utils/format'
import { useTranslation } from 'react-i18next'

const TABS = ['pending', 'in_process', 'under_review', 'approved', 'rejected', '']

export default function PlanApprovals() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'pending'
  const navigate = useNavigate()
  const { label } = useMeta()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q)
  const { data, error, loading, reload } = useFetch(() => api.get('/admin/plan-submissions', { status, q: dq, page }), [status, dq, page])
  const columns = [
    { key: 'title', header: t('entities.plan'), render: (s) => <div><div className="cell-title">{s.title}</div><div className="cell-sub mono">{s.plan_ref}</div></div> },
    { key: 'category', header: t('fields.category'), render: (s) => label('plan_categories', s.category) },
    { key: 'agent', header: t('entities.agent'), render: (s) => <div className="small"><div>{s.agent_name}</div><div className="muted mono">{s.agent_ref}</div></div> },
    { key: 'version', header: t('fields.version'), render: (s) => <span>{t('plans.version_short', { version: s.version })}{s.is_resubmission && <span className="badge badge-warning plain" style={{ marginLeft: 6 }}>{t('status.resubmission')}</span>}</span> },
    { key: 'submitted', header: t('fields.submitted'), render: (s) => <span className="small nowrap">{dateTime(s.submitted_at)}</span> },
    { key: 'status', header: t('fields.status'), render: (s) => <StatusBadge status={s.status} /> },
  ]
  return (
    <div>
      <PageHeader title={t('nav.plan_approvals')} />
      <div className="card">
        <div className="toolbar"><div className="segmented">{TABS.map((v) => <button key={v || 'all'} className={status === v ? 'active' : ''} onClick={() => { setParams({ status: v }); setPage(1) }}>{v ? t(`status.${v}`) : t('common.all')}</button>)}</div></div>
        <div className="toolbar"><SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('admin.search_plans')} /></div>
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(s) => navigate(`/admin/plan-approvals/${s.id}`)}
            empty={<EmptyState icon={FileCheck2} title={t('admin.no_submissions')} message={t('admin.no_submissions_text')} />}
            mobileRender={(s) => <div onClick={() => navigate(`/admin/plan-approvals/${s.id}`)}><div className="row between"><strong>{s.title}</strong><StatusBadge status={s.status} /></div><div className="small muted">{t('plans.version_short', { version: s.version })} · {s.agent_ref} · {relative(s.submitted_at)}</div></div>} />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
    </div>
  )
}
