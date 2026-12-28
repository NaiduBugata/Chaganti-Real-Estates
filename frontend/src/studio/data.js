import i18n from '../i18n'
import { dimsText } from '../constants/propertyTypes'
import { stateKey } from '../constants/locations'
import { directionsText } from '../components/forms/DirectionPicker'
import { savedCalc } from '../utils/calc'
import { inr, num, num2 } from '../utils/format'
import { displayPhone } from '../utils/phone'

/**
 * Placeholder engine. Every poster reads only these placeholders, built from the saved property, the signed-in
 * agent's own profile and the agent's edits in the studio (never written back to the property).
 * Empty values are dropped, so templates never print undefined, null or invented specifications.
 */
export const PLACEHOLDERS = ['company_logo', 'company_name', 'quotation', 'property_title', 'project_name', 'property_type', 'property_id',
  'property_images', 'location', 'price', 'area', 'facing', 'road_width', 'bedrooms', 'bathrooms', 'floors',
  'approval_status', 'amenities', 'agent_name', 'agency_name', 'phone', 'whatsapp', 'cta']

/**
 * Seller privacy for every advertisement (posters, PDFs, share text): only public property facts reach a poster.
 * The seller record, private notes, exact address and coordinates and any seller-, owner-, contact- or
 * commission-looking detail are removed here, before any template or text builder can read them.
 */
const PRIVATE_KEYS = new Set(['seller', 'seller_id', 'new_seller', 'notes', 'address', 'map_url', 'latitude', 'longitude', 'ownership_type'])
const PRIVATE_DETAIL = /seller|owner|commission|remark|note|contact|mobile|phone|email|whatsapp|aadhaar|pan_/i
export function publicProperty(p) {
  if (!p) return p
  const out = {}
  for (const [k, v] of Object.entries(p)) if (!PRIVATE_KEYS.has(k) && !PRIVATE_DETAIL.test(k)) out[k] = v
  out.details = Object.fromEntries(Object.entries(p.details || {}).filter(([k]) => !PRIVATE_DETAIL.test(k)))
  return out
}

const present = (v) => v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== '—'

/**
 * Specification registry per category: key, icon name (see engine ICONS) and a value builder.
 * Only fields the app actually stores are mapped. Fields the app does not store (bathrooms, parking, amenities,
 * approvals, water source, road width) are not shown because there is no data for them.
 */
const SPEC_REGISTRY = {
  open_plot: [
    { key: 'area', icon: 'ruler', get: (x) => x.area },
    { key: 'facing', icon: 'compass', get: (x) => x.road },
    { key: 'dimensions', icon: 'frame', get: (x) => x.dims },
    { key: 'plot_no', icon: 'hash', get: (x) => x.d.plot_number },
    { key: 'rate', icon: 'tag', get: (x) => (x.p.price_per_unit ? `${inr(x.p.price_per_unit)} / ${x.u(x.p.price_unit || 'sq_yard')}` : null) },
    { key: 'negotiable', icon: 'handshake', get: (x) => x.nego },
  ],
  agricultural_land: [
    { key: 'land_area', icon: 'plant', get: (x) => x.landArea },
    { key: 'area_conv', icon: 'ruler', get: (x) => (x.c.total_cents ? `${num2(x.c.total_cents)} ${x.u('cent')}` : null) },
    { key: 'facing', icon: 'compass', get: (x) => x.road },
    { key: 'rate', icon: 'tag', get: (x) => (x.p.price_mode === 'per_unit' && x.p.price_per_unit ? `${inr(x.p.price_per_unit)} / ${x.u(x.p.price_unit || x.p.area_unit)}` : null) },
    { key: 'negotiable', icon: 'handshake', get: (x) => x.nego },
  ],
  apartment: [
    { key: 'bhk', icon: 'bed', get: (x) => x.opt(x.d.bhk) },
    { key: 'flat_area', icon: 'ruler', get: (x) => (x.p.total_area ? `${num(x.p.total_area)} ${x.u('sq_ft')}` : null) },
    { key: 'floor', icon: 'stack', get: (x) => (present(x.d.floor_number) ? x.tt('studio.floor_value', { no: x.d.floor_number }) : null) },
    { key: 'facing', icon: 'compass', get: (x) => x.facing(x.d.entrance_facing) },
    { key: 'condition', icon: 'sparkle', get: (x) => x.opt(x.d.apartment_condition) },
    { key: 'uds', icon: 'frame', get: (x) => (x.d.uds_sq_yards ? `${num(x.d.uds_sq_yards)} ${x.u('sq_yard')}` : null) },
    { key: 'status', icon: 'seal', get: (x) => (x.p.status ? x.tt(`status.${x.p.status}`, { defaultValue: '' }) || null : null) },
    { key: 'negotiable', icon: 'handshake', get: (x) => x.nego },
  ],
  commercial_building: [
    { key: 'built_up', icon: 'ruler', get: (x) => ((x.c.built_up_sqft || x.p.total_area) ? `${num2(x.c.built_up_sqft || x.p.total_area)} ${x.u('sq_ft')}` : null) },
    { key: 'floors', icon: 'stack', get: (x) => (present(x.d.floors) ? x.tt('studio.floors_value', { count: Number(x.d.floors) }) : null) },
    { key: 'facing', icon: 'compass', get: (x) => x.facing(x.d.building_facing) || x.road },
    { key: 'rent', icon: 'coins', get: (x) => (x.d.rental_amount ? `${inr(Number(x.d.rental_amount))}${x.d.rental_period ? ` / ${x.opt(x.d.rental_period)}` : ''}` : null) },
    { key: 'land_area', icon: 'frame', get: (x) => (x.c.est_area_sq_yards ? `${num2(x.c.est_area_sq_yards)} ${x.u('sq_yard')}` : null) },
    { key: 'building_age', icon: 'clock', get: (x) => (present(x.d.building_age) ? x.tt('ads.years', { count: Number(x.d.building_age) }) : null) },
    { key: 'negotiable', icon: 'handshake', get: (x) => x.nego },
  ],
  house_villa: [
    { key: 'plot_area', icon: 'frame', get: (x) => (x.c.est_area_sq_yards ? `${num2(x.c.est_area_sq_yards)} ${x.u('sq_yard')}` : null) },
    { key: 'built_up', icon: 'ruler', get: (x) => (x.c.built_up_sqft || x.d.built_up_sft ? `${num2(x.c.built_up_sqft || x.d.built_up_sft)} ${x.u('sq_ft')}` : null) },
    { key: 'facing', icon: 'compass', get: (x) => x.facing(x.d.entrance_facing) || x.road },
    { key: 'dimensions', icon: 'frame', get: (x) => x.dims },
    { key: 'negotiable', icon: 'handshake', get: (x) => x.nego },
  ],
}

export function specKeys(category) { return (SPEC_REGISTRY[category] || []).map((s) => s.key) }

/** The headline area for each category, used by the "area" placeholder. */
function headlineArea(x) {
  const { p } = x
  if (p.category === 'agricultural_land') return x.landArea
  if (p.category === 'open_plot') return x.area
  if (p.category === 'house_villa') return x.c.est_area_sq_yards ? `${num2(x.c.est_area_sq_yards)} ${x.u('sq_yard')}` : (x.d.built_up_sft ? `${num2(x.d.built_up_sft)} ${x.u('sq_ft')}` : null)
  if (p.total_area) return `${num2(p.total_area)} ${x.u(p.category === 'open_plot' ? 'sq_yard' : (p.area_unit || 'sq_ft'))}`
  return null
}

/**
 * Build the placeholder values. lang: 'en' | 'te'. agent: { user, profile } from /agent/me.
 * edits: { quotation, title, subtitle, showPrice, specs: {key: bool}, phone, whatsapp, cta }.
 */
export function buildPosterData(property, agent, lang, edits = {}) {
  const tt = i18n.getFixedT(lang)
  const p = publicProperty(property)
  const d = p.details || {}
  const c = savedCalc(p)
  const u = (unit) => tt(`units.short.${unit}`)
  const opt = (k) => (k ? tt(`propertyOptions.${k}`, { defaultValue: k }) : null)
  const facing = (k) => (k && k !== 'not_specified' && k !== 'any' ? tt(`enums.facings.${k}`) : null)
  const x = {
    p, d, c, tt, u, opt, facing,
    road: directionsText(p.road_facings || (p.facing ? [p.facing] : []), tt) || null,
    dims: dimsText(d, tt) || null,
    nego: p.negotiable ? tt('ads.negotiable') : null,
    area: p.total_area ? `${num2(p.total_area)} ${u(p.area_unit || 'sq_yard')}` : null,
    landArea: (d.acres || d.cents) ? [d.acres && `${num2(d.acres)} ${u('acre')}`, d.cents && `${num2(d.cents)} ${u('cent')}`].filter(Boolean).join(' ')
      : (p.total_area ? `${num2(p.total_area)} ${u(p.area_unit)}` : null),
  }
  const project = d.venture_name || d.apartment_name || d.building_name || d.house_name || null
  const location = [p.village, p.mandal, p.district, p.state && tt(`indian_states.${stateKey(p.state)}`, { defaultValue: p.state })].filter(Boolean).join(', ')
  const allSpecs = (SPEC_REGISTRY[p.category] || []).map((s) => ({ key: s.key, icon: s.icon, label: tt(`studio.spec.${s.key}`), value: s.get(x) }))
    .filter((s) => present(s.value))
  const specOn = edits.specs || {}
  const user = agent?.user || {}
  const prof = agent?.profile || {}
  const phone = edits.phone ?? user.mobile
  const values = {
    company_name: tt('app.name'),
    quotation: edits.quotation ?? '',
    property_type: tt(`studio.heading.${p.category}`),
    property_title: (edits.title ?? p.title) || project || '',
    project_name: project && project !== p.title ? project : '',
    subtitle: edits.subtitle ?? '',
    property_id: p.property_ref || '',
    location: edits.location ?? location,
    price: edits.showPrice === false || !p.total_price ? '' : inr(p.total_price),
    price_note: p.negotiable && edits.showPrice !== false && p.total_price ? tt('ads.negotiable') : '',
    area: headlineArea(x) || '',
    facing: allSpecs.find((s) => s.key === 'facing')?.value || '',
    floors: present(d.floors) ? String(d.floors) : '',
    bedrooms: '', bathrooms: '', road_width: '', amenities: '', // not stored by the app
    approval_status: p.documentation_status === 'clear' ? tt('status.clear') : '',
    rate: p.price_per_unit ? `${inr(p.price_per_unit)} / ${u(p.price_unit || p.area_unit || 'sq_yard')}` : '',
    highlights: present(p.description) ? String(p.description).replace(/\s+/g, ' ').trim() : '',
    specs: allSpecs.filter((s) => specOn[s.key] !== false),
    all_specs: allSpecs,
    agent_name: lang === 'te' && user.display_name_te ? user.display_name_te : (user.full_name || ''),
    agency_name: prof.agency_name || '',
    phone: phone ? displayPhone(phone) : '',
    whatsapp: edits.whatsapp ? displayPhone(edits.whatsapp) : '',
    cta: tt(`studio.cta.${edits.cta || 'call_now'}`),
    labels: {
      price: tt('studio.label.price'), call: tt('studio.label.call'), whatsapp: tt('studio.label.whatsapp'), ref: tt('studio.label.ref'),
      location: tt('studio.label.location'), area: tt('studio.label.area'), no_photo: tt('studio.no_photo'), agent: tt('studio.label.agent'),
      selling_price: tt('studio.label.selling_price'), total_area: tt('studio.label.total_area'), property_id: tt('studio.label.property_id'),
      offered_at: tt('studio.label.offered_at'), presented_by: tt('studio.label.presented_by'), exclusive: tt('studio.label.exclusive'),
      specs: tt('studio.label.specs'), highlights: tt('studio.label.highlights'), approval: tt('studio.spec.approval'), rate: tt('studio.spec.rate'),
    },
    lang,
    category: p.category,
    plot: plotFacts(p, d, tt, u, headlineArea(x)),
  }
  return values
}

/**
 * Plot facts for the diagram templates, read only from the stored boundary dimensions (feet), road facings and area.
 * Nothing is assumed: missing sides stay missing, and an area is computed only for a confirmed rectangle
 * (east = west and north = south) when no area is stored.
 */
const SIDES = ['east', 'west', 'north', 'south']
function plotFacts(p, d, tt, u, storedArea) {
  const dim = (k) => (Number(d[k]) > 0 ? Number(d[k]) : null)
  const e = dim('dim_east'); const w = dim('dim_west'); const n = dim('dim_north'); const s = dim('dim_south')
  const rect = !!(e && w && n && s && e === w && n === s)
  let area = storedArea || ''
  if (!area && rect) area = `${num2((e * n) / 9)} ${u('sq_yard')}`
  return {
    e, w, n, s, rect,
    roads: (p.road_facings || (p.facing ? [p.facing] : [])).filter((f) => SIDES.includes(f)),
    plot_no: present(d.plot_number) ? String(d.plot_number) : '',
    venture: present(d.venture_name) ? String(d.venture_name) : '',
    area,
    ft: tt('ads.ft'),
    dirs: Object.fromEntries(SIDES.map((k) => [k, tt(`enums.facings.${k}`)])),
    labels: tt('studio.plot', { returnObjects: true }),
  }
}

/** Contact numbers the agent may use on a poster: only their own registered numbers. */
export function agentNumbers(agent) {
  const u = agent?.user || {}
  const p = agent?.profile || {}
  return [u.mobile, p.alt_mobile].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i)
}
