import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, BellRing, CalendarClock, CheckCircle2, Clock, Eye, Handshake, History, IndianRupee, LayoutGrid, Lightning, MapPin, Pencil, Search, UserRound, XCircle } from '../../components/ui/icons'
import PageHeader from '../../components/common/PageHeader'
import CallButton from '../../components/common/CallButton'
import FormInput from '../../components/forms/FormInput'
import TextArea from '../../components/forms/TextArea'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Modal from '../../components/ui/Modal'
import Pagination from '../../components/ui/Pagination'
import RowMenu from '../../components/ui/RowMenu'
import StatusBadge, { MetaItem } from '../../components/ui/StatusBadge'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import useDebounce from '../../hooks/useDebounce'
import useFetch from '../../hooks/useFetch'
import useWindowEvent from '../../hooks/useWindowEvent'
import { api } from '../../services/api'
import { fromIst, inr, istDateTime, istParts, location } from '../../utils/format'
import { displayPhone } from '../../utils/phone'
import { byLabel } from '../../utils/notifications'

const VIEWS = [
  ['all', LayoutGrid, 'primary'], ['scheduled', CalendarClock, 'info'], ['immediate', Lightning, 'success'], ['closed', CheckCircle2, 'success'],
  ['pending', Clock, 'warning'], ['cancelled', XCircle, 'muted'], ['reminders', BellRing, 'info'],
]
const REM_STATES = ['upcoming', 'due', 'sent', 'cancelled']
const OPEN = ['scheduled', 'in_progress', 'pending']
const changed = () => { window.dispatchEvent(new Event('deals:changed')); window.dispatchEvent(new Event('notifications:refresh')) }

function DealStatus({ d }) {
  const { t } = useTranslation()
  if (d.overdue) return <StatusBadge status="overdue" label={t('deals.past_due')} />
  return <StatusBadge status={d.status} label={t(`deals.statuses.${d.status}`)} />
}

function NextReminder({ d }) {
  const { t } = useTranslation()
  const r = (d.reminders || [])[0]
  if (!r) return <span className="muted xs">{t('deals.no_reminders')}</span>
  return <MetaItem icon={BellRing} className="num xs">{t(`deals.stages.${r.stage}`)} · {istDateTime(r.remind_at)}</MetaItem>
}

/** View Deal: every detail, the reminders of the current schedule and the status history. */
function DealView({ id, onClose, onAction }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  const { data, error, loading, reload } = useFetch(() => (id ? api.get(`/deals/${id}`) : Promise.resolve(null)), [id])
  useWindowEvent('deals:changed', () => id && reload(true))
  const d = data?.deal
  return (
    <Modal open={!!id} onClose={onClose} size="sell" title={d ? <span className="row" style={{ gap: 8 }}><Handshake size={20} />{d.deal_ref}</span> : t('deals.view_deal')}
      footer={d && OPEN.includes(d.status) ? <DealButtons d={d} onAction={onAction} /> : <button className="btn btn-secondary" onClick={onClose}>{t('actions.close')}</button>}>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading || !d ? <LoadingSkeleton rows={4} /> : (
        <div className="stack">
          <div className="row wrap" style={{ gap: 12 }}><DealStatus d={d} /><StatusBadge status={d.sale_type === 'immediate' ? 'available' : 'scheduled'} label={t(`deals.sale_types.${d.sale_type}`)} /></div>
          <dl className="deal-facts">
            <div><dt>{t('deals.property')}</dt><dd><Link to={`/properties/${d.property_id}`} onClick={onClose}><span className="mono">{d.property.ref}</span>{d.property.title && d.property.title !== d.property.ref ? ` · ${d.property.title}` : ''}</Link><div className="xs muted">{label('property_categories', d.property.category)}</div></dd></div>
            <div><dt>{t('fields.location')}</dt><dd>{location(d.property) || '—'}</dd></div>
            <div><dt>{t('deals.buyer')}</dt><dd>{d.buyer_id ? <Link to={`/buyers/${d.buyer_id}`} onClick={onClose}>{d.buyer.name}</Link> : d.buyer.name}<div className="xs muted num">{d.buyer.mobile ? displayPhone(d.buyer.mobile) : '—'}{d.buyer.ref ? ` · ${d.buyer.ref}` : ''}</div></dd></div>
            <div><dt>{t('deals.price')}</dt><dd className="num">{inr(d.price)}</dd></div>
            {d.scheduled_at && <div><dt>{t('deals.scheduled_for')}</dt><dd className="num">{istDateTime(d.scheduled_at)}</dd></div>}
            {d.sold_at && <div><dt>{t('deals.sold_on')}</dt><dd className="num">{istDateTime(d.sold_at)}</dd></div>}
            {d.cancelled_at && <div><dt>{t('deals.cancelled_on')}</dt><dd className="num">{istDateTime(d.cancelled_at)}{d.cancel_reason ? <div className="xs muted">{d.cancel_reason}</div> : null}</dd></div>}
            {d.remarks && <div className="span-all"><dt>{t('deals.remarks')}</dt><dd>{d.remarks}</dd></div>}
          </dl>
          {d.all_reminders?.length > 0 && (
            <div>
              <h4 className="row" style={{ gap: 6, margin: '4px 0 8px' }}><BellRing size={18} />{t('deals.reminders')}</h4>
              <div className="deal-rems">
                {d.all_reminders.map((r) => <div key={r.id} className="row between"><span>{t(`deals.stages.${r.stage}`)} · <span className="num">{istDateTime(r.remind_at)}</span></span><StatusBadge status={r.state} label={t(`deals.rem_states.${r.state}`)} /></div>)}
              </div>
            </div>
          )}
          {d.history?.length > 0 && (
            <div>
              <h4 className="row" style={{ gap: 6, margin: '4px 0 8px' }}><History size={18} />{t('deals.history')}</h4>
              <div className="deal-rems">
                {d.history.map((h, i) => <div key={i} className="row between"><span>{h.from ? `${t(`deals.statuses.${h.from}`)} → ` : ''}{t(`deals.statuses.${h.to}`)}{h.note === 'rescheduled' ? ` · ${t('deals.rescheduled')}` : ''}</span><span className="xs muted num">{byLabel(h.by)} · {istDateTime(h.at)}</span></div>)}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function DealButtons({ d, onAction }) {
  const { t } = useTranslation()
  return <>
    <button className="btn btn-danger-outline" onClick={() => onAction('cancel', d)}><Ban /> {t('deals.cancel_deal')}</button>
    <button className="btn btn-secondary" onClick={() => onAction('reschedule', d)}><CalendarClock /> {t('deals.reschedule')}</button>
    <button className="btn btn-primary" onClick={() => onAction('sold', d)}><CheckCircle2 /> {t('deals.mark_sold')}</button>
  </>
}

function EditDeal({ d, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [v, setV] = useState({ price: '', remarks: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (d) { setV({ price: d.price?.rupees ?? '', remarks: d.remarks || '' }); setErr('') } }, [d])
  const save = async () => {
    if (!(Number(String(v.price).replace(/,/g, '')) > 0)) { setErr(t('deals.price_required')); return }
    setBusy(true)
    try { await api.patch(`/deals/${d.id}`, { price: String(v.price), remarks: v.remarks.trim() || null }); toast.success(t('deals.updated')); changed(); onClose() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open={!!d} onClose={onClose} title={t('deals.edit_deal')} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner" />}{t('actions.save')}</button></>}>
      {d && <p className="small muted" style={{ marginTop: 0 }}>{d.deal_ref} · {d.property.ref}</p>}
      <div className="stack">
        <FormInput label={t('deals.price')} required inputMode="decimal" icon={IndianRupee} value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />
        <TextArea label={t('deals.remarks')} rows={3} maxLength={1000} value={v.remarks} onChange={(e) => setV({ ...v, remarks: e.target.value })} />
      </div>
      {err && <div className="alert alert-danger" style={{ marginTop: 10 }}>{err}</div>}
    </Modal>
  )
}

function RescheduleDeal({ d, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [v, setV] = useState({ date: '', time: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (d) { const p = istParts(d.scheduled_at && new Date(d.scheduled_at) > new Date() ? d.scheduled_at : new Date(Date.now() + 86400000).toISOString()); setV(p); setErr('') } }, [d])
  const save = async () => {
    if (!v.date || !v.time) { setErr(t('validation.date_required')); return }
    const at = fromIst(v.date, v.time)
    if (new Date(at) <= new Date()) { setErr(t('deals.future_only')); return }
    setBusy(true)
    try { await api.post(`/deals/${d.id}/reschedule`, { scheduled_at: at }); toast.success(t('deals.rescheduled_toast')); changed(); onClose() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open={!!d} onClose={onClose} title={t('deals.reschedule')} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>{t('actions.cancel')}</button>
      <button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner" />}{t('actions.save')}</button></>}>
      {d && <p className="small muted" style={{ marginTop: 0 }}>{d.deal_ref} · {d.property.ref} · {d.buyer.name}</p>}
      <div className="form-grid">
        <FormInput label={t('deals.sale_date')} type="date" min={istParts().date} required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        <FormInput label={t('deals.sale_time')} type="time" required hint={t('followups.ist_hint')} value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} />
      </div>
      <p className="xs muted">{t('deals.reminders_note')}</p>
      {err && <div className="alert alert-danger" style={{ marginTop: 10 }}>{err}</div>}
    </Modal>
  )
}

function DealRow({ d, onOpen, menu }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  return (
    <div className={`deal-card ${d.status === 'cancelled' ? 'done' : ''}`} onClick={() => onOpen(d)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(d)}>
      <div className="deal-c-main">
        <strong className="truncate"><span className="mono">{d.deal_ref}</span> · {d.property.ref}</strong>
        <span className="xs muted truncate">{label('property_categories', d.property.category)}</span>
        <span className="xs muted truncate row" style={{ gap: 4 }}><MapPin size={13} />{location(d.property) || '—'}</span>
      </div>
      <div className="deal-c-buyer"><span className="fu-c-lbl">{t('deals.buyer')}</span>
        <MetaItem icon={UserRound}><span className="truncate">{d.buyer.name || '—'}</span></MetaItem>
        <span className="xs muted num">{d.buyer.mobile ? displayPhone(d.buyer.mobile) : ''}</span>
      </div>
      <div className="deal-c-price"><span className="fu-c-lbl">{t('deals.price')}</span><strong className="num">{inr(d.price)}</strong><span className="xs muted">{t(`deals.sale_types.${d.sale_type}`)}</span></div>
      <div className="deal-c-when"><span className="fu-c-lbl">{d.sold_at ? t('deals.sold_on') : t('deals.scheduled_for')}</span>
        <span className="num small">{d.sold_at ? istDateTime(d.sold_at) : d.scheduled_at ? istDateTime(d.scheduled_at) : '—'}</span>
        {d.sold_at && d.scheduled_at && <span className="xs muted num">{t('deals.scheduled_for')}: {istDateTime(d.scheduled_at)}</span>}
      </div>
      <div className="deal-c-status"><span className="fu-c-lbl">{t('fields.status')}</span><DealStatus d={d} />{OPEN.includes(d.status) && <NextReminder d={d} />}</div>
      <div className="deal-c-actions" onClick={(e) => e.stopPropagation()}>
        {d.buyer.mobile && <CallButton number={d.buyer.mobile} name={d.buyer.name} />}
        {menu}
      </div>
    </div>
  )
}

function Reminders({ onOpen }) {
  const { t } = useTranslation()
  const [state, setState] = useState('upcoming')
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useFetch(() => api.get('/deals/reminders', { state, page }), [state, page])
  useWindowEvent(['deals:changed', 'notifications:live'], () => reload(true))
  return (
    <div className="card">
      <div className="status-strip" role="tablist">
        {REM_STATES.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={state === k} className={`status-tab ${state === k ? 'active' : ''}`} onClick={() => { setState(k); setPage(1) }}>
            <span>{t(`deals.rem_states.${k}`)}</span><span className="status-tab-n num">{data?.counts?.[k] ?? '·'}</span>
          </button>
        ))}
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <div className="card-body"><LoadingSkeleton /></div> : !data.items.length
        ? <EmptyState title={t('deals.no_reminders_title')} message={t('deals.no_reminders_text')} />
        : <div className="deal-list">{data.items.map((r) => (
          <div key={r.id} className="rem-row" onClick={() => r.deal && onOpen(r.deal)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && r.deal && onOpen(r.deal)}>
            <div><MetaItem icon={BellRing}>{t(`deals.stages.${r.stage}`)}</MetaItem><span className="xs muted num">{istDateTime(r.remind_at)}</span></div>
            <div className="truncate"><strong className="small"><span className="mono">{r.deal?.deal_ref}</span> · {r.deal?.property?.ref}</strong><div className="xs muted truncate">{location(r.deal?.property || {}) || '—'}</div></div>
            <div className="truncate"><span className="small">{r.deal?.buyer?.name || '—'}</span><div className="xs muted num">{r.deal?.buyer?.mobile ? displayPhone(r.deal.buyer.mobile) : ''}</div></div>
            <div className="hide-sm"><span className="xs muted">{t('deals.scheduled_for')}</span><div className="small num">{istDateTime(r.scheduled_at)}</div></div>
            <StatusBadge status={r.state} label={t(`deals.rem_states.${r.state}`)} />
          </div>
        ))}</div>}
      {data && data.pages > 1 && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
    </div>
  )
}

/** Deals & Reminders: every sale of the agent's properties, its status and its reminders (private to the agent). */
export default function Deals() {
  const { t } = useTranslation()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState(null)
  const [resched, setResched] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const dq = useDebounce(q)
  const openId = params.get('open')
  const listView = view === 'reminders' ? 'all' : view
  const { data, error, loading, reload } = useFetch(() => api.get('/deals', { view: listView, q: dq || undefined, page }), [listView, dq, page])
  useWindowEvent(['deals:changed', 'notifications:live'], () => reload(true))

  const open = (d) => setParams((p) => { const n = new URLSearchParams(p); n.set('open', d.id); return n })
  const close = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('open'); return n })
  const act = (kind, d) => {
    if (kind === 'edit') return setEdit(d)
    if (kind === 'reschedule') return setResched(d)
    setConfirm({ kind, d })
  }
  const runConfirm = async (reason) => {
    const { kind, d } = confirm
    if (kind === 'sold') await api.post(`/deals/${d.id}/complete`)
    else if (kind === 'pending') await api.post(`/deals/${d.id}/status`, { status: 'pending' })
    else if (kind === 'progress') await api.post(`/deals/${d.id}/status`, { status: 'in_progress' })
    else if (kind === 'cancel') await api.post(`/deals/${d.id}/cancel`, { reason: reason || null })
    toast.success(t(`deals.done.${kind}`, { ref: d.deal_ref }))
    changed()
  }
  const menu = (d) => {
    const live = OPEN.includes(d.status)
    return <RowMenu items={[
      { label: t('deals.view_deal'), icon: Eye, onClick: () => open(d) },
      ...(d.status !== 'cancelled' ? [{ label: t('deals.edit_deal'), icon: Pencil, onClick: () => act('edit', d) }] : []),
      ...(live ? [
        { label: t('deals.reschedule'), icon: CalendarClock, onClick: () => act('reschedule', d) },
        { label: t('deals.mark_sold'), icon: CheckCircle2, onClick: () => act('sold', d) },
        ...(d.status !== 'in_progress' ? [{ label: t('deals.mark_progress'), icon: Handshake, onClick: () => act('progress', d) }] : []),
        ...(d.status !== 'pending' ? [{ label: t('deals.mark_pending'), icon: Clock, onClick: () => act('pending', d) }] : []),
        { label: t('deals.cancel_deal'), icon: Ban, onClick: () => act('cancel', d), danger: true },
      ] : []),
    ]} />
  }
  const c = confirm
  return (
    <div className="stack lg mod-deals">
      <PageHeader title={t('nav.deals')} description={t('deals.subtitle')} />
      <div className="fu-summary deal-summary">
        {VIEWS.map(([id, Icon, tone]) => (
          <button key={id} className={`fu-sum tone-${tone} ${view === id ? 'active' : ''}`} onClick={() => { setView(id); setPage(1) }}>
            <span className="fu-sum-icon"><Icon /></span>
            <span className="fu-sum-text"><strong>{data?.counts?.[id] ?? '–'}</strong><span>{t(`deals.views.${id}`)}</span></span>
          </button>
        ))}
      </div>
      {view === 'reminders' ? <Reminders onOpen={open} /> : (
        <div className="card">
          <div className="toolbar fu-toolbar">
            <div className="input-group fu-search"><Search /><input className="input" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder={t('deals.search')} /></div>
          </div>
          {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <div className="card-body"><LoadingSkeleton /></div> : !data.items.length
            ? <EmptyState title={q ? t('deals.no_match') : t('deals.empty_title')} message={q ? t('states.try_different') : t('deals.empty_text')}
              action={<Link className="btn btn-primary btn-sm" to="/properties"><Handshake /> {t('deals.go_properties')}</Link>} />
            : <div className="deal-list">
              <div className="deal-list-head" aria-hidden="true"><span>{t('deals.deal')}</span><span>{t('deals.buyer')}</span><span>{t('deals.price')}</span><span>{t('deals.date')}</span><span>{t('fields.status')}</span><span /></div>
              {data.items.map((d) => <DealRow key={d.id} d={d} onOpen={open} menu={menu(d)} />)}
            </div>}
          {data && data.pages > 1 && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
        </div>
      )}
      <DealView id={openId} onClose={close} onAction={act} />
      <EditDeal d={edit} onClose={() => setEdit(null)} />
      <RescheduleDeal d={resched} onClose={() => setResched(null)} />
      <ConfirmDialog open={!!c} onClose={() => setConfirm(null)} onConfirm={runConfirm} danger={c?.kind === 'cancel'}
        title={c ? t(`deals.confirm.${c.kind}_title`, { ref: c.d.deal_ref }) : ''} message={c ? t(`deals.confirm.${c.kind}_text`, { ref: c.d.property.ref }) : ''}
        confirmLabel={c ? t(`deals.confirm.${c.kind}_button`) : ''} requireReason={c?.kind === 'cancel'} reasonOptional reasonLabel={t('deals.cancel_reason')} />
    </div>
  )
}
