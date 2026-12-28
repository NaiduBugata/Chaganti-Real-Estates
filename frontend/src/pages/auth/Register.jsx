import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Camera, UserRound } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import Checkbox from '../../components/forms/Checkbox'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import PublicNavbar from '../../components/public/PublicNavbar'
import { EMAIL_RULE, MOBILE_RULE, PASSWORD_RULE } from '../../constants/locations'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { upload } from '../../services/api'
import { compressImage } from '../../utils/image'
import { cleanApplication, useApplicationFields } from './ApplicationFields'

const DEFAULT_STATE = 'Andhra Pradesh'
const ORDER = ['full_name', 'mobile', 'email', 'state', 'district', 'city', 'agency_name', 'years_experience', 'alt_mobile', 'office_address', 'password', 'confirm_password', 'accept_terms']

/** Round avatar with a camera badge; shows the chosen photo straight away. Optional. */
function PhotoPicker({ photo, onChange }) {
  const { t } = useTranslation()
  const input = useRef(null)
  const url = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const open = () => input.current?.click()
  const pick = (e) => { onChange(e.target.files?.[0] || null); e.target.value = '' }
  return (
    <div className="rg-photo">
      <input ref={input} type="file" className="rg-file" accept="image/jpeg,image/png,image/webp" tabIndex={-1} aria-hidden="true" onChange={pick} />
      <button type="button" className="rg-avatar" onClick={open} aria-label={photo ? t('auth.register.change_photo') : t('auth.register.choose_photo')}>
        {url ? <img src={url} alt="" /> : <UserRound aria-hidden="true" />}
        <span className="rg-avatar-badge" aria-hidden="true"><Camera /></span>
      </button>
      {photo ? (
        <div className="rg-photo-actions">
          <button type="button" className="rg-link" onClick={open}>{t('auth.register.change_photo')}</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="rg-link muted" onClick={() => onChange(null)}>{t('auth.register.remove_photo')}</button>
        </div>
      ) : <button type="button" className="rg-link" onClick={open}>{t('auth.register.choose_photo')}</button>}
    </div>
  )
}

export default function Register() {
  const { t, i18n } = useTranslation()
  const { register: signup, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState(null)
  const inFlight = useRef(false)
  const { register, handleSubmit, watch, trigger, setFocus, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { accept_terms: false, state: DEFAULT_STATE }, mode: 'onTouched', shouldFocusError: false,
  })
  const ph = (k) => t(`auth.register.ph.${k}`)
  const f = useApplicationFields(register, errors, {
    ph: { full_name: ph('full_name'), district: ph('district'), city: ph('city'), agency_name: ph('agency_name'), alt_mobile: ph('alt_mobile'), years_experience: ph('years_experience'), office_address: ph('office_address') },
    cls: { full_name: 'rg-name', state: '', district: '', city: '', agency_name: '', years_experience: '', alt_mobile: '', office_address: '' },
  })

  // Re-show visible messages in the newly chosen language; entered values are kept.
  const shown = Object.keys(errors).filter((k) => errors[k]?.type !== 'server')
  useEffect(() => { if (shown.length) trigger(shown) }, [i18n.language]) // eslint-disable-line react-hooks/exhaustive-deps

  const focusFirst = (errs) => { const k = ORDER.find((n) => errs[n]); if (k) setFocus(k) }

  const onSubmit = async (v) => {
    if (inFlight.current) return
    inFlight.current = true
    setError('')
    try {
      await signup({ ...cleanApplication(v), mobile: v.mobile.trim(), email: v.email.trim(), password: v.password, confirm_password: v.confirm_password, accept_terms: !!v.accept_terms })
      if (photo) {
        const fd = new FormData()
        fd.append('file', await compressImage(photo))
        try { await upload('/agent/me/photo', fd); await refresh() } catch { /* photo is optional; can be added later */ }
      }
      toast.success(t('auth.register.created'))
      navigate('/select-language', { replace: true })
    } catch (e) {
      setError(applyServerErrors(e, setFieldError) || '')
      focusFirst(e?.fieldErrors?.() || {})
    } finally { inFlight.current = false }
  }

  return (
    <div className="pub rg-page">
      <PublicNavbar />
      <main className="rg-wrap">
        <form className="rg-card" onSubmit={handleSubmit(onSubmit, focusFirst)} noValidate aria-busy={isSubmitting}>
          <header className="rg-head"><h1>{t('auth.register.title')}</h1></header>
          <div className="rg-body">
          {error && <div className="alert alert-danger" role="alert"><AlertCircle /><span>{error}</span></div>}

          <div className="rg-grid rg-me">
            <PhotoPicker photo={photo} onChange={setPhoto} />
            {f.full_name}
            <FormInput label={t('fields.mobile')} required className="rg-mob" type="tel" inputMode="numeric" autoComplete="tel" placeholder={ph('mobile')} error={errors.mobile?.message}
              {...register('mobile', { required: t('validation.mobile_required'), ...MOBILE_RULE })} />
            <FormInput label={t('fields.email')} required className="rg-mail" type="email" autoComplete="email" placeholder={ph('email')} error={errors.email?.message}
              {...register('email', { required: t('validation.email_required'), ...EMAIL_RULE })} />
          </div>
          <div className="rg-grid rg-loc">{f.state}{f.district}{f.city}</div>
          <div className="rg-grid rg-biz">{f.agency_name}{f.years_experience}{f.alt_mobile}{f.office_address}</div>
          <div className="rg-grid rg-pw">
            <PasswordInput label={t('fields.password')} required icon={null} autoComplete="new-password" placeholder={ph('password')} error={errors.password?.message}
              {...register('password', { required: t('validation.password_required'), ...PASSWORD_RULE })} />
            <PasswordInput label={t('fields.confirm_password')} required icon={null} autoComplete="new-password" placeholder={ph('confirm_password')} error={errors.confirm_password?.message}
              {...register('confirm_password', { required: t('validation.confirm_password_required'), validate: (val) => val === watch('password') || t('validation.passwords_mismatch') })} />
            <p className="rg-hint">{t('auth.password_hint')}</p>
          </div>

          <footer className="rg-foot">
            <Checkbox className="rg-terms" error={errors.accept_terms?.message} label={<span>{t('auth.register.terms')}</span>}
              {...register('accept_terms', { required: t('validation.terms_required') })} />
            <button type="submit" className="btn btn-primary rg-submit" disabled={isSubmitting}>
              {isSubmitting ? <><span className="spinner" /> {t('auth.register.creating')}</> : <>{t('auth.register.submit')} <ArrowRight aria-hidden="true" /></>}
            </button>
            <p className="rg-login">{t('auth.register.have_account')} <Link to="/login">{t('auth.register.log_in')}</Link></p>
          </footer>
          </div>
        </form>
      </main>
    </div>
  )
}
