import { useState } from 'react'
import { AlertCircle, Mail, ShieldCheck } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import { useAdminAuth } from '../../context/AdminAuthContext'
import AuthLayout from '../../layouts/AuthLayout'

export default function AdminLogin() {
  const { t } = useTranslation()
  const { login } = useAdminAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm()
  const onSubmit = async (v) => {
    setError('')
    try {
      const admin = await login(v.email.trim(), v.password)
      if (admin.must_change_password) navigate('/admin/setup-password', { replace: true })
      else if (!admin.preferences?.language_selected) navigate('/admin/select-language', { replace: true })
      else navigate(location.state?.from || '/admin/dashboard', { replace: true })
    } catch (e) {
      setError(e.code === 'INVALID_CREDENTIALS' ? t('auth.admin_login.invalid') : e.message)
    }
  }
  return (
    <AuthLayout admin>
      <div className="stack lg">
        <div>
          <span className="badge badge-primary plain"><ShieldCheck size={13} /> {t('auth.admin_login.badge')}</span>
          <h1 style={{ marginTop: 10 }}>{t('auth.admin_login.title')}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{t('auth.admin_login.subtitle')}</p>
        </div>
        {error && <div className="alert alert-danger"><AlertCircle /><span>{error}</span></div>}
        <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormInput label={t('fields.email')} type="email" icon={Mail} autoComplete="username" autoFocus required error={errors.email?.message}
            {...register('email', { required: t('auth.admin_login.email_required') })} />
          <PasswordInput label={t('fields.password')} required error={errors.password?.message} {...register('password', { required: t('auth.login.password_required') })} />
          <button className="btn btn-primary btn-lg btn-block" disabled={isSubmitting}>{isSubmitting && <span className="spinner" />} {t('auth.login.submit')}</button>
        </form>
      </div>
    </AuthLayout>
  )
}
