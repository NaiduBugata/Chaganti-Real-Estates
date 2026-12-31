import { useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { Badge, Button, IconButton, Row, T } from '../../components/ui'
import { CheckRow, Chips, FieldFrame, FormSection, FSelect, FText, Pair, Segmented, SelectField, TextField } from '../../components/forms'
import { ErrorState, Loading, Notice, useToast } from '../../components/feedback'
import { CATEGORIES, CATEGORY_ICON, DEAL_STATUSES, DIMS, DIRECTIONS, REQUIRED, ROAD_FACING_REQUIRED, directionOptions } from '../../constants/property'
import { MOBILE_RE, stateOptions } from '../../constants/locations'
import { convert, floorList, propertyCalc } from '../../shared/generated/calc'
import { AREA_UNITS, LENGTH_UNITS, convertArea, convertLength, roundInput } from '../../shared/generated/measure'
import { api, upload, type LocalFile } from '../../services/api'
import { choosePhotos, pickDocument } from '../../services/media'
import { useInvalidate, useUnsavedGuard } from '../../hooks/data'
import { useCalculatorTarget, FloatingCalculator } from '../calculator/CalculatorContext'
import { displayPhone } from '../../utils/phone'
import { inr, num, num2, unitShort } from '../../utils/format'
import CalcValues from './CalcValues'
import { radius, space } from '../../theme/tokens'

/* Same fields, rules and request bodies as the web form (frontend/src/pages/properties/PropertyForm.jsx). */
const BASE = ['seller_id', 'title', 'category', 'state', 'district', 'mandal', 'village', 'landmark', 'address', 'map_url',
  'total_area', 'area_unit', 'facing', 'price_mode', 'total_price', 'price_per_unit', 'price_unit', 'negotiable', 'description', 'status', 'notes', 'area_basis']
const SELLER_FIELDS = ['full_name', 'mobile', 'alt_mobile', 'address', 'preferred_contact_time', 'reference_source', 'notes', 'status']
const fnum = (v: unknown) => { const x = parseFloat(String(v)); return Number.isFinite(x) ? x : null }
const blank = (x: unknown) => String(x ?? '').trim() === ''

type Pending = { photos: (LocalFile & { key: string })[]; cover: string | null; location: LocalFile | null; documents: LocalFile[] }
const emptyMedia: Pending = { photos: [], cover: null, location: null, documents: [] }

/** Uploads media chosen in the form once the property exists (cover first). Returns the number of failed files. */
async function uploadPending(pid: string, m: Pending) {
  let failed = 0
  const send = async (kind: string, file: LocalFile) => {
    try { return (await upload<{ items: any[] }>(`/properties/${pid}/media`, { files: file }, { kind })).items?.[0] } catch { failed += 1; return null }
  }
  const photos = [...m.photos].sort((a, b) => (a.key === m.cover ? -1 : b.key === m.cover ? 1 : 0))
  for (const p of photos) {
    const created = await send('photo', p)
    if (created && p.key === m.cover && !created.is_primary) await api.patch(`/properties/${pid}/media/${created.id}`, { is_primary: true }).catch(() => {})
  }
  if (m.location) await send('location_photo', m.location)
  for (const d of m.documents) await send('document', d)
  return failed
}

function CalcBox({ label, value, sub }: { label: string; value: string; sub?: string | false | null }) {
  const { c } = useTheme()
  return (
    <View style={{ backgroundColor: c.mint, borderRadius: radius.md, padding: space.md, gap: 2 }}>
      <Row gap={6}><Ionicons name="calculator-outline" size={15} color={c.primary} /><T variant="label">{label}</T></Row>
      <T variant="h3" color={c.primary}>{value}</T>
      {sub ? <T variant="xs" muted>{sub}</T> : null}
    </View>
  )
}

export default function PropertyForm({ id, fixedSeller, withSeller = false, presetCategory }: { id?: string; fixedSeller?: string; withSeller?: boolean; presetCategory?: string }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { options, label } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const insets = useSafeAreaInsets()
  const [seller, setSeller] = useState<any>(null)
  const [sellers, setSellers] = useState<any[]>([])
  const [sellerMode, setSellerMode] = useState<'existing' | 'new'>('existing')
  const [hadSeller, setHadSeller] = useState(false)
  const [dealLocked, setDealLocked] = useState(false)
  const [media, setMedia] = useState<Pending>(emptyMedia)
  const [dupSeller, setDupSeller] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<any>(null)
  const [error, setError] = useState('')
  const [ref, setRef] = useState<string | null>(null)
  const [dimUnit, setDimUnit] = useState('ft')
  const [areaUnit, setAreaUnit] = useState('sq_yard')
  const [busy, setBusy] = useState<null | 'draft' | 'save'>(null)
  const saved = useRef(false)
  const form = useForm<any>({
    defaultValues: {
      seller_id: fixedSeller || '', seller: { status: 'new' }, category: presetCategory || '', price_mode: 'per_unit', status: 'available',
      negotiable: true, state: 'Andhra Pradesh', area_basis: 'estimated', details: {}, road_facings: [], new_seller: { full_name: '', mobile: '' },
    },
  })
  const { control, reset, watch, setValue, setError: setFieldError, clearErrors, formState } = form
  const allowLeave = useUnsavedGuard(formState.isDirty && !saved.current && !busy)

  useEffect(() => {
    const jobs: Promise<unknown>[] = []
    if (fixedSeller) jobs.push(api.get(`/sellers/${fixedSeller}`).then((r) => setSeller(r.seller)))
    else if (!withSeller) jobs.push(api.get('/sellers', { page_size: 100, sort: 'name_asc' }).then((r) => { setSellers(r.items); if (!r.items.length) setSellerMode('new') }))
    if (id) {
      jobs.push(api.get(`/properties/${id}`).then(({ property: p }) => {
        setRef(p.property_ref)
        setDealLocked(!!p.deal_id)
        setHadSeller(!!p.seller_id)
        const det: any = { ...(p.details || {}) }
        const du = LENGTH_UNITS.includes(det.dim_unit) ? det.dim_unit : 'ft'
        if (du !== 'ft') for (const k of DIMS) if (det[k] != null && det[k] !== '') det[k] = roundInput(convertLength(det[k], 'ft', du))
        delete det.dim_unit
        for (const k of Object.keys(det)) if (typeof det[k] === 'number') det[k] = String(det[k])
        setDimUnit(du)
        if (p.category === 'agricultural_land' && det.acres == null && det.cents == null && p.total_area) {
          const acres = convert(p.total_area, p.area_unit || 'acre', 'acre') || 0
          det.acres = String(Math.floor(acres)); det.cents = String(Math.round((acres - Math.floor(acres)) * 100 * 10000) / 10000)
        }
        reset({
          ...Object.fromEntries(BASE.map((k) => [k, p[k] == null ? '' : typeof p[k] === 'number' ? String(p[k]) : p[k]])), seller_id: p.seller_id || '', negotiable: !!p.negotiable, road_facings: p.road_facings || [],
          total_price: p.total_price?.rupees ?? '', price_per_unit: p.price_per_unit?.rupees ?? '', price_mode: p.price_mode || 'total',
          area_basis: p.area_basis === 'verified' ? 'verified' : 'estimated', status: p.status || 'available', details: det, new_seller: { full_name: '', mobile: '' },
        })
      }))
    }
    Promise.all(jobs).catch(setLoadError).finally(() => setLoading(false))
  }, [id, fixedSeller, withSeller, reset])

  const v = watch()
  const cat: string = v.category
  const d = v.details || {}

  // Live calculations from the shared utility (the backend recomputes the same values on save)
  const toFt = (x: any) => (blank(x) ? x : dimUnit === 'ft' ? x : roundInput(convertLength(x, dimUnit, 'ft'), 6))
  const dFt = { ...d, ...Object.fromEntries(DIMS.filter((k) => k in d).map((k) => [k, toFt(d[k])])) }
  const plotTotal = cat === 'open_plot' && areaUnit !== 'sq_yard' && !blank(v.total_area) ? roundInput(convertArea(v.total_area, areaUnit, 'sq_yard'), 6) : v.total_area
  const calc = cat ? propertyCalc(cat, { ...v, details: dFt, total_area: plotTotal }) : {}
  const plotArea = cat === 'open_plot' ? calc.area_sq_yards ?? null : null
  const floorSum = cat === 'commercial_building' ? floorList(d.floor_areas).reduce((x, y) => x + y, 0) : 0
  const agriAcres = cat === 'agricultural_land' ? calc.total_acres ?? null : null
  const computed = ['open_plot', 'agricultural_land'].includes(cat) || (cat === 'apartment' && v.price_mode === 'per_unit') ? calc.total_price ?? null : null

  const validate = (draft: boolean) => {
    const missing: string[] = []
    if (!cat) missing.push('category')
    if (draft) return missing
    for (const k of REQUIRED[cat] || []) {
      if (cat === 'commercial_building' && k === 'total_area' && floorSum > 0) continue
      const val = k.startsWith('details.') ? d[k.slice(8)] : v[k]
      if (val === '' || val == null) missing.push(k)
    }
    if (cat === 'open_plot' && plotArea == null) missing.push(v.area_basis === 'verified' ? 'total_area' : 'details.dim_east')
    if (cat === 'agricultural_land' && !agriAcres) missing.push('details.acres')
    if ((cat === 'agricultural_land' || cat === 'apartment') && !(v.price_mode === 'per_unit' ? v.price_per_unit : v.total_price)) missing.push(v.price_mode === 'per_unit' ? 'price_per_unit' : 'total_price')
    if (ROAD_FACING_REQUIRED.includes(cat) && !(v.road_facings || []).length) missing.push('road_facings')
    if (cat === 'house_villa' && !calc.est_area_sqft && !(parseFloat(d.built_up_sft) > 0)) missing.push('details.dim_east')
    if (!withSeller && !fixedSeller && !(id && hadSeller) && (sellerMode === 'existing' ? !v.seller_id : !(v.new_seller?.full_name && v.new_seller?.mobile))) missing.push(sellerMode === 'existing' ? 'seller_id' : 'new_seller.full_name')
    if (!v.village && !v.mandal && !v.district) missing.push('village')
    return missing
  }

  const save = async (draft: boolean) => {
    if (busy) return
    setError(''); clearErrors()
    const missing = validate(draft)
    const pct = d.common_area_percent !== '' && d.common_area_percent != null ? parseFloat(d.common_area_percent) : null
    if (pct != null && !(pct >= 0 && pct <= 100)) { setFieldError('details.common_area_percent', { message: t('validation.percent_range') }); setError(t('validation.percent_range')); return }
    if (v.map_url && !/^https?:\/\//i.test(v.map_url)) missing.push('map_url')
    for (const k of DIMS) if (!blank(d[k]) && !(Number(d[k]) > 0)) missing.push(`details.${k}`)
    if (withSeller) {
      const sv = v.seller || {}
      if (!sv.full_name || sv.full_name.trim().length < 2) missing.push('seller.full_name')
      if (!MOBILE_RE.test((sv.mobile || '').trim())) missing.push('seller.mobile')
      if (sv.alt_mobile && !MOBILE_RE.test(sv.alt_mobile.trim())) missing.push('seller.alt_mobile')
    }
    if (!withSeller && !fixedSeller && sellerMode === 'new' && (v.new_seller?.full_name || v.new_seller?.mobile)) {
      if (!v.new_seller.full_name) missing.push('new_seller.full_name')
      if (!MOBILE_RE.test(v.new_seller.mobile || '')) missing.push('new_seller.mobile')
    }
    if (missing.length) {
      const msg = (k: string) => (k === 'map_url' ? t('validation.invalid_map_url') : k.startsWith('details.dim_') && !blank(d[k.slice(8)]) ? t('areaCalc.invalid')
        : /mobile/.test(k) ? t('validation.invalid_mobile') : k === 'category' ? t('validation.select_category') : t('validation.required'))
      missing.forEach((k) => setFieldError(k, { type: 'required', message: msg(k) }))
      setError(t('properties.complete_or_draft'))
      return
    }
    const body: any = {}
    for (const k of BASE) body[k] = typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null
    body.negotiable = !!v.negotiable
    body.is_draft = draft
    body.details = Object.fromEntries(Object.entries(dFt).filter(([k, x]) => x !== '' && x != null && k !== 'estimated_area_sq_yards' && k !== 'dim_unit'))
    if (dimUnit !== 'ft' && DIMS.some((k) => body.details[k] != null)) body.details.dim_unit = dimUnit
    if (cat === 'open_plot' && body.total_area) body.total_area = plotTotal || null
    body.road_facings = cat === 'apartment' ? [] : (v.road_facings || [])
    body.facing = null
    if (cat === 'agricultural_land' && agriAcres) { body.total_area = String(Math.round(agriAcres * 10000) / 10000); body.area_unit = 'acre' }
    if (cat === 'commercial_building' && floorSum > 0) body.total_area = String(floorSum)
    if (fixedSeller) { body.seller_id = fixedSeller; body.new_seller = null }
    else if (withSeller) { body.seller_id = null; body.new_seller = null }
    else if (sellerMode === 'new' && !(id && hadSeller)) { body.seller_id = null; body.new_seller = v.new_seller?.full_name ? { full_name: v.new_seller.full_name.trim(), mobile: v.new_seller.mobile.trim() } : null }
    if (cat === 'open_plot') { body.price_mode = 'per_unit'; body.total_price = null; if (v.area_basis !== 'verified') body.total_area = null }
    if (cat === 'apartment' && v.price_mode === 'per_unit') body.total_price = null
    if (['commercial_building', 'house_villa'].includes(cat)) { body.price_mode = 'total'; body.price_per_unit = null }
    if (cat === 'agricultural_land' && v.price_mode === 'total') { body.price_per_unit = null; body.price_unit = null }
    if (cat === 'agricultural_land' && v.price_mode === 'per_unit') body.total_price = null
    setDupSeller(null)
    setBusy(draft ? 'draft' : 'save')
    try {
      let property: any, newSeller: any
      if (id) ({ property } = await api.patch(`/properties/${id}`, body))
      else if (withSeller) {
        const sb: any = Object.fromEntries(SELLER_FIELDS.map((k) => [k, typeof v.seller?.[k] === 'string' ? v.seller[k].trim() || null : v.seller?.[k] ?? null]))
        sb.status = sb.status || 'new'
        ;({ property, seller: newSeller } = await api.post('/sellers/with-property', { seller: sb, property: body }))
      } else ({ property } = await api.post('/properties', body))
      const failed = id ? 0 : await uploadPending(property.id, media)
      if (failed) toast.error(t('media.some_failed', { count: failed }))
      toast.success(draft ? t('properties.draft_saved', { ref: property.property_ref }) : withSeller ? t('sellers.added_with_property', { ref: property.property_ref }) : id ? t('properties.updated') : t('properties.added'))
      saved.current = true
      allowLeave()
      await invalidate('properties', 'property', 'sellers', 'seller', 'dashboard')
      const sid = newSeller?.id || fixedSeller || property.seller_id
      if (id) router.back()
      else router.replace(sid && (withSeller || fixedSeller) ? `/sellers/${sid}` : `/properties/${property.id}`)
    } catch (e: any) {
      if (e.code === 'SELLER_EXISTS') { setDupSeller(e.params); setFieldError('seller.mobile', { message: t('errors.SELLER_EXISTS') }); setError(t('errors.SELLER_EXISTS')) }
      else {
        const fe: Record<string, string> = e?.fieldErrors?.() || {}
        Object.entries(fe).forEach(([k, m]) => setFieldError(k.replace(/^property\./, ''), { message: m }))
        setError(e?.message || t('properties.complete_or_draft'))
      }
    } finally { setBusy(null) }
  }

  // "Use Calculated Area" from the floating calculator fills the sides (and acres + cents for farm land); nothing is saved.
  const hasDims = ['open_plot', 'agricultural_land', 'commercial_building', 'house_villa'].includes(cat) && !(cat === 'open_plot' && v.area_basis === 'verified')
  useCalculatorTarget(
    () => ({ east: d.dim_east ?? '', west: d.dim_west ?? '', north: d.dim_north ?? '', south: d.dim_south ?? '', unit: dimUnit }),
    (r) => {
      DIMS.forEach((k) => setValue(`details.${k}`, (r as any)[k.slice(4)], { shouldDirty: true }))
      setDimUnit(r.unit)
      if (cat === 'open_plot') setValue('area_basis', 'estimated')
      if (cat === 'agricultural_land') { const acres = r.sqft / 43560; setValue('details.acres', String(Math.floor(acres))); setValue('details.cents', roundInput((acres - Math.floor(acres)) * 100)) }
      clearErrors()
    },
    hasDims || cat === 'open_plot',
  )

  if (loading) return <Loading />
  if (loadError) return <ErrorState error={loadError} />

  const err = (k: string) => k.split('.').reduce((o: any, p) => o?.[p], formState.errors)?.message as string | undefined
  const changeDimUnit = (next: string) => {
    if (next === dimUnit) return
    for (const k of DIMS) { const x = d[k]; if (!blank(x) && convertLength(x, dimUnit, next) != null) setValue(`details.${k}`, roundInput(convertLength(x, dimUnit, next)), { shouldDirty: true }) }
    setDimUnit(next)
  }
  const changeAreaUnit = (next: string) => {
    if (!blank(v.total_area) && convertArea(v.total_area, areaUnit, next) != null) setValue('total_area', roundInput(convertArea(v.total_area, areaUnit, next)), { shouldDirty: true })
    setAreaUnit(next)
  }
  const numKb = { keyboardType: 'decimal-pad' as const }
  const text = (k: string, req = false) => <FText key={k} control={control} name={`details.${k}`} label={t(`propertyFields.${k}`)} required={req} maxLength={300} />
  const numF = (k: string, extra: any = {}) => <FText key={k} control={control} name={`details.${k}`} label={t(`propertyFields.${k}`)} {...numKb} {...extra} />
  const money = (name: string, lbl: string, req = false) => <FText control={control} name={name} label={lbl} required={req} {...numKb} left={<T muted>₹</T>} />
  const dimsBlock = (req: boolean) => (
    <View style={{ gap: space.md }}>
      <View style={{ gap: 6 }}>
        <T variant="label">{t('areaCalc.side_unit')}</T>
        <Segmented value={dimUnit} onChange={changeDimUnit} options={LENGTH_UNITS.map((u) => ({ value: u, label: t(`units.length.${u}`) }))} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {DIMS.map((k) => (
          <FText key={k} control={control} name={`details.${k}`} label={t(`areaCalc.${k.slice(4)}`)} required={req} {...numKb} suffix={t(`units.length_short.${dimUnit}`)} style={{ flexBasis: '46%', flexGrow: 1 }} />
        ))}
      </View>
      <T variant="xs" muted>{t('calc.dims_note')}</T>
    </View>
  )
  const roadFacing = (
    <Controller control={control} name="road_facings" render={({ field, fieldState }) => {
      const vals: string[] = field.value || []
      return (
        <FieldFrame label={t('fields.road_facing')} required error={fieldState.error?.message} hint={t('properties.road_facing_hint')}>
          <Chips values={vals} onToggle={(k) => { field.onChange(vals.includes(k) ? vals.filter((x) => x !== k) : [...vals, k]); clearErrors('road_facings') }}
            options={DIRECTIONS.map((k) => ({ value: k, label: t(`enums.facings.${k}`) }))} />
        </FieldFrame>
      )
    }} />
  )
  const facingSelect = (k: string, req = false) => <FSelect key={k} control={control} name={`details.${k}`} label={t(`propertyFields.${k}`)} required={req} options={directionOptions()} allowClear={!req} />
  const seg = (name: string, items: [string, string][]) => (
    <Segmented value={v[name]} onChange={(x) => setValue(name, x, { shouldDirty: true })} options={items.map(([value, l]) => ({ value, label: l }))} />
  )
  const addPhotos = async () => {
    const files = await choosePhotos({ multiple: true, limit: 20 - media.photos.length })
    if (!files.length) return
    setMedia((m) => {
      const photos = [...m.photos, ...files.map((f, i) => ({ ...f, key: `${Date.now()}-${i}` }))].slice(0, 20)
      return { ...m, photos, cover: m.cover || photos[0]?.key || null }
    })
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 150 }}>
        {ref ? <T variant="small" muted>{t('properties.id_line', { ref })}</T> : null}
        {error ? (
          <Notice tone="danger">
            <T variant="small" color={c.danger}>{error}</T>
            {dupSeller ? <T variant="small" weight="700" color={c.primary} onPress={() => router.replace({ pathname: '/properties/new', params: { seller: dupSeller.seller_id } })}>{t('sellers.add_property_to', { name: dupSeller.name })}</T> : null}
          </Notice>
        ) : null}

        {withSeller ? (
          <FormSection title={t('sellers.section_seller')}>
            <FText control={control} name="seller.full_name" label={t('fields.full_name')} required maxLength={120} />
            <Pair>
              <FText control={control} name="seller.mobile" label={t('fields.primary_mobile')} required keyboardType="phone-pad" maxLength={16} />
              <FText control={control} name="seller.alt_mobile" label={t('fields.alt_mobile')} keyboardType="phone-pad" maxLength={16} />
            </Pair>
            <FSelect control={control} name="seller.status" label={t('fields.seller_status')} options={options('seller_statuses')} />
            <FText control={control} name="seller.address" label={t('fields.residential_address')} maxLength={300} />
            <Pair>
              <FText control={control} name="seller.preferred_contact_time" label={t('fields.preferred_contact_time')} placeholder={t('placeholders.contact_time')} />
              <FText control={control} name="seller.reference_source" label={t('fields.reference_source')} placeholder={t('placeholders.reference_source')} />
            </Pair>
            <FText control={control} name="seller.notes" label={t('sellers.private_notes_seller')} hint={t('common.notes_hint')} multiline maxLength={4000} />
          </FormSection>
        ) : null}

        {fixedSeller && seller ? (
          <FormSection title={t('sellers.section_seller')}>
            <Row gap={8} wrap><T weight="600">{seller.full_name}</T><T variant="small" muted>{displayPhone(seller.mobile)}</T><Badge label={seller.seller_ref} /></Row>
            <T variant="xs" muted>{t('sellers.property_linked_hint')}</T>
          </FormSection>
        ) : null}

        {!withSeller && !fixedSeller && (!id || !hadSeller) ? (
          <FormSection title={t('sellers.section_seller')}>
            <T variant="small" muted>{t('properties.seller_hint')}</T>
            <Segmented value={sellerMode} onChange={(m) => (m === 'existing' && !sellers.length ? null : setSellerMode(m as 'existing' | 'new'))}
              options={[{ value: 'existing', label: t('properties.existing_seller') }, { value: 'new', label: t('properties.new_seller') }]} />
            {sellerMode === 'existing' ? (
              <FSelect control={control} name="seller_id" label={t('entities.seller')} required searchable options={sellers.map((s) => ({ value: s.id, label: `${s.full_name} (${s.mobile})` }))} />
            ) : (
              <>
                <FText control={control} name="new_seller.full_name" label={t('fields.seller_name')} required maxLength={120} />
                <FText control={control} name="new_seller.mobile" label={t('fields.mobile')} required keyboardType="phone-pad" maxLength={14} hint={t('properties.seller_reuse_hint')} />
              </>
            )}
          </FormSection>
        ) : null}

        <FormSection title={t('sellers.section_property')}>
          <T variant="label">{t('fields.property_category')} <T variant="label" color={c.danger}>*</T></T>
          <T variant="xs" muted>{id ? t('properties.category_locked') : t('properties.choose_category')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {CATEGORIES.map((k) => {
              const on = cat === k
              const off = !!id && !on
              return (
                <Pressable key={k} disabled={off} onPress={() => { setValue('category', k, { shouldDirty: true }); clearErrors('category') }} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }}
                  style={{ flexBasis: '31%', flexGrow: 1, minHeight: 84, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.borderStrong, backgroundColor: on ? c.primarySoft : c.surface, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6, opacity: off ? 0.4 : 1 }}>
                  <Ionicons name={CATEGORY_ICON[k] as any} size={24} color={on ? c.primary : c.text2} />
                  <T variant="xs" weight="600" center color={on ? c.primary : c.text}>{t(`enums.property_categories.${k}`)}</T>
                </Pressable>
              )
            })}
          </View>
          {err('category') ? <T variant="xs" color={c.danger}>{t('validation.select_category')}</T> : null}
          {cat ? (
            <>
              <FText control={control} name="title" label={t('fields.property_title')} placeholder={cat === 'agricultural_land' ? t('placeholders.property_title') : undefined} maxLength={150} hint={t('properties.title_optional_hint')} />
              {cat === 'open_plot' ? <>{text('venture_name', true)}{text('plot_number', true)}</> : null}
              {cat === 'apartment' ? (
                <>
                  <View style={{ gap: 6 }}>
                    <T variant="label">{t('propertyFields.apartment_condition')}</T>
                    <Segmented value={d.apartment_condition || ''} onChange={(x) => setValue('details.apartment_condition', x, { shouldDirty: true })} options={['new', 'old'].map((o) => ({ value: o, label: t(`propertyOptions.${o}`) }))} />
                  </View>
                  {text('apartment_name', true)}
                  <Pair>
                    {text('flat_number')}
                    {numF('floor_number')}
                  </Pair>
                  <FSelect control={control} name="details.bhk" label={t('propertyFields.bhk')} allowClear options={['1_rk', '1_bhk', '2_bhk', '3_bhk', '4_bhk', '5plus_bhk'].map((o) => ({ value: o, label: t(`propertyOptions.${o}`) }))} />
                </>
              ) : null}
              {cat === 'commercial_building' ? <>{text('building_name', true)}<Pair>{numF('floors')}{numF('building_age')}</Pair></> : null}
              {cat === 'house_villa' ? <>{text('house_name', true)}{text('door_number')}</> : null}
              <T variant="label" style={{ marginTop: space.xs }}>{t('fields.location')}</T>
              <FText control={control} name="village" label={t('fields.village_city')} required />
              <Pair>
                <FText control={control} name="mandal" label={t('fields.mandal')} />
                <FText control={control} name="district" label={t('fields.district')} />
              </Pair>
              <FSelect control={control} name="state" label={t('fields.state')} options={stateOptions()} searchable />
              <FText control={control} name="landmark" label={t('fields.landmark')} />
              <FText control={control} name="map_url" label={t('fields.map_url')} placeholder="https://maps.google.com/…" autoCapitalize="none" keyboardType="url" />
            </>
          ) : null}
        </FormSection>

        {cat ? (
          <FormSection title={t('sellers.section_measure')}>
            {cat === 'open_plot' ? (
              <>
                <View style={{ gap: 6 }}><T variant="label">{t('areaCalc.method')}</T>{seg('area_basis', [['estimated', t('areaCalc.by_dims')], ['verified', t('areaCalc.by_area')]])}</View>
                {v.area_basis !== 'verified' ? dimsBlock(true) : (
                  <Pair>
                    <FText control={control} name="total_area" label={t('areaCalc.total_area')} required {...numKb} />
                    <SelectField label={t('areaCalc.area_unit')} value={areaUnit} onChange={changeAreaUnit} options={AREA_UNITS.map((u) => ({ value: u, label: t(`enums.area_units.${u}`) }))} />
                  </Pair>
                )}
                {money('price_per_unit', t('properties.price_per_sq_yard'), true)}
                {!plotArea ? <T variant="xs" muted>{t('properties.enter_dims')}</T> : null}
                <CalcValues category="open_plot" calc={calc} skip={v.area_basis === 'verified' ? ['avg_length_ft', 'avg_width_ft', 'est_area_sqft', 'est_area_sq_yards', 'est_area_cents'] : []} />
                {roadFacing}
              </>
            ) : null}
            {cat === 'agricultural_land' ? (
              <>
                <Pair>{numF('acres', { required: true })}{numF('cents')}</Pair>
                <View style={{ gap: 6 }}><T variant="label">{t('properties.pricing')}</T>{seg('price_mode', [['per_unit', t('properties.price_per_unit')], ['total', t('properties.total_price')]])}</View>
                {v.price_mode === 'total' ? money('total_price', t('properties.expected_total'), true) : (
                  <>
                    <FSelect control={control} name="price_unit" label={t('fields.pricing_unit')} options={options('area_units')} />
                    {money('price_per_unit', t('properties.price_per_unit_named', { unit: unitShort(v.price_unit || 'acre') }), true)}
                  </>
                )}
                <CalcValues category="agricultural_land" calc={calc} skip={v.price_mode === 'total' ? ['total_price'] : []} />
                <T variant="label" style={{ marginTop: space.xs }}>{t('calc.dims_optional')}</T>
                {dimsBlock(false)}
                {roadFacing}
              </>
            ) : null}
            {cat === 'apartment' ? (
              <>
                <FText control={control} name="total_area" label={t('fields.flat_area_sft')} required {...numKb} />
                <Pair>{numF('plot_area_sq_yards')}{numF('common_area_percent', { hint: t('properties.percent_hint') })}</Pair>
                {numF('uds_sq_yards', { hint: t('properties.uds_hint') })}
                {facingSelect('entrance_facing', true)}
                <View style={{ gap: 6 }}><T variant="label">{t('properties.pricing')}</T>{seg('price_mode', [['per_unit', t('properties.price_per_sft')], ['total', t('properties.manual_total')]])}</View>
                {money('price_per_unit', t('properties.price_per_sft_rs'), v.price_mode === 'per_unit')}
                {v.price_mode === 'per_unit'
                  ? <CalcBox label={t('properties.total_apartment_price')} value={computed != null ? inr(computed) : t('properties.enter_area_rate')} sub={computed != null && `${num(v.total_area)} ${unitShort('sq_ft')} × ${inr(fnum(v.price_per_unit))}`} />
                  : money('total_price', t('properties.total_apartment_price'), true)}
                {v.price_mode === 'total' ? <CalcValues category="apartment" calc={calc} skip={['total_price']} /> : null}
                <FText control={control} name="details.negotiation_notes" label={t('propertyFields.negotiation_notes')} multiline maxLength={2000} />
              </>
            ) : null}
            {cat === 'commercial_building' ? (
              <>
                {dimsBlock(false)}
                <FloorAreas count={d.floors} value={d.floor_areas} onChange={(x) => setValue('details.floor_areas', x, { shouldDirty: true })} />
                {floorSum > 0
                  ? <CalcBox label={t('calc.built_up_sqft')} value={`${num2(floorSum)} ${unitShort('sq_ft')}`} sub={t('calc.sum_of_floors')} />
                  : <FText control={control} name="total_area" label={t('fields.total_sft')} required {...numKb} />}
                {money('total_price', t('fields.selling_price'), true)}
                <Pair>
                  {numF('rental_amount', { left: <T muted>₹</T> })}
                  <FSelect control={control} name="details.rental_period" label={t('propertyFields.rental_period')} allowClear options={['monthly', 'yearly'].map((o) => ({ value: o, label: t(`propertyOptions.${o}`) }))} />
                </Pair>
                <CalcValues category="commercial_building" calc={calc} />
                {facingSelect('building_facing')}
                {roadFacing}
              </>
            ) : null}
            {cat === 'house_villa' ? (
              <>
                {dimsBlock(!(parseFloat(d.built_up_sft) > 0))}
                {numF('built_up_sft')}
                {money('total_price', t('fields.selling_price'), true)}
                <CalcValues category="house_villa" calc={calc} />
                {facingSelect('entrance_facing')}
                {roadFacing}
              </>
            ) : null}
            <Controller control={control} name="negotiable" render={({ field }) => <CheckRow label={t('properties.is_negotiable')} checked={!!field.value} onChange={field.onChange} />} />
          </FormSection>
        ) : null}

        {cat && !id ? (
          <FormSection title={t('sellers.section_media')}>
            <Row between><T variant="label">{t('media.photos')} ({media.photos.length}/20)</T><Button small kind="secondary" icon="add" title={t('media.add_photos')} onPress={addPhotos} disabled={media.photos.length >= 20} /></Row>
            {media.photos.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {media.photos.map((p) => (
                  <Pressable key={p.key} onPress={() => setMedia((m) => ({ ...m, cover: p.key }))} accessibilityLabel={t('media.set_cover')}>
                    <Image source={{ uri: p.uri }} style={{ width: 92, height: 76, borderRadius: radius.sm, borderWidth: media.cover === p.key ? 3 : 0, borderColor: c.primary }} contentFit="cover" />
                    {media.cover === p.key ? <View style={{ position: 'absolute', left: 4, top: 4 }}><Badge label={t('media.cover')} tone="success" /></View> : null}
                    <Pressable hitSlop={8} onPress={() => setMedia((m) => { const photos = m.photos.filter((x) => x.key !== p.key); return { ...m, photos, cover: m.cover === p.key ? photos[0]?.key || null : m.cover } })}
                      style={{ position: 'absolute', right: 2, top: 2, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 12, padding: 2 }}>
                      <Ionicons name="close" size={16} color="#fff" />
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <T variant="xs" muted>{t('media.photos_hint')}</T>
            {cat === 'house_villa' ? (
              <Row between>
                <T variant="label" style={{ flex: 1 }}>{t('media.location_photo')}{media.location ? ' ✓' : ''}</T>
                <Button small kind="secondary" icon="camera-outline" title={media.location ? t('media.replace') : t('actions.add')} onPress={async () => { const [f] = await choosePhotos({}); if (f) setMedia((m) => ({ ...m, location: f })) }} />
              </Row>
            ) : null}
            <Row between><T variant="label">{t('media.documents')} ({media.documents.length})</T>
              <Button small kind="secondary" icon="document-attach-outline" title={t('media.add_documents')} onPress={async () => { const fs = await pickDocument(undefined, true); if (fs.length) setMedia((m) => ({ ...m, documents: [...m.documents, ...fs] })) }} /></Row>
            {media.documents.map((doc, i) => (
              <Row key={`${doc.uri}-${i}`} between><T variant="small" numberOfLines={1} style={{ flex: 1 }}>{doc.name}</T>
                <IconButton icon="close-circle-outline" label={t('actions.remove')} onPress={() => setMedia((m) => ({ ...m, documents: m.documents.filter((_, j) => j !== i) }))} /></Row>
            ))}
          </FormSection>
        ) : null}
        {cat && id ? (
          <FormSection title={t('sellers.section_media')}>
            <T variant="small" muted>{t('sellers.media_on_property_page')}</T>
          </FormSection>
        ) : null}

        {cat ? (
          <FormSection title={t('sellers.section_additional')}>
            <FText control={control} name="description" label={t(cat === 'commercial_building' ? 'fields.comments' : 'fields.additional_notes')} hint={t('properties.description_hint')} multiline maxLength={4000} />
            <FText control={control} name="notes" label={t('fields.private_notes')} hint={t('common.notes_hint')} multiline maxLength={4000} />
            {DEAL_STATUSES.includes(v.status) || dealLocked
              ? <TextField label={t('fields.availability_status')} value={label('property_statuses', v.status)} editable={false} hint={t('deals.status_managed_hint')} />
              : <FSelect control={control} name="status" label={t('fields.availability_status')} options={options('property_statuses').filter((o) => !DEAL_STATUSES.includes(o.value))} />}
          </FormSection>
        ) : null}
      </KeyboardAwareScrollView>

      <Row gap={space.sm} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.md), backgroundColor: c.tabBar, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button kind="secondary" icon="document-outline" title={t('properties.save_draft')} onPress={() => save(true)} loading={busy === 'draft'} disabled={!!busy || !cat} style={{ flex: 1 }} />
        <Button icon="save-outline" title={withSeller ? t('sellers.save_with_property') : t('properties.save')} onPress={() => save(false)} loading={busy === 'save'} disabled={!!busy || !cat} style={{ flex: 1.3 }} />
      </Row>
      <FloatingCalculator lift={64 + Math.max(insets.bottom, space.md) - insets.bottom} />
    </View>
  )
}

/** One input per floor (up to 20); kept as "1200,1200,800" in details.floor_areas, as on the web. */
function FloorAreas({ count, value, onChange }: { count: any; value: any; onChange: (x: string) => void }) {
  const { t } = useTranslation()
  const n = Math.min(Math.max(parseInt(count, 10) || 0, 0), 20)
  if (!n) return null
  const list = String(value || '').split(',')
  const set = (i: number, x: string) => { const next = Array.from({ length: n }, (_, j) => (j === i ? x : list[j] || '').trim()); onChange(next.some(Boolean) ? next.map((y) => y || '0').join(',') : '') }
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{t('calc.floor_areas')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {Array.from({ length: n }, (_, i) => (
          <TextField key={i} style={{ flexBasis: '46%', flexGrow: 1 }} label={t('calc.floor_n', { n: i + 1 })} keyboardType="decimal-pad" suffix={unitShort('sq_ft')}
            value={list[i] && list[i] !== '0' ? list[i] : ''} onChangeText={(x) => set(i, x)} />
        ))}
      </View>
    </View>
  )
}
