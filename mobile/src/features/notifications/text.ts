import i18n, { t } from '../../i18n'
import { istDateTime } from '../../utils/format'

/* Same rules as the web (frontend/src/utils/notifications.js): text is built from kind + params in the current language. */
function keyFor(n: any) {
  const base = `notifications.kinds.${n.kind}`
  if (n.params?.ref && i18n.exists(`${base}_admin.title`)) return `${base}_admin`
  return base
}
export function notificationTitle(n: any) {
  const k = keyFor(n)
  const stage = n.kind === 'deal_reminder' && n.params?.stage
  if (stage && i18n.exists(`${k}.title_${stage}`)) return t(`${k}.title_${stage}`, n.params)
  return i18n.exists(`${k}.title`) ? t(`${k}.title`, n.params || {}) : n.title
}
export function notificationMessage(n: any) {
  const k = keyFor(n)
  const p = { ...(n.params || {}) }
  if (p.due_at) p.time = istDateTime(p.due_at)
  if (p.remarks && i18n.exists(`${k}.message_remarks`)) return t(`${k}.message_remarks`, p)
  return i18n.exists(`${k}.message`) ? t(`${k}.message`, p) : n.message
}

/** Web links stored on notifications -> the matching app screen (null when the app has no such screen). */
export function appRoute(link?: string | null): string | null {
  if (!link) return null
  const [path, query = ''] = link.split('?')
  const open = new URLSearchParams(query).get('open')
  if (path === '/follow-ups') return open ? `/follow-ups/${open}` : '/follow-ups'
  if (path === '/deals') return open ? `/deals/${open}` : '/deals'
  if (/^\/(plans|properties|buyers|sellers|follow-ups|deals)\/[A-Za-z0-9]+$/.test(path)) return path
  if (['/plans', '/properties', '/buyers', '/sellers', '/dashboard', '/profile', '/settings', '/share'].includes(path)) return path
  if (path === '/plan-catalogue') return '/plans/catalogue'
  return null
}
