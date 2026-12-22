import { useEffect, useState } from 'react'
import { BadgeCheck, Building2, Camera, Clock, IdCard, Languages, Mail, Pencil, Phone, Save, ShieldCheck, Trash2, UserRound } from '../../components/ui/icons'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import PageHeader from '../../components/common/PageHeader'
import FormInput from '../../components/forms/FormInput'
import PasswordInput from '../../components/forms/PasswordInput'
import SelectInput from '../../components/forms/SelectInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import Avatar from '../../components/ui/Avatar'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import StatusBadge, { MetaItem } from '../../components/ui/StatusBadge'
import { EMAIL_RULE, stateLabel, stateOptions, MOBILE_RULE, OPTIONAL_MOBILE_RULE } from '../../constants/locations'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import useFetch from '../../hooks/useFetch'
import { api, upload } from '../../services/api'
import { date, dateTime } from '../../utils/format'
import { compressImage } from '../../utils/image'
import { displayPhone } from '../../utils/phone'
import { useTranslation } from 'react-i18next'
import { enumLabel } from '../../i18n'

const PROFILE_FIELDS = ['agency_name', 'office_address', 'state', 'district', 'city', 'alt_mobile', 'years_experience', 'rera_number']

export default function Profile() {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const [params] = useSearchParams()
  const editing = params.get('edit') === '1'
  const toast = useToast()
  const { data, error, loading, reload, setData } = useFetch(() => api.get('/agent/me'))
  const [busyPhoto, setBusyPhoto] = useState(false)
  const pf = useForm()
  const idf = useForm()
  useEffect(() => {
    if (!data) return
    pf.reset({ ...Object.fromEntries(PROFILE_FIELDS.map((k) => [k, data.profile[k] ?? ''])), display_name_te: data.user.display_name_te || '' })
    idf.reset({ full_name: data.user.full_name, mobile: data.user.mobile, email: data.user.email, current_password: '' })
    setUser(data.user)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const { user, identity_change: ic } = data

  const savePhoto = async (file) => {
    if (!file) return
    setBusyPhoto(true)
    try { const fd = new FormData(); fd.append('file', await compressImage(file, { maxDim: 800, minBytes: 0 })); setData(await upload('/agent/me/photo', fd)); toast.success(t('profile.photo_updated')) }
    catch (e) { toast.error(e) } finally { setBusyPhoto(false) }
  }
  const removePhoto = async () => { try { setData(await api.del('/agent/me/photo')); toast.success(t('profile.photo_removed')) } catch (e) { toast.error(e) } }
  const saveProfile = async (v) => {
    const body = Object.fromEntries(PROFILE_FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null]))
    body.years_experience = v.years_experience === '' || v.years_experience == null ? null : Number(v.years_experience)
    body.display_name_te = (v.display_name_te || '').trim() || null
    try { setData(await api.patch('/agent/me', body)); toast.success(t('profile.saved')) } catch (e) { toast.error(applyServerErrors(e, pf.setError, [...PROFILE_FIELDS, 'display_name_te']) || t('validation.check_fields')) }
  }
  const requestIdentity = async (v) => {
    try {
      setData(await api.post('/agent/me/identity-change', { full_name: v.full_name.trim(), mobile: v.mobile.trim(), email: v.email.trim(), current_password: v.current_password }))
      toast.success(t('profile.identity_submitted'))
    } catch (e) { toast.error(applyServerErrors(e, idf.setError, ['full_name', 'mobile', 'email', 'current_password']) || t('errors.ACTION_FAILED')) }
  }
  const cancelIdentity = async () => { setData(await api.del('/agent/me/identity-change')); toast.info(t('profile.request_cancelled')) }

  return (
    <div className="stack lg">
      <PageHeader title={editing ? t('nav.edit_profile') : t('nav.my_profile')} backTo={editing ? '/profile' : undefined}
        actions={!editing && <Link to="/profile?edit=1" className="btn btn-primary"><Pencil /> {t('nav.edit_profile')}</Link>} />
      <div className="card card-pad">
        <div className="profile-hero">
          <div className="profile-avatar">
            <Avatar name={user.full_name} src={user.photo_url} size="lg" />
            <label className="icon-btn bordered sm profile-photo-btn" title={t('profile.change_photo')} aria-label={t('profile.change_photo')}>
              {busyPhoto ? <span className="spinner" /> : <Camera />}
              <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { savePhoto(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
          <div className="profile-id">
            <h2 className="profile-name">{user.full_name}</h2>
            {user.display_name_te && <div className="profile-name-te" lang="te">{user.display_name_te}</div>}
            <div className="profile-contacts">
              <MetaItem icon={Phone} className="num">{displayPhone(user.mobile)}</MetaItem>
              {user.email && <MetaItem icon={Mail}>{user.email}</MetaItem>}
            </div>
            {user.photo_url && <button className="btn btn-ghost btn-sm profile-remove" onClick={removePhoto}><Trash2 /> {t('profile.remove_photo')}</button>}
          </div>
          <dl className="profile-facts">
            <div><dt>{t('profile.facts.status')}</dt><dd><StatusBadge status={user.status} label={t(`admin.account_status.${user.status}`)} /></dd></div>
            <div><dt>{t('profile.facts.agent_id')}</dt><dd><MetaItem icon={IdCard} className="mono">{user.agent_ref}</MetaItem></dd></div>
            <div><dt>{t('profile.facts.verification')}</dt><dd>{user.email_verified
              ? <MetaItem icon={BadgeCheck} tone="success">{t('profile.verified')}</MetaItem>
              : <MetaItem icon={ShieldCheck} tone="success" title={t('profile.admin_verified_only')}>{t('profile.facts.admin_verified')}</MetaItem>}</dd></div>
          </dl>
        </div>
      </div>

      {!editing && (
        <div className="card card-pad stack">
          <h3 className="section-title"><Building2 />{t('profile.business')}</h3>
          <dl className="dl">
            <div><dt>{t('fields.agency_name')}</dt><dd>{data.profile.agency_name || '—'}</dd></div>
            <div><dt>{t('fields.alt_contact')}</dt><dd>{data.profile.alt_mobile ? displayPhone(data.profile.alt_mobile) : '—'}</dd></div>
            <div><dt>{t('fields.years_experience')}</dt><dd>{data.profile.years_experience ?? '—'}</dd></div>
            <div><dt>{t('fields.state')}</dt><dd>{stateLabel(data.profile.state) || '—'}</dd></div>
            <div><dt>{t('fields.district')}</dt><dd>{data.profile.district || '—'}</dd></div>
            <div><dt>{t('fields.city_mandal')}</dt><dd>{data.profile.city || '—'}</dd></div>
            <div><dt>{t('fields.rera')}</dt><dd>{data.profile.rera_number || '—'}</dd></div>
            <div><dt>{t('profile.member_since')}</dt><dd>{user.created_at ? date(user.created_at) : '—'}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>{t('fields.office_address')}</dt><dd>{data.profile.office_address || '—'}</dd></div>
          </dl>
        </div>
      )}
      {editing && <>
      <form className="card" onSubmit={pf.handleSubmit(saveProfile)} noValidate>
        <div className="form-section">
          <h3><UserRound />{t('profile.business')}</h3>
          <p className="muted small">{t('profile.business_hint')}</p>
          <div className="form-grid cols-3">
            <FormInput label={t('fields.agency_name')} {...pf.register('agency_name')} />
            <FormInput label={t('fields.alt_contact')} inputMode="tel" error={pf.formState.errors.alt_mobile?.message} {...pf.register('alt_mobile', OPTIONAL_MOBILE_RULE)} />
            <FormInput label={t('fields.years_experience')} type="number" min="0" max="70" {...pf.register('years_experience')} />
            <SelectInput label={t('fields.state')} options={stateOptions()} {...pf.register('state')} />
            <FormInput label={t('fields.district')} {...pf.register('district')} />
            <FormInput label={t('fields.city_mandal')} {...pf.register('city')} />
            <FormInput label={t('fields.office_address')} className="span-2" {...pf.register('office_address')} />
            <FormInput label={t('fields.rera')} {...pf.register('rera_number')} />
          </div>
        </div>
        <div className="form-section">
          <h3><Languages />{t('profile.telugu_name')}</h3>
          <div className="form-grid">
            <FormInput label={t('profile.telugu_name_label')} lang="te" hint={t('profile.telugu_name_hint')} maxLength={120} error={pf.formState.errors.display_name_te?.message} {...pf.register('display_name_te')} />
            <FormInput label={t('profile.registered_name')} value={user.full_name} readOnly disabled />
          </div>
        </div>
        <div className="form-actions"><button className="btn btn-primary" disabled={pf.formState.isSubmitting}><Save /> {t('profile.save')}</button></div>
      </form>

      <form className="card" onSubmit={idf.handleSubmit(requestIdentity)} noValidate>
        <div className="form-section">
          <h3><IdCard />{t('profile.identity')}</h3>
          <p className="muted small">{t('profile.identity_hint')}</p>
          {ic && (
            <div className={`alert ${ic.status === 'pending' ? 'alert-info' : ic.status === 'approved' ? 'alert-success' : 'alert-danger'}`} style={{ marginBottom: 16 }}>
              <Clock />
              <div className="alert-body grow">
                <strong>{t('profile.identity_change_status', { status: enumLabel('status', ic.status) })}</strong> · {t('profile.requested_at', { date: dateTime(ic.requested_at) })}
                <div className="small">{Object.entries(ic.requested || {}).map(([k, v]) => `${t(`fields.${k === 'mobile' ? 'mobile' : k}`)}: ${v}`).join(' · ')}</div>
                {ic.remarks && <div className="small">{t('plans.remarks_line', { text: ic.remarks })}</div>}
              </div>
              {ic.status === 'pending' && <button type="button" className="btn btn-secondary btn-sm" onClick={cancelIdentity}>{t('profile.cancel_request')}</button>}
            </div>
          )}
          <div className="form-grid">
            <FormInput label={t('fields.full_name')} required error={idf.formState.errors.full_name?.message} {...idf.register('full_name', { required: t('validation.required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
            <FormInput label={t('fields.mobile')} required inputMode="tel" error={idf.formState.errors.mobile?.message} {...idf.register('mobile', { required: t('validation.required'), ...MOBILE_RULE })} />
            <FormInput label={t('fields.email')} required type="email" error={idf.formState.errors.email?.message} {...idf.register('email', { required: t('validation.required'), ...EMAIL_RULE })} />
            <PasswordInput label={t('fields.current_password')} required error={idf.formState.errors.current_password?.message} {...idf.register('current_password', { required: t('validation.password_confirm_required') })} />
          </div>
        </div>
        <div className="form-actions"><button className="btn btn-primary" disabled={idf.formState.isSubmitting || ic?.status === 'pending'}>{t('profile.request_identity')}</button></div>
      </form>
      </>}
    </div>
  )
}
