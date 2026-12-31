import { useState } from 'react'
import { Alert, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Avatar, Badge, Button, Card, Field, Fields, IconButton, Row, SectionTitle, StatusBadge, T } from '../../../src/components/ui'
import { FilterTabs } from '../../../src/components/forms'
import { ErrorState, Loading, Notice, Screen, useToast } from '../../../src/components/feedback'
import RecordFollowUps from '../../../src/components/RecordFollowUps'
import { useTheme } from '../../../src/context/ThemeContext'
import { useMeta } from '../../../src/context/MetaContext'
import { useInvalidate, useRecord } from '../../../src/hooks/data'
import { FloatingCalculator } from '../../../src/features/calculator/CalculatorContext'
import { RequirementFields, formToRequirement, requirementToForm, serverErrors, validateRequirement, applyErrors } from '../../../src/features/buyers/BuyerFields'
import { useBuyerAreaTarget } from '../../../src/features/buyers/BuyerForm'
import { budgetText, reqCategory } from '../../../src/features/buyers/format'
import MatchList from '../../../src/features/buyers/MatchList'
import { AREA_UNITS, allUnits, buyerCalc } from '../../../src/shared/generated/calc'
import { directionsText } from '../../../src/constants/property'
import { stateLabel } from '../../../src/constants/locations'
import { api } from '../../../src/services/api'
import { area, date, inr, num2, unitShort } from '../../../src/utils/format'
import { dial, displayPhone, openWhatsApp, whatsappNumber } from '../../../src/utils/phone'
import { Modal } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '../../../src/theme/tokens'

function RequirementCard({ r, onEdit, onDelete }: { r: any; onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const { field, option } = useMeta()
  const loc = [r.village, r.mandal, r.district, stateLabel(r.state)].filter(Boolean).join(', ')
  const bc = buyerCalc({ ...r, max_budget: r.max_budget?.rupees, expected_price_per_unit: r.expected_price_per_unit?.rupees })
  return (
    <Card style={{ gap: space.sm }}>
      <Row between>
        <Row gap={6} style={{ flex: 1 }}><T weight="600">{reqCategory(r)}</T>{r.is_primary ? <Badge tone="primary" label={t('buyers.primary')} /> : null}</Row>
        <IconButton icon="megaphone-outline" label={t('actions.share')} onPress={() => router.push({ pathname: '/share/buyers', params: { buyer: r.buyer_id, requirement: r.id } })} />
        {!r.is_primary ? <IconButton icon="create-outline" label={t('actions.edit')} onPress={onEdit} /> : null}
        {!r.is_primary ? <IconButton icon="trash-outline" label={t('actions.delete')} onPress={onDelete} /> : null}
      </Row>
      <Fields>
        <Field wide label={t('fields.location')} value={[loc, ...(r.locations || [])].filter(Boolean).join(', ') || t('common.any')} />
        <Field label={t('fields.budget')} value={`${budgetText(r)}${r.budget_flexible ? ` (${t('share.flexible')})` : ''}`} />
        <Field label={t('fields.area')} value={r.min_area || r.max_area ? `${r.min_area ? area(r.min_area, r.area_unit) : t('common.any')} – ${r.max_area ? area(r.max_area, r.area_unit) : t('common.any')}` : t('common.any')} />
        <Field label={t('fields.preferred_facing')} value={directionsText(r.facings) || t('enums.facings.any')} />
        {r.expected_price_per_unit ? <Field label={t('fields.expected_price_per_unit')} value={`${inr(r.expected_price_per_unit)} / ${unitShort(r.price_unit || r.area_unit)}`} /> : null}
        {bc.est_min_budget != null ? <Field label={t('calc.est_min_budget')} value={inr(bc.est_min_budget)} /> : null}
        {bc.est_max_budget != null ? <Field label={t('calc.est_max_budget')} value={inr(bc.est_max_budget)} /> : null}
        {bc.max_affordable_area != null ? <Field label={t('calc.max_affordable_area')} value={`${num2(bc.max_affordable_area)} ${unitShort(bc.max_affordable_unit)}`} /> : null}
        {(r.min_area || r.max_area) && r.area_unit ? (
          <Field wide label={t('calc.area_in_units')} value={[['min_area', r.min_area], ['max_area', r.max_area]].filter(([, x]) => x).map(([k, x]) => {
            const all: any = allUnits(x, r.area_unit) || {}; return `${t(`fields.${k}`)}: ${AREA_UNITS.map((u: string) => `${num2(all[u])} ${unitShort(u)}`).join(' · ')}`
          }).join('\n')} />
        ) : null}
        {Object.entries(r.details || {}).map(([k, v]) => <Field key={k} label={field(k)} value={typeof v === 'boolean' ? t(v ? 'common.yes' : 'common.no') : typeof v === 'string' ? option(v) : String(v)} />)}
      </Fields>
      {r.requirements ? <T variant="small" muted>{r.requirements}</T> : null}
    </Card>
  )
}

/** Add or edit an extra requirement (full-screen sheet, same body as the web modal). */
function RequirementSheet({ buyerId, initial, onClose, onSaved }: { buyerId: string; initial: any | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useForm<any>({ defaultValues: initial ? requirementToForm(initial) : { ...requirementToForm(), state: 'Andhra Pradesh', area_unit: 'sq_yard' } })
  useBuyerAreaTarget(form, '')
  const save = async () => {
    if (busy) return
    const v = form.getValues()
    const errs = validateRequirement(v, t)
    if (Object.keys(errs).length) { applyErrors(form, errs); setError(t('validation.check_fields')); return }
    setBusy(true); setError('')
    try {
      const body = formToRequirement(v)
      if (initial) await api.patch(`/buyers/${buyerId}/requirements/${initial.id}`, body)
      else await api.post(`/buyers/${buyerId}/requirements`, body)
      toast.success(t('buyers.requirement_saved'))
      onSaved(); onClose()
    } catch (e: any) { setError(serverErrors(form, e) || '') } finally { setBusy(false) }
  }
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
        <Row between style={{ paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <T variant="h3">{initial ? t('buyers.edit_requirement') : t('buyers.add_requirement')}</T>
          <IconButton icon="close" label={t('actions.close')} onPress={onClose} />
        </Row>
        <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 40 }}>
          {error ? <Notice tone="danger"><T variant="small" color={c.danger}>{error}</T></Notice> : null}
          <RequirementFields form={form} />
        </KeyboardAwareScrollView>
        <Row gap={space.sm} style={{ padding: space.lg, paddingBottom: Math.max(insets.bottom, space.md), borderTopWidth: 1, borderTopColor: c.border }}>
          <Button kind="ghost" title={t('actions.cancel')} onPress={onClose} />
          <Button style={{ flex: 1 }} icon="save-outline" title={t('actions.save')} loading={busy} onPress={save} />
        </Row>
      </View>
    </Modal>
  )
}

export default function BuyerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [tab, setTab] = useState('requirements')
  const [req, setReq] = useState<{ item: any | null } | null>(null)
  const q = useRecord<any>(['buyer', id], `/buyers/${id}`)
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const b = q.data.buyer
  const requirements: any[] = q.data.requirements || []
  const primary = requirements.find((r) => r.is_primary) || requirements[0]
  const wa = whatsappNumber(b.mobile)
  const reload = () => { q.refetch(); invalidate('buyers', 'matches') }
  const remove = () => Alert.alert(t('buyers.delete_title'), t('buyers.delete_confirm', { name: b.full_name }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: async () => {
      try { await api.del(`/buyers/${id}`); toast.success(t('buyers.deleted')); await invalidate('buyers', 'dashboard'); router.back() } catch (e: any) { toast.error(e.message) }
    } },
  ])
  const removeReq = (r: any) => Alert.alert(t('buyers.delete_requirement'), t('buyers.delete_requirement_confirm'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: async () => {
      try { await api.del(`/buyers/${id}/requirements/${r.id}`); toast.success(t('buyers.requirement_deleted')); reload() } catch (e: any) { toast.error(e.message) }
    } },
  ])
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={reload}>
        <Card style={{ gap: space.md }}>
          <Row gap={space.md}>
            <Avatar name={b.full_name} size={52} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="h3" numberOfLines={2}>{b.full_name}</T>
              <Row gap={6} wrap><Badge label={b.buyer_ref} /><StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /></Row>
            </View>
          </Row>
          <Row gap={space.sm} wrap>
            <Button small icon="call-outline" title={displayPhone(b.mobile)} onPress={() => dial(b.mobile)} />
            {wa ? <Button small kind="secondary" icon="logo-whatsapp" title={t('share.whatsapp')} onPress={() => openWhatsApp(b.mobile, '')} /> : null}
            <Button small kind="secondary" icon="share-social-outline" title={t('actions.share')} onPress={() => router.push({ pathname: '/share/buyers', params: { buyer: id, requirement: primary?.id || '' } })} />
          </Row>
          <Fields>
            <Field label={t('fields.alt_mobile')} value={b.alt_mobile ? displayPhone(b.alt_mobile) : '—'} />
            <Field label={t('fields.current_location')} value={b.current_location || '—'} />
            <Field label={t('fields.purpose')} value={b.purpose ? label('purposes', b.purpose) : '—'} />
            <Field label={t('fields.payment_preference')} value={b.payment_preference ? label('payment_preferences', b.payment_preference) : '—'} />
            <Field label={t('fields.timeline')} value={b.timeline ? label('timelines', b.timeline) : '—'} />
            <Field label={t('fields.next_follow_up')} value={b.next_follow_up ? date(b.next_follow_up) : '—'} />
            <Field label={t('fields.added_on')} value={date(b.created_at)} />
            {b.notes ? <Field wide label={t('fields.private_notes')} value={b.notes} /> : null}
          </Fields>
          <Row gap={space.sm}>
            <Button style={{ flex: 1 }} kind="secondary" icon="create-outline" title={t('actions.edit')} onPress={() => router.push(`/buyers/${id}/edit`)} />
            <Button kind="dangerOutline" icon="trash-outline" title={t('actions.delete')} onPress={remove} />
          </Row>
        </Card>

        <FilterTabs value={tab} onChange={setTab} options={[
          { value: 'requirements', label: t('buyers.requirements'), count: requirements.length },
          { value: 'matches', label: t('match.title') },
          { value: 'followups', label: t('nav.followups') },
        ]} />
        {tab === 'requirements' ? (
          <>
            <SectionTitle title={t('buyers.requirements')} action={<Button small kind="secondary" icon="add" title={t('buyers.add_requirement')} onPress={() => setReq({ item: null })} />} />
            {requirements.map((r) => <RequirementCard key={r.id} r={r} onEdit={() => setReq({ item: r })} onDelete={() => removeReq(r)} />)}
          </>
        ) : null}
        {tab === 'matches' ? <MatchList buyerId={id} /> : null}
        {tab === 'followups' ? <RecordFollowUps type="buyer" id={id} name={b.full_name} /> : null}
      </Screen>
      <FloatingCalculator />
      {req ? <RequirementSheet buyerId={id} initial={req.item} onClose={() => setReq(null)} onSaved={reload} /> : null}
    </View>
  )
}
