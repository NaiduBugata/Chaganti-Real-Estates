import { useState } from 'react'
import { Linking, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import * as Clipboard from 'expo-clipboard'
import { useTranslation } from 'react-i18next'
import { Button, Card, Field, Fields, Row, T } from '../../src/components/ui'
import { ErrorState, Loading, Screen, useToast } from '../../src/components/feedback'
import { useInvalidate, useRecord } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import FollowUpForm from '../../src/features/followups/FollowUpForm'
import { FollowUpBadges, ReminderLine, RescheduleSheet, relatedText, useFollowUpActions } from '../../src/features/followups/parts'
import { dial, displayPhone, telHref } from '../../src/utils/phone'
import { istDateTime } from '../../src/utils/format'
import { space } from '../../src/theme/tokens'

/** One follow-up (also opened from notifications): call, complete, snooze, reschedule, edit or delete. ?edit=1 opens the form. */
export default function FollowUpDetail() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>()
  if (edit === '1') return <FollowUpForm id={id} />
  return <Details id={id} />
}

function Details({ id }: { id: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [resched, setResched] = useState(false)
  const q = useRecord<any>(['follow-up', id], `/follow-ups/${id}`)
  const changed = () => { q.refetch(); invalidate('follow-ups', 'notifications', 'dashboard') }
  const act = useFollowUpActions(changed)
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const f = q.data.follow_up
  const pending = f.status === 'pending'
  const tel = telHref(f.contact ? f.contact.tel || f.contact.mobile : f.related_mobile)
  const number = tel ? tel.slice(4) : null
  const recordPath = f.related_type && f.related_type !== 'none' && f.related_id && !f.related_missing
    ? `/${f.related_type === 'property' ? 'properties' : `${f.related_type}s`}/${f.related_id}` : null
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <Card style={{ gap: space.md }}>
          <T variant="h3">{f.title}</T>
          <FollowUpBadges f={f} />
          <Fields>
            <Field wide label={t('followups.scheduled_for')} value={`${istDateTime(f.due_at)} IST`} />
            <Field wide label={f.contact ? t('contact.label') : t('followups.related_to')} value={relatedText(f, t)} />
            {number ? <Field label={t('fields.mobile')} value={displayPhone(number)} /> : null}
            {f.completed_at ? <Field label={t('followups.completed_on')} value={istDateTime(f.completed_at)} /> : null}
          </Fields>
          <ReminderLine f={f} />
          {f.description ? <T variant="small">{f.description}</T> : null}
          {number ? (
            <View style={{ gap: space.sm }}>
              <Row gap={space.sm}>
                <Button style={{ flex: 1 }} icon="call" title={t('call_now.call')} onPress={() => dial(number)} />
                <Button style={{ flex: 1 }} kind="secondary" icon="chatbubble-outline" title={t('call_now.message')} onPress={() => Linking.openURL(`sms:${number}`).catch(() => {})} />
              </Row>
              <Button kind="ghost" icon="copy-outline" title={t('call_now.copy')} onPress={async () => { await Clipboard.setStringAsync(number); toast.success(t('call.copied')) }} />
            </View>
          ) : f.contact?.missing ? <T variant="xs" muted>{t('call_now.contact_removed')}</T> : null}
          {recordPath ? <Button kind="ghost" icon="open-outline" title={t('actions.view')} onPress={() => router.push(recordPath as any)} /> : null}
        </Card>
        <Card style={{ gap: space.sm }}>
          {pending ? <Button icon="checkmark-circle-outline" title={t('followups.mark_complete')} onPress={() => act.complete(f)} /> : null}
          <Row gap={space.sm}>
            {pending ? <Button style={{ flex: 1 }} kind="secondary" icon="alarm-outline" title={t('followups.snooze')} onPress={() => act.snooze(f)} /> : null}
            <Button style={{ flex: 1 }} kind="secondary" icon="calendar-outline" title={t('followups.reschedule')} onPress={() => setResched(true)} />
          </Row>
          <Row gap={space.sm}>
            <Button style={{ flex: 1 }} kind="secondary" icon="create-outline" title={t('actions.edit')} onPress={() => router.push({ pathname: '/follow-ups/[id]', params: { id, edit: '1' } })} />
            <Button kind="dangerOutline" icon="trash-outline" title={t('actions.delete')} onPress={() => act.remove(f, () => router.back())} />
          </Row>
        </Card>
      </Screen>
      <FloatingCalculator />
      {resched ? <RescheduleSheet f={f} onClose={() => setResched(false)} onSaved={changed} /> : null}
    </View>
  )
}
