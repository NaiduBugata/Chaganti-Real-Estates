import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { Button, Card, Row, T } from '../../components/ui'
import { DateTimeField, FormSection, FText, Segmented } from '../../components/forms'
import { Notice, useToast } from '../../components/feedback'
import ContactPicker, { type Contact } from '../../components/ContactPicker'
import { BuyerFields, RequirementFields, applyErrors, buyerBody, serverErrors, validateBuyer } from '../buyers/BuyerFields'
import { api } from '../../services/api'
import { useInvalidate } from '../../hooks/data'
import { inr, location } from '../../utils/format'
import { radius, space } from '../../theme/tokens'

const newId = () => `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`

/** The buyer requirement prefilled from the property being sold (same as the web app). */
function requirementFrom(p: any) {
  return {
    category: p.category || '', state: p.state || '', district: p.district || '', mandal: p.mandal || '', village: p.village || '',
    max_budget: p.total_price?.rupees ?? '', max_area: p.total_area != null ? String(p.total_area) : '', area_unit: p.area_unit || '',
    facings: p.road_facings?.length ? p.road_facings : (p.facing ? [p.facing] : []), details: {}, budget_flexible: false,
  }
}

/**
 * Sell: Immediate Sale or Schedule Sale (future IST time; the backend sends the reminders a week before, a day before
 * and at the time). One request id per opening, so a double tap or a retry can never create two deals.
 */
export default function SellSheet({ property, onClose }: { property: any | null; onClose: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [type, setType] = useState<null | 'immediate' | 'scheduled'>(null)
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [buyer, setBuyer] = useState<Contact | null>(null)
  const [buyerErr, setBuyerErr] = useState('')
  const [error, setError] = useState('')
  const [dup, setDup] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const requestId = useRef(newId())
  const form = useForm<any>({ defaultValues: {} })

  useEffect(() => {
    if (!property) return
    requestId.current = newId()
    setType(null); setMode('existing'); setBuyer(null); setBuyerErr(''); setError(''); setDup(null); setBusy(false)
    form.reset({ price: property.total_price?.rupees ?? '', remarks: '', scheduled_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      buyer: { status: 'new', requirement: requirementFrom(property) } })
  }, [property?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!property) return null

  const submit = async () => {
    if (busy) return
    setError(''); setBuyerErr(''); setDup(null)
    const v = form.getValues()
    const errs: Record<string, string> = {}
    if (!(Number(String(v.price ?? '').replace(/,/g, '')) > 0)) errs.price = t('deals.price_required')
    if (type === 'scheduled' && (!v.scheduled_at || new Date(v.scheduled_at) <= new Date())) errs.scheduled_at = t('deals.future_only')
    if (mode === 'new') Object.assign(errs, validateBuyer(v.buyer || {}, t, 'buyer.'))
    if (mode === 'existing' && !buyer) setBuyerErr(t('deals.choose_buyer'))
    applyErrors(form, errs)
    if (Object.keys(errs).length || (mode === 'existing' && !buyer)) return
    const body: any = { request_id: requestId.current, property_id: property.id, sale_type: type, price: String(v.price).trim(), remarks: v.remarks?.trim() || null, buyer_mode: mode }
    if (type === 'scheduled') body.scheduled_at = v.scheduled_at
    if (mode === 'existing') body.buyer_id = buyer!.id
    else body.buyer = buyerBody(v.buyer)
    setBusy(true)
    try {
      await api.post('/deals', body)
      toast.success(type === 'immediate' ? t('deals.sold_toast', { ref: property.property_ref }) : t('deals.scheduled_toast', { ref: property.property_ref }))
      await invalidate('properties', 'property', 'deals', 'deal', 'buyers', 'notifications', 'dashboard')
      onClose()
    } catch (e: any) {
      if (e.code === 'BUYER_EXISTS') setDup(e.params)
      else if (e.code === 'SCHEDULE_IN_PAST') form.setError('scheduled_at', { message: t('deals.future_only') })
      else if (e.code === 'PRICE_REQUIRED') form.setError('price', { message: t('deals.price_required') })
      else setError(serverErrors(form, e, '') || '')
    } finally { setBusy(false) }
  }
  const useExisting = () => {
    setMode('existing')
    setBuyer({ id: dup.buyer_id, name: dup.name, ref: dup.ref, mobile: form.getValues('buyer.mobile') })
    setDup(null)
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <Row between style={{ paddingHorizontal: space.lg, paddingVertical: space.md }}>
          <Row gap={8} style={{ flex: 1 }}>
            <Ionicons name="hand-left-outline" size={22} color={c.primary} />
            <T variant="h2" numberOfLines={1} style={{ flex: 1 }}>{type ? t(`deals.types.${type}`) : t('deals.sell')}</T>
          </Row>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('actions.close')}><Ionicons name="close" size={26} color={c.text2} /></Pressable>
        </Row>
        <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, paddingTop: 0, gap: space.md, paddingBottom: 120 }}>
          <Card style={{ gap: 2 }}>
            {property.title !== property.property_ref ? <T variant="xs" muted>{property.property_ref}</T> : null}
            <T variant="h3" numberOfLines={1}>{property.title || property.property_ref}</T>
            <T variant="small" muted numberOfLines={2}>{label('property_categories', property.category)} · {location(property)}{property.total_price ? ` · ${inr(property.total_price)}` : ''}</T>
          </Card>
          {!type ? (
            <View style={{ gap: space.md }}>
              {(['immediate', 'scheduled'] as const).map((k) => (
                <Pressable key={k} onPress={() => setType(k)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, opacity: pressed ? 0.85 : 1 })}>
                  <Ionicons name={k === 'immediate' ? 'flash-outline' : 'calendar-outline'} size={28} color={c.primary} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T variant="h3">{t(`deals.types.${k}`)}</T>
                    <T variant="small" muted>{t(k === 'immediate' ? 'deals.immediate_hint' : 'deals.scheduled_hint')}</T>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <>
              {error ? <Notice tone="danger">{error}</Notice> : null}
              {type === 'scheduled' ? (
                <FormFieldDate form={form} label={`${t('deals.sale_date')} · ${t('deals.sale_time')}`} />
              ) : null}
              <FText control={form.control} name="price" label={type === 'immediate' ? t('deals.final_price') : t('deals.agreed_price')} required keyboardType="decimal-pad" left={<T muted>₹</T>} />
              <T variant="xs" muted>{type === 'immediate' ? t('deals.immediate_time_note') : t('deals.reminders_note')}</T>
              <FText control={form.control} name="remarks" label={t('deals.remarks')} multiline maxLength={1000} />
              <View style={{ gap: 6 }}>
                <T variant="label">{t('deals.buyer')} <T variant="label" color={c.danger}>*</T></T>
                <Segmented value={mode} onChange={(m) => setMode(m as 'existing' | 'new')} options={[{ value: 'existing', label: t('deals.existing_buyer') }, { value: 'new', label: t('deals.new_buyer') }]} />
              </View>
              {dup ? (
                <Notice tone="warning">
                  <T variant="small">{t('deals.buyer_exists', { name: dup.name, ref: dup.ref })}</T>
                  <Button small kind="secondary" title={t('deals.use_this_buyer')} onPress={useExisting} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
                </Notice>
              ) : null}
              {mode === 'existing' ? (
                <ContactPicker type="buyer" label={t('deals.choose_buyer')} value={buyer} onChange={(b) => { setBuyer(b); setBuyerErr('') }} error={buyerErr} required />
              ) : (
                <>
                  <FormSection title={t('buyers.details')}><BuyerFields form={form} p="buyer." /></FormSection>
                  <FormSection title={t('buyers.primary_requirement')}>
                    <T variant="xs" muted>{t('deals.requirement_prefilled')}</T>
                    <RequirementFields form={form} p="buyer.requirement." />
                  </FormSection>
                </>
              )}
            </>
          )}
        </KeyboardAwareScrollView>
        {type ? (
          <Row gap={space.sm} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: space.xl, backgroundColor: c.tabBar, borderTopWidth: 1, borderTopColor: c.border }}>
            <Button kind="ghost" title={t('actions.back')} onPress={() => setType(null)} disabled={busy} />
            <Button style={{ flex: 1 }} icon="hand-left-outline" loading={busy} disabled={busy}
              title={busy ? t('mobile.sale_in_progress') : type === 'immediate' ? t('deals.confirm_sale') : t('deals.confirm_schedule')} onPress={submit} />
          </Row>
        ) : null}
      </SafeAreaView>
    </Modal>
  )
}

function FormFieldDate({ form, label }: { form: any; label: string }) {
  const v = form.watch('scheduled_at')
  const err = form.formState.errors?.scheduled_at?.message
  return <DateTimeField label={label} required value={v} minimumNow error={err} onChange={(iso) => form.setValue('scheduled_at', iso, { shouldDirty: true })} />
}
