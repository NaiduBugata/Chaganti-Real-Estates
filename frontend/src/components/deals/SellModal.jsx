import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { CalendarClock, ClipboardList, Handshake, IndianRupee, Lightning, UserPlus, UserRound, Users } from '../ui/icons'
import Modal from '../ui/Modal'
import FormInput from '../forms/FormInput'
import TextArea from '../forms/TextArea'
import ContactPicker from '../followups/ContactPicker'
import { applyServerErrors } from '../forms/serverErrors'
import { BuyerFields, buyerBody } from '../../pages/buyers/BuyerForm'
import RequirementFields from '../../pages/buyers/RequirementFields'
import { useToast } from '../../context/ToastContext'
import { useMeta } from '../../context/MetaContext'
import { api } from '../../services/api'
import { fromIst, inr, istParts, location } from '../../utils/format'
import { displayPhone } from '../../utils/phone'

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`)

/** The buyer requirement prefilled from the property being sold (the agent can change any of it). */
function requirementFrom(p) {
  return {
    category: p.category || '', state: p.state || '', district: p.district || '', mandal: p.mandal || '', village: p.village || '',
    max_budget: p.total_price?.rupees ?? '', max_area: p.total_area ?? '', area_unit: p.area_unit || '',
    facings: p.road_facings?.length ? p.road_facings : (p.facing ? [p.facing] : []), details: {}, budget_flexible: false, road_distance_unit: 'km',
  }
}

/**
 * Sell: Immediate Sale (closed now; the sale time comes from the server) or Schedule Sale (future IST date and time,
 * reminders a week before, a day before and at the time). The buyer is an existing buyer of this agent or a new one,
 * saved to Buyers when the deal is confirmed.
 */
export default function SellModal({ open, onClose, property, onDone }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { label } = useMeta()
  const [type, setType] = useState(null)
  const [mode, setMode] = useState('existing')
  const [buyer, setBuyer] = useState(null)
  const [buyerErr, setBuyerErr] = useState('')
  const [error, setError] = useState('')
  const [dupBuyer, setDupBuyer] = useState(null)
  const requestId = useRef(newId())
  const form = useForm({ shouldFocusError: true })
  const { register, handleSubmit, reset, watch, setValue, setError: setFieldError, setFocus, formState: { errors, isSubmitting } } = form

  useEffect(() => {
    if (!open || !property) return
    requestId.current = newId()
    setType(null); setMode('existing'); setBuyer(null); setBuyerErr(''); setError(''); setDupBuyer(null)
    const soon = istParts(new Date(Date.now() + 24 * 3600 * 1000).toISOString())
    reset({ price: property.total_price?.rupees ?? '', remarks: '', date: soon.date, time: '11:00',
      buyer: { status: 'new', requirement: requirementFrom(property) } })
  }, [open, property?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- reopen resets; a re-render must not clear what was typed

  if (!property) return null
  const today = istParts().date

  const submit = async (v) => {
    setError(''); setBuyerErr(''); setDupBuyer(null)
    const body = { request_id: requestId.current, property_id: property.id, sale_type: type, price: String(v.price).trim(),
      remarks: v.remarks?.trim() || null, buyer_mode: mode }
    if (type === 'scheduled') {
      const at = fromIst(v.date, v.time)
      if (new Date(at) <= new Date()) { setFieldError('time', { message: t('deals.future_only') }); setFocus('time'); return }
      body.scheduled_at = at
    }
    if (mode === 'existing') {
      if (!buyer) { setBuyerErr(t('deals.choose_buyer')); return }
      body.buyer_id = buyer.id
    } else body.buyer = buyerBody(v.buyer)
    try {
      const { deal } = await api.post('/deals', body)
      toast.success(type === 'immediate' ? t('deals.sold_toast', { ref: property.property_ref }) : t('deals.scheduled_toast', { ref: property.property_ref }))
      window.dispatchEvent(new Event('deals:changed'))
      window.dispatchEvent(new Event('notifications:refresh'))
      onDone?.(deal)
      onClose()
    } catch (e) {
      if (e.code === 'BUYER_EXISTS') { setDupBuyer(e.params); return }
      if (e.code === 'SCHEDULE_IN_PAST') { setFieldError('time', { message: t('deals.future_only') }); return }
      if (e.code === 'PRICE_REQUIRED') { setFieldError('price', { message: t('deals.price_required') }); return }
      setError(applyServerErrors(e, setFieldError) || '')
    }
  }

  const useExisting = () => {
    setMode('existing')
    setBuyer({ id: dupBuyer.buyer_id, name: dupBuyer.name, ref: dupBuyer.ref, mobile: watch('buyer.mobile') })
    setDupBuyer(null)
  }

  const head = (
    <div className="sell-prop">
      {property.title !== property.property_ref && <span className="mono xs muted">{property.property_ref}</span>}
      <strong className="truncate">{property.title || property.property_ref}</strong>
      <span className="xs muted truncate">{label('property_categories', property.category)} · {location(property) || '—'}{property.total_price ? ` · ${inr(property.total_price)}` : ''}</span>
    </div>
  )

  return (
    <Modal open={open} onClose={onClose} size="sell" closeOnBackdrop={false}
      title={<span className="row" style={{ gap: 8 }}><Handshake size={20} />{type ? t(`deals.types.${type}`) : t('deals.sell')}</span>}
      footer={type ? <>
        <button type="button" className="btn btn-ghost" onClick={() => setType(null)}>{t('actions.back')}</button>
        <button type="submit" form="sell-form" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <Handshake />} {type === 'immediate' ? t('deals.confirm_sale') : t('deals.confirm_schedule')}</button>
      </> : null}>
      {head}
      {!type ? (
        <div className="sell-types">
          <button type="button" className="sell-type" onClick={() => setType('immediate')}>
            <Lightning size={26} /><span><strong>{t('deals.types.immediate')}</strong><span className="small muted">{t('deals.immediate_hint')}</span></span>
          </button>
          <button type="button" className="sell-type" onClick={() => setType('scheduled')}>
            <CalendarClock size={26} /><span><strong>{t('deals.types.scheduled')}</strong><span className="small muted">{t('deals.scheduled_hint')}</span></span>
          </button>
        </div>
      ) : (
        <form id="sell-form" className="stack" onSubmit={handleSubmit(submit)} noValidate>
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="form-grid cols-3">
            {type === 'scheduled' && <>
              <FormInput label={t('deals.sale_date')} type="date" min={today} required error={errors.date?.message} {...register('date', { required: t('validation.date_required') })} />
              <FormInput label={t('deals.sale_time')} type="time" required hint={t('followups.ist_hint')} error={errors.time?.message} {...register('time', { required: t('validation.time_required') })} />
            </>}
            <FormInput label={type === 'immediate' ? t('deals.final_price') : t('deals.agreed_price')} required inputMode="decimal" icon={IndianRupee} error={errors.price?.message}
              {...register('price', { required: t('deals.price_required'), validate: (x) => Number(String(x).replace(/,/g, '')) > 0 || t('deals.price_required') })} />
          </div>
          {type === 'immediate' && <p className="xs muted" style={{ margin: 0 }}>{t('deals.immediate_time_note')}</p>}
          {type === 'scheduled' && <p className="xs muted" style={{ margin: 0 }}>{t('deals.reminders_note')}</p>}
          <TextArea label={t('deals.remarks')} rows={2} maxLength={1000} {...register('remarks')} />

          <div className="field">
            <span className="label">{t('deals.buyer')}<span className="req">*</span></span>
            <div className="segmented sell-mode" role="group">
              <button type="button" className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')}><Users /> {t('deals.existing_buyer')}</button>
              <button type="button" className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}><UserPlus /> {t('deals.new_buyer')}</button>
            </div>
          </div>
          {dupBuyer && (
            <div className="alert alert-warning">
              <span className="alert-body small">{t('deals.buyer_exists', { name: dupBuyer.name, ref: dupBuyer.ref })}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={useExisting}>{t('deals.use_this_buyer')}</button>
            </div>
          )}
          {mode === 'existing' ? (
            <div className="sell-existing">
              <ContactPicker type="buyer" value={buyer} onChange={(b) => { setBuyer(b); setBuyerErr('') }} error={buyerErr} required />
              {buyer && (
                <div className="sell-buyer">
                  <UserRound size={20} />
                  <div><strong>{buyer.name}</strong><div className="xs muted num">{buyer.mobile ? displayPhone(buyer.mobile) : '—'}{buyer.ref ? ` · ${buyer.ref}` : ''}</div></div>
                </div>
              )}
            </div>
          ) : (
            <div className="stack">
              <BuyerFields register={register} errors={errors} p="buyer." />
              <div className="form-section-lite">
                <h4 className="row" style={{ gap: 6 }}><ClipboardList size={18} />{t('buyers.primary_requirement')}</h4>
                <p className="xs muted">{t('deals.requirement_prefilled')}</p>
                <RequirementFields register={register} watch={watch} setValue={setValue} errors={errors} p="buyer.requirement." />
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  )
}
