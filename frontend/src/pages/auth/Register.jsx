import { useState } from 'react'
import { AlertCircle, ImagePlus, Mail, Phone, UserPlus } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import Checkbox from '../../components/forms/Checkbox'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { EMAIL_RULE, MOBILE_RULE, PASSWORD_RULE } from '../../constants/locations'
import { useAuth } from '../../context/AuthContext'
import AuthLayout from '../../layouts/AuthLayout'
import { upload } from '../../services/api'
import { compressImage } from '../../utils/image'
import ApplicationFields, { cleanApplication } from './ApplicationFields'

export default function Register() {
  const { t } = useTranslation()
  const { register: signup, refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState(null)
  const { register, handleSubmit, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ defaultValues: { accept_terms: false } })

  const onSubmit = async (v) => {
    setError('')
    try {
      await signup({ ...cleanApplication(v), mobile: v.mobile.trim(), email: v.email.trim(), password: v.password, confirm_password: v.confirm_password, accept_terms: !!v.accept_terms })
      if (photo) {
        const fd = new FormData()
        fd.append('file', await compressImage(photo))
        try { await upload('/agent/me/photo', fd); await refresh() } catch { /* photo is optional; can be added later */ }
      }
      navigate('/select-language', { replace: true })
    } catch (e) { setError(applyServerErrors(e, setFieldError) || '') }
  }

  return (
    <AuthLayout wide noBack>
      <div className="stack lg">
        <div><h1>{t('auth.register.title')}</h1><p className="muted" style={{ marginTop: 6 }}>{t('auth.register.subtitle')}</p></div>
        {error && <div className="alert alert-danger"><AlertCircle /><span>{error}</span></div>}
        <form className="card" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="form-section">
            <h3>{t('auth.register.account')}</h3>
            <p className="muted small">{t('auth.register.account_hint')}</p>
            <div className="form-grid">
              <FormInput label={t('fields.mobile')} required icon={Phone} inputMode="tel" autoComplete="tel" error={errors.mobile?.message}
                {...register('mobile', { required: t('validation.mobile_required'), ...MOBILE_RULE })} />
              <FormInput label={t('fields.email')} required icon={Mail} type="email" autoComplete="email" error={errors.email?.message}
                {...register('email', { required: t('validation.email_required'), ...EMAIL_RULE })} />
              <PasswordInput label={t('fields.password')} required autoComplete="new-password" hint={t('auth.password_hint')} error={errors.password?.message}
                {...register('password', { required: t('validation.password_required'), ...PASSWORD_RULE })} />
              <PasswordInput label={t('fields.confirm_password')} required autoComplete="new-password" error={errors.confirm_password?.message}
                {...register('confirm_password', { required: t('validation.confirm_password_required'), validate: (val) => val === watch('password') || t('validation.passwords_mismatch') })} />
            </div>
          </div>
          <div className="form-section">
            <h3>{t('auth.register.profile_location')}</h3>
            <p className="muted small">{t('auth.register.profile_hint')}</p>
            <ApplicationFields register={register} errors={errors} />
            <div className="field" style={{ marginTop: 16 }}>
              <span className="label">{t('auth.register.photo')}</span>
              <label className="btn btn-secondary" style={{ width: 'fit-content' }}>
                <ImagePlus /> {photo ? photo.name : t('auth.register.choose_photo')}
                <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
              </label>
            </div>
          </div>
          <div className="form-section">
            <Checkbox error={errors.accept_terms?.message} label={<span>{t('auth.register.terms')}</span>}
              {...register('accept_terms', { required: t('validation.terms_required') })} />
          </div>
          <div className="form-actions">
            <Link to="/login" className="btn btn-ghost">{t('auth.register.already')}</Link>
            <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <UserPlus />} {t('auth.register.submit')}</button>
          </div>
        </form>
      </div>
    </AuthLayout>
  )
}
