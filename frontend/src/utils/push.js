import { api } from '../services/api'

/** Browser notifications (Web Push with VAPID). Permission is only ever requested from a button the agent presses. */
export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext

const toKey = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

export async function registerWorker() {
  if (!pushSupported()) return null
  try { return await navigator.serviceWorker.register('/sw.js') } catch { return null }
}

/** If this browser already allowed notifications, make sure the server has its subscription (e.g. after a database reset). */
export async function syncSubscription() {
  if (!pushSupported() || Notification.permission !== 'granted') return
  const reg = await registerWorker()
  const sub = reg && await reg.pushManager.getSubscription()
  if (sub) { const j = sub.toJSON(); try { await api.post('/push/subscribe', { endpoint: j.endpoint, keys: j.keys }) } catch { /* ignore */ } }
}

export const sendTestPush = () => api.post('/push/test')

/** 'unsupported' | 'not_configured' | 'denied' | 'enabled' | 'off' */
export async function pushStatus() {
  if (!pushSupported()) return 'unsupported'
  let cfg
  try { cfg = await api.get('/push/config') } catch { return 'off' }
  if (!cfg.enabled) return 'not_configured'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await registerWorker()
  const sub = reg && await reg.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'enabled' : 'off'
}

/** Must be called from a click. Returns the resulting status. */
export async function enablePush() {
  if (!pushSupported()) return 'unsupported'
  const cfg = await api.get('/push/config')
  if (!cfg.enabled || !cfg.public_key) return 'not_configured'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off'
  const reg = await registerWorker()
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(cfg.public_key) })
  const j = sub.toJSON()
  await api.post('/push/subscribe', { endpoint: j.endpoint, keys: j.keys })
  return 'enabled'
}

export async function disablePush() {
  const reg = pushSupported() && await navigator.serviceWorker.getRegistration('/sw.js')
  const sub = reg && await reg.pushManager.getSubscription()
  if (sub) {
    try { await api.post('/push/unsubscribe', { endpoint: sub.endpoint }) } catch { /* ignore */ }
    await sub.unsubscribe()
  }
  return 'off'
}
