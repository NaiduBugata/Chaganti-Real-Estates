import { useEffect, useState } from 'react'
import { CalendarClock, ClipboardList, Home, MessageCircle, Pencil, Plus, Share2, Sparkles, Trash2 } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallButton from '../../components/common/CallButton'
import PageHeader from '../../components/common/PageHeader'
import ShareModal from '../../components/common/ShareModal'
import AdModal from '../../components/common/AdModal'
import { applyServerErrors } from '../../components/forms/serverErrors'
import Avatar from '../../components/ui/Avatar'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton, { PageLoader } from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import StatusBadge from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { area, date, dateTime, inr, location, num2, unitShort } from '../../utils/format'
import { directionsText } from '../../components/forms/DirectionPicker'
import { allUnits, buyerCalc, AREA_UNITS } from '../../utils/calc'
import { displayPhone, whatsappNumber } from '../../utils/phone'
import FollowUpModal from '../../components/followups/FollowUpModal'
import { istDateTime } from '../../utils/format'
import { budgetText } from './BuyerList'
import RequirementFields, { formToRequirement, requirementToForm } from './RequirementFields'
import { useTranslation } from 'react-i18next'
import { stateLabel } from '../../constants/locations'

function RequirementModal({ open, onClose, buyerId, initial, onSaved }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [error, setError] = useState('')
  const { register, handleSubmit, reset, watch, setValue, setError: setFieldError, formState: { errors, isSubmitting } } = useForm()
  useEffect(() => { if (open) { reset(requirementToForm(initial)); setError('') } }, [open, initial, reset])
  const submit = async (v) => {
    try {
      const body = formToRequirement(v)
      if (initial) await api.patch(`/buyers/${buyerId}/requirements/${initial.id}`, body)
      else await api.post(`/buyers/${buyerId}/requirements`, body)
      toast.success(t('buyers.requirement_saved'))
      onSaved()
      onClose()
    } catch (e) { setError(applyServerErrors(e, setFieldError) || '') }
  }
  return (
    <Modal open={open} onClose={onClose} size="xl" title={initial ? t('buyers.edit_requirement') : t('buyers.add_requirement')} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={handleSubmit(submit)} disabled={isSubmitting}>{isSubmitting && <span className="spinner" />}{t('actions.save')}</button>
    </>}>
      {error && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{error}</div>}
      <RequirementFields register={register} watch={watch} setValue={setValue} errors={errors} />
    </Modal>
  )
}

function RequirementCard({ r, label, onEdit, onDelete, onShare }) {
  const { t } = useTranslation()
  const { field, option } = useMeta()
  const loc = [r.village, r.mandal, r.district, stateLabel(r.state)].filter(Boolean).join(', ')
  return (
    <div className="card card-pad stack sm" style={{ boxShadow: 'none' }}>
      <div className="row between">
        <div className="row"><strong>{r.category ? label('property_categories', r.category) : t('buyers.any_category')}</strong>{r.is_primary && <span className="badge badge-primary plain">{t('buyers.primary')}</span>}</div>
        <div className="actions">
          <button className="icon-btn sm" title={t('actions.share')} aria-label={t('actions.share')} onClick={onShare}><Share2 /></button>
          {!r.is_primary && <button className="icon-btn sm" title={t('actions.edit')} aria-label={t('actions.edit')} onClick={onEdit}><Pencil /></button>}
          {!r.is_primary && <button className="icon-btn sm danger" title={t('actions.delete')} aria-label={t('actions.delete')} onClick={onDelete}><Trash2 /></button>}
        </div>
      </div>
      <dl className="dl" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
        <div><dt>{t('fields.location')}</dt><dd>{[loc, ...(r.locations || [])].filter(Boolean).join(', ') || t('common.any')}</dd></div>
        <div><dt>{t('fields.budget')}</dt><dd>{budgetText(r)}{r.budget_flexible ? ` (${t('share.flexible')})` : ''}</dd></div>
        <div><dt>{t('fields.area')}</dt><dd>{r.min_area || r.max_area ? `${r.min_area ? area(r.min_area, r.area_unit) : t('common.any')} – ${r.max_area ? area(r.max_area, r.area_unit) : t('common.any')}` : t('common.any')}</dd></div>
        <div><dt>{t('fields.preferred_facing')}</dt><dd>{directionsText(r.facings, t) || t('enums.facings.any')}</dd></div>
        {r.max_road_distance && <div><dt>{t('fields.max_road_distance')}</dt><dd>{num2(r.max_road_distance)} {t(`distance.short.${r.road_distance_unit || 'km'}`)}</dd></div>}
        {r.expected_price_per_unit && <div><dt>{t('fields.expected_price_per_unit')}</dt><dd>{inr(r.expected_price_per_unit)} / {unitShort(r.price_unit || r.area_unit)}</dd></div>}
        {(() => {
          const c = buyerCalc({ ...r, max_budget: r.max_budget?.rupees, expected_price_per_unit: r.expected_price_per_unit?.rupees })
          return <>
            {c.est_min_budget != null && <div><dt>{t('calc.est_min_budget')}</dt><dd>{inr(c.est_min_budget)}</dd></div>}
            {c.est_max_budget != null && <div><dt>{t('calc.est_max_budget')}</dt><dd>{inr(c.est_max_budget)}</dd></div>}
            {c.max_affordable_area != null && <div><dt>{t('calc.max_affordable_area')}</dt><dd>{num2(c.max_affordable_area)} {unitShort(c.max_affordable_unit)}</dd></div>}
          </>
        })()}
        {(r.min_area || r.max_area) && r.area_unit && <div style={{ gridColumn: '1 / -1' }}><dt>{t('calc.area_in_units')}</dt><dd className="small">
          {[['min_area', r.min_area], ['max_area', r.max_area]].filter(([, x]) => x).map(([k, x]) => { const all = allUnits(x, r.area_unit); return <div key={k}>{t(`fields.${k}`)}: {AREA_UNITS.map((u) => `${num2(all[u])} ${unitShort(u)}`).join(' · ')}</div> })}
        </dd></div>}
        {Object.entries(r.details || {}).map(([k, v]) => <div key={k}><dt>{field(k)}</dt><dd>{typeof v === 'boolean' ? t(v ? 'common.yes' : 'common.no') : typeof v === 'string' ? option(v) : String(v)}</dd></div>)}
      </dl>
      {r.requirements && <p className="small pre-wrap muted">{r.requirements}</p>}
    </div>
  )
}

function Matches({ buyerId, label }) {
  const { t } = useTranslation()
  const crit = (x) => t(`match.${x.replace(/ /g, '_')}`, { defaultValue: x })
  const { data, error, loading, reload } = useFetch(() => api.get(`/buyers/${buyerId}/matches`), [buyerId])
  const [adFor, setAdFor] = useState(null)
  if (loading) return <div className="card-body"><LoadingSkeleton rows={4} /></div>
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data.items.length) return <EmptyState icon={Sparkles} title={t('match.empty')} message={t('match.empty_text')} />
  return (
    <div className="card-body stack sm">
      <p className="small muted">{t('match.summary', { exact: data.items.filter((m) => m.match_type === 'exact').length, partial: data.items.filter((m) => m.match_type === 'partial').length })}</p>
      {data.items.map((m) => (
        <Link key={m.property.id} to={`/properties/${m.property.id}`} className={`prop-card match-${m.match_type}`}>
          <div className="prop-thumb">{m.property.primary_image_url ? <img src={m.property.primary_image_url} alt="" loading="lazy" /> : <Home size={24} />}</div>
          <div className="grow stack sm" style={{ gap: 4 }}>
            <div className="row between top"><strong className="truncate">{m.property.title}</strong><StatusBadge status={m.match_type} label={m.match_type === 'exact' ? t('match.exact') : t('match.partial')} /></div>
            <div className="small muted">{label('property_categories', m.property.category)} · {location(m.property)} · {area(m.property.total_area, m.property.area_unit)}</div>
            {m.comparison && <dl className="match-cmp">
              <dt>{t('calc.property_price')}</dt><dd>{inr(m.comparison.property_price)}</dd>
              {m.comparison.buyer_max_budget && <><dt>{t('calc.buyer_max_budget')}</dt><dd>{inr(m.comparison.buyer_max_budget)}</dd></>}
              {m.comparison.budget_difference && <><dt>{t('calc.budget_difference')}</dt><dd style={{ color: m.comparison.budget_status === 'within' ? 'var(--success)' : 'var(--danger)' }}>{inr(m.comparison.budget_difference)} · {t(`calc.budget_${m.comparison.budget_status}`)}</dd></>}
              {m.comparison.property_area != null && <><dt>{t('calc.property_area')}</dt><dd>{num2(m.comparison.property_area)} {unitShort(m.comparison.area_unit)}</dd></>}
              {(m.comparison.required_min != null || m.comparison.required_max != null) && <><dt>{t('calc.buyer_required_area')}</dt><dd>{m.comparison.required_min != null ? num2(m.comparison.required_min) : t('common.any')} – {m.comparison.required_max != null ? num2(m.comparison.required_max) : t('common.any')} {unitShort(m.comparison.area_unit)}</dd></>}
              {m.comparison.area_difference != null && <><dt>{t('calc.area_difference')}</dt><dd>{num2(m.comparison.area_difference)} {unitShort(m.comparison.area_unit)}</dd></>}
              {m.comparison.property_road_distance_m != null && <><dt>{t('fields.road_distance')}</dt><dd>{num2(m.comparison.property_road_distance_m)} {t('distance.short.m')}</dd></>}
              {m.comparison.facing_matched?.length > 0 && <><dt>{t('calc.facing_matched')}</dt><dd>{directionsText(m.comparison.facing_matched, t)}</dd></>}
              {m.comparison.facing_unmatched?.length > 0 && <><dt>{t('calc.facing_unmatched')}</dt><dd>{directionsText(m.comparison.facing_unmatched, t)}{m.comparison.property_facings?.length ? ` (${t('calc.property_has', { dirs: directionsText(m.comparison.property_facings, t) })})` : ''}</dd></>}
            </dl>}
            <div className="row wrap" style={{ gap: 6 }}>
              <strong style={{ color: 'var(--primary)', marginRight: 6 }}>{inr(m.property.total_price)}</strong>
              {m.matched.map((x) => <span key={x} className="badge badge-success plain">✓ {crit(x)}</span>)}
              {m.missed.map((x) => <span key={x} className="badge badge-muted plain">✕ {crit(x)}</span>)}
              <button type="button" className="btn btn-secondary btn-xs" style={{ marginLeft: 'auto' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAdFor(m.property.id) }}><MessageCircle /> {t('ads.button_short')}</button>
            </div>
          </div>
        </Link>
      ))}
      <AdModal open={!!adFor} propertyId={adFor} onClose={() => setAdFor(null)} />
    </div>
  )
}

export default function BuyerDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { label } = useMeta()
  const [tab, setTab] = useState('requirements')
  const [reqModal, setReqModal] = useState({ open: false, item: null })
  const [delReq, setDelReq] = useState(null)
  const [del, setDel] = useState(false)
  const [fu, setFu] = useState(false)
  const [share, setShare] = useState(null)
  const { data, error, loading, reload } = useFetch(() => api.get(`/buyers/${id}`), [id])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const b = data.buyer
  const wa = whatsappNumber(b.mobile)
  const primary = data.requirements.find((r) => r.is_primary) || data.requirements[0]
  return (
    <div className="stack lg">
      <PageHeader title={b.full_name} crumbs={[{ label: t('nav.buyers'), to: '/buyers' }, { label: b.buyer_ref }]}
        actions={<>
          <CallButton number={b.mobile} name={b.full_name} variant="button" />
          {wa && <a className="btn btn-secondary" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> {t('share.whatsapp')}</a>}
          <button className="btn btn-secondary" onClick={() => setShare({ buyer: b, requirement: primary })}><Share2 /> {t('actions.share')}</button>
          <Link className="btn btn-secondary" to={`/buyers/${id}/edit`}><Pencil /> {t('actions.edit')}</Link>
          <button className="btn btn-danger-outline" onClick={() => setDel(true)}><Trash2 /> {t('actions.delete')}</button>
        </>} />
      <div className="card card-pad">
        <div className="detail-hero" style={{ marginBottom: 20 }}>
          <Avatar name={b.full_name} size="lg" />
          <div className="grow"><div className="hero-line">{displayPhone(b.mobile)}</div>
            <div className="row" style={{ marginTop: 8 }}><StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /><span className="badge badge-muted plain mono">{b.buyer_ref}</span></div></div>
        </div>
        <dl className="dl">
          <div><dt>{t('fields.alt_mobile')}</dt><dd>{b.alt_mobile ? displayPhone(b.alt_mobile) : '—'}</dd></div>
          <div><dt>{t('fields.current_location')}</dt><dd>{b.current_location || '—'}</dd></div>
          <div><dt>{t('fields.purpose')}</dt><dd>{b.purpose ? label('purposes', b.purpose) : '—'}</dd></div>
          <div><dt>{t('fields.payment_preference')}</dt><dd>{b.payment_preference ? label('payment_preferences', b.payment_preference) : '—'}</dd></div>
          <div><dt>{t('fields.timeline')}</dt><dd>{b.timeline ? label('timelines', b.timeline) : '—'}</dd></div>
          <div><dt>{t('fields.next_follow_up')}</dt><dd>{b.next_follow_up ? date(b.next_follow_up) : '—'}</dd></div>
          <div><dt>{t('fields.added_on')}</dt><dd>{date(b.created_at)}</dd></div>
          {b.notes && <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.private_notes')}</dt><dd className="pre-wrap">{b.notes}</dd></div>}
        </dl>
      </div>
      <div className="card">
        <div className="tabs">
          <button className={`tab ${tab === 'requirements' ? 'active' : ''}`} onClick={() => setTab('requirements')}><ClipboardList />{t('buyers.requirements')} ({data.requirements.length})</button>
          <button className={`tab ${tab === 'matches' ? 'active' : ''}`} onClick={() => setTab('matches')}><Sparkles />{t('match.title')}</button>
          <button className={`tab ${tab === 'followups' ? 'active' : ''}`} onClick={() => setTab('followups')}><CalendarClock />{t('nav.followups')} ({data.follow_ups.length})</button>
        </div>
        {tab === 'requirements' && (
          <div className="card-body stack">
            <div className="row end"><button className="btn btn-secondary btn-sm" onClick={() => setReqModal({ open: true, item: null })}><Plus /> {t('buyers.add_requirement')}</button></div>
            {data.requirements.map((r) => <RequirementCard key={r.id} r={r} label={label} onShare={() => setShare({ buyer: b, requirement: r })}
              onEdit={() => setReqModal({ open: true, item: r })} onDelete={() => setDelReq(r)} />)}
          </div>
        )}
        {tab === 'matches' && <Matches buyerId={id} label={label} />}
        {tab === 'followups' && (
          <div>
            <div className="card-body row end" style={{ paddingBottom: 0 }}><button className="btn btn-secondary btn-sm" onClick={() => setFu(true)}><Plus /> {t('followups.add')}</button></div>
            {data.follow_ups.length === 0 ? <div className="card-body small muted">{t('followups.none_for_record')}</div>
              : data.follow_ups.map((f) => <Link key={f.id} to={`/follow-ups?open=${f.id}`} className="list-row"><div className="grow"><div className="small" style={{ fontWeight: 600 }}>{f.title}</div><div className="xs muted">{istDateTime(f.due_at)}</div></div><StatusBadge status={f.overdue ? 'overdue' : f.status} /></Link>)}
          </div>
        )}
      </div>
      <RequirementModal open={reqModal.open} initial={reqModal.item} buyerId={id} onClose={() => setReqModal({ open: false, item: null })} onSaved={() => reload(true)} />
      <ConfirmDialog open={!!delReq} danger title={t('buyers.delete_requirement')} confirmLabel={t('actions.delete')} message={t('buyers.delete_requirement_confirm')} onClose={() => setDelReq(null)}
        onConfirm={async () => { await api.del(`/buyers/${id}/requirements/${delReq.id}`); toast.success(t('buyers.requirement_deleted')); reload(true) }} />
      <ConfirmDialog open={del} danger title={t('buyers.delete_title')} confirmLabel={t('buyers.delete_title')} message={t('buyers.delete_confirm', { name: b.full_name })}
        onClose={() => setDel(false)} onConfirm={async () => { await api.del(`/buyers/${id}`); toast.success(t('buyers.deleted')); navigate('/buyers', { replace: true }) }} />
      <FollowUpModal open={fu} onClose={() => setFu(false)} preset={{ type: 'buyer', id, name: b.full_name, mobile: b.mobile, ref: b.buyer_ref }} onSaved={() => reload(true)} />
      <ShareModal open={!!share} onClose={() => setShare(null)} kind="buyer" data={share} title={t('buyers.share_title')} />
    </div>
  )
}


