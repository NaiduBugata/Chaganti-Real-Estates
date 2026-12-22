import { useState } from 'react'
import { Building2, Megaphone, Share2, Users } from '../../components/ui/icons'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AdModal from '../../components/common/AdModal'
import PageHeader from '../../components/common/PageHeader'
import SearchBar from '../../components/common/SearchBar'
import ShareModal from '../../components/common/ShareModal'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { CATEGORIES, CATEGORY_ICON, propertySummary } from '../../constants/propertyTypes'
import { useMeta } from '../../context/MetaContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { inr, location } from '../../utils/format'
import { budgetText, reqLocation, useShareBuyer } from '../buyers/BuyerList'

/** Properties tab: the agent's own completed properties; each opens the WhatsApp ad generator. */
function PropertiesTab() {
  const { t } = useTranslation()
  const { label } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [ad, setAd] = useState(null)
  const dq = useDebounce(q)
  const query = { q: dq || undefined, category: category || undefined, draft: 'false', page, page_size: 12 }
  const { data, error, loading, reload } = useFetch(() => api.get('/properties', query), [JSON.stringify(query)])
  return (
    <div className="stack">
      <div className="card card-pad stack">
        <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('properties.search_placeholder')} />
        <div className="segmented scroll-x">
          <button type="button" className={!category ? 'active' : ''} onClick={() => { setCategory(''); setPage(1) }}>{t('common.all')}</button>
          {CATEGORIES.map((c) => <button key={c} type="button" className={category === c ? 'active' : ''} onClick={() => { setCategory(c); setPage(1) }}>{t(`enums.property_categories.${c}`)}</button>)}
        </div>
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton card rows={4} /> : !data.items.length ? (
        <EmptyState icon={Building2} title={dq || category ? t('properties.no_match') : t('share_page.no_properties')} action={!dq && !category && <Link className="btn btn-primary btn-sm" to="/properties/new">{t('properties.add')}</Link>} />
      ) : <>
        <div className="grid grid-3">
          {data.items.map((p) => {
            const Icon = CATEGORY_ICON[p.category]
            return (
              <div key={p.id} className="card plist-card">
                <button type="button" className="plist-thumb" onClick={() => setAd(p.id)} aria-label={t('ads.button')}>
                  {p.primary_image_url ? <img src={p.primary_image_url} alt="" loading="lazy" /> : Icon && <Icon />}
                </button>
                <div className="card-pad stack sm">
                  <div className="row wrap"><span className="badge badge-muted plain mono">{p.property_ref}</span><StatusBadge status={p.status} label={label('property_statuses', p.status)} /></div>
                  <div className="cell-title truncate">{p.title}</div>
                  <div className="small muted">{label('property_categories', p.category)}{propertySummary(p) ? ` · ${propertySummary(p)}` : ''}</div>
                  <div className="small muted truncate">{location(p)}</div>
                  <div className="row between"><strong style={{ color: 'var(--primary)' }}>{inr(p.total_price)}</strong><button className="btn btn-primary btn-sm" onClick={() => setAd(p.id)}><Megaphone /> {t('ads.button')}</button></div>
                </div>
              </div>
            )
          })}
        </div>
        <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />
      </>}
      <AdModal open={!!ad} onClose={() => setAd(null)} propertyId={ad} />
    </div>
  )
}

/** Buyer requirements tab: the agent's own buyers; sharing never includes the buyer's contact unless the agent ticks it. */
function BuyersTab() {
  const { t } = useTranslation()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const sharer = useShareBuyer()
  const dq = useDebounce(q)
  const query = { q: dq || undefined, category: category || undefined, page, page_size: 12 }
  const { data, error, loading, reload } = useFetch(() => api.get('/buyers', query), [JSON.stringify(query)])
  return (
    <div className="stack">
      <div className="card card-pad row wrap">
        <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={t('buyers.search_placeholder')} />
        <select className="select" style={{ width: 'auto' }} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} aria-label={t('fields.property_category')}>
          <option value="">{t('buyers.any_category')}</option>
          {options('property_categories').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton card rows={4} /> : !data.items.length ? (
        <EmptyState icon={Users} title={dq || category ? t('buyers.no_match') : t('share_page.no_buyers')} action={!dq && !category && <Link className="btn btn-primary btn-sm" to="/buyers/new">{t('actions.add_buyer')}</Link>} />
      ) : <>
        <div className="grid grid-3">
          {data.items.map((b) => (
            <div key={b.id} className="card card-pad stack sm">
              <div className="row between"><span className="badge badge-muted plain mono">{b.buyer_ref}</span><StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /></div>
              <div className="cell-title truncate">{b.requirement?.category ? label('property_categories', b.requirement.category) : t('buyers.any_category')}</div>
              <div className="small muted truncate">{reqLocation(b.requirement)}</div>
              <div className="row between"><strong>{budgetText(b.requirement)}</strong><button className="btn btn-primary btn-sm" onClick={() => sharer.open(b.id)}><Share2 /> {t('actions.share')}</button></div>
            </div>
          ))}
        </div>
        <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />
      </>}
      <ShareModal open={!!sharer.share} onClose={sharer.close} kind="buyer" data={sharer.share} title={t('buyers.share_title')} />
    </div>
  )
}

export default function Share() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'buyers' ? 'buyers' : 'properties'
  return (
    <div className="stack lg">
      <PageHeader title={t('nav.share')} />
      <div className="tabs card" style={{ padding: '0 8px' }}>
        <button className={`tab ${tab === 'properties' ? 'active' : ''}`} onClick={() => setParams({})}><Building2 />{t('share_page.properties')}</button>
        <button className={`tab ${tab === 'buyers' ? 'active' : ''}`} onClick={() => setParams({ tab: 'buyers' })}><Users />{t('share_page.buyers')}</button>
      </div>
      {tab === 'buyers' ? <BuyersTab /> : <PropertiesTab />}
    </div>
  )
}
