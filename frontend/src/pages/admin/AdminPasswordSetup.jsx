import { useState } from 'react'
import { AlertCircle, KeyRound, LogOut } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { PASSWORD_RULE } from '../../constants/locations'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { useToast } from '../../context/ToastContext'
import AuthLayout from '../../layouts/AuthLayout'
import { api } from '../../services/api'

/** First sign-in with the initial (bootstrap) password: a new password must be set before anything else. */
export default function AdminPasswordSetup() {
  const { t } = useTranslation()
  const { setAdmin, logout } = useAdminAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const { register, handleSubmit, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm()
  const onSubmit = async (v) => {
    setError('')
    try {
      const { user } = await api.post('/admin/auth/password/setup', v)
      setAdmin(user)
      toast.success(t('admin.setup.done'))
      navigate(user.preferences?.language_selected ? '/admin/dashboard' : '/admin/select-language', { replace: true })
    } catch (e) { setError(applyServerErrors(e, setFieldError, ['current_password', 'new_password', 'confirm_password']) || e.message) }
  }
  return (
    <AuthLayout admin noBack>
      <div className="stack lg">
        <div><span className="badge badge-warning plain"><KeyRound size={13} /> {t('admin.setup.badge')}</span><h1 style={{ marginTop: 10 }}>{t('admin.setup.title')}</h1><p className="muted" style={{ marginTop: 6 }}>{t('admin.setup.subtitle')}</p></div>
        {error && <div className="alert alert-danger"><AlertCircle /><span>{error}</span></div>}
        <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <PasswordInput label={t('admin.setup.current')} autoComplete="current-password" required error={errors.current_password?.message} {...register('current_password', { required: t('validation.required') })} />
          <PasswordInput label={t('fields.new_password')} autoComplete="new-password" required hint={t('auth.password_hint')} error={errors.new_password?.message} {...register('new_password', { required: t('validation.required'), ...PASSWORD_RULE })} />
          <PasswordInput label={t('fields.confirm_new_password')} autoComplete="new-password" required error={errors.confirm_password?.message}
            {...register('confirm_password', { required: t('validation.required'), validate: (x) => x === watch('new_password') || t('validation.passwords_mismatch') })} />
          <button className="btn btn-primary btn-lg btn-block" disabled={isSubmitting}>{isSubmitting && <span className="spinner" />} {t('admin.setup.submit')}</button>
        </form>
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'center' }} onClick={async () => { await logout(); navigate('/admin/login', { replace: true }) }}><LogOut /> {t('nav.logout')}</button>
      </div>
    </AuthLayout>
  )
}
