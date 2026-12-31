import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button, T } from '../../components/ui'
import { FormSection } from '../../components/forms'
import { ErrorState, Loading, Notice, useToast } from '../../components/feedback'
import { useTheme } from '../../context/ThemeContext'
import { useInvalidate, useUnsavedGuard } from '../../hooks/data'
import { FloatingCalculator, useCalculatorTarget } from '../calculator/CalculatorContext'
import { convert } from '../../shared/generated/calc'
import { roundInput } from '../../shared/generated/measure'
import { api } from '../../services/api'
import { space } from '../../theme/tokens'
import { BUYER_FIELDS, BuyerFields, RequirementFields, applyErrors, buyerBody, requirementToForm, serverErrors, validateBuyer } from './BuyerFields'

/** Calculator "Use Calculated Area" on a buyer form: the plot area becomes the requirement's maximum area. */
export function useBuyerAreaTarget(form: any, prefix: string) {
  useCalculatorTarget(() => undefined, (r) => {
    const unit = form.getValues(`${prefix}area_unit`) || 'sq_yard'
    if (!form.getValues(`${prefix}area_unit`)) form.setValue(`${prefix}area_unit`, unit, { shouldDirty: true })
    const v = convert(r.sqft, 'sq_ft', unit)
    if (v != null) form.setValue(`${prefix}max_area`, roundInput(v), { shouldDirty: true })
  })
}

/** Add or edit a buyer and their primary requirement (same body as the web form). */
export default function BuyerForm({ id }: { id?: string }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const invalidate = useInvalidate()
  const insets = useSafeAreaInsets()
  const [loading, setLoading] = useState(!!id)
  const [loadError, setLoadError] = useState<any>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saved = useRef(false)
  const form = useForm<any>({ defaultValues: { status: 'new', requirement: { ...requirementToForm(), state: 'Andhra Pradesh', area_unit: 'sq_yard' } } })
  const allowLeave = useUnsavedGuard(form.formState.isDirty && !saved.current && !busy)
  useBuyerAreaTarget(form, 'requirement.')
  useEffect(() => {
    if (!id) return
    api.get(`/buyers/${id}`).then(({ buyer, requirements }) => {
      const primary = requirements.find((r: any) => r.is_primary)
      form.reset({ ...Object.fromEntries(BUYER_FIELDS.map((k) => [k, buyer[k] ?? ''])), status: buyer.status || 'new', next_follow_up: buyer.next_follow_up ? String(buyer.next_follow_up).slice(0, 10) : '', requirement: requirementToForm(primary) })
    }).catch(setLoadError).finally(() => setLoading(false))
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (loading) return <Loading />
  if (loadError) return <ErrorState error={loadError} />
  const submit = async () => {
    if (busy) return
    setError('')
    const v = form.getValues()
    const errs = validateBuyer(v, t)
    if (Object.keys(errs).length) { applyErrors(form, errs); setError(t('validation.check_fields')); return }
    setBusy(true)
    try {
      const body = buyerBody(v)
      const { buyer } = id ? await api.patch(`/buyers/${id}`, body) : await api.post('/buyers', body)
      saved.current = true
      allowLeave()
      toast.success(id ? t('buyers.updated') : t('buyers.added'))
      await invalidate('buyers', 'buyer', 'dashboard')
      if (id) router.back()
      else router.replace(`/buyers/${buyer.id}`)
    } catch (e: any) { setError(serverErrors(form, e) || '') } finally { setBusy(false) }
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 150 }}>
        {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
        <FormSection title={t('buyers.details')}><BuyerFields form={form} showStatus /></FormSection>
        <FormSection title={t('buyers.primary_requirement')}>
          <T variant="xs" muted>{t('buyers.primary_requirement_hint')}</T>
          <RequirementFields form={form} p="requirement." />
        </FormSection>
      </KeyboardAwareScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.md), backgroundColor: c.tabBar, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button block icon="save-outline" title={t('buyers.save')} loading={busy} onPress={submit} />
      </View>
      <FloatingCalculator lift={64 + Math.max(insets.bottom, space.md) - insets.bottom} />
    </View>
  )
}
