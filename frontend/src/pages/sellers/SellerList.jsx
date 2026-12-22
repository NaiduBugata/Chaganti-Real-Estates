import { useState } from 'react'
import { Eye, Pencil, Plus, Share2, Funnel, Store, Trash2 } from '../../components/ui/icons'
import { Link, useNavigate } from 'react-router-dom'
import CallButton from '../../components/common/CallButton'
import DataTable from '../../components/common/DataTable'
import FilterPanel, { FilterChips } from '../../components/common/FilterPanel'
import RowMenu from '../../components/ui/RowMenu'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import AdModal from '../../components/common/AdModal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { area, date, inr, location } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { stateOptions } from '../../constants/locations'
import { useTranslation } from 'react-i18next'

const EMPTY = { category: '', state: '', district: '', mandal: '', village: '', min_price: '', max_price: '', min_area: '', max_area: '', area_unit: '', facing: '', max_road_distance: '', road_distance_unit: '', road_access: '', negotiable: '', property_status: '', seller_status: '', created_from: '', created_to: '' }
const SORTS = ['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'updated']

export function useShareProperty() {
  const [share, setShare] = useState(null)
  return { share, open: (propertyId) => setShare(propertyId), close: () => setShare(null) }
}

export default function SellerList() {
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
  const sharer = useShareProperty()
  const dq = useDebounce(q)
  const df = useDebounce(filters, 500)
  const query = { q: dq, ...df, sort, page, page_size: pageSize }
  const { data, error, loading, reload } = useFetch(() => api.get('/sellers', query), [JSON.stringify(query)])
  const active = Object.values(filters).filter(Boolean).length
  const setF = (f) => { setFilters(f); setPage(1) }

  const share = (s) => (s.property ? sharer.open(s.property.id) : toast.info(t('sellers.add_property_to_share')))
  const columns = [
    { key: 'name', header: t('entities.seller'), render: (s) => <div><div className="cell-title">{s.full_name}</div><div className="cell-sub mono">{s.seller_ref}{s.property_count > 1 ? ` · ${t('sellers.property_count', { count: s.property_count })}` : ''}</div></div> },
    { key: 'mobile', header: t('fields.contact'), render: (s) => <span className="nowrap">{displayPhone(s.mobile)}</span> },
    { key: 'category', header: t('fields.category'), render: (s) => (s.property ? label('property_categories', s.property.category) : <span className="muted small">{t('sellers.no_property')}</span>) },
    { key: 'location', header: t('fields.location'), render: (s) => <span className="small">{s.property ? location(s.property) : '—'}</span> },
    { key: 'area', header: t('fields.area'), render: (s) => <span className="nowrap">{s.property ? area(s.property.total_area, s.property.area_unit) : '—'}</span> },
    { key: 'price', header: t('fields.expected_price'), render: (s) => <span className="nowrap" style={{ fontWeight: 600 }}>{s.property ? inr(s.property.total_price) : '—'}</span> },
    { key: 'status', header: t('fields.status'), render: (s) => (s.property ? <StatusBadge status={s.property.status} label={label('property_statuses', s.property.status)} /> : <StatusBadge status={s.status} label={label('seller_statuses', s.status)} />) },
    { key: 'created', header: t('fields.created'), render: (s) => <span className="small nowrap">{date(s.created_at)}</span> },
    { key: 'actions', header: '', align: 'right', render: (s) => rowActions(s) },
  ]
  function rowActions(s) {
    return (
      <div className="actions">
        <button className="icon-btn sm" title={t('actions.view')} aria-label={t('actions.view')} onClick={() => navigate(`/sellers/${s.id}`)}><Eye /></button>
        <CallButton number={s.mobile} name={s.full_name} />
        <RowMenu items={[
          { label: t('actions.edit'), icon: Pencil, onClick: () => navigate(`/sellers/${s.id}/edit`) },
          { label: t('actions.share'), icon: Share2, onClick: () => share(s) },
          { label: t('actions.delete'), icon: Trash2, danger: true, onClick: () => setDel(s) },
        ]} />
      </div>
    )
  }
  const filterFields = [
    { name: 'category', label: t('fields.property_category'), type: 'select', options: options('property_categories') },
    { name: 'property_status', label: t('fields.property_status'), type: 'select', options: options('property_statuses') },
    { name: 'seller_status', label: t('fields.seller_status'), type: 'select', options: options('seller_statuses') },
    { name: 'state', label: t('fields.state'), type: 'select', options: stateOptions() },
    { name: 'district', label: t('fields.district') }, { name: 'mandal', label: t('fields.mandal') }, { name: 'village', label: t('fields.village_city') },
    { name: 'max_road_distance', label: t('fields.max_road_distance'), type: 'number' },
    { name: 'road_distance_unit', label: t('fields.distance_unit'), type: 'select', options: options('distance_units') },
    { name: 'road_access', label: t('fields.road_access'), type: 'select', options: options('road_access') },
    { name: 'facing', label: t('fields.facing'), type: 'directions' },
    { name: 'min_price', label: t('filters.min_price'), type: 'number' }, { name: 'max_price', label: t('filters.max_price'), type: 'number' },
    { name: 'min_area', label: t('filters.min_area'), type: 'number' }, { name: 'max_area', label: t('filters.max_area'), type: 'number' },
    { name: 'area_unit', label: t('fields.area_unit'), type: 'select', options: options('area_units'), placeholder: t('filters.sqft_default') },
    { name: 'negotiable', label: t('fields.negotiable'), type: 'select', options: [{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }] },
    { name: 'created_from', label: t('filters.created_from'), type: 'date' }, { name: 'created_to', label: t('filters.created_to'), type: 'date' },
  ]
  return (
    <div>
      <PageHeader title={t('nav.sellers')} description={data ? t('sellers.total', { count: data.total }) : null}
        actions={<Link to="/sellers/new" className="btn btn-primary"><Plus /> {t('actions.add_seller')}</Link>} />
      <div className="card">
        <div className="toolbar filter-bar">
          <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('sellers.search_placeholder')} />
          <select className="select" style={{ width: 210 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('sort.label')}>{SORTS.map((v) => <option key={v} value={v}>{t(`sort.${v}`)}</option>)}</select>
          <button className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setShowFilters(true)}><Funnel /> {t('filters.advanced')}{active ? <span className="filter-count">{active}</span> : null}</button>
        </div>
        <FilterChips fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} />
        <FilterPanel open={showFilters} onClose={() => setShowFilters(false)} fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} onReset={() => { setF(EMPTY); setQ(''); setSort('newest'); setPageSize(10) }} />
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={data?.items} loading={loading} onRowClick={(s) => navigate(`/sellers/${s.id}`)}
            empty={<EmptyState icon={Store} title={q || active ? t('sellers.no_match') : t('sellers.empty_title')} message={q || active ? t('states.try_different') : t('sellers.empty_text')}
              action={q || active ? <button className="btn btn-secondary btn-sm" onClick={() => { setQ(''); setF(EMPTY) }}>{t('filters.clear')}</button> : <Link to="/sellers/new" className="btn btn-primary btn-sm"><Plus /> {t('actions.add_seller')}</Link>} />}
            mobileRender={(s) => (
              <>
                <div className="row between top"><div><Link to={`/sellers/${s.id}`} className="cell-title">{s.full_name}</Link><div className="cell-sub">{displayPhone(s.mobile)}</div></div>
                  {s.property ? <StatusBadge status={s.property.status} label={label('property_statuses', s.property.status)} /> : <StatusBadge status={s.status} />}</div>
                {s.property && <div className="small muted">{label('property_categories', s.property.category)} · {location(s.property)} · {area(s.property.total_area, s.property.area_unit)}</div>}
                <div className="row between"><strong>{s.property ? inr(s.property.total_price) : ''}</strong>{rowActions(s)}</div>
              </>
            )} />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1) }} />}
      </div>
      <ConfirmDialog open={!!del} danger title={t('sellers.delete_title')} confirmLabel={t('sellers.delete_title')}
        message={del?.property_count ? t('sellers.delete_with_props', { name: del?.full_name, count: del.property_count }) : t('confirm.delete_named', { name: del?.full_name })}
        onClose={() => setDel(null)} onConfirm={async () => { await api.del(`/sellers/${del.id}`); toast.success(t('sellers.deleted')); reload(true) }} />
      <AdModal open={!!sharer.share} onClose={sharer.close} propertyId={sharer.share} />
    </div>
  )
}

