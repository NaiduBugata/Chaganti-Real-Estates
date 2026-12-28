import { useTranslation } from 'react-i18next'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import { stateOptions, OPTIONAL_MOBILE_RULE } from '../../constants/locations'

/**
 * The registration application fields, one element per field, so pages can arrange them freely.
 * `cls` adds a class, `ph` a placeholder and `labels` a replacement label, each per field name.
 */
export function useApplicationFields(register, errors, { cls = {}, ph = {}, labels = {} } = {}) {
  const { t } = useTranslation()
  const short = { value: 2, message: t('validation.string_too_short', { min_length: 2 }) }
  const c = (k) => cls[k] || ''
  const L = (k, key) => labels[k] || t(key)
  return {
    full_name: <FormInput key="full_name" label={L('full_name', 'fields.full_name')} required className={c('full_name')} placeholder={ph.full_name} error={errors.full_name?.message} autoComplete="name"
      {...register('full_name', { required: t('validation.full_name_required'), minLength: short, maxLength: 120 })} />,
    state: <SelectInput key="state" label={L('state', 'fields.state')} required className={c('state')} options={stateOptions()} placeholder={ph.state} error={errors.state?.message} {...register('state', { required: t('validation.state_required') })} />,
    district: <FormInput key="district" label={L('district', 'fields.district')} required className={c('district')} placeholder={ph.district} autoComplete="address-level2" error={errors.district?.message} {...register('district', { required: t('validation.district_required'), minLength: short })} />,
    city: <FormInput key="city" label={L('city', 'fields.city_mandal')} required className={c('city')} placeholder={ph.city} autoComplete="address-level3" error={errors.city?.message} {...register('city', { required: t('validation.city_required'), minLength: short })} />,
    agency_name: <FormInput key="agency_name" label={L('agency_name', 'fields.agency_name')} className={c('agency_name')} placeholder={ph.agency_name} autoComplete="organization" {...register('agency_name', { maxLength: 120 })} />,
    alt_mobile: <FormInput key="alt_mobile" label={L('alt_mobile', 'fields.alt_mobile')} className={c('alt_mobile')} placeholder={ph.alt_mobile} type="tel" inputMode="tel" autoComplete="tel" error={errors.alt_mobile?.message} {...register('alt_mobile', OPTIONAL_MOBILE_RULE)} />,
    years_experience: <FormInput key="years_experience" label={L('years_experience', 'fields.years_experience')} className={c('years_experience')} placeholder={ph.years_experience} type="number" min="0" max="70" inputMode="numeric" error={errors.years_experience?.message}
      {...register('years_experience', { min: { value: 0, message: t('validation.invalid') }, max: { value: 70, message: t('validation.invalid') } })} />,
    office_address: <FormInput key="office_address" label={L('office_address', 'fields.office_address')} className={c('office_address')} placeholder={ph.office_address} autoComplete="street-address" {...register('office_address', { maxLength: 300 })} />,
    rera_number: <FormInput key="rera_number" label={L('rera_number', 'fields.rera')} className={c('rera_number')} placeholder={ph.rera_number} {...register('rera_number', { maxLength: 120 })} />,
  }
}

/** Registration application fields shared by Register and the correction form (original arrangement). */
export default function ApplicationFields({ register, errors }) {
  const f = useApplicationFields(register, errors, { cls: { full_name: 'span-all', office_address: 'span-all', rera_number: 'span-all' } })
  return (
    <div className="form-grid">
      {f.full_name}{f.state}{f.district}{f.city}{f.agency_name}{f.alt_mobile}{f.years_experience}{f.office_address}{f.rera_number}
    </div>
  )
}

export function cleanApplication(v) {
  const out = {}
  for (const k of ['full_name', 'state', 'district', 'city', 'agency_name', 'office_address', 'alt_mobile', 'rera_number']) out[k] = v[k]?.trim() || null
  out.years_experience = v.years_experience === '' || v.years_experience == null ? null : Number(v.years_experience)
  return out
}
