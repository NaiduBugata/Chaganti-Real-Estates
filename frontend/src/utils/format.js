import i18n, { dateLocale } from '../i18n'
import { stateLabel } from '../constants/locations'

const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const numFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 })

/** money objects from the API: { paise, rupees } */
export function inr(money) {
  if (money === null || money === undefined) return '—'
  const paise = typeof money === 'object' ? money.paise : Math.round(Number(money) * 100)
  if (paise === null || paise === undefined || Number.isNaN(paise)) return '—'
  return inrFmt.format(paise / 100)
}

/** Compact Indian notation: 12.5 L, 3.2 Cr */
export function inrShort(money) {
  if (!money) return '—'
  const r = (typeof money === 'object' ? money.paise : Number(money) * 100) / 100
  if (r >= 1e7) return `₹${numFmt.format(+(r / 1e7).toFixed(2))} ${i18n.t('units.crore')}`
  if (r >= 1e5) return `₹${numFmt.format(+(r / 1e5).toFixed(2))} ${i18n.t('units.lakh')}`
  return inrFmt.format(r)
}

const numFmt2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
/** Area and measurement values: up to two decimal places, Indian digit grouping. */
export const num2 = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '—' : numFmt2.format(Number(v)))

export const num = (v) => (v === null || v === undefined || v === '' ? '—' : numFmt.format(Number(v)))

export const unitShort = (u) => (u ? i18n.t(`units.short.${u}`, { defaultValue: u }) : '')
export const area = (value, unit) => (value ? `${num(value)} ${unitShort(unit)}`.trim() : '—')

export function date(iso, opts = {}) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric', ...opts })
}
export function dateTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export function relative(iso) {
  if (!iso) return ''
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' })
  if (abs < 60) return i18n.t(diff > 0 ? 'time.in_a_moment' : 'time.just_now')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
  return date(iso)
}
export const location = (o) => [o?.village, o?.mandal, o?.district, stateLabel(o?.state)].filter(Boolean).join(', ') || '—'
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?'
export const bytes = (n) => (n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`)
export const titleCase = (s = '') => String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** Local datetime-input value (yyyy-MM-ddTHH:mm) for an ISO string */
export function toLocalInput(iso) {
  const d = iso ? new Date(iso) : new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}


/** Distance from the main road, e.g. "200 m · NH-16 · Direct road access". tt: a (fixed-language) t function. */
export function roadDistanceText(p, tt = i18n.t.bind(i18n)) {
  if (!p) return ''
  const has = p.road_distance !== null && p.road_distance !== undefined && p.road_distance !== ''
  const parts = [
    has ? `${num2(p.road_distance)} ${tt(`distance.short.${p.road_distance_unit || 'm'}`)}` : null,
    p.main_road_name || null,
    p.road_access ? tt(`enums.road_access.${p.road_access}`) : null,
  ].filter(Boolean)
  return parts.join(' · ')
}

/* ---- Follow-ups: times are stored in UTC and always shown in India Standard Time (Asia/Kolkata) ---- */
const IST = 'Asia/Kolkata'
export const istDateTime = (iso) => (iso ? new Date(iso).toLocaleString(dateLocale(), { timeZone: IST, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
export const istTime = (iso) => (iso ? new Date(iso).toLocaleTimeString(dateLocale(), { timeZone: IST, hour: '2-digit', minute: '2-digit' }) : '')
/** { date: 'yyyy-MM-dd', time: 'HH:mm' } of an ISO time, in IST */
export function istParts(iso) {
  const d = iso ? new Date(iso) : new Date()
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
/** ISO (UTC) time from an IST date and time picked in a form */
export const fromIst = (dateStr, timeStr) => new Date(`${dateStr}T${timeStr}:00+05:30`).toISOString()
