import { useState } from 'react'
import { AlertTriangle } from './icons'
import Modal from './Modal'
import { useTranslation } from 'react-i18next'

/** Confirmation dialog. When `requireReason` is set, a reason textarea is shown and passed to onConfirm. */
export default function ConfirmDialog({ open, title, message, confirmLabel, danger = false, onConfirm, onClose, requireReason = false, reasonLabel, reasonOptional = false }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const close = () => { if (!busy) { setReason(''); setError(''); onClose() } }
  const submit = async () => {
    if (requireReason && !reasonOptional && reason.trim().length < 3) { setError(t('validation.reason_min')); return }
    setBusy(true)
    try { await onConfirm(reason.trim()); setReason(''); setError(''); onClose() } catch (e) { setError(e.message || t('errors.ACTION_FAILED')) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} title={title} onClose={close} footer={<>
      <button className="btn btn-secondary" onClick={close} disabled={busy}>{t('actions.cancel')}</button>
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={submit} disabled={busy}>{busy && <span className="spinner" />}{confirmLabel || t('actions.confirm')}</button>
    </>}>
      <div className="stack">
        <div className="row top">
          {danger && <AlertTriangle className="text-danger" style={{ width: 22, flexShrink: 0 }} />}
          <div className="grow">{message}</div>
        </div>
        {requireReason && (
          <div className="field">
            <label className="label">{reasonLabel || t('common.reason')}{!reasonOptional && <span className="req">*</span>}</label>
            <textarea className={`textarea ${error ? 'invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} autoFocus />
          </div>
        )}
        {error && <div className="field-error">{error}</div>}
      </div>
    </Modal>
  )
}
