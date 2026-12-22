import { useEffect, useState } from 'react'
import { Save, UserRound } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import TextArea from '../../components/forms/TextArea'
import { applyServerErrors } from '../../components/forms/serverErrors'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import { MOBILE_RULE, OPTIONAL_MOBILE_RULE } from '../../constants/locations'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'
import { useTranslation } from 'react-i18next'

const FIELDS = ['full_name', 'mobile', 'alt_mobile', 'address', 'preferred_contact_time', 'reference_source', 'notes', 'status']

export default function SellerForm() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { options } = useMeta()
  const [loadError, setLoadError] = useState(null)
  const [loading, setLoading] = useState(!!id)
  const [error, setError] = useState('')
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ defaultValues: { status: 'new' }, shouldFocusError: true })

  useEffect(() => {
    if (!id) return
    api.get(`/sellers/${id}`).then(({ seller }) => { reset({ ...Object.fromEntries(FIELDS.map((k) => [k, seller[k] ?? ''])), status: seller.status || 'new' }); setLoading(false) }).catch((e) => { setLoadError(e); setLoading(false) })
  }, [id, reset])

  const submit = async (v, addProperty) => {
    setError('')
    const body = Object.fromEntries(FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k]]))
    body.status = body.status || 'new'
    try {
      const { seller } = id ? await api.patch(`/sellers/${id}`, body) : await api.post('/sellers', body)
      toast.success(id ? t('sellers.updated') : t('sellers.added'))
      navigate(addProperty ? `/properties/new?seller=${seller.id}` : `/sellers/${seller.id}`)
    } catch (e) { setError(applyServerErrors(e, setFieldError, FIELDS) || '') }
  }
  if (loading) return <PageLoader />
  if (loadError) return <ErrorState error={loadError} />
  return (
    <div>
      <PageHeader title={id ? t('sellers.edit_title') : t('sellers.add_title')} crumbs={[{ label: t('nav.sellers'), to: '/sellers' }, { label: id ? t('actions.edit') : t('common.new') }]} />
      <form className="card" onSubmit={handleSubmit((v) => submit(v, false))} noValidate>
        {error && <div style={{ padding: '16px 20px 0' }}><div className="alert alert-danger">{error}</div></div>}
        <div className="form-section">
          <h3><UserRound />{t('sellers.details')}</h3>
          <p className="muted small">{t('common.private_contact_hint')}</p>
          <div className="form-grid cols-3">
            <FormInput label={t('fields.full_name')} required error={errors.full_name?.message} {...register('full_name', { required: t('validation.full_name_required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
            <FormInput label={t('fields.primary_mobile')} required inputMode="tel" error={errors.mobile?.message} {...register('mobile', { required: t('validation.mobile_required'), ...MOBILE_RULE })} />
            <FormInput label={t('fields.alt_mobile')} inputMode="tel" error={errors.alt_mobile?.message} {...register('alt_mobile', OPTIONAL_MOBILE_RULE)} />
            <SelectInput label={t('fields.seller_status')} placeholder={null} options={options('seller_statuses')} {...register('status')} />
            <FormInput label={t('fields.residential_address')} className="span-all" {...register('address', { maxLength: 300 })} />
            <FormInput label={t('fields.preferred_contact_time')} placeholder={t('placeholders.contact_time')} {...register('preferred_contact_time')} />
            <FormInput label={t('fields.reference_source')} placeholder={t('placeholders.reference_source')} {...register('reference_source')} />
          </div>
        </div>
        <div className="form-section">
          <TextArea label={t('fields.private_notes')} hint={t('common.notes_hint')} rows={4} maxLength={4000} {...register('notes')} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('actions.cancel')}</button>
          {!id && <button type="button" className="btn btn-secondary" disabled={isSubmitting} onClick={handleSubmit((v) => submit(v, true))}>{t('sellers.save_add_property')}</button>}
          <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <Save />} {t('sellers.save')}</button>
        </div>
      </form>
    </div>
  )
}

