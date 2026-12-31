import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Row, T } from '../../components/ui'
import { Sheet, TextField } from '../../components/forms'
import { api } from '../../services/api'
import { space } from '../../theme/tokens'

/**
 * Same rule as the web: password change and account deletion need a recent sign-in.
 * `run(action)` performs the action; on REAUTH_REQUIRED it asks for the current password in a sheet,
 * confirms it with /auth/reauth and retries once. A cancelled prompt rejects with `cancelled: true`.
 */
export function useReauth() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef<{ action: () => Promise<any>; resolve: (v: any) => void; reject: (e: any) => void } | null>(null)

  const close = () => {
    if (busy) return
    setOpen(false); setPassword(''); setError('')
    pending.current?.reject(Object.assign(new Error(''), { cancelled: true })); pending.current = null
  }
  const run = async <R,>(action: () => Promise<R>): Promise<R> => {
    try { return await action() } catch (e: any) {
      if (e?.code !== 'REAUTH_REQUIRED') throw e
      return new Promise<R>((resolve, reject) => { pending.current = { action, resolve, reject }; setOpen(true) })
    }
  }
  const confirm = async () => {
    if (!password) { setError(t('validation.required')); return }
    setBusy(true); setError('')
    try {
      await api.post('/auth/reauth', { password })
      const p = pending.current!; pending.current = null
      setOpen(false); setPassword('')
      try { p.resolve(await p.action()) } catch (e) { p.reject(e) }
    } catch (e: any) { setError(e?.message || t('errors.ACTION_FAILED')) } finally { setBusy(false) }
  }
  const sheet = (
    <Sheet visible={open} onClose={close} title={t('settings.reauth_title')} footer={
      <Row gap={space.sm}>
        <Button kind="secondary" title={t('actions.cancel')} onPress={close} disabled={busy} style={{ flex: 1 }} />
        <Button title={t('settings.reauth_continue')} onPress={confirm} loading={busy} style={{ flex: 1 }} />
      </Row>}>
      <T muted variant="small" style={{ marginBottom: space.sm }}>{t('settings.reauth_text')}</T>
      <TextField label={t('settings.current_password')} secure value={password} onChangeText={setPassword} error={error || null} autoFocus autoComplete="current-password" onSubmitEditing={confirm} />
    </Sheet>
  )
  return { run, sheet }
}
