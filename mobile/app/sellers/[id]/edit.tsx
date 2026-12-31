import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../src/components/ui'
import { FormSection, FSelect, FText, Pair } from '../../../src/components/forms'
import { ErrorState, Loading, Notice, useToast } from '../../../src/components/feedback'
import { useTheme } from '../../../src/context/ThemeContext'
import { useMeta } from '../../../src/context/MetaContext'
import { useInvalidate, useUnsavedGuard } from '../../../src/hooks/data'
import { FloatingCalculator } from '../../../src/features/calculator/CalculatorContext'
import { MOBILE_RE } from '../../../src/constants/locations'
import { api } from '../../../src/services/api'
import { space } from '../../../src/theme/tokens'
import { T } from '../../../src/components/ui'

const FIELDS = ['full_name', 'mobile', 'alt_mobile', 'address', 'preferred_contact_time', 'reference_source', 'notes', 'status'] as const

/** Edit a seller's own details (same fields and rules as the web form). */
export default function EditSeller() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { options } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<any>(null)
  const [error, setError] = useState('')
  const saved = useRef(false)
  const { control, reset, handleSubmit, setError: setFieldError, formState } = useForm<any>({ defaultValues: { status: 'new' } })
  const allowLeave = useUnsavedGuard(formState.isDirty && !saved.current && !formState.isSubmitting)
  useEffect(() => {
    api.get(`/sellers/${id}`).then(({ seller }) => reset({ ...Object.fromEntries(FIELDS.map((k) => [k, seller[k] ?? ''])), status: seller.status || 'new' }))
      .catch(setLoadError).finally(() => setLoading(false))
  }, [id, reset])
  if (loading) return <Loading />
  if (loadError) return <ErrorState error={loadError} />
  const submit = handleSubmit(async (v) => {
    setError('')
    const body = Object.fromEntries(FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null]))
    try {
      await api.patch(`/sellers/${id}`, body)
      saved.current = true
      allowLeave()
      toast.success(t('sellers.updated'))
      await invalidate('seller', 'sellers', 'properties', 'property')
      router.back()
    } catch (e: any) {
      Object.entries(e?.fieldErrors?.() || {}).forEach(([k, m]) => setFieldError(k, { message: m as string }))
      setError(e.message)
    }
  })
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 120 }}>
        {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
        <FormSection title={t('sellers.details')}>
          <T variant="xs" muted>{t('common.private_contact_hint')}</T>
          <FText control={control} name="full_name" label={t('fields.full_name')} required maxLength={120}
            rules={{ required: t('validation.full_name_required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } }} />
          <Pair>
            <FText control={control} name="mobile" label={t('fields.primary_mobile')} required keyboardType="phone-pad" maxLength={16}
              rules={{ required: t('validation.mobile_required'), pattern: { value: MOBILE_RE, message: t('validation.invalid_mobile') } }} />
            <FText control={control} name="alt_mobile" label={t('fields.alt_mobile')} keyboardType="phone-pad" maxLength={16}
              rules={{ validate: (x: string) => !x || MOBILE_RE.test(x.trim()) || t('validation.invalid_mobile') }} />
          </Pair>
          <FSelect control={control} name="status" label={t('fields.seller_status')} options={options('seller_statuses')} />
          <FText control={control} name="address" label={t('fields.residential_address')} maxLength={300} />
          <Pair>
            <FText control={control} name="preferred_contact_time" label={t('fields.preferred_contact_time')} placeholder={t('placeholders.contact_time')} />
            <FText control={control} name="reference_source" label={t('fields.reference_source')} placeholder={t('placeholders.reference_source')} />
          </Pair>
          <FText control={control} name="notes" label={t('fields.private_notes')} hint={t('common.notes_hint')} multiline maxLength={4000} />
        </FormSection>
        <Button block icon="save-outline" title={t('sellers.save')} loading={formState.isSubmitting} onPress={submit} />
      </KeyboardAwareScrollView>
      <FloatingCalculator />
    </View>
  )
}
