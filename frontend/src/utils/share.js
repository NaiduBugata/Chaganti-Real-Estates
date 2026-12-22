import i18n from '../i18n'
import { postForBlob } from '../services/api'
import { area, date, inr, location, roadDistanceText } from './format'
import { stateLabel } from '../constants/locations'
import { displayPhone } from './phone'
import { directionsText } from '../components/forms/DirectionPicker'

const LINE = '━━━━━━━━━━━━━━━━━━━━'
const t = (...a) => i18n.t(...a)

/** Selectable fields per share kind. Private customer data is off by default. */
const FIELDS = {
  property: [['property_type', true], ['location', true], ['area', true], ['facing', true], ['price', true], ['negotiable', true],
    ['description', true], ['customer_contact', false, true], ['notes', false, true], ['agent', true]],
  buyer: [['property_type', true], ['location', true], ['area', true], ['budget', true], ['facing', true], ['requirements', true],
    ['customer_contact', false, true], ['notes', false, true], ['agent', true]],
  plan: [['title', true], ['category', true], ['location', true], ['version', true], ['description', false], ['agent', true]],
}

export const shareFields = (kind) => FIELDS[kind].map(([key, on, sensitive]) => ({ key, on, sensitive: !!sensitive, label: t(`share.fields.${kind}.${key}`) }))
export const defaultSelection = (kind) => Object.fromEntries(FIELDS[kind].map(([k, on]) => [k, on]))

/**
 * Rows ([label, value]) shared by the text template and the PDF brochure.
 * Labels and standard words are translated; user-entered values are kept exactly as entered.
 */
export function shareRows(kind, d, sel, label) {
  const rows = []
  const add = (key, rowKey, value) => { if (sel[key] && value && value !== '—') rows.push([t(`share.rows.${rowKey}`), value]) }
  const any = t('common.any')
  if (kind === 'property') {
    const p = d.property || {}
    add('property_type', 'property_type', label('property_categories', p.category))
    add('location', 'location', location(p))
    add('area', 'total_area', area(p.total_area, p.area_unit))
    add('facing', 'facing', directionsText(p.road_facings || (p.facing ? [p.facing] : []), t) || null)
    add('facing', 'road_distance', roadDistanceText(p, t) || null)
    add('price', 'expected_price', p.total_price ? inr(p.total_price) : null)
    add('negotiable', 'negotiable', p.negotiable ? t('common.yes') : t('common.no'))
    add('description', 'property_details', p.description || p.title)
    if (sel.customer_contact && d.seller) rows.push([t('share.rows.seller'), `${d.seller.full_name} · ${displayPhone(d.seller.mobile)}`])
    if (sel.notes && (p.notes || d.seller?.notes)) rows.push([t('share.rows.notes'), p.notes || d.seller?.notes])
  } else if (kind === 'buyer') {
    const r = d.requirement || {}
    const b = d.buyer || {}
    const loc = [r.village, r.mandal, r.district, stateLabel(r.state), ...(r.locations || [])].filter(Boolean).join(', ')
    const ar = r.min_area || r.max_area ? `${r.min_area ? area(r.min_area, r.area_unit) : any} – ${r.max_area ? area(r.max_area, r.area_unit) : any}` : null
    const budget = r.min_budget || r.max_budget
      ? `${r.min_budget ? inr(r.min_budget) : any} – ${r.max_budget ? inr(r.max_budget) : any}${r.budget_flexible ? ` (${t('share.flexible')})` : ''}` : null
    add('property_type', 'property_type', r.category ? label('property_categories', r.category) : null)
    add('location', 'preferred_location', loc)
    add('area', 'required_area', ar)
    add('budget', 'budget', budget)
    add('facing', 'facing', directionsText(r.facings || (r.facing ? [r.facing] : []), t) || null)
    if (sel.area && r.area_unit) rows.push([t('share.rows.preferred_unit'), label('area_units', r.area_unit)])
    if (sel.facing && r.max_road_distance) rows.push([t('share.rows.max_road_distance'), `${r.max_road_distance} ${t(`distance.short.${r.road_distance_unit || 'km'}`)}`])
    add('requirements', 'requirements', r.requirements)
    if (sel.customer_contact) rows.push([t('share.rows.buyer'), `${b.full_name} · ${displayPhone(b.mobile)}`])
    if (sel.notes && b.notes) rows.push([t('share.rows.notes'), b.notes])
  } else if (kind === 'plan') {
    const p = d.plan || {}
    add('title', 'plan', p.title)
    add('category', 'category', label('plan_categories', p.category))
    add('location', 'location', p.location)
    add('version', 'version', d.version ? t('share.version_line', { version: d.version.version, date: date(d.version.reviewed_at) }) : null)
    add('description', 'description', p.description)
  }
  return rows
}

export const shareHeading = (kind) => t(`share.heading.${kind}`)
export const shareSubject = (kind) => `${t('app.name')} — ${t(`share.subhead.${kind}`)}`

export function buildShareText(kind, d, sel, label, agent) {
  const brand = t('share.brand_upper')
  const lines = [brand, '', shareHeading(kind), LINE, '']
  shareRows(kind, d, sel, label).forEach(([k, v]) => lines.push(`${k}: ${v}`))
  if (kind === 'plan') lines.push('', t('share.plan_note'))
  lines.push('', LINE)
  if (sel.agent && agent) lines.push('', `${t('share.contact_agent')}: ${agent.full_name}`, `${t('share.mobile')}: ${displayPhone(agent.mobile)}`)
  lines.push('', brand)
  return lines.join('\n')
}

/**
 * PDF brochure generated by the backend with an embedded Noto Sans Telugu font and HarfBuzz shaping,
 * so Telugu renders correctly. Only the rows the agent selected are sent; the agent's own contact
 * details are added by the server from the session.
 */
export async function downloadBrochure(kind, d, sel, label, ref) {
  const body = {
    heading: t('share.brand_upper'),
    subheading: t(`share.subhead.${kind}`),
    rows: shareRows(kind, d, sel, label).map(([k, v]) => ({ label: k, value: String(v) })),
    note: kind === 'plan' ? t('share.plan_note') : null,
    include_agent: !!sel.agent,
    agent_label: t('share.contact_agent'),
    mobile_label: t('share.mobile'),
    footer_text: t('share.pdf_footer', { date: date(new Date().toISOString()) }),
    page_label: t('share.pdf_page'),
    filename: `chaganti-${kind}-${ref || 'details'}`,
  }
  const blob = await postForBlob('/share/brochure', body)
  saveBlob(blob, `${body.filename}.pdf`)
}

export function saveBlob(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/**
 * Prints from the current page so the bundled Telugu font is already loaded (a pop-up window would not have it).
 * A temporary print-only container is shown while everything else is hidden by the print stylesheet.
 */
export function printText(title, text) {
  const root = document.createElement('div')
  root.className = 'print-root'
  root.lang = i18n.language
  const h = document.createElement('h1')
  h.textContent = title
  const pre = document.createElement('pre')
  pre.textContent = text
  root.append(h, pre)
  document.body.appendChild(root)
  const cleanup = () => { root.remove(); window.removeEventListener('afterprint', cleanup) }
  window.addEventListener('afterprint', cleanup)
  window.print()
  setTimeout(cleanup, 60000)
  return true
}



