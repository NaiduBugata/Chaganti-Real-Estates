import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import FormInput from '../forms/FormInput'
import SelectInput from '../forms/SelectInput'
import TextArea from '../forms/TextArea'
import Checkbox from '../forms/Checkbox'
import Modal from '../ui/Modal'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'
import { fromIst, istParts } from '../../utils/format'
import ContactPicker from './ContactPicker'

/**
 * A follow-up is linked through two fields only: Contact Type (buyer / seller) and Select Contact.
 * Older follow-ups linked to a property or to nothing keep that link (shown read-only) until a contact is chosen.
 */
const CONTACT_TYPES = ['buyer', 'seller']
/** "other": a name and mobile typed in by hand, stored on the follow-up only (no buyer/seller record) */
const TYPE_OPTIONS = [...CONTACT_TYPES, 'other']
const MOBILE_RE = /^[6-9]\d{9}$/
const tenDigits = (x) => { let d = String(x || '').replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return d }
/** API field -> form field, for server validation messages */
const SERVER_FIELD = { title: 'title', related_id: 'related', related_type: 'contact_type', contact_name: 'other_name', contact_mobile: 'other_mobile', followup_type: 'followup_type', due_at: 'time', priority: 'priority',
  description: 'description', remind_before: 'remind_before', reminder_minutes: 'reminder_minutes' }
const refresh = () => window.dispatchEvent(new Event('followups:changed'))

/**
 * Create or edit a follow-up. `preset` = { type, id, name, mobile, ref } fills the related record when it is opened
 * from a seller, buyer or property page. Times are picked in IST.
 */
export default function FollowUpModal({ open, onClose, initial, onSaved, preset }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { options } = useMeta()
  const [error, setError] = useState('')
  const { register, handleSubmit, reset, watch, control, setValue, setFocus, clearErrors, setError: setFieldError, formState: { errors, isSubmitting } } = useForm()
  const keep = watch('keep')
  const contactType = watch('contact_type')
  const reminderOn = watch('reminder_enabled')
  const remindBefore = watch('remind_before')

  useEffect(() => {
    if (!open) return
    setError('')
    if (initial) {
      const p = istParts(initial.due_at)
      const rt = initial.related_type || 'none'
      reset({ title: initial.title, contact_type: TYPE_OPTIONS.includes(rt) ? rt : '', followup_type: initial.followup_type || 'call',
        keep: TYPE_OPTIONS.includes(rt) ? null : { type: rt, id: initial.related_id || null, name: initial.related_name, ref: initial.related_ref },
        other_name: rt === 'other' ? initial.related_name || '' : '', other_mobile: rt === 'other' ? initial.related_mobile || '' : '',
        // a buyer/seller that was deleted since must be chosen again
        related: CONTACT_TYPES.includes(rt) && initial.related_id && !initial.related_missing ? { id: initial.related_id, name: initial.related_name, mobile: initial.related_mobile, ref: initial.related_ref } : null,
        date: p.date, time: p.time, priority: initial.priority || 'medium', description: initial.description || '',
        reminder_enabled: !!initial.reminder_enabled, remind_before: initial.remind_before || 'at_time', reminder_minutes: initial.reminder_minutes ?? '',
        notify_in_app: initial.notify_in_app !== false, notify_push: initial.notify_push !== false })
    } else {
      const p = istParts(new Date(Date.now() + 3600000).toISOString())
      const rt = preset?.type || ''
      reset({ title: '', contact_type: CONTACT_TYPES.includes(rt) ? rt : '', followup_type: 'call',
        // opened from a property page: that property stays linked unless a contact is chosen
        keep: rt === 'property' && preset?.id ? { type: 'property', id: preset.id, name: preset.name, ref: preset.ref } : null,
        related: CONTACT_TYPES.includes(rt) && preset?.id ? { id: preset.id, name: preset.name, mobile: preset.mobile, ref: preset.ref } : null,
        other_name: '', other_mobile: '',
        date: p.date, time: p.time, priority: 'medium', description: '', reminder_enabled: true, remind_before: 'at_time', reminder_minutes: '',
        notify_in_app: true, notify_push: true })
    }
  }, [open, initial, preset?.type, preset?.id, reset]) // eslint-disable-line react-hooks/exhaustive-deps -- a re-render (e.g. language switch) must not reset what was typed

  const submit = async (v) => {
    setError('')
    const due = fromIst(v.date, v.time)
    if (!initial && new Date(due) < new Date(Date.now() - 60000)) { setFieldError('time', { message: t('followups.time_in_past') }); setFocus('time'); return }
    const useContact = CONTACT_TYPES.includes(v.contact_type)
    const other = v.contact_type === 'other'
    const relatedType = useContact || other ? v.contact_type : (v.keep?.type || 'none')
    const relatedId = useContact ? v.related?.id || null : (relatedType === 'none' || other ? null : v.keep?.id || null)
    const body = { title: v.title.trim(), related_type: relatedType, related_id: relatedId,
      ...(other ? { contact_name: v.other_name.trim(), contact_mobile: tenDigits(v.other_mobile) } : {}),
      followup_type: v.followup_type, due_at: due, priority: v.priority, description: v.description?.trim() || null,
      reminder_enabled: !!v.reminder_enabled, remind_before: v.remind_before,
      reminder_minutes: v.remind_before === 'custom' && v.reminder_minutes !== '' ? Number(v.reminder_minutes) : null,
      notify_in_app: !!v.notify_in_app, notify_push: !!v.notify_push }
    if (initial) body.status = initial.status
    try {
      const r = initial ? await api.patch(`/follow-ups/${initial.id}`, body) : await api.post('/follow-ups', body)
      toast.success(initial ? t('followups.updated') : t('followups.scheduled'))
      refresh()
      onSaved?.(r.follow_up)
      onClose()
    } catch (e) {
      // keep everything the agent typed; show each server message on its own field (API names -> form fields)
      const general = []
      for (const [field, message] of Object.entries(e?.fieldErrors?.() || {})) {
        const target = SERVER_FIELD[field]
        if (target) setFieldError(target, { type: 'server', message }); else general.push(message)
      }
      setError(general[0] || (e?.fieldErrors && Object.keys(e.fieldErrors()).length ? '' : e?.message) || '')
    }
  }
  const onInvalid = (errs) => { const first = ['title', 'contact_type', 'related', 'other_name', 'other_mobile', 'date', 'time', 'reminder_minutes'].find((k) => errs[k]); if (first && first !== 'related') setFocus(first) }

  return (
    <Modal open={open} onClose={onClose} size="fu" title={initial ? t('followups.edit') : t('followups.new')} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={handleSubmit(submit, onInvalid)} disabled={isSubmitting}>{isSubmitting && <span className="spinner" />}{t('actions.save')}</button>
    </>}>
      <form className="stack fu-form" onSubmit={handleSubmit(submit, onInvalid)} noValidate>
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="fu-grid">
          <FormInput label={t('fields.title')} required autoFocus maxLength={150} error={errors.title?.message}
            {...register('title', { required: t('validation.title_required'), validate: (x) => x.trim().length >= 2 || t('validation.string_too_short', { min_length: 2 }) })} />
          <SelectInput label={t('followups.type')} placeholder={null} options={options('followup_types')} error={errors.followup_type?.message} {...register('followup_type')} />
          <SelectInput label={t('contact.type')} required={!keep} placeholder={t('contact.choose_type')} options={TYPE_OPTIONS.map((c) => ({ value: c, label: t(`contact.types.${c}`) }))}
            error={errors.contact_type?.message}
            {...register('contact_type', { validate: (x) => !!keep || TYPE_OPTIONS.includes(x) || t('contact.type_required'), onChange: () => setValue('related', null) })} />
          {contactType === 'other' ? <>
            <FormInput label={t('contact.other_name')} required maxLength={100} autoComplete="off" error={errors.other_name?.message}
              {...register('other_name', { shouldUnregister: true, validate: (x) => (x || '').trim().length >= 2 || t('contact.other_name_required') })} />
            <FormInput label={t('contact.other_mobile')} required type="tel" inputMode="numeric" maxLength={14} autoComplete="off" error={errors.other_mobile?.message}
              {...register('other_mobile', { shouldUnregister: true, validate: (x) => MOBILE_RE.test(tenDigits(x)) || t('validation.invalid_mobile') })} />
          </> : (
          <Controller name="related" control={control} rules={{ validate: (x) => !CONTACT_TYPES.includes(contactType) || !!x || t('contact.contact_required') }}
            render={({ field }) => <ContactPicker type={contactType} value={field.value} required={!keep || !!contactType} error={errors.related?.message}
              onChange={(c) => { field.onChange(c); if (c) clearErrors('related') }} />} />)}
          {keep && !contactType && <p className="muted small fu-keep fu-span">{keep.type === 'property'
            ? t('contact.keeps_property', { name: [keep.name, keep.ref].filter(Boolean).join(' · ') || t('followups.link_types.property') })
            : t('contact.keeps_general')}</p>}
          <div className="fu-pair">
            <FormInput label={t('followups.date')} type="date" required error={errors.date?.message} {...register('date', { required: t('validation.date_required') })} />
            <FormInput label={t('followups.time')} type="time" required hint={t('followups.ist_hint')} error={errors.time?.message} {...register('time', { required: t('validation.time_required') })} />
          </div>
          <SelectInput label={t('fields.priority')} placeholder={null} options={options('followup_priorities')} error={errors.priority?.message} {...register('priority')} />
          <div className="fu-span">
            <TextArea label={t('fields.description')} rows={2} maxLength={4000} error={errors.description?.message} {...register('description')} />
          </div>
          <div className="fu-reminder fu-span">
            <Checkbox label={t('followups.enable_reminder')} {...register('reminder_enabled')} />
            {reminderOn && <>
              <div className="fu-pair">
                <SelectInput label={t('followups.remind_me')} placeholder={null} options={options('reminder_choices')} error={errors.remind_before?.message} {...register('remind_before')} />
                {remindBefore === 'custom'
                  ? <FormInput label={t('followups.custom_minutes')} type="number" min={0} max={43200} required error={errors.reminder_minutes?.message}
                      {...register('reminder_minutes', { validate: (x) => (remindBefore !== 'custom' || (x !== '' && Number(x) >= 0 && Number(x) <= 43200)) || t('followups.custom_minutes_invalid') })} />
                  : <div />}
              </div>
              <div className="fu-notify">
                <Checkbox label={t('followups.notify_in_app')} {...register('notify_in_app')} />
                <Checkbox label={t('followups.notify_push')} {...register('notify_push')} />
              </div>
            </>}
          </div>
        </div>
      </form>
    </Modal>
  )
}
