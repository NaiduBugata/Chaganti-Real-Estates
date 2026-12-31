import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Modal from '../ui/Modal'
import PasswordInput from '../forms/PasswordInput'
import { api } from '../../services/api'

/**
 * Sensitive actions (password change, account deletion) need a recent sign-in.
 * `run(action)` performs the action; if the server answers REAUTH_REQUIRED it asks for the
 * current password in a small dialog, confirms it with /auth/reauth and retries the action once.
 */
export function useReauth() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(null)

  const close = () => { if (busy) return; setOpen(false); setPassword(''); setError(''); pending.current?.reject(Object.assign(new Error(''), { cancelled: true })); pending.current = null }
  const run = async (action) => {
    try { return await action() } catch (e) {
      if (e?.code !== 'REAUTH_REQUIRED') throw e
      return new Promise((resolve, reject) => { pending.current = { action, resolve, reject }; setOpen(true) })
    }
  }
  const confirm = async (ev) => {
    ev?.preventDefault()
    if (!password) { setError(t('validation.required')); return }
    setBusy(true); setError('')
    try {
      await api.post('/auth/reauth', { password })
      const p = pending.current; pending.current = null
      setOpen(false); setPassword('')
      try { p.resolve(await p.action()) } catch (e) { p.reject(e) }
    } catch (e) { setError(e.message || t('errors.ACTION_FAILED')) } finally { setBusy(false) }
  }
  const dialog = (
    <Modal open={open} title={t('settings.reauth_title')} onClose={close} footer={<>
      <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>{t('actions.cancel')}</button>
      <button type="submit" form="reauth-form" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}{t('settings.reauth_continue')}</button>
    </>}>
      <form id="reauth-form" className="stack" onSubmit={confirm} noValidate>
        <p className="small muted" style={{ margin: 0 }}>{t('settings.reauth_text')}</p>
        <PasswordInput label={t('settings.current_password')} autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
      </form>
    </Modal>
  )
  return { run, dialog }
}
