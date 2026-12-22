import i18n from '../i18n'
import { istDateTime } from './format'

/**
 * Notifications and activity entries are stored with a stable `kind`/`action` plus `params`
 * (user-entered values such as names or rejection reasons, never translated). The text is built here
 * in the current language; the stored English text is only a fallback for older records.
 */
function keyFor(n) {
  const base = `notifications.kinds.${n.kind}`
  const p = n.params || {}
  if (p.ref && i18n.exists(`${base}_admin.title`)) return `${base}_admin`
  return base
}

export function notificationTitle(n) {
  const k = keyFor(n)
  const stage = n.kind === 'deal_reminder' && n.params?.stage
  if (stage && i18n.exists(`${k}.title_${stage}`)) return i18n.t(`${k}.title_${stage}`, n.params)
  return i18n.exists(`${k}.title`) ? i18n.t(`${k}.title`, n.params || {}) : n.title
}

export function notificationMessage(n) {
  const k = keyFor(n)
  const p = { ...(n.params || {}) }
  if (p.due_at) p.time = istDateTime(p.due_at)
  if (p.remarks && i18n.exists(`${k}.message_remarks`)) return i18n.t(`${k}.message_remarks`, p)
  return i18n.exists(`${k}.message`) ? i18n.t(`${k}.message`, p) : n.message
}

export function activityText(a) {
  const k = `activity.${a.entity_type}.${a.action}`
  const p = { ...(a.params || {}) }
  if (p.kind) p.kind = i18n.t(`entities.${p.kind}_plural`, { defaultValue: p.kind })
  return i18n.exists(k) ? i18n.t(k, p) : a.label
}

/** History "by" field: the stored role id ("agent", "admin", "system") is translated; admin names stay as entered. */
export const byLabel = (by) => (['agent', 'admin', 'system'].includes(by) ? i18n.t(`history_by.${by}`) : by || '')
