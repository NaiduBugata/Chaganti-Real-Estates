import { useState } from 'react'
import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Button, Card, Field, Fields, Row, StatusBadge, T } from '../../src/components/ui'
import { ErrorState, Loading, Screen } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useInvalidate, useRecord } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { ConfirmDealSheet, DealStatus, EditDealSheet, OPEN, RescheduleDealSheet, byLabel } from '../../src/features/deals/parts'
import { dial, displayPhone } from '../../src/utils/phone'
import { inr, istDateTime, location } from '../../src/utils/format'
import { space } from '../../src/theme/tokens'

/** View Deal: details, reminders of the current schedule, history and the actions the backend allows. */
export default function DealDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const invalidate = useInvalidate()
  const [sheet, setSheet] = useState<string | null>(null)
  const q = useRecord<any>(['deal', id], `/deals/${id}`)
  const changed = () => { q.refetch(); invalidate('deals', 'properties', 'property', 'notifications', 'dashboard', 'buyer') }
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const d = q.data.deal
  const live = OPEN.includes(d.status)
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <Card style={{ gap: space.md }}>
          <Row gap={8}><Ionicons name="briefcase-outline" size={20} color={c.primary} /><T variant="h3">{d.deal_ref}</T></Row>
          <Row wrap gap={6}><DealStatus d={d} /><StatusBadge status={d.sale_type === 'immediate' ? 'available' : 'scheduled'} label={t(`deals.sale_types.${d.sale_type}`)} /></Row>
          <Fields>
            <Field wide label={t('deals.property')} value={`${d.property.ref}${d.property.title && d.property.title !== d.property.ref ? ` · ${d.property.title}` : ''}`} />
            <Field label={t('fields.property_category')} value={label('property_categories', d.property.category)} />
            <Field label={t('fields.location')} value={location(d.property) || '—'} />
            <Field wide label={t('deals.buyer')} value={`${d.buyer.name || '—'}${d.buyer.mobile ? ` · ${displayPhone(d.buyer.mobile)}` : ''}${d.buyer.ref ? ` · ${d.buyer.ref}` : ''}`} />
            <Field label={t('deals.price')} value={inr(d.price)} />
            {d.scheduled_at ? <Field label={t('deals.scheduled_for')} value={istDateTime(d.scheduled_at)} /> : null}
            {d.sold_at ? <Field label={t('deals.sold_on')} value={istDateTime(d.sold_at)} /> : null}
            {d.cancelled_at ? <Field wide label={t('deals.cancelled_on')} value={`${istDateTime(d.cancelled_at)}${d.cancel_reason ? ` · ${d.cancel_reason}` : ''}`} /> : null}
            {d.remarks ? <Field wide label={t('deals.remarks')} value={d.remarks} /> : null}
          </Fields>
          <Row gap={space.sm} wrap>
            <Button small kind="secondary" icon="business-outline" title={t('deals.property')} onPress={() => router.push(`/properties/${d.property_id}`)} />
            {d.buyer_id ? <Button small kind="secondary" icon="person-outline" title={t('deals.buyer')} onPress={() => router.push(`/buyers/${d.buyer_id}`)} /> : null}
            {d.buyer.mobile ? <Button small icon="call" title={t('call_now.call')} onPress={() => dial(d.buyer.mobile)} /> : null}
          </Row>
        </Card>
        {d.all_reminders?.length ? (
          <Card style={{ gap: space.sm }}>
            <Row gap={6}><Ionicons name="notifications-outline" size={18} color={c.primary} /><T variant="h3">{t('deals.reminders')}</T></Row>
            {d.all_reminders.map((r: any) => (
              <Row key={r.id} between gap={space.sm}><T variant="small" style={{ flex: 1 }}>{t(`deals.stages.${r.stage}`)} · {istDateTime(r.remind_at)}</T><StatusBadge status={r.state} label={t(`deals.rem_states.${r.state}`)} /></Row>
            ))}
          </Card>
        ) : null}
        {d.history?.length ? (
          <Card style={{ gap: space.sm }}>
            <Row gap={6}><Ionicons name="time-outline" size={18} color={c.primary} /><T variant="h3">{t('deals.history')}</T></Row>
            {d.history.map((h: any, i: number) => (
              <View key={i} style={{ gap: 2 }}>
                <T variant="small">{h.from ? `${t(`deals.statuses.${h.from}`)} → ` : ''}{t(`deals.statuses.${h.to}`)}{h.note === 'rescheduled' ? ` · ${t('deals.rescheduled')}` : ''}</T>
                <T variant="xs" muted>{byLabel(h.by)} · {istDateTime(h.at)}</T>
              </View>
            ))}
          </Card>
        ) : null}
        {d.status !== 'cancelled' ? (
          <Card style={{ gap: space.sm }}>
            {live ? <Button icon="checkmark-circle-outline" title={t('deals.mark_sold')} onPress={() => setSheet('sold')} /> : null}
            <Row gap={space.sm}>
              <Button style={{ flex: 1 }} kind="secondary" icon="create-outline" title={t('deals.edit_deal')} onPress={() => setSheet('edit')} />
              {live ? <Button style={{ flex: 1 }} kind="secondary" icon="calendar-outline" title={t('deals.reschedule')} onPress={() => setSheet('reschedule')} /> : null}
            </Row>
            {live ? (
              <Row gap={space.sm}>
                {d.status !== 'in_progress' ? <Button style={{ flex: 1 }} kind="ghost" title={t('deals.mark_progress')} onPress={() => setSheet('progress')} /> : null}
                {d.status !== 'pending' ? <Button style={{ flex: 1 }} kind="ghost" title={t('deals.mark_pending')} onPress={() => setSheet('pending')} /> : null}
              </Row>
            ) : null}
            {live ? <Button kind="dangerOutline" icon="ban-outline" title={t('deals.cancel_deal')} onPress={() => setSheet('cancel')} /> : null}
          </Card>
        ) : null}
      </Screen>
      <FloatingCalculator />
      {sheet === 'edit' ? <EditDealSheet d={d} onClose={() => setSheet(null)} onSaved={changed} /> : null}
      {sheet === 'reschedule' ? <RescheduleDealSheet d={d} onClose={() => setSheet(null)} onSaved={changed} /> : null}
      {sheet && ['sold', 'progress', 'pending', 'cancel'].includes(sheet) ? <ConfirmDealSheet kind={sheet} d={d} onClose={() => setSheet(null)} onDone={changed} /> : null}
    </View>
  )
}
