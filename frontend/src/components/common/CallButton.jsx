import { useState } from 'react'
import { Copy, Phone, PhoneCall } from '../ui/icons'
import Modal from '../ui/Modal'
import { useToast } from '../../context/ToastContext'
import { canDial, displayPhone, telHref } from '../../utils/phone'
import { useTranslation } from 'react-i18next'

export default function CallButton({ number, name, variant = 'icon' }) {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  const { t } = useTranslation()
  const href = telHref(number)
  const click = (e) => {
    e.stopPropagation()
    if (!href) { toast.error(t('call.no_number')); return }
    if (canDial()) window.location.href = href
    else setOpen(true)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(href.replace('tel:', '')); toast.success(t('call.copied')) } catch { toast.error(t('call.copy_failed')) }
  }
  return (
    <>
      {variant === 'icon'
        ? <button className="icon-btn sm" onClick={click} title={t('call.call_name', { name: name || '' })} aria-label={t('call.call_name', { name: name || '' })} disabled={!href}><Phone /></button>
        : <button className="btn btn-secondary" onClick={click} disabled={!href}><Phone /> {t('actions.call')}</button>}
      <Modal open={open} title={t('call.call_name', { name: name || '' })} onClose={() => setOpen(false)} footer={<>
        <button className="btn btn-secondary" onClick={copy}><Copy /> {t('call.copy_number')}</button>
        <a className="btn btn-primary" href={href || '#'}><PhoneCall /> {t('call.open_dialer')}</a>
      </>}>
        <div className="stack sm" style={{ textAlign: 'center' }}>
          <p className="muted small">{t('call.unsupported')}</p>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, letterSpacing: '.02em' }}>{displayPhone(number)}</div>
        </div>
      </Modal>
    </>
  )
}
