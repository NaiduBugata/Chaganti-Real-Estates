import { IndianRupee } from '../../components/ui/icons'
import DirectionPicker from '../../components/forms/DirectionPicker'
import { AREA_UNITS, allUnits, buyerCalc } from '../../utils/calc'
import { inr, num2, unitShort } from '../../utils/format'
import Checkbox from '../../components/forms/Checkbox'
import DynamicPropertyForm from '../../components/forms/DynamicPropertyForm'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import TextArea from '../../components/forms/TextArea'
import { stateOptions } from '../../constants/locations'
import { useMeta } from '../../context/MetaContext'
import { useTranslation } from 'react-i18next'

/** Requirement fields; `p` is the field-name prefix (e.g. 'requirement.' or ''). */
export default function RequirementFields({ register, watch, setValue, errors = {}, p = '' }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const category = watch(`${p}category`)
  const scope = p ? p.split('.').filter(Boolean).reduce((o, x) => o?.[x], errors) : errors
  const e = (k) => scope?.[k]?.message
  const w = (k) => watch(`${p}${k}`)
  const unit = w('area_unit')
  const conv = (val) => {
    const all = allUnits(val, unit)
    return all ? AREA_UNITS.filter((u) => u !== unit).map((u) => `${num2(all[u])} ${unitShort(u)}`).join(' · ') : null
  }
  const bc = buyerCalc({ min_area: w('min_area'), max_area: w('max_area'), area_unit: unit, max_budget: w('max_budget'), expected_price_per_unit: w('expected_price_per_unit'), price_unit: w('price_unit') })
  // Preferred facing is a chip group, registered without an input element so it is still validated on submit
  register(`${p}facings`, { validate: (x) => (Array.isArray(x) && x.length > 0) || t('validation.facing_required') })
  const applyBudget = (k, val) => setValue && setValue(`${p}${k}`, String(Math.round(val * 100) / 100), { shouldDirty: true })
  return (
    <div className="stack">
      <div className="form-grid cols-3">
        <SelectInput label={t('fields.required_category')} required error={e('category')} options={options('property_categories')} {...register(`${p}category`, { required: t('validation.required') })} />
        <SelectInput label={t('fields.preferred_state')} options={stateOptions()} {...register(`${p}state`)} />
        <FormInput label={t('fields.preferred_district')} {...register(`${p}district`)} />
        <FormInput label={t('fields.preferred_mandal')} {...register(`${p}mandal`)} />
        <FormInput label={t('fields.preferred_village')} required error={e('village')} hint={t('buyers.location_hint')}
          {...register(`${p}village`, { validate: (x) => !!(x?.trim() || w('mandal')?.trim() || w('district')?.trim() || w('locations_text')?.trim()) || t('validation.location_required') })} />
        <FormInput label={t('fields.additional_locations')} placeholder={t('placeholders.locations')} {...register(`${p}locations_text`)} />
        <FormInput label={t('fields.min_budget')} icon={IndianRupee} type="number" min="0" step="0.01" error={e('min_budget')} {...register(`${p}min_budget`)} />
        <FormInput label={t('fields.max_budget')} required icon={IndianRupee} type="number" min="0" step="0.01" error={e('max_budget')}
          {...register(`${p}max_budget`, { validate: (v) => !v ? t('validation.required') : ( !watch(`${p}min_budget`) || Number(v) >= Number(watch(`${p}min_budget`)) || t('validation.budget_range')) })} />
        <Checkbox label={t('fields.budget_flexible')} className="row" {...register(`${p}budget_flexible`)} />
        <FormInput label={t('fields.min_area')} type="number" min="0" step="any" hint={conv(w('min_area'))} {...register(`${p}min_area`)} />
        <FormInput label={t('fields.max_area')} required type="number" min="0" step="any" error={e('max_area')} hint={conv(w('max_area')) || t('buyers.area_hint')}
          {...register(`${p}max_area`, { validate: (v) => (!v && !w('min_area')) ? t('validation.area_required') : (!v || !watch(`${p}min_area`) || Number(v) >= Number(watch(`${p}min_area`)) || t('validation.area_range')) })} />
        <SelectInput label={t('fields.area_unit')} required options={options('area_units')} error={e('area_unit')}
          {...register(`${p}area_unit`, { validate: (v) => (!watch(`${p}min_area`) && !watch(`${p}max_area`)) || !!v || t('validation.select_unit') })} />
        <FormInput label={t('fields.expected_price_per_unit')} icon={IndianRupee} type="number" min="0" step="0.01" {...register(`${p}expected_price_per_unit`)} />
        <SelectInput label={t('fields.pricing_unit')} placeholder={unit ? t('properties.same_unit_named', { unit: unitShort(unit) }) : t('properties.same_unit')} options={options('area_units')} {...register(`${p}price_unit`)} />
        {(bc.est_min_budget != null || bc.est_max_budget != null || bc.max_affordable_area != null) && (
          <div className="calc-grid">
            {bc.est_min_budget != null && <div className="calc-item"><span className="k">{t('calc.est_min_budget')}</span><span className="v">{inr(bc.est_min_budget)}</span>
              {!w('min_budget') && <button type="button" className="btn btn-ghost btn-sm" onClick={() => applyBudget('min_budget', bc.est_min_budget)}>{t('calc.use_as_budget')}</button>}</div>}
            {bc.est_max_budget != null && <div className="calc-item"><span className="k">{t('calc.est_max_budget')}</span><span className="v">{inr(bc.est_max_budget)}</span>
              {!w('max_budget') && <button type="button" className="btn btn-ghost btn-sm" onClick={() => applyBudget('max_budget', bc.est_max_budget)}>{t('calc.use_as_budget')}</button>}</div>}
            {bc.max_affordable_area != null && <div className="calc-item"><span className="k">{t('calc.max_affordable_area')}</span><span className="v">{num2(bc.max_affordable_area)} {unitShort(bc.max_affordable_unit)}</span></div>}
          </div>
        )}
        <FormInput label={t('fields.max_road_distance')} type="number" min="0" step="any" {...register(`${p}max_road_distance`, { min: { value: 0, message: t('validation.not_negative') } })} error={e('max_road_distance')} />
        <SelectInput label={t('fields.distance_unit')} placeholder={null} options={options('distance_units')} {...register(`${p}road_distance_unit`)} />
        <DirectionPicker label={t('fields.preferred_facing')} required extra="any" className="span-all" value={w('facings') || []} error={e('facings')}
          onChange={(x) => setValue && setValue(`${p}facings`, x, { shouldDirty: true, shouldValidate: true })} hint={t('buyers.facing_hint')} />
      </div>
      {['apartment', 'commercial_building'].includes(category) && (
        <div>
          <div className="label" style={{ marginBottom: 10 }}>{t('buyers.category_prefs')}</div>
          <DynamicPropertyForm buyer category={category} register={register} prefix={`${p}details`} />
        </div>
      )}
      <TextArea label={t('fields.requirements')} rows={3} maxLength={4000} placeholder={t('placeholders.requirements')} {...register(`${p}requirements`)} />
    </div>
  )
}

const REQ_KEYS = ['category', 'state', 'district', 'mandal', 'village', 'min_area', 'max_area', 'area_unit', 'price_unit', 'max_road_distance', 'road_distance_unit', 'requirements']

export function requirementToForm(r) {
  if (!r) return { details: {}, budget_flexible: false, facings: [], road_distance_unit: 'km' }
  const out = Object.fromEntries(REQ_KEYS.map((k) => [k, r[k] ?? '']))
  return { ...out, min_budget: r.min_budget?.rupees ?? '', max_budget: r.max_budget?.rupees ?? '', budget_flexible: !!r.budget_flexible,
    locations_text: (r.locations || []).join(', '), details: r.details || {}, facings: r.facings || (r.facing ? [r.facing] : []),
    expected_price_per_unit: r.expected_price_per_unit?.rupees ?? '', road_distance_unit: r.road_distance_unit || 'km' }
}

export function formToRequirement(v = {}) {
  const out = {}
  for (const k of REQ_KEYS) out[k] = typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null
  out.min_budget = v.min_budget || null
  out.max_budget = v.max_budget || null
  out.budget_flexible = !!v.budget_flexible
  out.facings = Array.isArray(v.facings) ? v.facings : []
  out.facing = null
  if (!out.max_road_distance) out.road_distance_unit = null
  out.expected_price_per_unit = v.expected_price_per_unit || null
  out.locations = (v.locations_text || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15)
  out.details = Object.fromEntries(Object.entries(v.details || {}).filter(([, x]) => x !== '' && x != null))
  return out
}

