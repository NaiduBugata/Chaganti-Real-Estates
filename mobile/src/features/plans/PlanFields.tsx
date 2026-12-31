import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FSelect, FText } from '../../components/forms'
import { useMeta } from '../../context/MetaContext'
import { api } from '../../services/api'

/** Same plan fields and rules as the web form (pages/plans/PlanFields.jsx). */
export default function PlanFields({ control }: { control: any }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const [props, setProps] = useState<any[]>([])
  useEffect(() => { api.get('/properties', { page_size: 100 }).then((d) => setProps(d.items)).catch(() => {}) }, [])
  return (
    <>
      <FText control={control} name="title" label={t('fields.plan_title')} required maxLength={150}
        rules={{ required: t('validation.title_required'), minLength: { value: 3, message: t('validation.string_too_short', { min_length: 2 }) } }} />
      <FSelect control={control} name="category" label={t('fields.document_category')} required options={options('plan_categories')} rules={{ required: t('validation.select_category') }} />
      <FText control={control} name="location" label={t('fields.property_location')} />
      <FSelect control={control} name="property_id" label={t('fields.property_reference')} hint={t('plans.reference_hint')} placeholder={t('common.none')} allowClear searchable
        options={props.map((p) => ({ value: p.id, label: `${p.property_ref} · ${p.title}` }))} />
      <FText control={control} name="submission_remarks" label={t('fields.submission_remarks')} maxLength={300} />
      <FText control={control} name="description" label={t('fields.description')} multiline maxLength={4000} />
    </>
  )
}

export const planBody = (v: any) => ({
  title: String(v.title || '').trim(), category: v.category, location: v.location?.trim() || null, description: v.description?.trim() || null,
  property_id: v.property_id || null, submission_remarks: v.submission_remarks?.trim() || null,
})
