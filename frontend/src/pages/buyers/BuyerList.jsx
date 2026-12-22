import { useState } from 'react'
import { Eye, Pencil, Plus, Share2, Funnel, Trash2, Users } from '../../components/ui/icons'
import { Link, useNavigate } from 'react-router-dom'
import CallButton from '../../components/common/CallButton'
import DataTable from '../../components/common/DataTable'
import FilterPanel, { FilterChips } from '../../components/common/FilterPanel'
import RowMenu from '../../components/ui/RowMenu'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import ShareModal from '../../components/common/ShareModal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { stateOptions } from '../../constants/locations'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { date, inrShort } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'

const EMPTY = { status: '', category: '', state: '', district: '', mandal: '', facing: '', min_budget: '', max_budget: '', created_from: '', created_to: '' }
const SORTS = ['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'updated']
const SORT_KEYS = { price_asc: 'budget_asc', price_desc: 'budget_desc' }
export const budgetText = (r) => (!r || (!r.min_budget && !r.max_budget) ? '—' : `${r.min_budget ? inrShort(r.min_budget) : i18n.t('common.any')} – ${r.max_budget ? inrShort(r.max_budget) : i18n.t('common.any')}`)
export const reqLocation = (r) => (r ? [r.village, r.mandal, r.district].filter(Boolean).join(', ') || r.state || '—' : '—')

export function useShareBuyer() {
  const toast = useToast()
  const [share, setShare] = useState(null)
  const open = async (buyerId) => {
    try { const d = await api.get(`/buyers/${buyerId}`); setShare({ buyer: d.buyer, requirement: d.requirements.find((r) => r.is_primary) || d.requirements[0] }) } catch (e) { toast.error(e) }
  }
  return { share, open, setShare, close: () => setShare(null) }
}

export default function BuyerList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState(EMPTY)
  const [showFilters, setShowFilters] = useState(false)
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [del, setDel] = useState(null)
  const sharer = useShareBuyer()
  const dq = useDebounce(q)
  const df = useDebounce(filters, 500)
  const query = { q: dq, ...df, sort, page, page_size: pageSize }
  const { data, error, loading, reload } = useFetch(() => api.get('/buyers', query), [JSON.stringify(query)])
  const active = Object.values(filters).filter(Boolean).length
  const setF = (f) => { setFilters(f); setPage(1) }

  const rowActions = (b) => (
    <div className="actions">
      <button className="icon-btn sm" title={t('actions.view')} aria-label={t('actions.view')} onClick={() => navigate(`/buyers/${b.id}`)}><Eye /></button>
      <CallButton number={b.mobile} name={b.full_name} />
      <RowMenu items={[
        { label: t('actions.edit'), icon: Pencil, onClick: () => navigate(`/buyers/${b.id}/edit`) },
        { label: t('actions.share'), icon: Share2, onClick: () => sharer.open(b.id) },
        { label: t('actions.delete'), icon: Trash2, danger: true, onClick: () => setDel(b) },
      ]} />
    </div>
  )
  const columns = [
    { key: 'name', header: t('entities.buyer'), render: (b) => <div><div className="cell-title">{b.full_name}</div><div className="cell-sub mono">{b.buyer_ref}</div></div> },
    { key: 'mobile', header: t('fields.contact'), render: (b) => <span className="nowrap">{displayPhone(b.mobile)}</span> },
    { key: 'category', header: t('buyers.looking_for'), render: (b) => (b.requirement?.category ? label('property_categories', b.requirement.category) : <span className="muted">{t('common.any')}</span>) },
    { key: 'location', header: t('fields.preferred_location'), render: (b) => <span className="small">{reqLocation(b.requirement)}</span> },
    { key: 'budget', header: t('fields.budget'), render: (b) => <span className="nowrap" style={{ fontWeight: 600 }}>{budgetText(b.requirement)}</span> },
    { key: 'status', header: t('fields.status'), render: (b) => <StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /> },
    { key: 'created', header: t('fields.created'), render: (b) => <span className="small nowrap">{date(b.created_at)}</span> },
    { key: 'actions', header: '', align: 'right', render: rowActions },
  ]
  const filterFields = [
    { name: 'status', label: t('fields.buyer_status'), type: 'select', options: options('buyer_statuses') },
    { name: 'category', label: t('fields.property_category'), type: 'select', options: options('property_categories') },
    { name: 'state', label: t('fields.preferred_state'), type: 'select', options: stateOptions() },
    { name: 'district', label: t('fields.preferred_district') }, { name: 'mandal', label: t('fields.preferred_mandal') },
    { name: 'facing', label: t('fields.facing'), type: 'directions' },
    { name: 'min_budget', label: t('filters.budget_from'), type: 'number' }, { name: 'max_budget', label: t('filters.budget_to'), type: 'number' },
    { name: 'created_from', label: t('filters.created_from'), type: 'date' }, { name: 'created_to', label: t('filters.created_to'), type: 'date' },
  ]
  return (
    <div>
      <PageHeader title={t('nav.buyers')} description={data ? t('buyers.total', { count: data.total }) : null}
        actions={<Link to="/buyers/new" className="btn btn-primary"><Plus /> {t('actions.add_buyer')}</Link>} />
      <div className="card">
        <div className="toolbar filter-bar">
          <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('buyers.search_placeholder')} />
          <select className="select" style={{ width: 210 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('sort.label')}>{SORTS.map((v) => <option key={v} value={v}>{t(`sort.${SORT_KEYS[v] || v}`)}</option>)}</select>
          <button className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setShowFilters(true)}><Funnel /> {t('filters.advanced')}{active ? <span className="filter-count">{active}</span> : null}</button>
        </div>
        <FilterChips fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} />
        <FilterPanel open={showFilters} onClose={() => setShowFilters(false)} fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} onReset={() => { setF(EMPTY); setQ(''); setSort('newest'); setPageSize(10) }} />
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(b) => navigate(`/buyers/${b.id}`)}
            empty={<EmptyState icon={Users} title={q || active ? t('buyers.no_match') : t('buyers.empty_title')} message={q || active ? t('states.try_different') : t('buyers.empty_text')}
              action={q || active ? <button className="btn btn-secondary btn-sm" onClick={() => { setQ(''); setF(EMPTY) }}>{t('filters.clear')}</button> : <Link to="/buyers/new" className="btn btn-primary btn-sm"><Plus /> {t('actions.add_buyer')}</Link>} />}
            mobileRender={(b) => (
              <>
                <div className="row between top"><div><Link to={`/buyers/${b.id}`} className="cell-title">{b.full_name}</Link><div className="cell-sub">{displayPhone(b.mobile)}</div></div><StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /></div>
                <div className="small muted">{b.requirement?.category ? label('property_categories', b.requirement.category) : t('buyers.any_category')} · {reqLocation(b.requirement)}</div>
                <div className="row between"><strong>{budgetText(b.requirement)}</strong>{rowActions(b)}</div>
              </>
            )} />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1) }} />}
      </div>
      <ConfirmDialog open={!!del} danger title={t('buyers.delete_title')} confirmLabel={t('buyers.delete_title')} message={t('buyers.delete_confirm', { name: del?.full_name })}
        onClose={() => setDel(null)} onConfirm={async () => { await api.del(`/buyers/${del.id}`); toast.success(t('buyers.deleted')); reload(true) }} />
      <ShareModal open={!!sharer.share} onClose={sharer.close} kind="buyer" data={sharer.share} title={t('buyers.share_title')} />
    </div>
  )
}

