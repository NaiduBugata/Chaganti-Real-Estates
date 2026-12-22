/* Chaganti Real Estate service worker: shows follow-up reminders sent with Web Push, even when the site is closed. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { body: event.data && event.data.text() } }
  const title = data.title || 'Chaganti Real Estate'
  event.waitUntil((async () => {
    await self.registration.showNotification(title, {
      body: data.body || '', tag: data.tag || undefined, renotify: !!data.tag, icon: '/favicon.svg', badge: '/favicon.svg',
      requireInteraction: !!data.urgent, timestamp: Date.now(),
      // Call Now / View buttons show where the browser and OS support notification actions (e.g. Chrome on Windows/Android)
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : undefined,
      data: { url: data.url || '/follow-ups', callUrl: data.call_url || null },
    })
    // let open tabs refresh their bell at once
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    tabs.forEach((c) => c.postMessage({ type: 'notifications:refresh' }))
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const d = event.notification.data || {}
  // "Call Now": a service worker cannot open the phone dialler itself, so it opens the follow-up with its Call Now
  // button ready (the number is loaded by the signed-in page; it is never part of the push message).
  const target = event.action === 'call' && d.callUrl ? d.callUrl : (d.url || '/follow-ups')
  const url = new URL(target, self.location.origin).href
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of tabs) {
      if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
        await c.focus()
        if ('navigate' in c) return c.navigate(url)
        return undefined
      }
    }
    return self.clients.openWindow(url)
  })())
})
