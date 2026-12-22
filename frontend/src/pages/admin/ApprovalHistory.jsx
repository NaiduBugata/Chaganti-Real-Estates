import { useState } from 'react'
import { History } from '../../components/ui/icons'
import { Link } from 'react-router-dom'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { dateTime } from '../../utils/format'
import { useTranslation } from 'react-i18next'

export default function ApprovalHistory() {
  const { t } = useTranslation()
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useFetch(() => api.get('/admin/approval-history', { type, page, page_size: 20 }), [type, page])
  const columns = [
    { key: 'when', header: t('admin.when'), render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
    { key: 'type', header: t('admin.type'), render: (r) => <span className={`badge ${r.type === 'agent' ? 'badge-primary' : r.type === 'view' ? 'badge-warning' : 'badge-info'} plain`}>{t(`admin.history_types.${r.type}`)}</span> },
    { key: 'subject', header: t('admin.subject'), render: (r) => <Link to={r.link}>{r.subject}</Link> },
    { key: 'action', header: t('admin.action'), render: (r) => <span className="small">{t(`history_actions.${r.action}`, { defaultValue: r.action })}</span> },
    { key: 'status', header: t('admin.result'), render: (r) => <StatusBadge status={r.status} /> },
    { key: 'remarks', header: t('admin.act.remarks'), render: (r) => <span className="small muted">{r.remarks || '—'}</span> },
    { key: 'by', header: t('admin.by'), render: (r) => <span className="small">{r.by}</span> },
  ]
  return (
    <div>
      <PageHeader title={t('nav.approval_history')} />
      <div className="card">
        <div className="toolbar"><div className="segmented">{[['all', t('common.all')], ['agent', t('entities.agent_plural')], ['plan', t('entities.plan_plural')], ['view', t('nav.plan_view_requests')]].map(([v, l]) => <button key={v} className={type === v ? 'active' : ''} onClick={() => { setType(v); setPage(1) }}>{l}</button>)}</div></div>
        {error ? <ErrorState error={error} onRetry={reload} /> : <DataTable columns={columns} rows={data?.items?.map((r, i) => ({ ...r, id: `${r.created_at}-${i}` }))} loading={loading}
          empty={<EmptyState icon={History} title={t('admin.no_decisions')} />}
          mobileRender={(r) => <><div className="row between"><Link to={r.link}>{r.subject}</Link><StatusBadge status={r.status} /></div><div className="xs muted">{t(`history_actions.${r.action}`, { defaultValue: r.action })} · {dateTime(r.created_at)} · {r.by}</div></>} />}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
    </div>
  )
}
