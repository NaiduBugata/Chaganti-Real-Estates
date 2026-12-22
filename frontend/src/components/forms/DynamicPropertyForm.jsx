import { useMeta } from '../../context/MetaContext'
import FormInput from './FormInput'
import SelectInput from './SelectInput'
import { useTranslation } from 'react-i18next'

/** Renders the category-specific property fields defined by the backend (/meta property_fields). */
export default function DynamicPropertyForm({ category, register, prefix = 'details', buyer = false }) {
  const { meta, field, option, options } = useMeta()
  const { t } = useTranslation()
  const spec = meta?.property_fields?.[category]
  if (!category) return <p className="muted small">{t('properties.select_category_hint')}</p>
  if (!spec) return null
  if (buyer && !Object.entries(spec).some(([k, f]) => f.type === 'select' && k !== 'rental_period')) return null
  return (
    <div className="form-grid cols-3">
      {Object.entries(spec).filter(([k, f]) => !buyer || (f.type === 'select' && k !== 'rental_period')).map(([key, f]) => {
        const name = `${prefix}.${key}`
        if (f.type === 'facing') return <SelectInput key={key} label={field(key, f.label)} options={options('facings')} {...register(name)} />
        if (f.type === 'select') return <SelectInput key={key} label={field(key, f.label)} options={f.options.map((o) => ({ value: o, label: option(o) }))} {...register(name)} />
        if (f.type === 'number') return <FormInput key={key} label={field(key, f.label)} type="number" step="any" min="0" inputMode="decimal" {...register(name)} />
        return <FormInput key={key} label={field(key, f.label)} maxLength={300} {...register(name)} />
      })}
    </div>
  )
}

