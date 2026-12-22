import { telHref } from '../../utils/phone'
import { useRef, useState } from 'react'
import { AlarmClock, CalendarClock, Check, Eye, MoreHorizontal, Pencil, Phone, Trash2 } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import useClickOutside from '../../hooks/useClickOutside'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'

export const SNOOZE = [5, 10, 15, 30]
const changed = () => { window.dispatchEvent(new Event('followups:changed')); window.dispatchEvent(new Event('notifications:refresh')) }

export async function snooze(f, minutes, toast, t) {
  try { await api.post(`/follow-ups/${f.id}/snooze`, { minutes }); toast.success(t('followups.snoozed', { count: minutes })); changed() } catch (e) { toast.error(e) }
}
export async function complete(f, toast, t) {
  try { await api.post(`/follow-ups/${f.id}/complete`); toast.success(t('followups.completed_toast')); changed() } catch (e) { toast.error(e) }
}

/** Snooze menu (5/10/15/30 minutes). */
export function SnoozeMenu({ f, small = true, onDone }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useClickOutside(ref, () => setOpen(false), open)
  return (
    <div className="dropdown" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={small ? 'icon-btn sm' : 'btn btn-secondary btn-sm'} title={t('followups.snooze')} aria-label={t('followups.snooze')} onClick={() => setOpen((o) => !o)}>
        <AlarmClock />{!small && ` ${t('followups.snooze')}`}
      </button>
      {open && <div className="dropdown-menu snooze-menu">{SNOOZE.map((m) => (
        <button type="button" key={m} className="dropdown-item" onClick={async () => { setOpen(false); await snooze(f, m, toast, t); onDone?.() }}>{t('followups.snooze_for', { count: m })}</button>
      ))}</div>}
    </div>
  )
}

/** Quick actions on a follow-up card: Call, View, Edit, Reschedule, Snooze, Complete, Delete. */
export default function FollowUpActions({ f, onView, onEdit, onReschedule, onDelete }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [more, setMore] = useState(false)
  const ref = useRef(null)
  useClickOutside(ref, () => setMore(false), more)
  const pending = f.status === 'pending'
  return (
    <div className="actions fu-actions" onClick={(e) => e.stopPropagation()}>
      {telHref(f.contact ? f.contact.tel : f.related_mobile) && <a className="icon-btn sm" href={telHref(f.contact ? f.contact.tel : f.related_mobile)} title={t('call_now.call')} aria-label={t('call_now.call')}><Phone /></a>}
      {pending && <button className="icon-btn sm success" title={t('followups.mark_complete')} aria-label={t('followups.mark_complete')} onClick={() => complete(f, toast, t)}><Check /></button>}
      {pending && <SnoozeMenu f={f} />}
      <div className="dropdown" ref={ref}>
        <button className="icon-btn sm" aria-label={t('common.more')} title={t('common.more')} onClick={() => setMore((o) => !o)}><MoreHorizontal /></button>
        {more && <div className="dropdown-menu fu-more">
          <button className="dropdown-item" onClick={() => { setMore(false); onView(f) }}><Eye /> {t('followups.view_details')}</button>
          <button className="dropdown-item" onClick={() => { setMore(false); onEdit(f) }}><Pencil /> {t('actions.edit')}</button>
          <button className="dropdown-item" onClick={() => { setMore(false); onReschedule(f) }}><CalendarClock /> {t('followups.reschedule')}</button>
          <button className="dropdown-item danger" onClick={() => { setMore(false); onDelete(f) }}><Trash2 /> {t('actions.delete')}</button>
        </div>}
      </div>
    </div>
  )
}
