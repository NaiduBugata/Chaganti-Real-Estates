import { useState } from 'react'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import AuthShell from '../../src/components/AuthShell'
import { Button, T } from '../../src/components/ui'
import { Segmented, TextField } from '../../src/components/forms'
import { Notice, useToast } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { api } from '../../src/services/api'
import { passwordProblem } from '../../src/constants/locations'

/**
 * Password reset, same flow as the web app: the agent sends a request, an administrator verifies them and gives a
 * one-time code, and the agent sets a new password with that code.
 */
export default function Forgot() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const [step, setStep] = useState<'request' | 'code'>('request')
  const [identifier, setIdentifier] = useState('')
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const send = async () => {
    if (!identifier.trim()) return setErrs({ identifier: t('validation.required') })
    setErrs({}); setBusy(true); setNotice(null)
    try {
      await api.post('/auth/password/recovery', { identifier: identifier.trim(), message: message.trim() || null })
      setNotice({ tone: 'success', text: t('auth.forgot.request_sent') })
    } catch (e: any) { setNotice({ tone: 'danger', text: e.message }) } finally { setBusy(false) }
  }
  const reset = async () => {
    const e: Record<string, string> = {}
    if (!identifier.trim()) e.identifier = t('validation.required')
    if (!code.trim()) e.code = t('auth.forgot.code_required')
    const p = passwordProblem(pw); if (p) e.pw = p
    if (pw !== pw2) e.pw2 = t('validation.passwords_mismatch')
    setErrs(e)
    if (Object.keys(e).length) return
    setBusy(true); setNotice(null)
    try {
      await api.post('/auth/password/recovery/complete', { identifier: identifier.trim(), code: code.trim(), new_password: pw, confirm_password: pw2 })
      toast.success(t('auth.forgot.reset_done'))
      router.replace('/(auth)/login')
    } catch (er: any) { setNotice({ tone: 'danger', text: er.message }) } finally { setBusy(false) }
  }
  return (
    <AuthShell title={t('auth.forgot.title')} subtitle={t('auth.forgot.subtitle')}>
      <Segmented value={step} onChange={(v) => { setStep(v as 'request' | 'code'); setNotice(null) }}
        options={[{ value: 'request', label: t('auth.forgot.step1') }, { value: 'code', label: t('auth.forgot.step2') }]} />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <TextField label={t('auth.forgot.identifier')} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" keyboardType="email-address" error={errs.identifier} />
      {step === 'request' ? (
        <>
          <TextField label={t('auth.forgot.message')} value={message} onChangeText={setMessage} placeholder={t('auth.forgot.message_placeholder')} multiline />
          <Button title={t('auth.forgot.send')} icon="send-outline" onPress={send} loading={busy} block />
          <T variant="small" weight="600" color={c.primary} center onPress={() => setStep('code')} suppressHighlighting>{t('auth.forgot.enter_code')}</T>
        </>
      ) : (
        <>
          <TextField label={t('auth.forgot.code')} value={code} onChangeText={setCode} autoCapitalize="characters" error={errs.code} />
          <TextField label={t('fields.new_password')} value={pw} onChangeText={setPw} secure hint={t('auth.password_hint')} error={errs.pw} autoComplete="new-password" />
          <TextField label={t('fields.confirm_new_password')} value={pw2} onChangeText={setPw2} secure error={errs.pw2} autoComplete="new-password" />
          <Button title={t('auth.forgot.reset')} icon="key-outline" onPress={reset} loading={busy} block />
        </>
      )}
      <T variant="small" weight="600" color={c.primary} center onPress={() => router.back()} suppressHighlighting>{t('auth.forgot.back')}</T>
    </AuthShell>
  )
}
