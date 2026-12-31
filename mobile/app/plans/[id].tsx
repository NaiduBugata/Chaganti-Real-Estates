import { useEffect, useState } from 'react'
import { Alert, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Field, Fields, IconButton, Row, SectionTitle, StatusBadge, T } from '../../src/components/ui'
import { Sheet, TextField } from '../../src/components/forms'
import { ErrorState, Loading, Notice, Screen, useToast } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useInvalidate, useRecord } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import PlanFields, { planBody } from '../../src/features/plans/PlanFields'
import { API_BASE } from '../../src/config'
import { api, upload } from '../../src/services/api'
import { openRemoteFile, pickDocument } from '../../src/services/media'
import { bytes, dateTime } from '../../src/utils/format'
import { space } from '../../src/theme/tokens'

const STEPS = ['draft', 'in_process', 'under_review', 'decision']
const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png']

function Workflow({ status }: { status: string }) {
  const { t } = useTranslation()
  const idx = status === 'approved' || status === 'rejected' ? 3 : status === 'resubmission' ? 0 : STEPS.indexOf(status)
  const labels = [t('status.draft'), t('status.in_process'), t('status.under_review'), status === 'rejected' ? t('status.rejected') : t('status.approved')]
  return (
    <Row wrap gap={6}>
      {labels.map((l, i) => <Badge key={l} tone={i < idx ? 'success' : i === idx ? (status === 'rejected' && i === 3 ? 'danger' : 'primary') : 'muted'} label={`${i + 1}. ${l}`} />)}
      {status === 'resubmission' ? <Badge tone="warning" label={t('plans.resubmission_draft')} /> : null}
    </Row>
  )
}

function EditSheet({ plan, remarks, onClose, onSaved }: { plan: any; remarks?: string; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const [error, setError] = useState('')
  const { control, handleSubmit, reset, setError: setFieldError, formState } = useForm<any>()
  useEffect(() => { reset({ title: plan.title, category: plan.category, location: plan.location || '', description: plan.description || '', property_id: plan.property_id || '', submission_remarks: remarks || '' }) }, [plan, remarks, reset])
  const submit = handleSubmit(async (v) => {
    try { await api.patch(`/plans/${plan.id}`, planBody(v)); toast.success(t('plans.updated')); onSaved(); onClose() }
    catch (e: any) { Object.entries(e?.fieldErrors?.() || {}).forEach(([k, m]) => setFieldError(k, { message: m as string })); setError(e.message) }
  })
  return (
    <Sheet visible onClose={onClose} title={t('plans.edit_details')}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} title={t('actions.save')} loading={formState.isSubmitting} onPress={submit} /></Row>}>
      <View style={{ gap: space.md }}>
        {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
        <PlanFields control={control} />
      </View>
    </Sheet>
  )
}

/** One plan: workflow, versions (preview/download), new version upload, submit, edit, delete draft, share approved plan. */
export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [edit, setEdit] = useState(false)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const q = useRecord<any>(['plan', id], `/plans/${id}`)
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const { plan, versions = [], history = [] } = q.data
  const current = versions.find((v: any) => v.version === plan.current_version)
  const editable = ['draft', 'resubmission'].includes(plan.status)
  const inReview = ['in_process', 'under_review'].includes(plan.status)
  const neverSubmitted = versions.every((v: any) => !v.locked)
  const approvedV = versions.find((v: any) => v.version === plan.approved_version)
  const fileUrl = (v: any) => `${API_BASE}/plans/${id}/download?version=${v.version}`
  const reload = () => { q.refetch(); invalidate('plans') }
  const open = async (v: any, key: string) => {
    setBusy(key)
    try { await openRemoteFile(fileUrl(v), v.filename, v.content_type) } catch (e: any) { toast.error(e.message) } finally { setBusy(null) }
  }
  const uploadVersion = async () => {
    const [f] = await pickDocument(ACCEPT)
    if (!f) return
    if (f.size && f.size > 25 * 1024 * 1024) { toast.error(t('mobile.file_too_large')); return }
    setBusy('upload'); setProgress(0)
    try { await upload(`/plans/${id}/versions`, { file: f }, {}, setProgress); toast.success(t('plans.document_uploaded')); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(null); setProgress(null) }
  }
  const submit = async () => {
    setBusy('submit')
    try { await api.post(`/plans/${id}/submit`, { submission_remarks: remarks.trim() || null }); toast.success(t('plans.submitted')); setSubmitOpen(false); setRemarks(''); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(null) }
  }
  const remove = () => Alert.alert(t('plans.delete_draft'), t('plans.delete_draft_confirm'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: async () => {
      try { await api.del(`/plans/${id}`); toast.success(t('plans.draft_deleted')); await invalidate('plans'); router.back() } catch (e: any) { toast.error(e.message) }
    } },
  ])
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={reload}>
        <Card style={{ gap: space.md }}>
          <Row between align="flex-start"><T variant="h3" style={{ flex: 1 }}>{plan.title}</T><StatusBadge status={plan.status} label={t(`status.${plan.status}`)} /></Row>
          <Badge label={plan.plan_ref} />
          <Workflow status={plan.status} />
          <Fields>
            <Field label={t('fields.category')} value={label('plan_categories', plan.category)} />
            <Field label={t('fields.location')} value={plan.location || '—'} />
            <Field label={t('plans.current_version')} value={t('plans.version_short', { version: plan.current_version })} />
            <Field label={t('plans.approved_version')} value={plan.approved_version ? t('plans.version_short', { version: plan.approved_version }) : '—'} />
            <Field label={t('fields.property_reference_short')} value={plan.property_title || '—'} />
            <Field label={t('fields.created')} value={dateTime(plan.created_at)} />
            {plan.description ? <Field wide label={t('fields.description')} value={plan.description} /> : null}
          </Fields>
          {plan.status === 'rejected' && current?.review_remarks ? (
            <Notice tone="danger"><T variant="small" weight="700" color={c.danger}>{t('plans.rejection_reason')}</T><T variant="small">{current.review_remarks}</T><T variant="xs" muted>{t('plans.rejection_hint')}</T></Notice>
          ) : null}
          <Notice icon="shield-checkmark-outline"><T variant="small">{t('plans.internal_notice_short')}</T></Notice>
          <Row wrap gap={space.sm}>
            {approvedV ? <Button small kind="secondary" icon="download-outline" title={t('plans.download_approved')} loading={busy === 'approved'} onPress={() => open(approvedV, 'approved')} /> : null}
            {editable ? <Button small kind="secondary" icon="create-outline" title={t('actions.edit')} onPress={() => setEdit(true)} /> : null}
            {editable ? <Button small icon="send-outline" title={plan.status === 'resubmission' ? t('plans.resubmit') : t('plans.submit')} disabled={!current?.has_file} onPress={() => setSubmitOpen(true)} /> : null}
            {neverSubmitted ? <Button small kind="dangerOutline" icon="trash-outline" title={t('plans.delete_draft')} onPress={remove} /> : null}
          </Row>
        </Card>

        {!inReview ? (
          <Card style={{ gap: space.sm }}>
            <SectionTitle icon="cloud-upload-outline" title={editable && current && !current.locked ? (current.has_file ? t('plans.replace_draft_doc') : t('plans.upload_document')) : t('plans.upload_new_version')} />
            <T variant="xs" muted>{plan.status === 'approved' ? t('plans.approved_unchanged') : t('media.document_hint')}</T>
            <Button kind="secondary" icon="document-attach-outline" loading={busy === 'upload'} disabled={!!busy}
              title={editable && current && !current.locked ? t('plans.drop_document') : t('plans.create_version', { version: plan.current_version + 1 })} onPress={uploadVersion} />
            {progress !== null ? <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}><View style={{ width: `${progress}%`, height: 6, backgroundColor: c.primary }} /></View> : null}
          </Card>
        ) : <Notice icon="time-outline"><T variant="small">{t('plans.with_admin')}</T></Notice>}

        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="document-text-outline" title={t('plans.versions')} />
          {versions.map((v: any) => (
            <Row key={v.id} align="flex-start" gap={space.sm} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.border }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Row wrap gap={6}><T weight="600">{t('plans.version_n', { version: v.version })}</T><StatusBadge status={v.status} label={t(`status.${v.status}`)} />{v.locked ? <Badge label={t('plans.locked')} /> : null}</Row>
                <T variant="xs" muted>{v.has_file ? `${v.filename} · ${bytes(v.size)}` : t('documents.none_attached')}</T>
                {v.submitted_at ? <T variant="xs" muted>{t('plans.submitted_at', { date: dateTime(v.submitted_at) })}{v.reviewed_at ? ` · ${t('plans.reviewed_at', { date: dateTime(v.reviewed_at) })}` : ''}</T> : null}
                {v.submission_remarks ? <T variant="xs">{t('plans.remarks_line', { text: v.submission_remarks })}</T> : null}
                {v.review_remarks ? <T variant="xs">{t('plans.review_line', { text: v.review_remarks })}</T> : null}
              </View>
              {v.has_file ? <IconButton icon="open-outline" label={t('documents.preview')} disabled={!!busy} onPress={() => open(v, v.id)} /> : null}
            </Row>
          ))}
        </Card>

        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="time-outline" title={t('plans.history')} />
          {!history.length ? <T variant="small" muted>{t('plans.not_submitted')}</T> : history.map((h: any, i: number) => (
            <View key={i} style={{ gap: 2, paddingVertical: 4 }}>
              <Row between wrap><T variant="small" weight="600">{t(`history_actions.${h.action}`, { defaultValue: h.action })} · {t('plans.version_short', { version: h.version })}</T><T variant="xs" muted>{dateTime(h.created_at)}</T></Row>
              {h.remarks ? <T variant="xs" muted>{h.remarks}</T> : null}
            </View>
          ))}
        </Card>
      </Screen>
      <FloatingCalculator />
      {edit ? <EditSheet plan={plan} remarks={current?.submission_remarks} onClose={() => setEdit(false)} onSaved={reload} /> : null}
      {submitOpen ? (
        <Sheet visible onClose={() => setSubmitOpen(false)} title={t('plans.submit')}
          footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={() => setSubmitOpen(false)} /><Button style={{ flex: 1 }} icon="send-outline" title={t('actions.submit')} loading={busy === 'submit'} onPress={submit} /></Row>}>
          <View style={{ gap: space.md }}>
            <T variant="small">{t('plans.submit_confirm', { version: plan.current_version, file: current?.filename || '' })}</T>
            <TextField label={t('plans.remarks_optional')} value={remarks} onChangeText={setRemarks} maxLength={300} multiline />
          </View>
        </Sheet>
      ) : null}
    </View>
  )
}
