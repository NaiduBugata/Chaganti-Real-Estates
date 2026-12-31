import { useEffect, useMemo, useState } from 'react'
import { AlarmClock, BellOff, BellRing, CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, List, Plus, Search, TriangleAlert } from '../../components/ui/icons'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import PageHeader from '../../components/common/PageHeader'
import FollowUpModal from '../../components/followups/FollowUpModal'
import FollowUpActions, { SnoozeMenu, complete } from '../../components/followups/FollowUpActions'
import FormInput from '../../components/forms/FormInput'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import Pagination from '../../components/ui/Pagination'
import { MetaItem } from '../../components/ui/StatusBadge'
import { FollowUpPriority, FollowUpStatus, FollowUpType } from '../../components/followups/FollowUpMeta'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { fromIst, istDateTime, istParts, istTime } from '../../utils/format'

import CallNow, { ContactLine } from '../../components/followups/CallNow'

export { default as FollowUpModal } from '../../components/followups/FollowUpModal'

const VIEWS = [
  { id: 'today', icon: CalendarClock, tone: 'primary' }, { id: 'upcoming', icon: Clock, tone: 'info' },
  { id: 'next24', icon: AlarmClock, tone: 'warning' }, { id: 'overdue', icon: TriangleAlert, tone: 'pastdue' },
  { id: 'completed', icon: CheckCircle2, tone: 'success' }, { id: 'all', icon: List, tone: 'muted' },
]
const recordLink = (f) => (f.related_type && f.related_type !== 'none' && f.related_id ? `/${f.related_type === 'property' ? 'properties' : `${f.related_type}s`}/${f.related_id}` : null)

export function ReminderBadge({ f }) {
  const { t } = useTranslation()
  if (f.status !== 'pending' || !f.reminder_enabled || f.reminder_state === 'off' || f.reminder_state === 'cancelled')
    return <span className="fu-rem muted"><BellOff />{t('followups.reminder_off')}</span>
  if (f.reminder_state === 'sent') return <span className="fu-rem"><BellRing />{t('followups.reminder_sent')}</span>
  return <span className="fu-rem on"><BellRing />{f.snoozed_until ? t('followups.snoozed_until', { time: istTime(f.snoozed_until) }) : t('followups.reminder_at', { time: istDateTime(f.remind_at) })}</span>
}

function RelatedLine({ f }) {
  const { t } = useTranslation()
  if (!f.related_name) return <span className="muted">{t('followups.related_types.none')}</span>
  const to = recordLink(f)
  return <span>{t(`followups.related_types.${f.related_type}`)}: {to ? <Link to={to} onClick={(e) => e.stopPropagation()}>{f.related_name}</Link> : f.related_name}{f.related_ref ? ` (${f.related_ref})` : ''}</span>
}

export function FollowUpDetails({ f, open, onClose, onEdit, onReschedule, onDelete, focusCall = false }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { label } = useMeta()
  if (!f) return null
  const pending = f.status === 'pending'
  return (
    <Modal open={open} onClose={onClose} title={f.title} footer={<>
      <button className="btn btn-danger-outline btn-sm" onClick={() => onDelete(f)}>{t('actions.delete')}</button>
      <span className="grow" />
      <button className="btn btn-secondary btn-sm" onClick={() => onEdit(f)}>{t('actions.edit')}</button>
      <button className="btn btn-secondary btn-sm" onClick={() => onReschedule(f)}>{t('followups.reschedule')}</button>
      {pending && <SnoozeMenu f={f} small={false} onDone={onClose} />}
      {pending && <button className="btn btn-primary btn-sm" onClick={async () => { await complete(f, toast, t); onClose() }}>{t('followups.mark_complete')}</button>}
    </>}>
      <div className="fu-meta-row">
        <FollowUpStatus f={f} /><FollowUpPriority f={f} /><FollowUpType f={f} />
      </div>
      <dl className="dl">
        <div><dt>{t('followups.scheduled_for')}</dt><dd>{istDateTime(f.due_at)} IST</dd></div>
        {!f.contact && <div><dt>{t('followups.related_to')}</dt><dd><RelatedLine f={f} /></dd></div>}
        {f.contact ? <div className="dl-wide"><dt>{t('contact.label')}</dt><dd className="stack sm"><ContactLine contact={f.contact} /><CallNow contact={f.contact} autoFocus={focusCall} /></dd></div>
          : f.related_mobile && <div><dt>{t('fields.mobile')}</dt><dd className="num">{f.related_mobile}</dd></div>}
        <div><dt>{t('followups.reminder')}</dt><dd><ReminderBadge f={f} /></dd></div>
        {f.completed_at && <div><dt>{t('followups.completed_on')}</dt><dd>{istDateTime(f.completed_at)}</dd></div>}
      </dl>
      {f.description && <p className="small pre-wrap" style={{ marginTop: 12 }}>{f.description}</p>}
    </Modal>
  )
}

export function RescheduleModal({ f, open, onClose, onSaved }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [d, setD] = useState({ date: '', time: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open && f) { const base = new Date(f.due_at) > new Date() ? f.due_at : new Date(Date.now() + 3600000).toISOString(); setD(istParts(base)); setErr('') } }, [open, f])
  const save = async () => {
    if (!d.date || !d.time) { setErr(t('validation.datetime_required')); return }
    const due = fromIst(d.date, d.time)
    if (new Date(due) <= new Date()) { setErr(t('followups.time_in_past')); return }
    setBusy(true)
    try {
      await api.post(`/follow-ups/${f.id}/reschedule`, { due_at: due })
      toast.success(t('followups.rescheduled')); window.dispatchEvent(new Event('followups:changed')); onSaved?.(); onClose()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('followups.reschedule')} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner" />}{t('actions.save')}</button></>}>
      {f && <p className="small muted" style={{ marginTop: 0 }}>{f.title}</p>}
      <div className="form-grid">
        <FormInput label={t('followups.date')} type="date" required value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
        <FormInput label={t('followups.time')} type="time" required hint={t('followups.ist_hint')} value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} />
      </div>
      {err && <div className="alert alert-danger" style={{ marginTop: 10 }}>{err}</div>}
    </Modal>
  )
}

function FollowUpCard({ f, onOpen, actions }) {
  const { t } = useTranslation()
  return (
    <div className={`fu-card prio-${f.priority} ${f.overdue ? 'overdue' : ''} ${f.status !== 'pending' ? 'done' : ''}`} onClick={() => onOpen(f)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(f)}>
      <div className="fu-c-main">
        <strong className="fu-title">{f.title}</strong>
        <span className="fu-c-sub small"><RelatedLine f={f} /></span>
        <span className="xs"><ReminderBadge f={f} /></span>
      </div>
      <div className="fu-c-when"><span className="fu-c-lbl">{t('followups.scheduled_for')}</span><MetaItem icon={CalendarClock} className="num">{istDateTime(f.due_at)}</MetaItem></div>
      <div className="fu-c-type"><span className="fu-c-lbl">{t('followups.type')}</span><FollowUpType f={f} /></div>
      <div className="fu-c-prio"><span className="fu-c-lbl">{t('fields.priority')}</span><FollowUpPriority f={f} /></div>
      <div className="fu-c-status"><span className="fu-c-lbl">{t('fields.status')}</span><FollowUpStatus f={f} /></div>
      <div className="fu-c-actions" onClick={(e) => e.stopPropagation()}>{actions}</div>
      <span className="sr-only">{t('followups.view_details')}</span>
    </div>
  )
}

function CalendarView({ month, setMonth, items, onOpen }) {
  const { t, i18n } = useTranslation()
  const [y, m] = month
  const first = new Date(Date.UTC(y, m, 1))
  const lead = first.getUTCDay()
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const byDay = useMemo(() => {
    const map = {}
    for (const f of items) { const k = istParts(f.due_at).date; (map[k] ||= []).push(f) }
    return map
  }, [items])
  const today = istParts().date
  const pad = (n) => String(n).padStart(2, '0')
  const weekdays = [...Array(7)].map((_, i) => new Date(Date.UTC(2026, 1, 1 + i)).toLocaleDateString(i18n.language === 'te' ? 'te-IN' : 'en-IN', { weekday: 'short', timeZone: 'UTC' }))
  const title = first.toLocaleDateString(i18n.language === 'te' ? 'te-IN' : 'en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const go = (d) => { const n = new Date(Date.UTC(y, m + d, 1)); setMonth([n.getUTCFullYear(), n.getUTCMonth()]) }
  return (
    <div className="fu-cal">
      <div className="row between" style={{ padding: '10px 14px' }}>
        <button className="icon-btn sm" onClick={() => go(-1)} aria-label={t('followups.prev_month')}><ChevronLeft /></button>
        <strong>{title}</strong>
        <button className="icon-btn sm" onClick={() => go(1)} aria-label={t('followups.next_month')}><ChevronRight /></button>
      </div>
      <div className="fu-cal-grid">
        {weekdays.map((w) => <div key={w} className="fu-cal-head">{w}</div>)}
        {[...Array(lead)].map((_, i) => <div key={`e${i}`} className="fu-cal-day empty" />)}
        {[...Array(days)].map((_, i) => {
          const k = `${y}-${pad(m + 1)}-${pad(i + 1)}`
          const list = byDay[k] || []
          return (
            <div key={k} className={`fu-cal-day ${k === today ? 'today' : ''}`}>
              <div className="fu-cal-num">{i + 1}</div>
              {list.slice(0, 3).map((f) => (
                <button key={f.id} className={`fu-cal-item prio-${f.priority} ${f.overdue ? 'overdue' : ''} ${f.status !== 'pending' ? 'done' : ''}`} onClick={() => onOpen(f)} title={f.title}>
                  {istTime(f.due_at)} {f.title}
                </button>
              ))}
              {list.length > 3 && <div className="xs muted">{t('followups.more_count', { count: list.length - 3 })}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function FollowUps() {
  const { t } = useTranslation()
  const { options } = useMeta()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') || 'today'
  const openId = params.get('open')
  const callFocus = params.get('call') === '1'
  const [mode, setMode] = useState('list')
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [flt, setFlt] = useState({ priority: '', followup_type: '', related_type: '', date_from: '', date_to: '' })
  const [month, setMonth] = useState(() => { const p = istParts().date.split('-'); return [Number(p[0]), Number(p[1]) - 1] })
  const [modal, setModal] = useState({ open: false, item: null })
  const [details, setDetails] = useState(null)
  const [resched, setResched] = useState(null)
  const [del, setDel] = useState(null)
  const dq = useDebounce(q, 300)

  const query = useMemo(() => {
    const base = { q: dq || undefined, priority: flt.priority || undefined, followup_type: flt.followup_type || undefined, related_type: flt.related_type || undefined }
    if (mode === 'calendar') {
      const [y, m] = month
      const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
      return { ...base, view: 'all', date_from: `${y}-${String(m + 1).padStart(2, '0')}-01`, date_to: `${y}-${String(m + 1).padStart(2, '0')}-${last}`, page: 1, page_size: 300 }
    }
    return { ...base, view, date_from: flt.date_from || undefined, date_to: flt.date_to || undefined, page, page_size: 20 }
  }, [dq, flt, mode, month, view, page])
  const { data, error, loading, reload } = useFetch(() => api.get('/follow-ups', query), [JSON.stringify(query)])

  useEffect(() => {
    const on = () => reload(true)
    window.addEventListener('followups:changed', on)
    window.addEventListener('notifications:live', on)
    return () => { window.removeEventListener('followups:changed', on); window.removeEventListener('notifications:live', on) }
  }, [reload])

  // ?new=1 (from the Home quick actions) opens the add form
  useEffect(() => {
    if (params.get('new') !== '1') return
    setModal({ open: true, item: null })
    const p = new URLSearchParams(params); p.delete('new'); setParams(p, { replace: true })
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  // ?open=<id> (from a notification) opens that follow-up
  useEffect(() => {
    if (!openId) return
    api.get(`/follow-ups/${openId}`).then((d) => setDetails(d.follow_up)).catch((e) => toast.error(e))
  }, [openId]) // eslint-disable-line react-hooks/exhaustive-deps

  const closeDetails = () => { setDetails(null); if (openId) { const p = new URLSearchParams(params); p.delete('open'); p.delete('call'); setParams(p, { replace: true }) } }
  const setView = (v) => { const p = new URLSearchParams(params); p.set('view', v); p.delete('open'); setParams(p); setPage(1); setMode('list') }
  const setF = (k) => (e) => { setFlt({ ...flt, [k]: e.target.value }); setPage(1) }
  const hasFilters = q || Object.values(flt).some(Boolean)
  const open = (f) => setDetails(f)
  const handlers = { onView: open, onEdit: (f) => { setDetails(null); setModal({ open: true, item: f }) }, onReschedule: (f) => { setDetails(null); setResched(f) }, onDelete: (f) => { setDetails(null); setDel(f) } }

  return (
    <div>
      <PageHeader title={t('nav.followups')}
        actions={<button className="btn btn-primary" onClick={() => setModal({ open: true, item: null })}><Plus /> {t('followups.add')}</button>} />
      <div className="fu-summary">
        {VIEWS.map(({ id, icon: Icon, tone }) => (
          <button key={id} className={`fu-sum tone-${tone} ${mode === 'list' && view === id ? 'active' : ''}`} onClick={() => setView(id)}>
            <span className="fu-sum-icon"><Icon /></span>
            <span className="fu-sum-text"><strong>{data?.counts?.[id] ?? '–'}</strong><span>{t(`followups.views.${id}`)}</span></span>
          </button>
        ))}
      </div>
      <div className="card">
        <div className="toolbar fu-toolbar">
          <div className="input-group fu-search"><Search /><input className="input" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder={t('followups.search')} /></div>
          <select className="select input-sm" value={flt.priority} onChange={setF('priority')} aria-label={t('fields.priority')}>
            <option value="">{t('followups.all_priorities')}</option>{options('followup_priorities').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          <select className="select input-sm" value={flt.followup_type} onChange={setF('followup_type')} aria-label={t('followups.type')}>
            <option value="">{t('followups.all_types')}</option>{options('followup_types').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          <select className="select input-sm" value={flt.related_type} onChange={setF('related_type')} aria-label={t('followups.related_to')}>
            <option value="">{t('followups.all_related')}</option>{['seller', 'buyer', 'other', 'property', 'none'].map((r) => <option key={r} value={r}>{t(`followups.related_types.${r}`)}</option>)}</select>
          {mode === 'list' && <>
            <input type="date" className="input input-sm" value={flt.date_from} onChange={setF('date_from')} aria-label={t('followups.from_date')} title={t('followups.from_date')} />
            <input type="date" className="input input-sm" value={flt.date_to} onChange={setF('date_to')} aria-label={t('followups.to_date')} title={t('followups.to_date')} />
          </>}
          {hasFilters && <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setFlt({ priority: '', followup_type: '', related_type: '', date_from: '', date_to: '' }) }}>{t('actions.clear')}</button>}
          <span className="grow" />
          <div className="segmented">
            <button className={mode === 'list' ? 'active' : ''} onClick={() => setMode('list')}><List /> {t('followups.list')}</button>
            <button className={mode === 'calendar' ? 'active' : ''} onClick={() => setMode('calendar')}><CalendarDays /> {t('followups.calendar')}</button>
          </div>
        </div>
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <div className="card-body"><LoadingSkeleton /></div>
          : mode === 'calendar' ? <CalendarView month={month} setMonth={setMonth} items={data.items} onOpen={open} />
            : data.items.length === 0 ? <EmptyState icon={CalendarClock} title={t('followups.empty')} message={t('followups.empty_text')}
                action={<button className="btn btn-primary btn-sm" onClick={() => setModal({ open: true, item: null })}><Plus /> {t('followups.add')}</button>} />
              : <div className="fu-list"><div className="fu-list-head" aria-hidden="true"><span>{t('followups.col_followup')}</span><span>{t('followups.scheduled_for')}</span><span>{t('followups.type')}</span><span>{t('fields.priority')}</span><span>{t('fields.status')}</span><span /></div>{data.items.map((f) => <FollowUpCard key={f.id} f={f} onOpen={open} actions={<FollowUpActions f={f} {...handlers} />} />)}</div>}
        {data && mode === 'list' && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
      <FollowUpModal open={modal.open} initial={modal.item} onClose={() => setModal({ open: false, item: null })} />
      <FollowUpDetails f={details} open={!!details} onClose={closeDetails} focusCall={callFocus} {...handlers} />
      <RescheduleModal f={resched} open={!!resched} onClose={() => setResched(null)} />
      <ConfirmDialog open={!!del} danger title={t('followups.delete_title')} confirmLabel={t('actions.delete')} message={t('confirm.delete_named', { name: del?.title })}
        onClose={() => setDel(null)} onConfirm={async () => { await api.del(`/follow-ups/${del.id}`); toast.success(t('followups.deleted')); window.dispatchEvent(new Event('notifications:refresh')); reload(true) }} />
    </div>
  )
}
