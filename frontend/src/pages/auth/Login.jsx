import { useState } from 'react'
import { AlertCircle, LogIn, UserRound } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import { useAuth } from '../../context/AuthContext'
import AuthLayout from '../../layouts/AuthLayout'

export default function Login() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState(() => {
    // Shown once after the backend signed out a suspended account.
    if (sessionStorage.getItem('cre-suspended')) { sessionStorage.removeItem('cre-suspended'); return t('auth.login.suspended') }
    return ''
  })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm()
  const onSubmit = async (v) => {
    setError('')
    try {
      const user = await login(v.identifier.trim(), v.password)
      if (!user.preferences?.language_selected) navigate('/select-language', { replace: true })
      else navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (e) { setError(e.code === 'INVALID_CREDENTIALS' ? t('auth.login.invalid') : e.code === 'ACCOUNT_SUSPENDED' ? t('auth.login.suspended') : e.message) }
  }
  return (
    <AuthLayout noBack>
      <div className="stack lg">
        <div><h1>{t('auth.login.title')}</h1><p className="muted" style={{ marginTop: 6 }}>{t('auth.login.subtitle')}</p></div>
        {error && <div className="alert alert-danger"><AlertCircle /><span>{error}</span></div>}
        <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormInput label={t('auth.login.identifier')} icon={UserRound} autoComplete="username" autoFocus required error={errors.identifier?.message}
            {...register('identifier', { required: t('auth.login.identifier_required') })} />
          <PasswordInput label={t('fields.password')} required error={errors.password?.message} {...register('password', { required: t('auth.login.password_required') })} />
          <div className="row end"><Link to="/forgot-password" className="small">{t('auth.login.forgot')}</Link></div>
          <button className="btn btn-primary btn-lg btn-block" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <LogIn />} {t('auth.login.submit')}</button>
        </form>
        <p className="small muted" style={{ textAlign: 'center' }}>{t('auth.login.new_agent')} <Link to="/register">{t('auth.login.create_account')}</Link></p>
      </div>
    </AuthLayout>
  )
}
