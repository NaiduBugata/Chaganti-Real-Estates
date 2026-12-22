import { useEffect, useRef } from 'react'
import { Copy, PhoneCall } from '../ui/icons'
import { useToast } from '../../context/ToastContext'
import { displayPhone, telHref } from '../../utils/phone'
import { useTranslation } from 'react-i18next'

/**
 * Call Now for a follow-up's buyer or seller. A real tel: link: phones open the dialler with the number filled in (the
 * agent still presses call); computers use their registered calling app. Copy Number is the fallback when none exists.
 * `contact` comes from the server and always holds the current number of the agent's own record.
 */
export default function CallNow({ contact, autoFocus = false, size = 'sm' }) {
  const { t } = useTranslation()
  const toast = useToast()
  const callRef = useRef(null)
  // opened from a notification's Call Now: put focus on the button (after the dialog has placed its own focus)
  useEffect(() => { if (!autoFocus) return undefined; const id = setTimeout(() => callRef.current?.focus(), 250); return () => clearTimeout(id) }, [autoFocus])
  if (!contact) return null
  const href = telHref(contact.tel || contact.mobile)
  if (!href) return <span className="call-unavailable xs">{contact.missing ? t('call_now.contact_removed') : t('call_now.unavailable')}</span>
  const number = href.slice(4)
  const copy = async (e) => {
    e.stopPropagation()
    if (await copyText(number)) toast.success(t('call.copied'))
    else toast.error(t('call_now.copy_manual', { number: displayPhone(number) })) // show it so it can still be dialled by hand
  }
  return (
    <span className="call-now" onClick={(e) => e.stopPropagation()}>
      <a ref={callRef} className={`btn btn-primary btn-${size} ${autoFocus ? 'call-now-focus' : ''}`} href={href} aria-label={t('call_now.call_name', { name: contact.name || '', number: displayPhone(number) })}>
        <PhoneCall /> {t('call_now.call')}
      </a>
      <button type="button" className={`btn btn-secondary btn-${size}`} onClick={copy} title={t('call_now.copy')} aria-label={t('call_now.copy')}><Copy /> <span className="call-copy-label">{t('call_now.copy')}</span></button>
    </span>
  )
}

/** Clipboard API first; the older execCommand route where the API is blocked (some embedded or non-secure pages). */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall back */ }
  try {
    const el = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
    el.style.cssText = 'position:fixed;opacity:0;top:0;left:0'
    document.body.appendChild(el); el.select()
    const ok = document.execCommand('copy'); el.remove(); return ok
  } catch { return false }
}

/** Name, Buyer/Seller and mobile of the follow-up's contact, as one line. */
export function ContactLine({ contact }) {
  const { t } = useTranslation()
  if (!contact) return null
  if (contact.missing) return <span className="xs muted">{t('call_now.contact_removed')}</span>
  return (
    <span className="contact-line xs">
      <strong>{contact.name}</strong>
      <span className="badge badge-muted">{t(`contact.types.${contact.type}`)}</span>
      <span className="num muted">{contact.mobile ? displayPhone(contact.mobile) : t('call_now.unavailable')}</span>
    </span>
  )
}
