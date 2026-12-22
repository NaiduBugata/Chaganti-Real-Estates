import { useState } from 'react'
import { CalendarClock, Download, Eye, Plus, FileClock, FileText, Home, ImageIcon, MapPin, Megaphone, Pencil, Trash2, UserRound } from '../../components/ui/icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallButton from '../../components/common/CallButton'
import DocumentPreview from '../../components/common/DocumentPreview'
import FileUploader from '../../components/common/FileUploader'
import ImageGallery from '../../components/common/ImageGallery'
import PageHeader from '../../components/common/PageHeader'
import AdModal from '../../components/common/AdModal'
import FollowUpModal from '../../components/followups/FollowUpModal'
import { CATEGORY_ICON, propertySummary } from '../../constants/propertyTypes'
import CalcValues from '../../components/property/CalcValues'
import { directionsText } from '../../components/forms/DirectionPicker'
import { savedCalc } from '../../utils/calc'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api, downloadFile, upload } from '../../services/api'
import { area, bytes, date, inr, istDateTime, location, roadDistanceText, unitShort } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'
import SellAction from '../../components/deals/SellAction'
import SellModal from '../../components/deals/SellModal'
import useWindowEvent from '../../hooks/useWindowEvent'

export default function PropertyDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { label, field, option } = useMeta()
  const [del, setDel] = useState(false)
  const [delMedia, setDelMedia] = useState(null)
  const [preview, setPreview] = useState(null)
  const [share, setShare] = useState(false)
  const [fu, setFu] = useState(false)
  const [sell, setSell] = useState(false)
  const fus = useFetch(() => api.get('/follow-ups', { view: 'all', related_id: id, page_size: 10 }), [id])
  const { data, error, loading, reload } = useFetch(() => api.get(`/properties/${id}`), [id])
  useWindowEvent('deals:changed', () => reload(true))
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const p = data.property
  const photos = data.media.filter((m) => m.kind === 'photo')
  const docs = data.media.filter((m) => m.kind === 'document')
  const locPhoto = data.media.find((m) => m.kind === 'location_photo')
  const CatIcon = CATEGORY_ICON[p.category] || Home
  const detailValue = (k, v) => ['building_facing', 'entrance_facing'].includes(k) ? label('facings', v)
    : k === 'floor_areas' ? String(v).split(',').map((x, i) => `${t('calc.floor_n', { n: i + 1 })}: ${x}`).join(' · ') : typeof v === 'boolean' ? t(v ? 'common.yes' : 'common.no')
    : ['apartment_condition', 'bhk', 'rental_period'].includes(k) ? option(v) : k.startsWith('dim_') ? `${v} ${t('ads.ft')}` : String(v)
  const primary = photos.find((m) => m.is_primary) || photos[0]
  const maxPhotos = 20

  const uploadMedia = (kind) => (file, onProgress) => {
    const fd = new FormData()
    fd.append('files', file)
    fd.append('kind', kind)
    return upload(`/properties/${id}/media`, fd, onProgress)
  }
  const setPrimary = async (m) => { try { await api.patch(`/properties/${id}/media/${m.id}`, { is_primary: true }); toast.success(t('media.primary_updated')); reload(true) } catch (e) { toast.error(e) } }
  const replace = async (m, file) => {
    try { await uploadMedia('photo')(file); await api.del(`/properties/${id}/media/${m.id}`); toast.success(t('media.replaced')); reload(true) } catch (e) { toast.error(e) }
  }

  return (
    <div className="stack lg">
      <PageHeader title={p.title} description={p.property_ref} crumbs={[{ label: t('nav.properties'), to: '/properties' }, ...(p.seller ? [{ label: p.seller.full_name, to: `/sellers/${p.seller_id}` }] : []), { label: p.property_ref }]}
        actions={<>
          <button className="btn btn-primary" onClick={() => setShare(true)}><Megaphone /> {t('ads.button')}</button>
          <SellAction property={p} onSell={() => setSell(true)} />
          <Link className="btn btn-secondary" to={`/properties/${id}/edit`}><Pencil /> {t('actions.edit')}</Link>
          <button className="btn btn-danger-outline" onClick={() => setDel(true)}><Trash2 /> {t('actions.delete')}</button>
        </>} />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)' }}>
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ aspectRatio: '16 / 9', background: 'var(--surface-secondary)', display: 'grid', placeItems: 'center' }}>
            {primary ? <img src={primary.url} alt={p.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div className="state"><div className="state-icon"><CatIcon /></div><p className="small">{t('media.no_photos')}</p></div>}
          </div>
        </div>
        <div className="card card-pad stack">
          {p.is_draft && <div className="alert alert-warning"><FileClock /><span className="alert-body small">{t('properties.draft_notice')} <Link to={`/properties/${id}/edit`}>{t('properties.complete_now')}</Link></span></div>}
          <div className="row wrap">{p.is_draft && <span className="badge badge-warning plain">{t('status.draft')}</span>}<StatusBadge status={p.status} label={label('property_statuses', p.status)} /><span className="badge badge-primary plain">{label('property_categories', p.category)}</span><span className="badge badge-muted plain mono">{p.property_ref}</span></div>
          <div>
            <div className="price-tag">{inr(p.total_price)}</div>
            {p.price_per_unit && <div className="small muted">{t('properties.price_per', { price: inr(p.price_per_unit), unit: unitShort(p.price_unit) })} · {area(p.total_area, p.area_unit)}</div>}
            <div className="small muted">{p.negotiable ? t('properties.negotiable') : t('properties.fixed_price')}</div>
          </div>
          <div className="row top"><MapPin size={17} className="muted" style={{ marginTop: 2 }} /><div className="small">{location(p)}{p.landmark && <div className="muted">{t('properties.near', { landmark: p.landmark })}</div>}{p.map_url && <a href={p.map_url} target="_blank" rel="noopener noreferrer">{t('properties.open_map')}</a>}</div></div>
          <div className="divider" />
          {!p.seller && <div className="small muted">{t('properties.no_seller')} <Link to={`/properties/${id}/edit`}>{t('properties.link_seller')}</Link></div>}
          {p.seller && (
            <div className="row">
              <div className="list-icon"><UserRound /></div>
              <div className="grow"><Link to={`/sellers/${p.seller.id}`} style={{ fontWeight: 600 }}>{p.seller.full_name}</Link><div className="xs muted">{displayPhone(p.seller.mobile)}</div></div>
              <CallButton number={p.seller.mobile} name={p.seller.full_name} />
            </div>
          )}
        </div>
      </div>
      <style>{`@media (max-width: 960px){ .stack > .grid[style] { grid-template-columns: 1fr !important; } }`}</style>

      <div className="card card-pad">
        <h3 style={{ marginBottom: 16 }}>{t('properties.details')}</h3>
        <dl className="dl">
          <div><dt>{t('ads.rows.property_id')}</dt><dd className="mono">{p.property_ref}</dd></div>
          <div><dt>{t('fields.property_category')}</dt><dd>{label('property_categories', p.category)}</dd></div>
          {p.total_area && <div><dt>{t(`properties.area_label.${p.category}`)}</dt><dd>{area(p.total_area, p.area_unit)}{p.category === 'open_plot' && <span className={`badge plain ${p.area_basis === 'verified' ? 'badge-success' : 'badge-muted'}`} style={{ marginLeft: 6 }}>{t(p.area_basis === 'verified' ? 'properties.verified' : 'ads.estimated')}</span>}</dd></div>}
          {p.category !== 'apartment' && <div><dt>{t('fields.road_facing')}</dt><dd>{directionsText(p.road_facings, t) || (p.road_facings?.[0] ? label('facings', p.road_facings[0]) : '—')}</dd></div>}
          {Object.entries(p.details).filter(([k]) => k !== 'negotiation_notes').map(([k, v]) => <div key={k}><dt>{field(k)}</dt><dd>{detailValue(k, v)}</dd></div>)}
          {roadDistanceText(p, t) && <div><dt>{t('fields.road_distance')}</dt><dd>{roadDistanceText(p, t)}</dd></div>}
          <div><dt>{t('fields.listed_on')}</dt><dd>{date(p.created_at)}</dd></div>
          {p.address && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.address')}</dt><dd>{p.address}</dd></div>}
          {p.details.negotiation_notes && <div style={{ gridColumn: '1 / -1' }}><dt>{field('negotiation_notes')}</dt><dd className="pre-wrap">{p.details.negotiation_notes}</dd></div>}
          {p.description && <div style={{ gridColumn: '1 / -1' }}><dt>{t(p.category === 'commercial_building' ? 'fields.comments' : 'fields.additional_notes')}</dt><dd className="pre-wrap">{p.description}</dd></div>}
          {p.notes && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.private_notes')}</dt><dd className="pre-wrap">{p.notes}</dd></div>}
        </dl>
        <div className="form-grid" style={{ marginTop: 14 }}><CalcValues category={p.category} calc={savedCalc(p)} /></div>
      </div>

      <div className="card">
        <div className="card-header"><span className="section-title"><ImageIcon />{t('media.photos')} ({photos.length}/{maxPhotos})</span></div>
        <div className="card-body stack">
          {photos.length > 0 && <ImageGallery items={photos} onSetPrimary={setPrimary} onDelete={setDelMedia} onReplace={replace} />}
          <FileUploader uploadFn={uploadMedia('photo')} onUploaded={() => reload(true)} disabled={photos.length >= maxPhotos}
            label={t('media.drop_photos')} hint={t('media.photo_hint', { count: maxPhotos - photos.length })} />
        </div>
      </div>

      {p.category === 'house_villa' && (
        <div className="card">
          <div className="card-header"><span className="section-title"><MapPin />{t('media.location_photo')}</span></div>
          <div className="card-body stack">
            {locPhoto && <ImageGallery items={[locPhoto]} onDelete={setDelMedia} />}
            <FileUploader multiple={false} maxFiles={1} uploadFn={uploadMedia('location_photo')} onUploaded={() => reload(true)}
              label={locPhoto ? t('media.replace_location_photo') : t('media.add_location_photo')} hint={t('media.location_photo_hint')} />
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header"><span className="section-title"><FileText />{t('media.documents')} ({docs.length})</span></div>
        {docs.map((d) => (
          <div key={d.id} className="list-row">
            <div className="list-icon"><FileText /></div>
            <div className="grow"><div className="small truncate" style={{ fontWeight: 600 }}>{d.filename}</div><div className="xs muted">{bytes(d.size)} · {date(d.created_at)}</div></div>
            <button className="icon-btn sm" title={t('documents.preview')} aria-label={t('documents.preview')} onClick={() => setPreview(d)}><Eye /></button>
            <button className="icon-btn sm" title={t('actions.download')} aria-label={t('actions.download')} onClick={() => downloadFile(`${d.url}?download=true`, d.filename).catch(toast.error)}><Download /></button>
            <button className="icon-btn sm danger" title={t('actions.delete')} aria-label={t('actions.delete')} onClick={() => setDelMedia(d)}><Trash2 /></button>
          </div>
        ))}
        <div className="card-body">
          <FileUploader accept="application/pdf,image/jpeg,image/png" maxSizeMB={25} compress={false} uploadFn={uploadMedia('document')} onUploaded={() => reload(true)}
            label={t('media.upload_documents')} hint={t('media.document_hint')} />
        </div>
      </div>

      <div className="card">
        <div className="card-header"><span className="section-title"><CalendarClock />{t('nav.followups')}</span><button className="btn btn-secondary btn-sm" onClick={() => setFu(true)}><Plus /> {t('followups.add')}</button></div>
        {!fus.data || fus.data.items.length === 0 ? <div className="card-body muted small">{t('followups.none_for_record')}</div>
          : fus.data.items.map((f) => <Link key={f.id} to={`/follow-ups?open=${f.id}`} className="list-row"><div className="grow"><div className="small" style={{ fontWeight: 600 }}>{f.title}</div><div className="xs muted">{istDateTime(f.due_at)}</div></div><StatusBadge status={f.overdue ? 'overdue' : f.status} /></Link>)}
      </div>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.filename} size="xl">
        {preview && <DocumentPreview url={preview.url} contentType={preview.content_type} title={preview.filename} />}
      </Modal>
      <ConfirmDialog open={!!delMedia} danger title={t('media.remove_file')} confirmLabel={t('media.remove')} message={t('media.remove_confirm', { name: delMedia?.filename })}
        onClose={() => setDelMedia(null)} onConfirm={async () => { await api.del(`/properties/${id}/media/${delMedia.id}`); toast.success(t('media.removed')); reload(true) }} />
      <ConfirmDialog open={del} danger title={t('properties.delete_title')} confirmLabel={t('properties.delete_title')} message={t('properties.delete_confirm', { name: p.title })}
        onClose={() => setDel(false)} onConfirm={async () => { await api.del(`/properties/${id}`); toast.success(t('properties.deleted')); navigate(p.seller_id ? `/sellers/${p.seller_id}` : '/properties', { replace: true }) }} />
      <AdModal open={share} onClose={() => setShare(false)} propertyId={id} />
      <FollowUpModal open={fu} onClose={() => setFu(false)} preset={{ type: 'property', id, name: p.title, ref: p.property_ref, mobile: p.seller?.mobile }} onSaved={() => fus.reload(true)} />
      <SellModal open={sell} property={p} onClose={() => setSell(false)} onDone={() => reload(true)} />
    </div>
  )
}


