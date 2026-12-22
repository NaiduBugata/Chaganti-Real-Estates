import { useState } from 'react'
import { Building2, CalendarClock, Home, MessageCircle, Pencil, Plus, Share2, Trash2 } from '../../components/ui/icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallButton from '../../components/common/CallButton'
import PageHeader from '../../components/common/PageHeader'
import AdModal from '../../components/common/AdModal'
import { propertySummary } from '../../constants/propertyTypes'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import StatusBadge from '../../components/ui/StatusBadge'
import Avatar from '../../components/ui/Avatar'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { area, date, dateTime, inr, location } from '../../utils/format'
import { displayPhone, whatsappNumber } from '../../utils/phone'
import FollowUpModal from '../../components/followups/FollowUpModal'
import { istDateTime } from '../../utils/format'
import { useShareProperty } from './SellerList'
import { useTranslation } from 'react-i18next'

export function PropertyCard({ p, label }) {
  const { t } = useTranslation()
  return (
    <Link to={`/properties/${p.id}`} className="prop-card">
      <div className="prop-thumb">{p.primary_image_url ? <img src={p.primary_image_url} alt="" loading="lazy" /> : <Home size={26} />}</div>
      <div className="grow stack sm" style={{ gap: 4 }}>
        <div className="row between top"><strong className="truncate">{p.title}</strong><StatusBadge status={p.status} label={label('property_statuses', p.status)} /></div>
        <div className="small muted">{label('property_categories', p.category)} · <span className="mono">{p.property_ref}</span>{p.is_draft && <> · <span className="badge badge-warning plain">{t('status.draft')}</span></>}</div>
        {propertySummary(p) && <div className="xs muted truncate">{propertySummary(p)}</div>}
        <div className="small muted truncate">{location(p)}</div>
        <div className="row between"><span className="small">{area(p.total_area, p.area_unit)}</span><strong style={{ color: 'var(--primary)' }}>{inr(p.total_price)}</strong></div>
      </div>
    </Link>
  )
}

export default function SellerDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { label } = useMeta()
  const [del, setDel] = useState(false)
  const [fu, setFu] = useState(false)
  const sharer = useShareProperty()
  const { data, error, loading, reload } = useFetch(() => api.get(`/sellers/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const s = data.seller
  const wa = whatsappNumber(s.mobile)
  return (
    <div className="stack lg">
      <PageHeader title={s.full_name} crumbs={[{ label: t('nav.sellers'), to: '/sellers' }, { label: s.seller_ref }]}
        actions={<>
          <CallButton number={s.mobile} name={s.full_name} variant="button" />
          {wa && <a className="btn btn-secondary" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> {t('share.whatsapp')}</a>}
          <button className="btn btn-secondary" onClick={() => (data.properties[0] ? sharer.open(data.properties[0].id) : toast.info(t('sellers.add_property_to_share')))}><Share2 /> {t('actions.share')}</button>
          <Link className="btn btn-secondary" to={`/sellers/${id}/edit`}><Pencil /> {t('sellers.edit_seller')}</Link>
          <Link className="btn btn-primary" to={`/sellers/${id}/properties/new`}><Plus /> {t('sellers.add_property')}</Link>
          <button className="btn btn-danger-outline" onClick={() => setDel(true)}><Trash2 /> {t('actions.delete')}</button>
        </>} />
      <div className="card card-pad">
        <div className="detail-hero" style={{ marginBottom: 20 }}>
          <Avatar name={s.full_name} size="lg" />
          <div className="grow"><div className="hero-line">{displayPhone(s.mobile)}</div>
            <div className="row wrap" style={{ marginTop: 8 }}><StatusBadge status={s.status} label={label('seller_statuses', s.status)} /><span className="badge badge-muted plain mono">{s.seller_ref}</span>
              <span className="badge badge-primary plain">{t('sellers.property_count', { count: data.properties.length })}</span></div></div>
        </div>
        <dl className="dl">
          <div><dt>{t('fields.alt_mobile')}</dt><dd>{s.alt_mobile ? displayPhone(s.alt_mobile) : '—'}</dd></div>
          <div><dt>{t('fields.preferred_contact_time')}</dt><dd>{s.preferred_contact_time || '—'}</dd></div>
          <div><dt>{t('fields.reference_source')}</dt><dd>{s.reference_source || '—'}</dd></div>
          <div><dt>{t('fields.added_on')}</dt><dd>{date(s.created_at)}</dd></div>
          <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.address')}</dt><dd>{s.address || '—'}</dd></div>
          {s.notes && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.private_notes')}</dt><dd className="pre-wrap">{s.notes}</dd></div>}
        </dl>
      </div>
      <div className="card">
        <div className="card-header"><span className="section-title"><Building2 />{t('nav.properties')} ({data.properties.length})</span><Link to={`/sellers/${id}/properties/new`} className="btn btn-primary btn-sm"><Plus /> {t('sellers.add_property')}</Link></div>
        {data.properties.length === 0 ? <EmptyState icon={Building2} title={t('properties.empty_title')} message={t('sellers.no_properties_text')} action={<Link to={`/sellers/${id}/properties/new`} className="btn btn-primary btn-sm"><Plus /> {t('sellers.add_property')}</Link>} />
          : <div className="card-body grid grid-2">{data.properties.map((p) => <PropertyCard key={p.id} p={p} label={label} />)}</div>}
      </div>
      <div className="card">
        <div className="card-header"><span className="section-title"><CalendarClock />{t('nav.followups')}</span><button className="btn btn-secondary btn-sm" onClick={() => setFu(true)}><Plus /> {t('actions.add')}</button></div>
        {data.follow_ups.length === 0 ? <div className="card-body muted small">{t('followups.none_for_record')}</div>
          : data.follow_ups.map((f) => <Link key={f.id} to={`/follow-ups?open=${f.id}`} className="list-row"><div className="grow"><div className="small" style={{ fontWeight: 600 }}>{f.title}</div><div className="xs muted">{istDateTime(f.due_at)}</div></div><StatusBadge status={f.overdue ? 'overdue' : f.status} /></Link>)}
      </div>
      <ConfirmDialog open={del} danger title={t('sellers.delete_title')} confirmLabel={t('sellers.delete_title')} onClose={() => setDel(false)}
        message={data.properties.length ? t('sellers.delete_with_props', { name: s.full_name, count: data.properties.length }) : t('confirm.delete_named', { name: s.full_name })}
        onConfirm={async () => { await api.del(`/sellers/${id}`); toast.success(t('sellers.deleted')); navigate('/sellers', { replace: true }) }} />
      <FollowUpModal open={fu} onClose={() => setFu(false)} preset={{ type: 'seller', id, name: s.full_name, mobile: s.mobile, ref: s.seller_ref }} onSaved={() => reload(true)} />
      <AdModal open={!!sharer.share} onClose={sharer.close} propertyId={sharer.share} />
    </div>
  )
}


