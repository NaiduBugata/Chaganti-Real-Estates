import { Linking } from 'react-native'

/** Sanitised tel: link (+91 for Indian numbers), or null when the number is unusable. Same rules as the web app. */
export function telHref(number?: string | null): string | null {
  const raw = String(number || '').trim()
  const digits = raw.replace(/\D/g, '')
  if (raw.startsWith('+') && !raw.startsWith('+91') && digits.length >= 8 && digits.length <= 15) return `tel:+${digits}`
  let local = digits
  if (local.length === 12 && local.startsWith('91')) local = local.slice(2)
  if (local.length === 11 && local.startsWith('0')) local = local.slice(1)
  if (!/^[6-9]\d{9}$/.test(local)) return null
  return `tel:+91${local}`
}
export function displayPhone(number?: string | null): string {
  const d = String(number || '').replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : number || '—'
}
export const whatsappNumber = (number?: string | null) => {
  const d = String(number || '').replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `91${d}` : ''
}

/** Opens the phone dialer (the agent still presses call). */
export const dial = (number?: string | null) => { const h = telHref(number); if (h) Linking.openURL(h).catch(() => {}) }

/** Opens a WhatsApp chat with this person, or WhatsApp with text and no recipient. */
export async function openWhatsApp(number: string | null, text?: string) {
  const n = number ? whatsappNumber(number) : ''
  const q = text ? `text=${encodeURIComponent(text)}` : ''
  const app = `whatsapp://send?${n ? `phone=${n}&` : ''}${q}`
  try { await Linking.openURL(app) } catch { await Linking.openURL(`https://wa.me/${n}${q ? `?${q}` : ''}`).catch(() => {}) }
}
