import { useRef, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button, Card, Row, T } from '../../src/components/ui'
import { FormSection } from '../../src/components/forms'
import { Notice, useToast } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useInvalidate, useUnsavedGuard } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import PlanFields, { planBody } from '../../src/features/plans/PlanFields'
import { api, upload, type LocalFile } from '../../src/services/api'
import { pickDocument } from '../../src/services/media'
import { bytes } from '../../src/utils/format'
import { space } from '../../src/theme/tokens'

const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png']
const MAX = 25 * 1024 * 1024

/** Upload a plan: save a draft, or save and submit for admin approval in one go (same steps as the web). */
export default function NewPlan() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [file, setFile] = useState<LocalFile | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<null | 'draft' | 'submit'>(null)
  const done = useRef(false)
  const { control, handleSubmit, setError: setFieldError, formState } = useForm<any>({ defaultValues: { title: '', category: '' } })
  const allowLeave = useUnsavedGuard((formState.isDirty || !!file) && !done.current && !busy)
  const choose = async () => {
    const [f] = await pickDocument(ACCEPT)
    if (!f) return
    if (!ACCEPT.includes(f.type)) { setError(t('plans.only_pdf_images')); return }
    if (f.size && f.size > MAX) { setError(t('mobile.file_too_large')); return }
    setError(''); setFile(f)
  }
  const save = (submit: boolean) => handleSubmit(async (v) => {
    if (busy) return
    setError('')
    if (submit && !file) { setError(t('errors.FILE_REQUIRED')); return }
    setBusy(submit ? 'submit' : 'draft')
    let plan: any
    try {
      plan = (await api.post('/plans', planBody(v))).plan
      if (file) { setProgress(0); await upload(`/plans/${plan.id}/versions`, { file }, {}, setProgress) }
      if (submit) await api.post(`/plans/${plan.id}/submit`, {})
      done.current = true; allowLeave()
      toast.success(submit ? t('plans.submitted') : t('plans.draft_saved'))
      await invalidate('plans')
      router.replace(`/plans/${plan.id}`)
    } catch (e: any) {
      setProgress(null)
      if (plan) { done.current = true; allowLeave(); toast.error(t('plans.draft_created_but', { message: e.message })); await invalidate('plans'); router.replace(`/plans/${plan.id}`); return }
      Object.entries(e?.fieldErrors?.() || {}).forEach(([k, m]) => setFieldError(k, { message: m as string }))
      setError(e.message)
    } finally { setBusy(null) }
  })()
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 120 }}>
        {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
        <FormSection title={t('plans.details')}>
          <T variant="xs" muted>{t('plans.submit_scope')}</T>
          <PlanFields control={control} />
        </FormSection>
        <FormSection title={t('plans.document')}>
          <T variant="xs" muted>{t('media.document_hint')}</T>
          <Card onPress={choose} style={{ alignItems: 'center', gap: 6, borderStyle: 'dashed', borderWidth: 1.5, borderColor: c.borderStrong }}>
            <T weight="600" center>{file ? file.name : t('plans.choose_document')}</T>
            <T variant="small" muted>{file?.size ? bytes(file.size) : 'PDF · JPG · PNG'}</T>
          </Card>
          {progress !== null ? <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}><View style={{ width: `${progress}%`, height: 6, backgroundColor: c.primary }} /></View> : null}
        </FormSection>
        <Row gap={space.sm}>
          <Button style={{ flex: 1 }} kind="secondary" icon="save-outline" title={t('plans.save_draft')} loading={busy === 'draft'} disabled={!!busy} onPress={() => save(false)} />
          <Button style={{ flex: 1 }} icon="send-outline" title={t('plans.submit')} loading={busy === 'submit'} disabled={!!busy} onPress={() => save(true)} />
        </Row>
      </KeyboardAwareScrollView>
      <FloatingCalculator />
    </View>
  )
}
