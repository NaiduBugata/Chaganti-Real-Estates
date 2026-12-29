import { useEffect, useState } from 'react'
import { Calculator, Camera, FileClock, IndianRupee, LayoutGrid, NotebookPen, Ruler, Save, UserRound } from '../../components/ui/icons'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import PageHeader from '../../components/common/PageHeader'
import PendingMedia, { emptyMedia } from '../../components/common/PendingMedia'
import Checkbox from '../../components/forms/Checkbox'
import FormInput from '../../components/forms/FormInput'
import SelectInput from '../../components/forms/SelectInput'
import TextArea from '../../components/forms/TextArea'
import { applyServerErrors } from '../../components/forms/serverErrors'
import ErrorState from '../../components/ui/ErrorState'
import { PageLoader } from '../../components/ui/LoadingSkeleton'
import { stateOptions, MOBILE_RULE, OPTIONAL_MOBILE_RULE } from '../../constants/locations'
import { CATEGORIES, CATEGORY_ICON, DIMS, REQUIRED, ROAD_FACING_REQUIRED } from '../../constants/propertyTypes'
import DirectionPicker, { directionOptions } from '../../components/forms/DirectionPicker'
import CalcValues from '../../components/property/CalcValues'
import { convert, floorList, propertyCalc } from '../../utils/calc'
import { AREA_UNITS, LENGTH_UNITS, convertArea, convertLength, roundInput } from '../../utils/measure'
import AreaCalculator from '../../components/common/AreaCalculator'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import { api, upload } from '../../services/api'
import { compressImage } from '../../utils/image'
import { displayPhone } from '../../utils/phone'
import { inr, num, num2, unitShort } from '../../utils/format'

const DEAL_STATUSES = ['scheduled', 'pending_sale', 'sold']  // set by Sell / Deals & Reminders, not here
const BASE = ['seller_id', 'title', 'category', 'state', 'district', 'mandal', 'village', 'landmark', 'address', 'map_url',
  'total_area', 'area_unit', 'facing', 'price_mode', 'total_price', 'price_per_unit', 'price_unit', 'negotiable', 'description', 'status', 'notes', 'area_basis']
const f = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null }
const SELLER_FIELDS = ['full_name', 'mobile', 'alt_mobile', 'address', 'preferred_contact_time', 'reference_source', 'notes', 'status']

/** Uploads media chosen in the form once the property exists. Returns the number of files that failed. */
async function uploadPending(pid, m) {
  let failed = 0
  const send = async (kind, file) => {
    const fd = new FormData(); fd.append('files', file); fd.append('kind', kind)
    try { return (await upload(`/properties/${pid}/media`, fd)).items[0] } catch { failed += 1; return null }
  }
  const photos = [...m.photos].sort((a, b) => (a.id === m.cover ? -1 : b.id === m.cover ? 1 : 0)) // cover first
  for (const p of photos) {
    let file = p.file
    try { file = await compressImage(p.file) } catch { /* send the original */ }
    const created = await send('photo', file)
    if (created && p.id === m.cover && !created.is_primary) await api.patch(`/properties/${pid}/media/${created.id}`, { is_primary: true }).catch(() => {})
  }
  if (m.location) await send('location_photo', m.location.file)
  for (const d of m.documents) await send('document', d.file)
  return failed
}

function Calc({ label, value, sub }) {
  return (
    <div className="calc-box field"><span className="label row"><Calculator size={15} /> {label}</span>
      <strong style={{ fontSize: '1.15rem', color: 'var(--primary)' }}>{value}</strong>
      {sub && <span className="xs muted">{sub}</span>}
    </div>
  )
}

/** One input per floor (up to 20); the values are kept as "1200,1200,800" in details.floor_areas. */
function FloorAreas({ count, value, onChange, t }) {
  const n = Math.min(Math.max(parseInt(count, 10) || 0, 0), 20)
  if (!n) return null
  const list = String(value || '').split(',')
  const set = (i, x) => { const next = Array.from({ length: n }, (_, j) => (j === i ? x : list[j] || '').trim()); onChange(next.some(Boolean) ? next.map((y) => y || '0').join(',') : '') }
  return (
    <div className="field span-all">
      <span className="label">{t('calc.floor_areas')}</span>
      <div className="calc-grid">
        {Array.from({ length: n }, (_, i) => (
          <FormInput key={i} label={t('calc.floor_n', { n: i + 1 })} type="number" step="any" min="0" inputMode="decimal" suffix={unitShort('sq_ft')}
            value={list[i] && list[i] !== '0' ? list[i] : ''} onChange={(e) => set(i, e.target.value)} />
        ))}
      </div>
    </div>
  )
}

/** One continuous page. withSeller: Add Seller (seller + first property). /sellers/:sellerId/properties/new: seller fixed. */
export default function PropertyForm({ withSeller = false }) {
  const { t } = useTranslation()
  const { id, sellerId } = useParams()
  const fixedSeller = sellerId || null
  const [seller, setSeller] = useState(null)
  const [media, setMedia] = useState(emptyMedia)
  const [dupSeller, setDupSeller] = useState(null)
  const [hadSeller, setHadSeller] = useState(false)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { options, label } = useMeta()
  const [dealLocked, setDealLocked] = useState(false)
  const [sellers, setSellers] = useState([])
  const [sellerMode, setSellerMode] = useState('existing')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [error, setError] = useState('')
  const [ref, setRef] = useState(null)
  // Sides are typed in dimUnit and stored in feet; an open plot's known total area is typed in areaUnit and stored in sq yd
  const [dimUnit, setDimUnit] = useState('ft')
  const [areaUnit, setAreaUnit] = useState('sq_yard')
  const [calcOpen, setCalcOpen] = useState(false)
  const { register, handleSubmit, reset, watch, setValue, setError: setFieldError, clearErrors, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { seller_id: fixedSeller || params.get('seller') || '', seller: { status: 'new' }, category: params.get('category') || '', price_mode: 'per_unit', status: 'available',
      negotiable: true, state: 'Andhra Pradesh', area_basis: 'estimated', details: {}, road_facings: [], new_seller: { full_name: '', mobile: '' } },
  })
  const v = watch()
  const cat = v.category
  const d = v.details || {}

  useEffect(() => {
    const jobs = []
    if (fixedSeller) jobs.push(api.get(`/sellers/${fixedSeller}`).then((r) => setSeller(r.seller)))
    else if (!withSeller) jobs.push(api.get('/sellers', { page_size: 100, sort: 'name_asc' }).then((r) => { setSellers(r.items); if (!r.items.length) setSellerMode('new') }))
    if (id) {
      jobs.push(api.get(`/properties/${id}`).then(({ property: p }) => {
        setRef(p.property_ref)
        setDealLocked(!!p.deal_id)
        setHadSeller(!!p.seller_id)
        const det = { ...(p.details || {}) }
        const du = LENGTH_UNITS.includes(det.dim_unit) ? det.dim_unit : 'ft'
        if (du !== 'ft') for (const k of DIMS) if (det[k] != null && det[k] !== '') det[k] = roundInput(convertLength(det[k], 'ft', du))
        delete det.dim_unit
        setDimUnit(du)
        if (p.category === 'agricultural_land' && det.acres == null && det.cents == null && p.total_area) {
          // older records: express the saved land area as acres + cents
          const acres = convert(p.total_area, p.area_unit || 'acre', 'acre') || 0
          det.acres = String(Math.floor(acres)); det.cents = String(Math.round((acres - Math.floor(acres)) * 100 * 10000) / 10000)
        }
        reset({ ...Object.fromEntries(BASE.map((k) => [k, p[k] ?? ''])), seller_id: p.seller_id || '', negotiable: !!p.negotiable, road_facings: p.road_facings || [],
          total_price: p.total_price?.rupees ?? '', price_per_unit: p.price_per_unit?.rupees ?? '', price_mode: p.price_mode || 'total',
          area_basis: p.area_basis === 'verified' ? 'verified' : 'estimated', status: p.status || 'available', details: det, new_seller: { full_name: '', mobile: '' } })
      }))
    }
    Promise.all(jobs).catch(setLoadError).finally(() => setLoading(false))
  }, [id, reset, fixedSeller, withSeller])

  // Live calculations from the shared utility (the backend recomputes the same values on save)
  const toFt = (x) => (String(x ?? '').trim() === '' ? x : dimUnit === 'ft' ? x : roundInput(convertLength(x, dimUnit, 'ft'), 6))
  const dFt = { ...d, ...Object.fromEntries(DIMS.filter((k) => k in d).map((k) => [k, toFt(d[k])])) }
  const plotTotal = cat === 'open_plot' && areaUnit !== 'sq_yard' && String(v.total_area ?? '').trim() !== '' ? roundInput(convertArea(v.total_area, areaUnit, 'sq_yard'), 6) : v.total_area
  const vCalc = { ...v, details: dFt, total_area: plotTotal }
  const c = cat ? propertyCalc(cat, vCalc) : {}
  const plotArea = cat === 'open_plot' ? c.area_sq_yards ?? null : null
  const floorSum = cat === 'commercial_building' ? floorList(d.floor_areas).reduce((x, y) => x + y, 0) : 0
  const agriAcres = cat === 'agricultural_land' ? c.total_acres ?? null : null
  const computed = ['open_plot', 'agricultural_land'].includes(cat) || (cat === 'apartment' && v.price_mode === 'per_unit') ? c.total_price ?? null : null

  const validate = (draft) => {
    const missing = []
    if (!cat) missing.push('category')
    if (draft) return missing
    for (const k of REQUIRED[cat] || []) {
      if (cat === 'agricultural_land' && ['total_area', 'area_unit'].includes(k)) continue
      if (cat === 'commercial_building' && k === 'total_area' && floorSum > 0) continue
      const val = k.startsWith('details.') ? d[k.slice(8)] : v[k]
      if (val === '' || val == null) missing.push(k)
    }
    if (cat === 'open_plot' && plotArea == null) missing.push(v.area_basis === 'verified' ? 'total_area' : 'details.dim_east')
    if (cat === 'agricultural_land' && !agriAcres) missing.push('details.acres')
    if (cat === 'agricultural_land' && !(v.price_mode === 'per_unit' ? v.price_per_unit : v.total_price)) missing.push(v.price_mode === 'per_unit' ? 'price_per_unit' : 'total_price')
    if (cat === 'apartment' && !(v.price_mode === 'per_unit' ? v.price_per_unit : v.total_price)) missing.push(v.price_mode === 'per_unit' ? 'price_per_unit' : 'total_price')
    if (ROAD_FACING_REQUIRED.includes(cat) && !(v.road_facings || []).length) missing.push('road_facings')
    if (cat === 'house_villa' && !c.est_area_sqft && !(parseFloat(d.built_up_sft) > 0)) missing.push('details.dim_east')
    if (!withSeller && !fixedSeller && (sellerMode === 'existing' ? !v.seller_id : !(v.new_seller?.full_name && v.new_seller?.mobile))) missing.push(sellerMode === 'existing' ? 'seller_id' : 'new_seller.full_name')
    if (!v.village && !v.mandal && !v.district) missing.push('village')
    return missing
  }

  const save = (draft) => async () => {
    setError('')
    clearErrors()
    const missing = validate(draft)
    const pct = d.common_area_percent !== '' && d.common_area_percent != null ? parseFloat(d.common_area_percent) : null
    if (pct != null && !(pct >= 0 && pct <= 100)) { setFieldError('details.common_area_percent', { message: t('validation.percent_range') }); setError(t('validation.percent_range')); return }
    if (withSeller) {
      const sv = v.seller || {}
      if (!sv.full_name || sv.full_name.trim().length < 2) missing.push('seller.full_name')
      if (!MOBILE_RULE.pattern.value.test((sv.mobile || '').trim())) missing.push('seller.mobile')
      for (const k of ['alt_mobile']) if (sv[k] && OPTIONAL_MOBILE_RULE.validate(sv[k].trim()) !== true) missing.push(`seller.${k}`)
    }
    if (!withSeller && !fixedSeller && sellerMode === 'new' && (v.new_seller?.full_name || v.new_seller?.mobile)) {
      if (!v.new_seller.full_name) missing.push('new_seller.full_name')
      if (!MOBILE_RULE.pattern.value.test(v.new_seller.mobile || '')) missing.push('new_seller.mobile')
    }
    if (missing.length) {
      const msg = (k) => (/mobile/.test(k) && k !== 'new_seller.full_name' ? t('validation.invalid_mobile') : t('validation.required'))
      missing.forEach((k) => setFieldError(k, { type: 'required', message: msg(k) }))
      setTimeout(() => { // focus the first invalid field once the error states have rendered
        const el = document.querySelector('.form-card [aria-invalid="true"]') || document.querySelector('.form-card .field-error')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus?.({ preventScroll: true })
      }, 50)
      setError(t('properties.complete_or_draft'))
      return
    }
    const body = {}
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
    try {
      let property, newSeller
      if (id) ({ property } = await api.patch(`/properties/${id}`, body))
      else if (withSeller) {
        const sb = Object.fromEntries(SELLER_FIELDS.map((k) => [k, typeof v.seller?.[k] === 'string' ? v.seller[k].trim() || null : v.seller?.[k] ?? null]))
        sb.status = sb.status || 'new'
        ;({ property, seller: newSeller } = await api.post('/sellers/with-property', { seller: sb, property: body }))
      } else ({ property } = await api.post('/properties', body))
      const failed = id ? 0 : await uploadPending(property.id, media)
      if (failed) toast.error(t('media.some_failed', { count: failed }))
      toast.success(draft ? t('properties.draft_saved', { ref: property.property_ref }) : withSeller ? t('sellers.added_with_property', { ref: property.property_ref }) : id ? t('properties.updated') : t('properties.added'))
      const sid = newSeller?.id || fixedSeller || property.seller_id
      navigate(id ? `/properties/${property.id}` : sid ? `/sellers/${sid}` : `/properties/${property.id}`, { replace: true })
    } catch (e) {
      if (e.code === 'SELLER_EXISTS') { setDupSeller(e.params); setFieldError('seller.mobile', { message: t('errors.SELLER_EXISTS') }); setError(t('errors.SELLER_EXISTS')); return }
      setError(applyServerErrors(e, setFieldError) || t('properties.complete_or_draft'))
    }
  }

  if (loading) return <PageLoader />
  if (loadError) return <ErrorState error={loadError} />
  const err = (k) => k.split('.').reduce((o, p) => o?.[p], errors)?.message
  const dim = (k, req = false) => <FormInput key={k} label={t(`areaCalc.${k.slice(4)}`)} required={req} type="number" step="any" min="0" inputMode="decimal" suffix={t(`units.length_short.${dimUnit}`)} error={err(`details.${k}`)}
    {...register(`details.${k}`, { validate: (x) => String(x ?? '').trim() === '' || Number(x) > 0 || t('areaCalc.invalid') })} />
  const changeDimUnit = (next) => {
    // keep each side's physical length: 30 ft becomes 10 yd, not 30 yd
    for (const k of DIMS) { const x = d[k]; if (String(x ?? '').trim() !== '' && convertLength(x, dimUnit, next) != null) setValue(`details.${k}`, roundInput(convertLength(x, dimUnit, next))) }
    setDimUnit(next)
  }
  const changeAreaUnit = (next) => {
    if (String(v.total_area ?? '').trim() !== '' && convertArea(v.total_area, areaUnit, next) != null) setValue('total_area', roundInput(convertArea(v.total_area, areaUnit, next)))
    setAreaUnit(next)
  }
  const applyCalc = (r) => {
    // fills the sides (and the land area for agricultural land) without touching any other field; nothing is saved
    DIMS.forEach((k) => setValue(`details.${k}`, r[k.slice(4)], { shouldDirty: true }))
    setDimUnit(r.unit)
    if (cat === 'open_plot') setValue('area_basis', 'estimated')
    if (cat === 'agricultural_land') { const acres = r.sqft / 43560; setValue('details.acres', String(Math.floor(acres))); setValue('details.cents', roundInput((acres - Math.floor(acres)) * 100)) }
    clearErrors(); toast.success(t('areaCalc.used'))
  }
  const dimsHead = (
    <div className="span-all dims-head">
      <div className="segmented" role="radiogroup" aria-label={t('areaCalc.side_unit')}>
        {LENGTH_UNITS.map((u) => <button key={u} type="button" role="radio" aria-checked={dimUnit === u} className={dimUnit === u ? 'active' : ''} onClick={() => dimUnit !== u && changeDimUnit(u)}>{t(`units.length.${u}`)}</button>)}
      </div>
      <button type="button" className="btn btn-secondary btn-sm calc-link" onClick={() => setCalcOpen(true)} title={t('areaCalc.open')}><Calculator /> {t('areaCalc.open')}</button>
    </div>
  )
  const text = (k, req, extra = {}) => <FormInput key={k} label={t(`propertyFields.${k}`)} required={req} maxLength={300} error={err(`details.${k}`)} {...extra} {...register(`details.${k}`)} />
  const numF = (k, extra = {}) => <FormInput key={k} label={t(`propertyFields.${k}`)} type="number" step="any" min="0" inputMode="decimal" error={err(`details.${k}`)} {...extra} {...register(`details.${k}`)} />
  const roadFacing = <DirectionPicker label={t('fields.road_facing')} required className="span-all" value={v.road_facings} error={err('road_facings')}
    onChange={(x) => { setValue('road_facings', x); clearErrors('road_facings') }} hint={t('properties.road_facing_hint')} />
  const facingSelect = (k, req = false) => <SelectInput key={k} label={t(`propertyFields.${k}`)} required={req} error={err(`details.${k}`)} options={directionOptions(t)} {...register(`details.${k}`)} />
  const dimsNote = <p className="xs muted span-all" style={{ margin: 0 }}>{t('calc.dims_note')}</p>
  const money = (name, label, req) => <FormInput label={label} required={req} icon={IndianRupee} type="number" step="0.01" min="0" inputMode="decimal" error={err(name)} {...register(name)} />
  const seg = (name, items) => (
    <div className="segmented" style={{ width: 'fit-content' }}>
      {items.map(([val, lbl]) => <button key={val} type="button" className={v[name] === val ? 'active' : ''} onClick={() => setValue(name, val)}>{lbl}</button>)}
    </div>
  )
  const sellerName = sellers.find((s) => s.id === v.seller_id)?.full_name

  const title = id ? t('properties.edit_title') : withSeller ? t('sellers.add_title') : t('properties.add_title')
  const sellerLabel = seller?.full_name || sellerName
  return (
    <div>
      <PageHeader title={title} description={ref ? t('properties.id_line', { ref }) : null}
        backTo={fixedSeller ? `/sellers/${fixedSeller}` : withSeller ? '/sellers' : undefined}
        crumbs={withSeller ? [{ label: t('nav.sellers'), to: '/sellers' }, { label: t('common.new') }]
          : [{ label: fixedSeller ? t('nav.sellers') : t('nav.properties'), to: fixedSeller ? '/sellers' : '/properties' }, ...(sellerLabel ? [{ label: sellerLabel, to: `/sellers/${fixedSeller || v.seller_id}` }] : []), { label: ref || t('properties.new_title') }]} />
      <form className="card form-card" onSubmit={handleSubmit(save(false))} noValidate>
        {error && <div className="form-alert"><div className="alert alert-danger"><span className="alert-body">{error}{dupSeller && <> <Link to={`/sellers/${dupSeller.seller_id}/properties/new`}>{t('sellers.add_property_to', { name: dupSeller.name })}</Link></>}</span></div></div>}

        {withSeller && (
          <div className="form-section">
            <h3><span className="sec-badge">A</span><UserRound />{t('sellers.section_seller')}</h3>
            <div className="form-grid">
              <FormInput label={t('fields.full_name')} required maxLength={120} error={err('seller.full_name')} {...register('seller.full_name')} />
              <FormInput label={t('fields.primary_mobile')} required inputMode="tel" maxLength={16} error={err('seller.mobile')} {...register('seller.mobile')} />
              <FormInput label={t('fields.alt_mobile')} inputMode="tel" maxLength={16} error={err('seller.alt_mobile')} {...register('seller.alt_mobile')} />
              <SelectInput label={t('fields.seller_status')} placeholder={null} options={options('seller_statuses')} {...register('seller.status')} />
              <FormInput label={t('fields.residential_address')} className="span-all" maxLength={300} {...register('seller.address')} />
              <FormInput label={t('fields.preferred_contact_time')} placeholder={t('placeholders.contact_time')} {...register('seller.preferred_contact_time')} />
              <FormInput label={t('fields.reference_source')} placeholder={t('placeholders.reference_source')} {...register('seller.reference_source')} />
              <TextArea label={t('sellers.private_notes_seller')} hint={t('common.notes_hint')} rows={2} maxLength={4000} {...register('seller.notes')} />
            </div>
          </div>
        )}

        {fixedSeller && seller && (
          <div className="form-section">
            <h3><span className="sec-badge">A</span><UserRound />{t('sellers.section_seller')}</h3>
            <div className="seller-chip"><strong>{seller.full_name}</strong><span className="muted small">{displayPhone(seller.mobile)}</span><span className="badge badge-muted plain mono">{seller.seller_ref}</span>
              <span className="xs muted">{t('sellers.property_linked_hint')}</span></div>
          </div>
        )}

        {!withSeller && !fixedSeller && (!id || !hadSeller) && (
          <div className="form-section">
            <h3><span className="sec-badge">A</span><UserRound />{t('sellers.section_seller')}</h3>
            <p className="muted small">{t('properties.seller_hint')}</p>
            <div className="segmented" style={{ width: 'fit-content', marginBottom: 14 }}>
              <button type="button" className={sellerMode === 'existing' ? 'active' : ''} disabled={!sellers.length} onClick={() => setSellerMode('existing')}>{t('properties.existing_seller')}</button>
              <button type="button" className={sellerMode === 'new' ? 'active' : ''} onClick={() => setSellerMode('new')}>{t('properties.new_seller')}</button>
            </div>
            {sellerMode === 'existing' ? (
              <div className="form-grid">
                <SelectInput label={t('entities.seller')} required options={sellers.map((s) => ({ value: s.id, label: `${s.full_name} (${s.mobile})` }))} error={err('seller_id')} {...register('seller_id')} />
              </div>
            ) : (
              <div className="form-grid">
                <FormInput label={t('fields.seller_name')} required maxLength={120} error={err('new_seller.full_name')} {...register('new_seller.full_name')} />
                <FormInput label={t('fields.mobile')} required type="tel" inputMode="numeric" maxLength={14} error={err('new_seller.mobile')} hint={t('properties.seller_reuse_hint')} {...register('new_seller.mobile')} />
              </div>
            )}
          </div>
        )}

        <div className="form-section">
          <h3><span className="sec-badge">B</span><LayoutGrid />{t('sellers.section_property')}</h3>
          <span className="label">{t('fields.property_category')}<span className="req">*</span></span>
          <p className="muted small" style={{ marginTop: 0 }}>{id ? t('properties.category_locked') : t('properties.choose_category')}</p>
          <div className="cat-cards" role="radiogroup" aria-label={t('fields.property_category')}>
            {CATEGORIES.map((c) => {
              const Icon = CATEGORY_ICON[c]
              return (
                <button key={c} type="button" role="radio" aria-checked={cat === c} disabled={!!id && cat !== c}
                  className={`cat-card ${cat === c ? 'selected' : ''}`} onClick={() => { setValue('category', c); clearErrors('category') }}>
                  <Icon /><span>{t(`enums.property_categories.${c}`)}</span>
                </button>
              )
            })}
          </div>
          {errors.category && <span className="field-error">{t('validation.select_category')}</span>}
          {cat && <div className="form-grid" style={{ marginTop: 16 }}>
            <FormInput label={t('fields.property_title')} className="span-all" placeholder={cat === 'agricultural_land' ? t('placeholders.property_title') : undefined} maxLength={150} hint={t('properties.title_optional_hint')} error={err('title')} {...register('title')} />
            {cat === 'open_plot' && <>{text('venture_name', true)}{text('plot_number', true)}</>}
            {cat === 'apartment' && <>
              <div className="field"><span className="label">{t('propertyFields.apartment_condition')}</span>
                <div className="segmented" style={{ width: 'fit-content' }}>
                  {['new', 'old'].map((c) => <button key={c} type="button" className={d.apartment_condition === c ? 'active' : ''} onClick={() => setValue('details.apartment_condition', c)}>{t(`propertyOptions.${c}`)}</button>)}
                </div></div>
              {text('apartment_name', true)}
              {text('flat_number', false)}
              <SelectInput label={t('propertyFields.bhk')} options={['1_rk', '1_bhk', '2_bhk', '3_bhk', '4_bhk', '5plus_bhk'].map((o) => ({ value: o, label: t(`propertyOptions.${o}`) }))} {...register('details.bhk')} />
              {numF('floor_number')}
            </>}
            {cat === 'commercial_building' && <>{text('building_name', true)}{numF('floors')}{numF('building_age')}</>}
            {cat === 'house_villa' && <>{text('house_name', true)}{text('door_number', false)}</>}
          </div>}
          {cat && <><h4 className="sub-title">{t('fields.location')}</h4>
          <div className="form-grid">
            <FormInput label={t('fields.village_city')} required error={err('village')} {...register('village')} />
            <FormInput label={t('fields.mandal')} {...register('mandal')} />
            <FormInput label={t('fields.district')} {...register('district')} />
            <SelectInput label={t('fields.state')} options={stateOptions()} {...register('state')} />
            <FormInput label={t('fields.landmark')} {...register('landmark')} />
            <FormInput label={t('fields.map_url')} placeholder="https://maps.google.com/…" error={err('map_url')} {...register('map_url', { validate: (x) => !x || /^https?:\/\//i.test(x) || t('validation.invalid_map_url') })} />
          </div></>}
        </div>

        {cat && <div className="form-section">
          <h3><span className="sec-badge">C</span><Ruler />{t('sellers.section_measure')}</h3>
          <div className="form-grid">
            {cat === 'open_plot' && <>
              <div className="field span-all"><span className="label">{t('areaCalc.method')}</span>
                {seg('area_basis', [['estimated', t('areaCalc.by_dims')], ['verified', t('areaCalc.by_area')]])}</div>
              {v.area_basis !== 'verified' ? <>{dimsHead}{DIMS.map((k) => dim(k, true))}{dimsNote}</> : <>
                <FormInput label={t('areaCalc.total_area')} required type="number" step="any" min="0" inputMode="decimal" error={err('total_area')}
                  {...register('total_area', { validate: (x) => v.area_basis !== 'verified' || Number(x) > 0 || t('areaCalc.invalid') })} />
                <div className="field"><label className="label" htmlFor="plot-area-unit">{t('areaCalc.area_unit')}</label>
                  <select id="plot-area-unit" className="input" value={areaUnit} onChange={(e) => changeAreaUnit(e.target.value)}>{AREA_UNITS.map((u) => <option key={u} value={u}>{t(`enums.area_units.${u}`)}</option>)}</select></div>
              </>}
              {money('price_per_unit', t('properties.price_per_sq_yard'), true)}
              {!plotArea && <p className="xs muted span-all" style={{ margin: 0 }}>{t('properties.enter_dims')}</p>}
              <CalcValues category="open_plot" calc={c} skip={v.area_basis === 'verified' ? ['avg_length_ft', 'avg_width_ft', 'est_area_sqft', 'est_area_sq_yards', 'est_area_cents'] : []} />
              {roadFacing}
            </>}
            {cat === 'agricultural_land' && <>
              {numF('acres', { required: true })}
              {numF('cents')}
              <div className="field"><span className="label">{t('properties.pricing')}</span>
                {seg('price_mode', [['per_unit', t('properties.price_per_unit')], ['total', t('properties.total_price')]])}</div>
              {v.price_mode === 'total' ? money('total_price', t('properties.expected_total'), true) : <>
                <SelectInput label={t('fields.pricing_unit')} placeholder={null} options={options('area_units')} {...register('price_unit')} />
                {money('price_per_unit', t('properties.price_per_unit_named', { unit: unitShort(v.price_unit || 'acre') }), true)}
              </>}
              <CalcValues category="agricultural_land" calc={c} skip={v.price_mode === 'total' ? ['total_price'] : []} />
              <h4 className="sub-title span-all" style={{ margin: '4px 0 0' }}>{t('calc.dims_optional')}</h4>
              {dimsHead}
              {DIMS.map((k) => dim(k))}
              {roadFacing}
            </>}
            {cat === 'apartment' && <>
              <FormInput label={t('fields.flat_area_sft')} required type="number" step="any" min="0" inputMode="decimal" error={err('total_area')} {...register('total_area')} />
              {numF('plot_area_sq_yards')}
              {numF('common_area_percent', { max: 100, hint: t('properties.percent_hint') })}
              {numF('uds_sq_yards', { hint: t('properties.uds_hint') })}
              {facingSelect('entrance_facing', true)}
              <div className="field"><span className="label">{t('properties.pricing')}</span>
                {seg('price_mode', [['per_unit', t('properties.price_per_sft')], ['total', t('properties.manual_total')]])}</div>
              {money('price_per_unit', t('properties.price_per_sft_rs'), v.price_mode === 'per_unit')}
              {v.price_mode === 'per_unit'
                ? <Calc label={t('properties.total_apartment_price')} value={computed != null ? inr(computed) : t('properties.enter_area_rate')} sub={computed != null && `${num(v.total_area)} ${unitShort('sq_ft')} × ${inr(f(v.price_per_unit))}`} />
                : money('total_price', t('properties.total_apartment_price'), true)}
              {v.price_mode === 'total' && <CalcValues category="apartment" calc={c} skip={['total_price']} />}
              <TextArea label={t('propertyFields.negotiation_notes')} className="span-all" rows={2} maxLength={2000} {...register('details.negotiation_notes')} />
            </>}
            {cat === 'commercial_building' && <>
              {dimsHead}
              {DIMS.map((k) => dim(k))}
              {dimsNote}
              <FloorAreas count={d.floors} value={d.floor_areas} onChange={(x) => setValue('details.floor_areas', x)} t={t} />
              {floorSum > 0
                ? <Calc label={t('calc.built_up_sqft')} value={`${num2(floorSum)} ${unitShort('sq_ft')}`} sub={t('calc.sum_of_floors')} />
                : <FormInput label={t('fields.total_sft')} required type="number" step="any" min="0" inputMode="decimal" error={err('total_area')} {...register('total_area')} />}
              {money('total_price', t('fields.selling_price'), true)}
              {numF('rental_amount', { icon: IndianRupee })}
              <SelectInput label={t('propertyFields.rental_period')} options={['monthly', 'yearly'].map((o) => ({ value: o, label: t(`propertyOptions.${o}`) }))} {...register('details.rental_period')} />
              <CalcValues category="commercial_building" calc={c} />
              {facingSelect('building_facing')}
              {roadFacing}
            </>}
            {cat === 'house_villa' && <>
              {dimsHead}
              {DIMS.map((k) => dim(k, !(parseFloat(d.built_up_sft) > 0)))}
              {dimsNote}
              {numF('built_up_sft')}
              {money('total_price', t('fields.selling_price'), true)}
              <CalcValues category="house_villa" calc={c} />
              {facingSelect('entrance_facing')}
              {roadFacing}
            </>}
            <div className="field" style={{ justifyContent: 'flex-end' }}><Checkbox label={t('properties.is_negotiable')} {...register('negotiable')} /></div>
          </div>
        </div>}

        {cat && !id && <div className="form-section">
          <h3><span className="sec-badge">D</span><Camera />{t('sellers.section_media')}</h3>
          <PendingMedia value={media} onChange={setMedia} showLocation={cat === 'house_villa'} />
        </div>}
        {cat && id && <div className="form-section">
          <h3><span className="sec-badge">D</span><Camera />{t('sellers.section_media')}</h3>
          <p className="small muted">{t('sellers.media_on_property_page')} <Link to={`/properties/${id}`}>{t('sellers.open_property_page')}</Link></p>
        </div>}

        {cat && <div className="form-section">
          <h3><span className="sec-badge">E</span><NotebookPen />{t('sellers.section_additional')}</h3>
          <div className="form-grid">
            <TextArea label={t(cat === 'commercial_building' ? 'fields.comments' : 'fields.additional_notes')} rows={3} maxLength={4000} hint={t('properties.description_hint')} {...register('description')} />
            <TextArea label={t('fields.private_notes')} rows={3} maxLength={4000} hint={t('common.notes_hint')} {...register('notes')} />
            {DEAL_STATUSES.includes(v.status) || dealLocked
              ? <FormInput label={t('fields.availability_status')} value={label('property_statuses', v.status)} readOnly hint={t('deals.status_managed_hint')} />
              : <SelectInput label={t('fields.availability_status')} placeholder={null} options={options('property_statuses').filter((o) => !DEAL_STATUSES.includes(o.value))} {...register('status')} />}
          </div>
        </div>}

        <div className="form-actions sticky-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('actions.cancel')}</button>
          <button type="button" className="btn btn-secondary" disabled={isSubmitting || !cat} onClick={save(true)}>{isSubmitting ? <span className="spinner" /> : <FileClock />} {t('properties.save_draft')}</button>
          <button className="btn btn-primary" disabled={isSubmitting || !cat}>{isSubmitting ? <span className="spinner" /> : <Save />} {withSeller ? t('sellers.save_with_property') : t('properties.save')}</button>
        </div>
      </form>
      <AreaCalculator open={calcOpen} onClose={() => setCalcOpen(false)} onUse={applyCalc}
        initial={{ east: d.dim_east ?? '', west: d.dim_west ?? '', north: d.dim_north ?? '', south: d.dim_south ?? '', unit: dimUnit }} />
    </div>
  )
}



