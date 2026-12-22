import { useEffect, useState } from 'react'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import TextArea from '../../components/forms/TextArea'
import { useMeta } from '../../context/MetaContext'
import { api } from '../../services/api'
import { useTranslation } from 'react-i18next'

export default function PlanFields({ register, errors }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const [props, setProps] = useState([])
  useEffect(() => { api.get('/properties', { page_size: 100 }).then((d) => setProps(d.items)).catch(() => {}) }, [])
  return (
    <div className="form-grid">
      <FormInput label={t('fields.plan_title')} required className="span-all" error={errors.title?.message} {...register('title', { required: t('validation.title_required'), minLength: { value: 3, message: t('validation.string_too_short', { min_length: 2 }) } })} />
      <SelectInput label={t('fields.document_category')} required options={options('plan_categories')} error={errors.category?.message} {...register('category', { required: t('validation.select_category') })} />
      <FormInput label={t('fields.property_location')} {...register('location')} />
      <SelectInput label={t('fields.property_reference')} hint={t('plans.reference_hint')} placeholder={t('common.none')}
        options={props.map((p) => ({ value: p.id, label: `${p.property_ref} · ${p.title}` }))} {...register('property_id')} />
      <FormInput label={t('fields.submission_remarks')} {...register('submission_remarks', { maxLength: 300 })} />
      <TextArea label={t('fields.description')} className="span-all" rows={3} maxLength={4000} {...register('description')} />
    </div>
  )
}

export const planBody = (v) => ({
  title: v.title.trim(), category: v.category, location: v.location?.trim() || null, description: v.description?.trim() || null,
  property_id: v.property_id || null, submission_remarks: v.submission_remarks?.trim() || null,
})

