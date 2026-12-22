/** Normalise to a sanitized +91 tel: link. Returns null when the number is unusable. */
export function telHref(number) {
  const raw = String(number || '').trim()
  const digits = raw.replace(/\D/g, '')
  if (raw.startsWith('+') && !raw.startsWith('+91') && digits.length >= 8 && digits.length <= 15) return `tel:+${digits}` // keep other country codes
  let local = digits
  if (local.length === 12 && local.startsWith('91')) local = local.slice(2)
  if (local.length === 11 && local.startsWith('0')) local = local.slice(1)
  if (!/^[6-9]\d{9}$/.test(local)) return null
  return `tel:+91${local}`
}
export function displayPhone(number) {
  const d = String(number || '').replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : number || '—'
}
export const whatsappNumber = (number) => {
  const d = String(number || '').replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `91${d}` : ''
}
export const canDial = () => window.matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
