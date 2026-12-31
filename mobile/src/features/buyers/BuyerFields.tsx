import { View } from 'react-native'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useMeta } from '../../context/MetaContext'
import { useTheme } from '../../context/ThemeContext'
import { CheckRow, Chips, DateTimeField, FieldFrame, FSelect, FText, Pair } from '../../components/forms'
import { Button, Row, T } from '../../components/ui'
import { AREA_UNITS, allUnits, buyerCalc } from '../../shared/generated/calc'
import { MOBILE_RE, stateOptions } from '../../constants/locations'
import { DIRECTIONS } from '../../constants/property'
import { fromIst, inr, istParts, num2, unitShort } from '../../utils/format'
import { space } from '../../theme/tokens'

/* Same field set, defaults, conversions and validation as the web buyer form (pages/buyers). */
export const BUYER_FIELDS = ['full_name', 'mobile', 'alt_mobile', 'current_location', 'purpose', 'payment_preference', 'timeline', 'notes', 'status']
const REQ_KEYS = ['category', 'state', 'district', 'mandal', 'village', 'min_area', 'max_area', 'area_unit', 'price_unit', 'requirements']

export function requirementToForm(r?: any) {
  if (!r) return { details: {}, budget_flexible: false, facings: [] }
  const out: any = Object.fromEntries(REQ_KEYS.map((k) => [k, r[k] == null ? '' : String(r[k])]))
  return {
    ...out, min_budget: r.min_budget?.rupees ?? '', max_budget: r.max_budget?.rupees ?? '', budget_flexible: !!r.budget_flexible,
    locations_text: (r.locations || []).join(', '), details: r.details || {}, facings: r.facings || (r.facing ? [r.facing] : []),
    expected_price_per_unit: r.expected_price_per_unit?.rupees ?? '',
  }
}

export function formToRequirement(v: any = {}) {
  const out: any = {}
  for (const k of REQ_KEYS) out[k] = typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null
  out.min_budget = v.min_budget || null
  out.max_budget = v.max_budget || null
  out.budget_flexible = !!v.budget_flexible
  out.facings = Array.isArray(v.facings) ? v.facings : []
  out.facing = null
  out.expected_price_per_unit = v.expected_price_per_unit || null
  out.locations = String(v.locations_text || '').split(',').map((s: string) => s.trim()).filter(Boolean).slice(0, 15)
  out.details = Object.fromEntries(Object.entries(v.details || {}).filter(([, x]) => x !== '' && x != null))
  return out
}

export function buyerBody(v: any) {
  const body: any = Object.fromEntries(BUYER_FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null]))
  body.status = body.status || 'new'
  body.next_follow_up = v.next_follow_up || null
  body.requirement = formToRequirement(v.requirement)
  return body
}

/** Client-side checks that mirror the web form; returns { 'path': message }. */
export function validateBuyer(v: any, t: (...args: any[]) => any, prefix = ''): Record<string, string> {
  const e: Record<string, string> = {}
  const name = String(v.full_name || '').trim()
  if (!name) e[`${prefix}full_name`] = t('validation.full_name_required')
  else if (name.length < 2) e[`${prefix}full_name`] = t('validation.string_too_short', { min_length: 2 })
  const m = String(v.mobile || '').trim()
  if (!m) e[`${prefix}mobile`] = t('validation.mobile_required')
  else if (!MOBILE_RE.test(m)) e[`${prefix}mobile`] = t('validation.invalid_mobile')
  if (v.alt_mobile && !MOBILE_RE.test(String(v.alt_mobile).trim())) e[`${prefix}alt_mobile`] = t('validation.invalid_mobile')
  Object.assign(e, validateRequirement(v.requirement || {}, t, `${prefix}requirement.`))
  return e
}

export function validateRequirement(r: any, t: (...args: any[]) => any, p = ''): Record<string, string> {
  const e: Record<string, string> = {}
  const has = (k: string) => String(r[k] ?? '').trim() !== ''
  if (!has('category')) e[`${p}category`] = t('validation.required')
  if (!(has('village') || has('mandal') || has('district') || has('locations_text'))) e[`${p}village`] = t('validation.location_required')
  if (!has('max_budget')) e[`${p}max_budget`] = t('validation.required')
  else if (has('min_budget') && Number(r.max_budget) < Number(r.min_budget)) e[`${p}max_budget`] = t('validation.budget_range')
  if (!has('max_area') && !has('min_area')) e[`${p}max_area`] = t('validation.area_required')
  else if (has('max_area') && has('min_area') && Number(r.max_area) < Number(r.min_area)) e[`${p}max_area`] = t('validation.area_range')
  if ((has('min_area') || has('max_area')) && !has('area_unit')) e[`${p}area_unit`] = t('validation.select_unit')
  if (!Array.isArray(r.facings) || !r.facings.length) e[`${p}facings`] = t('validation.facing_required')
  return e
}

type Form = UseFormReturn<any>

/** The buyer's own details (Add Buyer and Sell > New Buyer). */
export function BuyerFields({ form, p = '', showStatus = false }: { form: Form; p?: string; showStatus?: boolean }) {
  const { t } = useTranslation()
  const { options } = useMeta()
  const { control } = form
  return (
    <View style={{ gap: space.md }}>
      <FText control={control} name={`${p}full_name`} label={t('fields.full_name')} required autoComplete="name" />
      <Pair>
        <FText control={control} name={`${p}mobile`} label={t('fields.primary_mobile')} required keyboardType="phone-pad" />
        <FText control={control} name={`${p}alt_mobile`} label={t('fields.alt_mobile')} keyboardType="phone-pad" />
      </Pair>
      <FText control={control} name={`${p}current_location`} label={t('fields.current_location')} />
      {showStatus ? <FSelect control={control} name={`${p}status`} label={t('fields.buyer_status')} options={options('buyer_statuses')} /> : null}
      <Pair>
        <FSelect control={control} name={`${p}purpose`} label={t('fields.purpose')} options={options('purposes')} allowClear />
        <FSelect control={control} name={`${p}payment_preference`} label={t('fields.payment_preference')} options={options('payment_preferences')} allowClear />
      </Pair>
      <FSelect control={control} name={`${p}timeline`} label={t('fields.timeline')} options={options('timelines')} allowClear />
      <Controller control={control} name={`${p}next_follow_up`} render={({ field }) => (
        <View>
          <DateTimeField label={t('fields.next_follow_up')} mode="date" value={field.value ? fromIst(field.value, '09:00') : null}
            onChange={(iso) => field.onChange(istParts(iso).date)} />
          <T variant="xs" muted style={{ marginTop: 4 }}>{t('buyers.next_follow_up_hint')}</T>
        </View>
      )} />
    </View>
  )
}

/** Requirement fields; `p` is the field prefix (e.g. "requirement."). */
export function RequirementFields({ form, p = '' }: { form: Form; p?: string }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { meta, options, field: fieldLabel, option } = useMeta()
  const { control, watch, setValue } = form
  const w = (k: string) => watch(`${p}${k}`)
  const category = w('category')
  const unit = w('area_unit')
  const conv = (val: unknown) => {
    const all = allUnits(val, unit)
    return all ? AREA_UNITS.filter((u) => u !== unit).map((u) => `${num2(all[u])} ${unitShort(u)}`).join(' · ') : undefined
  }
  const bc = buyerCalc({ min_area: w('min_area'), max_area: w('max_area'), area_unit: unit, max_budget: w('max_budget'), expected_price_per_unit: w('expected_price_per_unit'), price_unit: w('price_unit') })
  const applyBudget = (k: string, val: number) => setValue(`${p}${k}`, String(Math.round(val * 100) / 100), { shouldDirty: true })
  const spec = meta?.property_fields?.[category] || {}
  const prefs = ['apartment', 'commercial_building'].includes(category)
    ? Object.entries(spec as Record<string, any>).filter(([k, f]) => f.type === 'select' && k !== 'rental_period') : []
  const num = { keyboardType: 'decimal-pad' as const }
  return (
    <View style={{ gap: space.md }}>
      <FSelect control={control} name={`${p}category`} label={t('fields.required_category')} required options={options('property_categories')} />
      <FSelect control={control} name={`${p}state`} label={t('fields.preferred_state')} options={stateOptions()} allowClear searchable />
      <Pair>
        <FText control={control} name={`${p}district`} label={t('fields.preferred_district')} />
        <FText control={control} name={`${p}mandal`} label={t('fields.preferred_mandal')} />
      </Pair>
      <FText control={control} name={`${p}village`} label={t('fields.preferred_village')} required hint={t('buyers.location_hint')} />
      <FText control={control} name={`${p}locations_text`} label={t('fields.additional_locations')} placeholder={t('placeholders.locations')} />
      <Pair>
        <FText control={control} name={`${p}min_budget`} label={t('fields.min_budget')} {...num} />
        <FText control={control} name={`${p}max_budget`} label={t('fields.max_budget')} required {...num} />
      </Pair>
      <Controller control={control} name={`${p}budget_flexible`} render={({ field }) => <CheckRow label={t('fields.budget_flexible')} checked={!!field.value} onChange={field.onChange} />} />
      <Pair>
        <FText control={control} name={`${p}min_area`} label={t('fields.min_area')} hint={conv(w('min_area'))} {...num} />
        <FText control={control} name={`${p}max_area`} label={t('fields.max_area')} required hint={conv(w('max_area')) || t('buyers.area_hint')} {...num} />
      </Pair>
      <FSelect control={control} name={`${p}area_unit`} label={t('fields.area_unit')} required options={options('area_units')} />
      <Pair>
        <FText control={control} name={`${p}expected_price_per_unit`} label={t('fields.expected_price_per_unit')} {...num} />
        <FSelect control={control} name={`${p}price_unit`} label={t('fields.pricing_unit')} options={options('area_units')} allowClear
          placeholder={unit ? t('properties.same_unit_named', { unit: unitShort(unit) }) : t('properties.same_unit')} />
      </Pair>
      {(bc.est_min_budget != null || bc.est_max_budget != null || bc.max_affordable_area != null) ? (
        <View style={{ backgroundColor: c.mint, borderRadius: 12, padding: space.md, gap: 6 }}>
          {bc.est_min_budget != null ? (
            <Row between wrap><T variant="small" muted>{t('calc.est_min_budget')}</T><Row gap={6}><T weight="600">{inr(bc.est_min_budget)}</T>
              {!w('min_budget') ? <Button small kind="ghost" title={t('calc.use_as_budget')} onPress={() => applyBudget('min_budget', bc.est_min_budget)} /> : null}</Row></Row>
          ) : null}
          {bc.est_max_budget != null ? (
            <Row between wrap><T variant="small" muted>{t('calc.est_max_budget')}</T><Row gap={6}><T weight="600">{inr(bc.est_max_budget)}</T>
              {!w('max_budget') ? <Button small kind="ghost" title={t('calc.use_as_budget')} onPress={() => applyBudget('max_budget', bc.est_max_budget)} /> : null}</Row></Row>
          ) : null}
          {bc.max_affordable_area != null ? <Row between wrap><T variant="small" muted>{t('calc.max_affordable_area')}</T><T weight="600">{num2(bc.max_affordable_area)} {unitShort(bc.max_affordable_unit)}</T></Row> : null}
        </View>
      ) : null}
      <Controller control={control} name={`${p}facings`} render={({ field, fieldState }) => {
        const vals: string[] = Array.isArray(field.value) ? field.value : []
        const toggle = (k: string) => {
          if (k === 'any') return field.onChange(vals.includes('any') ? [] : ['any'])
          const next = vals.filter((x) => x !== 'any')
          field.onChange(next.includes(k) ? next.filter((x) => x !== k) : [...next, k])
        }
        return (
          <FieldFrame label={t('fields.preferred_facing')} required error={fieldState.error?.message} hint={t('buyers.facing_hint')}>
            <Chips values={vals} onToggle={toggle} options={[...DIRECTIONS, 'any'].map((k) => ({ value: k, label: t(`enums.facings.${k}`) }))} />
          </FieldFrame>
        )
      }} />
      {prefs.length ? (
        <View style={{ gap: space.md }}>
          <T variant="label">{t('buyers.category_prefs')}</T>
          {prefs.map(([k, f]) => (
            <FSelect key={k} control={control} name={`${p}details.${k}`} label={fieldLabel(k, f.label)} allowClear
              options={(f.options as string[]).map((o) => ({ value: o, label: option(o) }))} />
          ))}
        </View>
      ) : null}
      <FText control={control} name={`${p}requirements`} label={t('fields.requirements')} placeholder={t('placeholders.requirements')} multiline />
    </View>
  )
}

/** Apply a { path: message } map to the form. */
export function applyErrors(form: Form, errs: Record<string, string>) {
  form.clearErrors()
  Object.entries(errs).forEach(([k, m]) => form.setError(k as any, { message: m }))
}

/** Server validation details ({ field: 'body.requirement.max_budget' }) mapped onto form paths. */
export function serverErrors(form: Form, e: any, prefix = '') {
  const fe: Record<string, string> = e?.fieldErrors?.() || {}
  const mapped = Object.fromEntries(Object.entries(fe).map(([k, m]) => [`${prefix}${k}`, m]))
  if (Object.keys(mapped).length) applyErrors(form, mapped)
  return Object.keys(mapped).length ? (e?.message as string) : (e?.message as string)
}
