import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CalendarClock, CheckCheck, Download, FileText, Handshake, UserRound } from '../ui/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, apiBase } from '../../services/api'
import useClickOutside from '../../hooks/useClickOutside'
import { relative } from '../../utils/format'
import { notificationMessage, notificationTitle } from '../../utils/notifications'
import { registerWorker, syncSubscription } from '../../utils/push'

/** One small icon per kind of notification (same mapping as the mobile app). */
export function NotificationIcon({ kind = '' }) {
  const Icon = kind.startsWith('follow_up') ? CalendarClock : kind === 'deal_reminder' ? Handshake : kind.startsWith('plan') ? FileText
    : kind === 'app_update' ? Download : /^(account|identity|registration|agent|password)/.test(kind) ? UserRound : Bell
  return <span className="notif-ico" aria-hidden="true"><Icon /></span>
}

/**
 * Notification bell. Agents get live updates over Server-Sent Events (new reminders appear at once) and can turn
 * on browser notifications here; the list is also refreshed on focus and every 2 minutes as a fallback.
 */
export default function NotificationBell({ admin = false }) {
  const base = admin ? '/admin/notifications' : '/notifications'
  const [open, setOpen] = useState(false)
  const [data, setData] = useState({ items: [], unread: 0 })
  const ref = useRef(null)
  const navigate = useNavigate()
  const { t } = useTranslation()
  useClickOutside(ref, () => setOpen(false), open)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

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

  const markRead = async (n) => { if (!n.read) { try { await api.post(`${base}/${n.id}/read`) } catch { /* ignore */ } } }
  // Only a click on a notification navigates: mark it read, close the popup, lower the count at once, then open its page.
  const openItem = async (n) => {
    setOpen(false)
    if (!n.read) setData((d) => ({ ...d, unread: Math.max(0, (d.unread || 0) - 1), items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) }))
    await markRead(n); load(); window.dispatchEvent(new Event('notifications:changed'))
    if (/^https?:\/\//.test(n.link || '')) window.open(n.link, '_blank', 'noopener')
    else if (n.link) navigate(n.link)
  }
  const readAll = async () => { await api.post(`${base}/read-all`); load() }
  return (
    <div className="dropdown" ref={ref}>
      <button className="notif-btn" data-tour="bell" onClick={() => { setOpen((o) => !o); if (!open) load() }} aria-label={t('notifications.bell_label', { count: data.unread })}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {data.unread > 0 && <span className="dot-badge">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>
      {open && (
        <div className="dropdown-menu notif-panel">
          <div className="notif-head">
            <strong>{t('nav.notifications')}{data.unread > 0 && <span className="badge badge-primary" style={{ marginLeft: 8 }}>{data.unread}</span>}</strong>
            {data.unread > 0 && <button className="btn btn-ghost btn-sm" onClick={readAll}><CheckCheck /> {t('notifications.mark_all_read')}</button>}
          </div>
          <div className="notif-list">
            {data.items.length === 0 && <div className="notif-empty"><Bell /><span>{t('notifications.empty')}</span></div>}
            {data.items.map((n) => (
              <div key={n.id} className={`notif-item ${n.read ? '' : 'unread'} ${n.kind === 'follow_up_overdue' ? 'overdue' : ''}`} onClick={() => openItem(n)} role="button" tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openItem(n)}>
                <NotificationIcon kind={n.kind} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="notif-title">{notificationTitle(n)}</div>
                  <div className="notif-msg">{notificationMessage(n)}</div>
                  <div className="notif-time">{relative(n.created_at)}</div>
                </div>
                {!n.read && <span className="dot" aria-label={t('notifications.unread')} />}
              </div>
            ))}
          </div>
          {!admin && <Link className="notif-all" to="/notifications" onClick={() => setOpen(false)}>{t('notifications.view_all')}</Link>}
        </div>
      )}
    </div>
  )
}
