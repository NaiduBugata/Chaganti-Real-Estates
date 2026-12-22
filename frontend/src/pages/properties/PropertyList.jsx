import { useState } from 'react'
import { Compass, Eye, Funnel, LayoutGrid, List, MapPin, Megaphone, Pencil, Plus, Ruler } from '../../components/ui/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AdModal from '../../components/common/AdModal'
import SellAction from '../../components/deals/SellAction'
import SellModal from '../../components/deals/SellModal'
import useWindowEvent from '../../hooks/useWindowEvent'
import FilterPanel, { FilterChips } from '../../components/common/FilterPanel'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Pagination from '../../components/ui/Pagination'
import RowMenu from '../../components/ui/RowMenu'
import StatusBadge from '../../components/ui/StatusBadge'
import { CATEGORIES, CATEGORY_ICON, propertySummary } from '../../constants/propertyTypes'
import { useMeta } from '../../context/MetaContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { area, inr, location } from '../../utils/format'

const EMPTY = { facing: '', district: '', max_road_distance: '', road_distance_unit: '', road_access: '' }
const SORTS = [['newest', 'newest'], ['oldest', 'oldest'], ['price_high', 'price_desc'], ['price_low', 'price_asc']]
const VIEW_KEY = 'cre.properties.view'
const STATUS_TABS = ['all', 'available', 'scheduled', 'pending_sale', 'under_negotiation', 'sold', 'on_hold', 'withdrawn', 'draft']

/** All of the agent's properties: compact toolbar, advanced filters in a drawer, grid or list view. */
export default function PropertyList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState('')
  const [sort, setSort] = useState('newest')
  const [filters, setFilters] = useState(EMPTY)
  const [drawer, setDrawer] = useState(false)
  const [view, setView] = useState(() => (localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'))
  const [page, setPage] = useState(1)
  const [ad, setAd] = useState(null)
  const [sell, setSell] = useState(null)
  const dq = useDebounce(q)
  const df = useDebounce(filters, 400)
  const dist = df.max_road_distance !== '' && Number(df.max_road_distance) >= 0 ? df.max_road_distance : undefined
  const query = {
    q: dq || undefined, category: category || undefined, property_status: status || undefined, draft: draft === '' ? undefined : draft, sort,
    facing: df.facing || undefined, district: df.district || undefined, road_access: df.road_access || undefined,
    max_road_distance: dist, road_distance_unit: dist !== undefined ? (df.road_distance_unit || 'm') : undefined, page,
  }
  const { data, error, loading, reload } = useFetch(() => api.get('/properties', query), [JSON.stringify(query)])
  const counts = useFetch(() => api.get('/properties/status-counts', { category: category || undefined }), [category])
  useWindowEvent('deals:changed', () => { reload(true); counts.reload(true) })
  const tab = draft === 'true' ? 'draft' : status || (draft === '' ? 'all' : null)
  const pickTab = (k) => { setPage(1); if (k === 'draft') { setStatus(''); setDraft('true') } else { setDraft(''); setStatus(k === 'all' ? '' : k) } }
  const reset = (fn) => (v) => { fn(v); setPage(1) }
  const setF = (f) => { setFilters(f); setPage(1) }
  const active = Object.values(filters).filter(Boolean).length
  const anyFilter = dq || category || status || draft || active
  const pickView = (v) => { setView(v); localStorage.setItem(VIEW_KEY, v) }

  const filterFields = [
    { name: 'facing', label: t('fields.facing'), type: 'directions' },
    { name: 'district', label: t('fields.district') },
    { name: 'road_access', label: t('fields.road_access'), type: 'select', options: options('road_access') },
    { name: 'max_road_distance', label: t('fields.max_road_distance'), type: 'number' },
    { name: 'road_distance_unit', label: t('fields.distance_unit'), type: 'select', options: options('distance_units'), placeholder: label('distance_units', 'm') },
  ]
  const menu = (p) => <RowMenu items={[
    { label: t('actions.view'), icon: Eye, onClick: () => navigate(`/properties/${p.id}`) },
    { label: t('actions.edit'), icon: Pencil, onClick: () => navigate(`/properties/${p.id}/edit`) },
  ]} />
  const facts = (p) => (!p.total_area && !p.road_facings?.length) ? null : (
    <div className="plist-facts">
      {p.total_area ? <span><Ruler />{area(p.total_area, p.area_unit)}</span> : null}
      {p.road_facings?.length ? <span><Compass />{p.road_facings.map((f) => label('facings', f)).join(', ')}</span> : null}
    </div>
  )

  return (
    <div className="stack lg mod-properties">
      <PageHeader title={t('nav.properties')} description={data ? t('properties.total', { count: data.total }) : null}
        actions={<Link className="btn btn-primary" to="/properties/new"><Plus /> {t('properties.add')}</Link>} />
      <div className="card">
        <div className="filter-bar">
          <SearchBar value={q} onChange={reset(setQ)} placeholder={t('properties.search_placeholder')} />
          <select className="select" value={category} onChange={(e) => reset(setCategory)(e.target.value)} aria-label={t('fields.category')}>
            <option value="">{t('properties.all_categories')}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`enums.property_categories.${c}`)}</option>)}
          </select>
          <select className="select" value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label={t('fields.property_status')}>
            <option value="">{t('properties.any_status')}</option>
            {options('property_statuses').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select className="select" value={draft} onChange={(e) => reset(setDraft)(e.target.value)} aria-label={t('properties.completion')}>
            <option value="">{t('properties.complete_and_drafts')}</option>
            <option value="false">{t('properties.complete')}</option>
            <option value="true">{t('properties.drafts')}</option>
          </select>
          <select className="select" value={sort} onChange={(e) => reset(setSort)(e.target.value)} aria-label={t('sort.label')}>
            {SORTS.map(([v, k]) => <option key={v} value={v}>{t(`sort.${k}`)}</option>)}
          </select>
          <button type="button" className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setDrawer(true)}>
            <Funnel /> {t('filters.advanced')}{active ? <span className="filter-count">{active}</span> : null}
          </button>
          <div className="segmented" role="group" aria-label={t('properties.view_mode')} style={{ marginLeft: 'auto' }}>
            <button type="button" className={view === 'grid' ? 'active' : ''} onClick={() => pickView('grid')} aria-label={t('properties.grid_view')} title={t('properties.grid_view')}><LayoutGrid /></button>
            <button type="button" className={view === 'list' ? 'active' : ''} onClick={() => pickView('list')} aria-label={t('properties.list_view')} title={t('properties.list_view')}><List /></button>
          </div>
        </div>
        <div className="status-strip" role="tablist" aria-label={t('fields.property_status')}>
          {STATUS_TABS.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`status-tab ${tab === k ? 'active' : ''}`} onClick={() => pickTab(k)}>
              <span>{k === 'all' ? t('properties.all_properties') : k === 'draft' ? t('properties.drafts') : label('property_statuses', k)}</span>
              <span className="status-tab-n num">{counts.data ? counts.data.counts[k] ?? 0 : '·'}</span>
            </button>
          ))}
        </div>
        <FilterChips fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} />
      </div>
      <FilterPanel open={drawer} onClose={() => setDrawer(false)} fields={filterFields} values={filters} onChange={setF} onClear={() => setF(EMPTY)} />

      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton card rows={4} /> : !data.items.length ? (
        <div className="card"><EmptyState title={anyFilter ? t('properties.no_match') : t('properties.empty_title')} message={anyFilter ? t('states.try_different') : t('properties.empty_list_text')}
          action={anyFilter ? <button className="btn btn-secondary btn-sm" onClick={() => { setQ(''); setCategory(''); setStatus(''); setDraft(''); setF(EMPTY) }}>{t('filters.clear')}</button>
            : <Link className="btn btn-primary" to="/properties/new"><Plus /> {t('properties.add')}</Link>} /></div>
      ) : <>
        {view === 'grid' ? (
          <div className="prop-grid">
            {data.items.map((p) => {
              const Icon = CATEGORY_ICON[p.category]
              const summary = propertySummary(p)
              return (
                <article key={p.id} className="card plist-card">
                  <Link to={`/properties/${p.id}`} className={`plist-thumb ${p.primary_image_url ? '' : 'no-img'}`} aria-label={p.title}>
                    {p.primary_image_url ? <img src={p.primary_image_url} alt="" loading="lazy" /> : Icon && <Icon weight="duotone" />}
                    <div className="thumb-tags">
                      <span className="badge plain">{label('property_categories', p.category)}</span>
                      {p.is_draft && <span className="badge badge-warning plain">{t('status.draft')}</span>}
                    </div>
                  </Link>
                  <div className="plist-body">
                    <div className="row between">
                      <span className="xs muted mono">{p.title && p.title !== p.property_ref ? p.property_ref : ''}</span>
                      <StatusBadge status={p.status} label={label('property_statuses', p.status)} />
                    </div>
                    <Link to={`/properties/${p.id}`} className={`plist-title truncate ${p.title && p.title !== p.property_ref ? '' : 'mono'}`}>{p.title || p.property_ref}</Link>
                    {summary && <div className="xs muted truncate">{summary}</div>}
                    {location(p) && <div className="small muted truncate row" style={{ gap: 4 }}><MapPin size={14} />{location(p)}</div>}
                    {facts(p)}
                    <div className="plist-foot">
                      <span className="price">{inr(p.total_price)}</span>
                      <div className="plist-actions">
                        {!p.is_draft && <button className="btn btn-secondary btn-sm ad-btn" onClick={() => setAd(p.id)} title={t('ads.button')} aria-label={t('ads.button')}><Megaphone /><span className="btn-label">{t('ads.button_short')}</span></button>}
                        <SellAction property={p} onSell={setSell} />
                        {menu(p)}
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="card prop-rows">
            {data.items.map((p) => {
              const Icon = CATEGORY_ICON[p.category]
              return (
                <div key={p.id} className="prow">
                  <Link to={`/properties/${p.id}`} className="prow-thumb" aria-label={p.title}>{p.primary_image_url ? <img src={p.primary_image_url} alt="" loading="lazy" /> : Icon && <Icon weight="duotone" size={24} />}</Link>
                  <div style={{ minWidth: 0 }}>
                    <Link to={`/properties/${p.id}`} className="cell-title truncate" style={{ display: 'block' }}>{p.title}</Link>
                    <div className="xs muted truncate">{p.title !== p.property_ref && <><span className="mono">{p.property_ref}</span> · </>}{label('property_categories', p.category)}{p.is_draft ? ` · ${t('status.draft')}` : ''}</div>
                  </div>
                  <div className="small muted truncate hide-sm">{location(p) || '—'}</div>
                  <div className="hide-sm">{facts(p)}</div>
                  <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                    <span className="price small" style={{ fontSize: '.95rem' }}>{inr(p.total_price)}</span>
                    <span className="hide-sm"><StatusBadge status={p.status} label={label('property_statuses', p.status)} /></span>
                    {!p.is_draft && <button className="icon-btn sm" onClick={() => setAd(p.id)} title={t('ads.button')} aria-label={t('ads.button')}><Megaphone /></button>}
                    <SellAction property={p} onSell={setSell} compact />
                    {menu(p)}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />
      </>}
      <AdModal open={!!ad} onClose={() => setAd(null)} propertyId={ad} />
      <SellModal open={!!sell} property={sell} onClose={() => setSell(null)} onDone={() => { reload(true); counts.reload(true) }} />
    </div>
  )
}
