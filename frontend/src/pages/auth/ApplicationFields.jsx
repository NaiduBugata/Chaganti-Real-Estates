import { useTranslation } from 'react-i18next'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import { stateOptions, OPTIONAL_MOBILE_RULE } from '../../constants/locations'

/** Registration application fields shared by Register and the correction form. */
export default function ApplicationFields({ register, errors }) {
  const { t } = useTranslation()
  const short = { value: 2, message: t('validation.string_too_short', { min_length: 2 }) }
  return (
    <div className="form-grid">
      <FormInput label={t('fields.full_name')} required className="span-all" error={errors.full_name?.message} autoComplete="name"
        {...register('full_name', { required: t('validation.full_name_required'), minLength: short, maxLength: 120 })} />
      <SelectInput label={t('fields.state')} required options={stateOptions()} error={errors.state?.message} {...register('state', { required: t('validation.state_required') })} />
      <FormInput label={t('fields.district')} required error={errors.district?.message} {...register('district', { required: t('validation.district_required'), minLength: short })} />
      <FormInput label={t('fields.city_mandal')} required error={errors.city?.message} {...register('city', { required: t('validation.city_required'), minLength: short })} />
      <FormInput label={t('fields.agency_name')} {...register('agency_name', { maxLength: 120 })} />
      <FormInput label={t('fields.alt_mobile')} inputMode="tel" error={errors.alt_mobile?.message} {...register('alt_mobile', OPTIONAL_MOBILE_RULE)} />
      <FormInput label={t('fields.years_experience')} type="number" min="0" max="70" error={errors.years_experience?.message}
        {...register('years_experience', { min: { value: 0, message: t('validation.invalid') }, max: { value: 70, message: t('validation.invalid') } })} />
      <FormInput label={t('fields.office_address')} className="span-all" {...register('office_address', { maxLength: 300 })} />
      <FormInput label={t('fields.rera')} className="span-all" {...register('rera_number', { maxLength: 120 })} />
    </div>
  )
}

export function cleanApplication(v) {
  const out = {}
  for (const k of ['full_name', 'state', 'district', 'city', 'agency_name', 'office_address', 'alt_mobile', 'rera_number']) out[k] = v[k]?.trim() || null
  out.years_experience = v.years_experience === '' || v.years_experience == null ? null : Number(v.years_experience)
  return out
}

