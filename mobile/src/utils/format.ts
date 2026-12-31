import i18n, { currentLanguage, t } from '../i18n'
import { stateLabel } from '../constants/locations'

/** Formatting helpers matching the web app's utils/format.js (Indian digit grouping, IST for times). */
export type Money = { paise?: number | null; rupees?: string | number | null } | number | string | null | undefined

const group = (intStr: string) => {
  // Indian grouping: 12,34,56,789
  const neg = intStr.startsWith('-')
  const s = neg ? intStr.slice(1) : intStr
  if (s.length <= 3) return (neg ? '-' : '') + s
  const last3 = s.slice(-3)
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}${rest},${last3}`
}

/** 1234567.5 -> "12,34,567.5" with at most `max` decimals. */
export function indian(v: number, max = 2): string {
  if (!Number.isFinite(v)) return '—'
  const fixed = v.toFixed(max)
  const [i, d = ''] = fixed.split('.')
  const dec = d.replace(/0+$/, '')
  return group(i) + (dec ? `.${dec}` : '')
}

const paiseOf = (m: Money): number | null => {
  if (m === null || m === undefined || m === '') return null
  if (typeof m === 'object') return m.paise ?? (m.rupees != null ? Math.round(Number(m.rupees) * 100) : null)
  const n = Number(m)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

export function inr(m: Money): string {
  const p = paiseOf(m)
  return p == null ? '—' : `₹${indian(p / 100, 2)}`
}

export function inrShort(m: Money): string {
  const p = paiseOf(m)
  if (!p) return '—'
  const r = p / 100
  if (r >= 1e7) return `₹${indian(r / 1e7, 2)} ${t('units.crore')}`
  if (r >= 1e5) return `₹${indian(r / 1e5, 2)} ${t('units.lakh')}`
  return inr(m)
}

export const num2 = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '—' : indian(Number(v), 2))
export const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '—' : indian(Number(v), 4))
export const unitShort = (u?: string | null) => (u ? t(`units.short.${u}`, { defaultValue: u }) : '')
export const area = (value: unknown, unit?: string | null) => (value ? `${num(value)} ${unitShort(unit)}`.trim() : '—')
export const location = (o: any) => [o?.village, o?.mandal, o?.district, stateLabel(o?.state)].filter(Boolean).join(', ') || '—'
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?'
export const bytes = (n?: number | null) => (n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`)

/* ---- Times: stored in UTC, always shown in India Standard Time (UTC+05:30, no daylight saving) ---- */
const IST_MS = 330 * 60000
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const istDate = (iso?: string | Date | null) => new Date((iso ? new Date(iso) : new Date()).getTime() + IST_MS)

function monthName(m: number): string {
  if (currentLanguage() === 'te') {
    try { return new Date(Date.UTC(2026, m, 15)).toLocaleDateString('te-IN', { month: 'short', timeZone: 'UTC' }) } catch { /* no Intl data */ }
  }
  return MONTHS_EN[m]
}

/** { date: 'yyyy-MM-dd', time: 'HH:mm' } in IST. */
export function istParts(iso?: string | Date | null) {
  const d = istDate(iso)
  return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
}
/** ISO (UTC) from an IST date and time. */
export const fromIst = (dateStr: string, timeStr: string) => new Date(`${dateStr}T${timeStr}:00+05:30`).toISOString()

const clock = (d: Date) => {
  const h = d.getUTCHours()
  return `${pad(((h + 11) % 12) + 1)}:${pad(d.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`
}
export const date = (iso?: string | null) => {
  if (!iso) return '—'
  const d = istDate(iso)
  return `${pad(d.getUTCDate())} ${monthName(d.getUTCMonth())} ${d.getUTCFullYear()}`
}
export const istDateTime = (iso?: string | null) => (iso ? `${date(iso)}, ${clock(istDate(iso))}` : '—')
export const dateTime = istDateTime
export const istTime = (iso?: string | null) => (iso ? clock(istDate(iso)) : '')

export function relative(iso?: string | null): string {
  if (!iso) return ''
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return t(diff > 0 ? 'time.in_a_moment' : 'time.just_now')
  if (abs >= 86400 * 30) return date(iso)
  const [n, unit] = abs < 3600 ? [Math.round(diff / 60), 'minute'] : abs < 86400 ? [Math.round(diff / 3600), 'hour'] : [Math.round(diff / 86400), 'day']
  try {
    return new Intl.RelativeTimeFormat(currentLanguage() === 'te' ? 'te-IN' : 'en-IN', { numeric: 'auto' }).format(n as number, unit as Intl.RelativeTimeFormatUnit)
  } catch {
    const a = Math.abs(n as number)
    const word = unit === 'minute' ? 'min' : unit === 'hour' ? 'h' : 'd'
    return (n as number) < 0 ? `${a} ${word} ago` : `in ${a} ${word}`
  }
}

export const lang = () => i18n.language
