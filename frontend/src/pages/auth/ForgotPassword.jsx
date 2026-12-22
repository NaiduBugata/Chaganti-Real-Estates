import { useState } from 'react'
import { AlertCircle, CheckCircle2, KeyRound, UserRound } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import TextArea from '../../components/forms/TextArea'
import { PASSWORD_RULE } from '../../constants/locations'
import AuthLayout from '../../layouts/AuthLayout'
import { api } from '../../services/api'

/** Administrator-mediated recovery: no email/SMS provider is configured, so no verification is simulated. */
export default function ForgotPassword() {
  const { t } = useTranslation()
  const [step, setStep] = useState('request')
  const [msgKey, setMsgKey] = useState('')
  const [error, setError] = useState('')
  const req = useForm()
  const done = useForm()

  const requestCode = async (v) => {
    setError('')
    try { await api.post('/auth/password/recovery', { identifier: v.identifier.trim(), message: v.message?.trim() || null }); setMsgKey('auth.forgot.request_sent'); setStep('sent') }
    catch (e) { setError(e.message) }
  }
  const complete = async (v) => {
    setError('')
    try { await api.post('/auth/password/recovery/complete', { identifier: v.identifier.trim(), code: v.code.trim(), new_password: v.new_password, confirm_password: v.confirm_password }); setMsgKey('auth.forgot.reset_done'); setStep('complete') }
    catch (e) { setError(e.message) }
  }

  return (
    <AuthLayout>
      <div className="stack lg">
        <div><h1>{t('auth.forgot.title')}</h1><p className="muted" style={{ marginTop: 6 }}>{t('auth.forgot.subtitle')}</p></div>
        <div className="segmented">
          <button className={step === 'request' || step === 'sent' ? 'active' : ''} onClick={() => { setStep('request'); setError('') }}>{t('auth.forgot.step1')}</button>
          <button className={step === 'code' || step === 'complete' ? 'active' : ''} onClick={() => { setStep('code'); setError('') }}>{t('auth.forgot.step2')}</button>
        </div>
        {error && <div className="alert alert-danger"><AlertCircle /><span>{error}</span></div>}
        {step === 'request' && (
          <form className="stack" onSubmit={req.handleSubmit(requestCode)} noValidate>
            <FormInput label={t('auth.forgot.identifier')} icon={UserRound} required error={req.formState.errors.identifier?.message} {...req.register('identifier', { required: t('validation.required') })} />
            <TextArea label={t('auth.forgot.message')} rows={3} maxLength={300} placeholder={t('auth.forgot.message_placeholder')} {...req.register('message')} />
            <button className="btn btn-primary btn-block" disabled={req.formState.isSubmitting}>{req.formState.isSubmitting && <span className="spinner" />} {t('auth.forgot.send')}</button>
          </form>
        )}
        {step === 'sent' && (
          <div className="stack">
            <div className="alert alert-success"><CheckCircle2 /><span className="alert-body">{t(msgKey)}</span></div>
            <button className="btn btn-secondary" onClick={() => setStep('code')}><KeyRound /> {t('auth.forgot.enter_code')}</button>
          </div>
        )}
        {step === 'code' && (
          <form className="stack" onSubmit={done.handleSubmit(complete)} noValidate>
            <FormInput label={t('auth.forgot.identifier')} icon={UserRound} required error={done.formState.errors.identifier?.message} {...done.register('identifier', { required: t('validation.required') })} />
            <FormInput label={t('auth.forgot.code')} icon={KeyRound} placeholder="XXXX-XXXX-XXXX" required className="mono" error={done.formState.errors.code?.message} {...done.register('code', { required: t('auth.forgot.code_required') })} />
            <PasswordInput label={t('fields.new_password')} autoComplete="new-password" required error={done.formState.errors.new_password?.message} {...done.register('new_password', { required: t('validation.required'), ...PASSWORD_RULE })} />
            <PasswordInput label={t('fields.confirm_new_password')} autoComplete="new-password" required error={done.formState.errors.confirm_password?.message}
              {...done.register('confirm_password', { required: t('validation.required'), validate: (v) => v === done.watch('new_password') || t('validation.passwords_mismatch') })} />
            <button className="btn btn-primary btn-block" disabled={done.formState.isSubmitting}>{done.formState.isSubmitting && <span className="spinner" />} {t('auth.forgot.reset')}</button>
          </form>
        )}
        {step === 'complete' && <div className="alert alert-success"><CheckCircle2 /><span className="alert-body">{t(msgKey)}</span></div>}
        <p className="small muted" style={{ textAlign: 'center' }}><Link to="/login">{t('auth.forgot.back')}</Link></p>
      </div>
    </AuthLayout>
  )
}
