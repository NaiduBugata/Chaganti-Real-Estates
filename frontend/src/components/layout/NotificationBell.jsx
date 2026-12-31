import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, Check, CheckCheck, Eye } from '../ui/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, apiBase } from '../../services/api'
import useClickOutside from '../../hooks/useClickOutside'
import { useToast } from '../../context/ToastContext'
import { relative } from '../../utils/format'
import { notificationMessage, notificationTitle } from '../../utils/notifications'
import { enablePush, pushStatus, registerWorker, syncSubscription } from '../../utils/push'
import { SnoozeMenu, complete } from '../followups/FollowUpActions'
import CallNow, { ContactLine } from '../followups/CallNow'

const FU_KINDS = ['follow_up_reminder', 'follow_up_overdue', 'follow_up_upcoming']

/**
 * Notification bell. Agents get live updates over Server-Sent Events (new reminders appear at once) and can turn
 * on browser notifications here; the list is also refreshed on focus and every 2 minutes as a fallback.
 */
export default function NotificationBell({ admin = false }) {
  const base = admin ? '/admin/notifications' : '/notifications'
  const [open, setOpen] = useState(false)
  const [data, setData] = useState({ items: [], unread: 0 })
  const [push, setPush] = useState(null)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const toast = useToast()
  const { t } = useTranslation()
  useClickOutside(ref, () => setOpen(false), open)

  const load = useCallback(async () => {
    try { setData(await api.get(base, { page_size: 10 })) } catch { /* ignore transient */ }
  }, [base])

  useEffect(() => {
    load()
    const timer = setInterval(load, 60000)  // on serverless hosting there is no live stream, so this timer keeps the bell current
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    window.addEventListener('notifications:refresh', onFocus)
    window.addEventListener('followups:changed', onFocus)
    let es = null
    let onSw = null
    if (!admin) {
      registerWorker().then(() => syncSubscription())
      onSw = (e) => { if (e.data?.type === 'notifications:refresh') load() }
      navigator.serviceWorker?.addEventListener('message', onSw)
      if (typeof EventSource !== 'undefined') {
        es = new EventSource(`${apiBase}/notifications/stream`)
        es.addEventListener('notification', (e) => {
          let ev = {}
          try { ev = JSON.parse(e.data) } catch { /* keep-alive or old format */ }
          if (ev.type === 'deals' || ev.kind === 'deal_reminder') window.dispatchEvent(new Event('deals:changed'))  // sales changed in another tab or by the scheduler
          if (ev.type === 'deals') return
          load(); window.dispatchEvent(new Event('notifications:live'))
        })
      }
    }
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus); window.removeEventListener('notifications:refresh', onFocus); window.removeEventListener('followups:changed', onFocus)
      if (onSw) navigator.serviceWorker?.removeEventListener('message', onSw)
      es?.close()
    }
  }, [load, admin])

  useEffect(() => { if (open && !admin && push === null) pushStatus().then(setPush) }, [open, admin, push])

  const markRead = async (n) => { if (!n.read) { try { await api.post(`${base}/${n.id}/read`) } catch { /* ignore */ } } }
  const openItem = async (n) => { setOpen(false); await markRead(n); load(); if (/^https?:\/\//.test(n.link || "")) window.open(n.link, "_blank", "noopener"); else if (n.link) navigate(n.link) }
  const readAll = async () => { await api.post(`${base}/read-all`); load() }
  const turnOnPush = async () => {
    setBusy(true)
    try {
      const s = await enablePush()
      setPush(s)
      if (s === 'enabled') toast.success(t('push.enabled_toast'))
      else if (s === 'denied') toast.error(t('push.denied'))
    } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  const fuStub = (n) => ({ id: n.follow_up_id, status: 'pending' })

  return (
    <div className="dropdown" ref={ref}>
      <button className="notif-btn" onClick={() => { setOpen((o) => !o); if (!open) load() }} aria-label={t('notifications.bell_label', { count: data.unread })}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {data.unread > 0 && <span className="dot-badge">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>
      {open && (
        <div className="dropdown-menu notif-panel">
          <div className="row between" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
            <strong>{t('nav.notifications')}{data.unread > 0 && <span className="badge badge-primary" style={{ marginLeft: 8 }}>{data.unread}</span>}</strong>
            {data.unread > 0 && <button className="btn btn-ghost btn-sm" onClick={readAll}><CheckCheck /> {t('notifications.mark_all_read')}</button>}
          </div>
          {!admin && push && push !== 'enabled' && push !== 'unsupported' && (
            <div className="notif-push">
              <BellRing />
              <div className="grow xs">{t(`push.status.${push}`)}</div>
              {push === 'off' && <button className="btn btn-primary btn-sm" onClick={turnOnPush} disabled={busy}>{busy && <span className="spinner" />}{t('push.enable')}</button>}
            </div>
          )}
          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            {data.items.length === 0 && <div className="state" style={{ padding: 28 }}><p className="small">{t('notifications.all_caught_up')}</p></div>}
            {data.items.map((n) => {
              const fu = !admin && n.follow_up_id && FU_KINDS.includes(n.kind)
              return (
                <div key={n.id} className={`notif-item ${n.read ? '' : 'unread'} ${n.kind === 'follow_up_overdue' ? 'overdue' : ''}`} onClick={() => openItem(n)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openItem(n)}>
                  {!n.read ? <span className="dot" /> : <span style={{ width: 8 }} />}
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small" style={{ fontWeight: 600 }}>{notificationTitle(n)}</div>
                    <div className="xs muted">{notificationMessage(n)}</div>
                    {fu && n.contact && <div className="notif-contact"><ContactLine contact={n.contact} /></div>}
                    <div className="xs muted" style={{ marginTop: 2 }}>{relative(n.created_at)}</div>
                    {fu && (
                      <div className="notif-actions" onClick={(e) => e.stopPropagation()}>
                        <button className="btn btn-ghost btn-xs" onClick={() => openItem(n)}><Eye /> {t('notifications.view_followup')}</button>
                        <SnoozeMenu f={fuStub(n)} small={false} onDone={async () => { await markRead(n); load() }} />
                        <button className="btn btn-ghost btn-xs" onClick={async () => { await complete(fuStub(n), toast, t); await markRead(n); load() }}><Check /> {t('followups.complete')}</button>
                        {!n.read && <button className="btn btn-ghost btn-xs" onClick={async () => { await markRead(n); load() }}>{t('notifications.mark_read')}</button>}
                      </div>
                    )}
                    {fu && n.contact && <div className="notif-call"><CallNow contact={n.contact} size="xs" /></div>}
                  </div>
                </div>
              )
            })}
          </div>
          {!admin && <div style={{ padding: 8, borderTop: '1px solid var(--border)' }}><Link className="dropdown-item" style={{ justifyContent: 'center' }} to="/notifications" onClick={() => setOpen(false)}>{t('notifications.view_all')}</Link></div>}
        </div>
      )}
    </div>
  )
}
