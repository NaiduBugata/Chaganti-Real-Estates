import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, Row, StatusBadge, T } from '../../components/ui'
import { DateTimeField, Sheet, TextField } from '../../components/forms'
import { useToast } from '../../components/feedback'
import { api } from '../../services/api'
import { t as tt } from '../../i18n'
import { space } from '../../theme/tokens'

export const OPEN = ['scheduled', 'in_progress', 'pending']
export const byLabel = (by?: string) => (by && ['agent', 'admin', 'system'].includes(by) ? tt(`history_by.${by}`) : by || '')

export function DealStatus({ d }: { d: any }) {
  const { t } = useTranslation()
  if (d.overdue) return <StatusBadge status="overdue" label={t('deals.past_due')} />
  return <StatusBadge status={d.status} label={t(`deals.statuses.${d.status}`)} />
}

export function EditDealSheet({ d, onClose, onSaved }: { d: any; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [price, setPrice] = useState(String(d.price?.rupees ?? ''))
  const [remarks, setRemarks] = useState(d.remarks || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!(Number(String(price).replace(/,/g, '')) > 0)) { setErr(t('deals.price_required')); return }
    setBusy(true)
    try { await api.patch(`/deals/${d.id}`, { price: String(price), remarks: remarks.trim() || null }); toast.success(t('deals.updated')); onSaved(); onClose() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={t('deals.edit_deal')}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} title={t('actions.save')} loading={busy} onPress={save} /></Row>}>
      <View style={{ gap: space.md }}>
        <T variant="small" muted>{d.deal_ref} · {d.property.ref}</T>
        <TextField label={t('deals.price')} required keyboardType="decimal-pad" value={price} onChangeText={(x) => { setPrice(x); setErr('') }} left={<T muted>₹</T>} error={err || null} />
        <TextField label={t('deals.remarks')} multiline maxLength={1000} value={remarks} onChangeText={setRemarks} />
      </View>
    </Sheet>
  )
}

export function RescheduleDealSheet({ d, onClose, onSaved }: { d: any; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [at, setAt] = useState(() => (d.scheduled_at && new Date(d.scheduled_at) > new Date() ? d.scheduled_at : new Date(Date.now() + 86400000).toISOString()))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (new Date(at) <= new Date()) { setErr(t('deals.future_only')); return }
    setBusy(true)
    try { await api.post(`/deals/${d.id}/reschedule`, { scheduled_at: at }); toast.success(t('deals.rescheduled_toast')); onSaved(); onClose() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={t('deals.reschedule')}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} title={t('actions.save')} loading={busy} onPress={save} /></Row>}>
      <View style={{ gap: space.md }}>
        <T variant="small" muted>{d.deal_ref} · {d.property.ref} · {d.buyer.name}</T>
        <DateTimeField label={`${t('deals.sale_date')} · ${t('deals.sale_time')}`} required value={at} onChange={(x) => { setAt(x); setErr('') }} error={err || null} minimumNow />
        <T variant="xs" muted>{t('followups.ist_hint')}</T>
        <T variant="xs" muted>{t('deals.reminders_note')}</T>
      </View>
    </Sheet>
  )
}

/** Confirm a status change (sold, in progress, pending, cancel); the backend updates the property status and reminders. */
export function ConfirmDealSheet({ kind, d, onClose, onDone }: { kind: string; d: any; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (kind === 'sold') await api.post(`/deals/${d.id}/complete`)
      else if (kind === 'pending') await api.post(`/deals/${d.id}/status`, { status: 'pending' })
      else if (kind === 'progress') await api.post(`/deals/${d.id}/status`, { status: 'in_progress' })
      else if (kind === 'cancel') await api.post(`/deals/${d.id}/cancel`, { reason: reason.trim() || null })
      toast.success(t(`deals.done.${kind}`, { ref: d.deal_ref }))
      onDone(); onClose()
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={t(`deals.confirm.${kind}_title`, { ref: d.deal_ref })}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} kind={kind === 'cancel' ? 'danger' : 'primary'} title={t(`deals.confirm.${kind}_button`)} loading={busy} onPress={run} /></Row>}>
      <View style={{ gap: space.md }}>
        <T variant="small">{t(`deals.confirm.${kind}_text`, { ref: d.property.ref })}</T>
        {kind === 'cancel' ? <TextField label={t('deals.cancel_reason')} value={reason} onChangeText={setReason} multiline maxLength={500} /> : null}
      </View>
    </Sheet>
  )
}
