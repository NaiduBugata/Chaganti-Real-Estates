import { useState } from 'react'
import { Alert, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Row, StatusBadge, T } from '../../components/ui'
import { DateTimeField, Sheet } from '../../components/forms'
import { useToast } from '../../components/feedback'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { api } from '../../services/api'
import { istDateTime, istTime } from '../../utils/format'
import { space } from '../../theme/tokens'

export const SNOOZE = [5, 10, 15, 30]
const TYPE_ICONS: Record<string, any> = { call: 'call-outline', site_visit: 'location-outline', meeting: 'people-outline', negotiation: 'swap-horizontal-outline', payment: 'cash-outline', documents: 'document-text-outline', other: 'clipboard-outline' }
const PRIORITY_TONES: Record<string, any> = { low: 'muted', medium: 'warning', high: 'danger', urgent: 'danger' }

export function FollowUpBadges({ f }: { f: any }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  return (
    <Row wrap gap={6}>
      {f.overdue ? <StatusBadge status="overdue" label={t('followups.views.overdue')} /> : <StatusBadge status={f.status} label={label('followup_statuses', f.status)} />}
      <Badge tone={PRIORITY_TONES[f.priority] || 'muted'} icon="flag-outline" label={label('followup_priorities', f.priority)} />
      <Badge icon={TYPE_ICONS[f.followup_type] || 'clipboard-outline'} label={label('followup_types', f.followup_type)} />
    </Row>
  )
}

export function ReminderLine({ f }: { f: any }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const off = f.status !== 'pending' || !f.reminder_enabled || f.reminder_state === 'off' || f.reminder_state === 'cancelled'
  const text = off ? t('followups.reminder_off') : f.reminder_state === 'sent' ? t('followups.reminder_sent')
    : f.snoozed_until ? t('followups.snoozed_until', { time: istTime(f.snoozed_until) }) : t('followups.reminder_at', { time: istDateTime(f.remind_at) })
  return (
    <Row gap={4}><Ionicons name={off ? 'notifications-off-outline' : 'notifications-outline'} size={13} color={off ? c.text3 : c.primary} /><T variant="xs" color={off ? c.text3 : c.primary}>{text}</T></Row>
  )
}

export function relatedText(f: any, t: (...args: any[]) => any) {
  if (!f.related_name) return t('followups.related_types.none')
  return `${t(`followups.related_types.${f.related_type}`)}: ${f.related_name}${f.related_ref ? ` (${f.related_ref})` : ''}`
}

/** Follow-up actions that call the backend (it owns the schedule and the reminders). */
export function useFollowUpActions(onChanged: () => void) {
  const { t } = useTranslation()
  const toast = useToast()
  const run = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast.success(msg); onChanged() } catch (e: any) { toast.error(e.message) } }
  return {
    complete: (f: any) => run(() => api.post(`/follow-ups/${f.id}/complete`), t('followups.completed_toast')),
    snooze: (f: any) => Alert.alert(t('followups.snooze'), undefined, [
      ...SNOOZE.map((m) => ({ text: t('followups.snooze_for', { count: m }), onPress: () => run(() => api.post(`/follow-ups/${f.id}/snooze`, { minutes: m }), t('followups.snoozed', { count: m })) })),
      { text: t('actions.cancel'), style: 'cancel' as const },
    ]),
    remove: (f: any, after?: () => void) => Alert.alert(t('followups.delete_title'), t('confirm.delete_named', { name: f.title }), [
      { text: t('actions.cancel'), style: 'cancel' },
      { text: t('actions.delete'), style: 'destructive', onPress: () => run(() => api.del(`/follow-ups/${f.id}`), t('followups.deleted')).then(() => after?.()) },
    ]),
  }
}

export function RescheduleSheet({ f, onClose, onSaved }: { f: any; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [due, setDue] = useState(() => (new Date(f.due_at) > new Date() ? f.due_at : new Date(Date.now() + 3600000).toISOString()))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (new Date(due) <= new Date()) { setErr(t('followups.time_in_past')); return }
    setBusy(true)
    try { await api.post(`/follow-ups/${f.id}/reschedule`, { due_at: due }); toast.success(t('followups.rescheduled')); onSaved(); onClose() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={t('followups.reschedule')}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} title={t('actions.save')} loading={busy} onPress={save} /></Row>}>
      <View style={{ gap: space.md }}>
        <T variant="small" muted>{f.title}</T>
        <DateTimeField label={`${t('followups.date')} · ${t('followups.time')}`} required value={due} onChange={(x) => { setDue(x); setErr('') }} error={err || null} minimumNow />
        <T variant="xs" muted>{t('followups.ist_hint')}</T>
      </View>
    </Sheet>
  )
}
