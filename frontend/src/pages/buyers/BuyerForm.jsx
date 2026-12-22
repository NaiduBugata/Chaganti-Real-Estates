import { useEffect, useState } from 'react'
import { ClipboardList, Save, UserRound } from '../../components/ui/icons'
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
import RequirementFields, { formToRequirement, requirementToForm } from './RequirementFields'
import { useTranslation } from 'react-i18next'

const FIELDS = ['full_name', 'mobile', 'alt_mobile', 'current_location', 'purpose', 'payment_preference', 'timeline', 'notes', 'status']

export default function BuyerForm() {
  const { t } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [loading, setLoading] = useState(!!id)
  const [loadError, setLoadError] = useState(null)
  const [error, setError] = useState('')
  const form = useForm({ defaultValues: { status: 'new', requirement: { details: {}, budget_flexible: false, facings: [] } } })
  const { register, handleSubmit, reset, watch, setError: setFieldError, formState: { errors, isSubmitting } } = form

  useEffect(() => {
    if (!id) return
    api.get(`/buyers/${id}`).then(({ buyer, requirements }) => {
      const primary = requirements.find((r) => r.is_primary)
      reset({ ...Object.fromEntries(FIELDS.map((k) => [k, buyer[k] ?? ''])), status: buyer.status || 'new', next_follow_up: buyer.next_follow_up ? buyer.next_follow_up.slice(0, 10) : '', requirement: requirementToForm(primary) })
      setLoading(false)
    }).catch((e) => { setLoadError(e); setLoading(false) })
  }, [id, reset])

  const submit = async (v) => {
    setError('')
    const body = buyerBody(v)
    try {
      const { buyer } = id ? await api.patch(`/buyers/${id}`, body) : await api.post('/buyers', body)
      toast.success(id ? t('buyers.updated') : t('buyers.added'))
      navigate(`/buyers/${buyer.id}`)
    } catch (e) { setError(applyServerErrors(e, setFieldError, FIELDS) || '') }
  }

  if (loading) return <PageLoader />
  if (loadError) return <ErrorState error={loadError} />
  return (
    <div>
      <PageHeader title={id ? t('buyers.edit_title') : t('buyers.add_title')} crumbs={[{ label: t('nav.buyers'), to: '/buyers' }, { label: id ? t('actions.edit') : t('common.new') }]} />
      <form className="card" onSubmit={handleSubmit(submit)} noValidate>
        {error && <div style={{ padding: '16px 20px 0' }}><div className="alert alert-danger">{error}</div></div>}
        <div className="form-section">
          <h3><UserRound />{t('buyers.details')}</h3>
          <p className="muted small">{t('common.private_hint')}</p>
          <BuyerFields register={register} errors={errors} showStatus={!!id} />
        </div>
        <div className="form-section">
          <h3><ClipboardList />{t('buyers.primary_requirement')}</h3>
          <p className="muted small">{t('buyers.primary_requirement_hint')}</p>
          <RequirementFields register={register} watch={watch} setValue={form.setValue} errors={errors} p="requirement." />
        </div>
        <div className="form-section">
          <TextArea label={t('fields.private_notes')} rows={3} maxLength={4000} hint={t('common.notes_hint')} {...register('notes')} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('actions.cancel')}</button>
          <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <Save />} {t('buyers.save')}</button>
        </div>
      </form>
    </div>
  )
}

/** The buyer's own details (shared by Add Buyer and Sell > New Buyer). `p` prefixes field names, e.g. "buyer.". */
export function BuyerFields({ register, errors, p = '', showStatus = false }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const scope = p ? p.split('.').filter(Boolean).reduce((o, k) => o?.[k], errors) || {} : errors
  const err = (k) => scope[k]?.message
  return (
    <div className="form-grid cols-3">
      <FormInput label={t('fields.full_name')} required error={err('full_name')} {...register(p + 'full_name', { required: t('validation.full_name_required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
      <FormInput label={t('fields.primary_mobile')} required inputMode="tel" error={err('mobile')} {...register(p + 'mobile', { required: t('validation.mobile_required'), ...MOBILE_RULE })} />
      <FormInput label={t('fields.alt_mobile')} inputMode="tel" error={err('alt_mobile')} {...register(p + 'alt_mobile', OPTIONAL_MOBILE_RULE)} />
      <FormInput label={t('fields.current_location')} {...register(p + 'current_location')} />
      {showStatus && <SelectInput label={t('fields.buyer_status')} placeholder={null} options={options('buyer_statuses')} {...register(p + 'status')} />}
      <SelectInput label={t('fields.purpose')} options={options('purposes')} {...register(p + 'purpose')} />
      <SelectInput label={t('fields.payment_preference')} options={options('payment_preferences')} {...register(p + 'payment_preference')} />
      <SelectInput label={t('fields.timeline')} options={options('timelines')} {...register(p + 'timeline')} />
      <FormInput label={t('fields.next_follow_up')} type="date" hint={t('buyers.next_follow_up_hint')} {...register(p + 'next_follow_up')} />
    </div>
  )
}

/** API body for a buyer from the form values (same shape for POST /buyers and Sell > New Buyer). */
export function buyerBody(v) {
  const body = Object.fromEntries(FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null]))
  body.status = body.status || 'new'
  body.next_follow_up = v.next_follow_up || null
  body.requirement = formToRequirement(v.requirement)
  return body
}
