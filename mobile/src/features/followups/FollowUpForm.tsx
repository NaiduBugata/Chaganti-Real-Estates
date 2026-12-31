import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button, T } from '../../components/ui'
import { CheckRow, DateTimeField, FSelect, FText, FormSection, Pair, SelectField } from '../../components/forms'
import { ErrorState, Loading, Notice, useToast } from '../../components/feedback'
import ContactPicker from '../../components/ContactPicker'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { useInvalidate, useUnsavedGuard } from '../../hooks/data'
import { FloatingCalculator } from '../calculator/CalculatorContext'
import { api } from '../../services/api'
import { space } from '../../theme/tokens'

/* Same fields, linking rules and request body as the web follow-up form (components/followups/FollowUpModal.jsx). */
const CONTACT_TYPES = ['buyer', 'seller']
/** "other": a name and mobile typed in by hand, stored on the follow-up only (no buyer/seller record) */
const TYPE_OPTIONS = [...CONTACT_TYPES, 'other']
const tenDigits = (x: any) => { let d = String(x || '').replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return d }
const SERVER_FIELD: Record<string, string> = { title: 'title', related_id: 'related', related_type: 'contact_type', contact_name: 'other_name', contact_mobile: 'other_mobile', followup_type: 'followup_type', due_at: 'due', priority: 'priority',
  description: 'description', remind_before: 'remind_before', reminder_minutes: 'reminder_minutes' }

export type Preset = { type?: string; id?: string; name?: string; mobile?: string; ref?: string }

export default function FollowUpForm({ id, preset }: { id?: string; preset?: Preset }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { options } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const insets = useSafeAreaInsets()
  const [initial, setInitial] = useState<any>(null)
  const [loading, setLoading] = useState(!!id)
  const [loadError, setLoadError] = useState<any>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saved = useRef(false)
  const form = useForm<any>({
    defaultValues: (() => {
      const rt = preset?.type || ''
      return {
        title: '', contact_type: CONTACT_TYPES.includes(rt) ? rt : '', followup_type: 'call', other_name: '', other_mobile: '',
        keep: rt === 'property' && preset?.id ? { type: 'property', id: preset.id, name: preset.name, ref: preset.ref } : null,
        related: CONTACT_TYPES.includes(rt) && preset?.id ? { id: preset.id, name: preset.name || '', mobile: preset.mobile, ref: preset.ref } : null,
        due: new Date(Date.now() + 3600000).toISOString(), priority: 'medium', description: '', reminder_enabled: true, remind_before: 'at_time', reminder_minutes: '',
        notify_in_app: true, notify_push: true,
      }
    })(),
  })
  const { control, watch, setValue, setError: setFieldError, clearErrors, reset, formState } = form
  const allowLeave = useUnsavedGuard(formState.isDirty && !saved.current && !busy)
  useEffect(() => {
    if (!id) return
    api.get(`/follow-ups/${id}`).then(({ follow_up: f }) => {
      setInitial(f)
      const rt = f.related_type || 'none'
      reset({
        title: f.title, contact_type: TYPE_OPTIONS.includes(rt) ? rt : '', followup_type: f.followup_type || 'call',
        other_name: rt === 'other' ? f.related_name || '' : '', other_mobile: rt === 'other' ? f.related_mobile || '' : '',
        keep: TYPE_OPTIONS.includes(rt) ? null : { type: rt, id: f.related_id || null, name: f.related_name, ref: f.related_ref },
        related: CONTACT_TYPES.includes(rt) && f.related_id && !f.related_missing ? { id: f.related_id, name: f.related_name, mobile: f.related_mobile, ref: f.related_ref } : null,
        due: f.due_at, priority: f.priority || 'medium', description: f.description || '',
        reminder_enabled: !!f.reminder_enabled, remind_before: f.remind_before || 'at_time', reminder_minutes: f.reminder_minutes == null ? '' : String(f.reminder_minutes),
        notify_in_app: f.notify_in_app !== false, notify_push: f.notify_push !== false,
      })
    }).catch(setLoadError).finally(() => setLoading(false))
  }, [id, reset])
  const keep = watch('keep')
  const contactType = watch('contact_type')
  const reminderOn = watch('reminder_enabled')
  const remindBefore = watch('remind_before')
  if (loading) return <Loading />
  if (loadError) return <ErrorState error={loadError} />

  const submit = async () => {
    if (busy) return
    setError(''); clearErrors()
    const v = form.getValues()
    const errs: Record<string, string> = {}
    const title = String(v.title || '').trim()
    if (!title) errs.title = t('validation.title_required')
    else if (title.length < 2) errs.title = t('validation.string_too_short', { min_length: 2 })
    if (!keep && !TYPE_OPTIONS.includes(v.contact_type)) errs.contact_type = t('contact.type_required')
    if (CONTACT_TYPES.includes(v.contact_type) && !v.related) errs.related = t('contact.contact_required')
    const other = v.contact_type === 'other'
    if (other && String(v.other_name || '').trim().length < 2) errs.other_name = t('contact.other_name_required')
    if (other && !/^[6-9]\d{9}$/.test(tenDigits(v.other_mobile))) errs.other_mobile = t('validation.invalid_mobile')
    if (!v.due) errs.due = t('validation.datetime_required')
    else if (!id && new Date(v.due) < new Date(Date.now() - 60000)) errs.due = t('followups.time_in_past')
    if (v.reminder_enabled && v.remind_before === 'custom' && !(v.reminder_minutes !== '' && Number(v.reminder_minutes) >= 0 && Number(v.reminder_minutes) <= 43200)) errs.reminder_minutes = t('followups.custom_minutes_invalid')
    if (Object.keys(errs).length) { Object.entries(errs).forEach(([k, m]) => setFieldError(k, { message: m })); setError(t('validation.check_fields')); return }
    const useContact = CONTACT_TYPES.includes(v.contact_type)
    const relatedType = useContact || other ? v.contact_type : (v.keep?.type || 'none')
    const relatedId = useContact ? v.related?.id || null : (relatedType === 'none' || other ? null : v.keep?.id || null)
    const body: any = {
      title, related_type: relatedType, related_id: relatedId,
      ...(other ? { contact_name: String(v.other_name).trim(), contact_mobile: tenDigits(v.other_mobile) } : {}), followup_type: v.followup_type, due_at: v.due, priority: v.priority,
      description: v.description?.trim() || null, reminder_enabled: !!v.reminder_enabled, remind_before: v.remind_before,
      reminder_minutes: v.remind_before === 'custom' && v.reminder_minutes !== '' ? Number(v.reminder_minutes) : null,
      notify_in_app: !!v.notify_in_app, notify_push: !!v.notify_push,
    }
    if (initial) body.status = initial.status
    setBusy(true)
    try {
      if (id) await api.patch(`/follow-ups/${id}`, body)
      else await api.post('/follow-ups', body)
      saved.current = true
      allowLeave()
      toast.success(id ? t('followups.updated') : t('followups.scheduled'))
      await invalidate('follow-ups', 'follow-up', 'notifications', 'dashboard', 'buyer', 'seller', 'property')
      router.back()
    } catch (e: any) {
      const general: string[] = []
      for (const [field, message] of Object.entries(e?.fieldErrors?.() || {})) {
        const target = SERVER_FIELD[field]
        if (target) setFieldError(target, { message: message as string }); else general.push(message as string)
      }
      setError(general[0] || e?.message || '')
    } finally { setBusy(false) }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 150 }}>
        {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
        <FormSection title={id ? t('followups.edit') : t('followups.new')}>
          <FText control={control} name="title" label={t('fields.title')} required maxLength={150} />
          <FSelect control={control} name="followup_type" label={t('followups.type')} options={options('followup_types')} />
          <Controller control={control} name="contact_type" render={({ field, fieldState }) => (
            <SelectField label={t('contact.type')} required={!keep} placeholder={t('contact.choose_type')} value={field.value} error={fieldState.error?.message}
              options={TYPE_OPTIONS.map((k) => ({ value: k, label: t(`contact.types.${k}`) }))}
              onChange={(x) => { field.onChange(x); setValue('related', null, { shouldDirty: true }); clearErrors('contact_type') }} />
          )} />
          {contactType === 'other' ? (
            <>
              <FText control={control} name="other_name" label={t('contact.other_name')} required maxLength={100} />
              <FText control={control} name="other_mobile" label={t('contact.other_mobile')} required keyboardType="phone-pad" maxLength={14} />
            </>
          ) : contactType ? (
            <Controller control={control} name="related" render={({ field, fieldState }) => (
              <ContactPicker type={contactType} value={field.value} required error={fieldState.error?.message} onChange={(x) => { field.onChange(x); if (x) clearErrors('related') }} />
            )} />
          ) : null}
          {keep && !contactType ? (
            <T variant="small" muted>{keep.type === 'property'
              ? t('contact.keeps_property', { name: [keep.name, keep.ref].filter(Boolean).join(' · ') || t('followups.link_types.property') })
              : t('contact.keeps_general')}</T>
          ) : null}
          <Controller control={control} name="due" render={({ field, fieldState }) => (
            <View style={{ gap: 4 }}>
              <DateTimeField label={`${t('followups.date')} · ${t('followups.time')}`} required value={field.value} onChange={field.onChange} error={fieldState.error?.message} minimumNow={!id} />
              <T variant="xs" muted>{t('followups.ist_hint')}</T>
            </View>
          )} />
          <FSelect control={control} name="priority" label={t('fields.priority')} options={options('followup_priorities')} />
          <FText control={control} name="description" label={t('fields.description')} multiline maxLength={4000} />
          <Controller control={control} name="reminder_enabled" render={({ field }) => <CheckRow label={t('followups.enable_reminder')} checked={!!field.value} onChange={field.onChange} />} />
          {reminderOn ? (
            <>
              <Pair>
                <FSelect control={control} name="remind_before" label={t('followups.remind_me')} options={options('reminder_choices')} />
                {remindBefore === 'custom' ? <FText control={control} name="reminder_minutes" label={t('followups.custom_minutes')} required keyboardType="number-pad" /> : <View style={{ flex: 1 }} />}
              </Pair>
              <Controller control={control} name="notify_in_app" render={({ field }) => <CheckRow label={t('followups.notify_in_app')} checked={!!field.value} onChange={field.onChange} />} />
              <Controller control={control} name="notify_push" render={({ field }) => <CheckRow label={t('followups.notify_push')} checked={!!field.value} onChange={field.onChange} />} />
              <T variant="xs" muted>{t('mobile.in_app_only')}</T>
            </>
          ) : null}
        </FormSection>
      </KeyboardAwareScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.md), backgroundColor: c.tabBar, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button block icon="save-outline" title={t('actions.save')} loading={busy} onPress={submit} />
      </View>
      <FloatingCalculator lift={64 + Math.max(insets.bottom, space.md) - insets.bottom} />
    </View>
  )
}
