import { t, enumLabel } from '../../i18n'
import { area, date, inr, location } from '../../utils/format'
import { stateLabel } from '../../constants/locations'
import { directionsText } from '../../constants/property'
import { displayPhone } from '../../utils/phone'

/* Port of the web share text (frontend/src/utils/share.js). Property shares never include seller details. */
const LINE = '━━━━━━━━━━━━━━━━━━━━'
type Kind = 'property' | 'buyer' | 'plan'
const FIELDS: Record<Kind, [string, boolean, boolean?][]> = {
  property: [['property_type', true], ['location', true], ['area', true], ['facing', true], ['price', true], ['negotiable', true], ['description', true], ['agent', true]],
  buyer: [['property_type', true], ['location', true], ['area', true], ['budget', true], ['facing', true], ['requirements', true],
    ['customer_contact', false, true], ['notes', false, true], ['agent', true]],
  plan: [['title', true], ['category', true], ['location', true], ['version', true], ['description', false], ['agent', true]],
}

export const shareFields = (kind: Kind) => FIELDS[kind].map(([key, on, sensitive]) => ({ key, on, sensitive: !!sensitive, label: t(`share.fields.${kind}.${key}`) }))
export const defaultSelection = (kind: Kind) => Object.fromEntries(FIELDS[kind].map(([k, on]) => [k, on])) as Record<string, boolean>

export function shareRows(kind: Kind, d: any, sel: Record<string, boolean>): [string, string][] {
  const rows: [string, string][] = []
  const add = (key: string, rowKey: string, value: any) => { if (sel[key] && value && value !== '—') rows.push([t(`share.rows.${rowKey}`), String(value)]) }
  const any = t('common.any')
  if (kind === 'property') {
    const p = d.property || {}
    add('property_type', 'property_type', enumLabel('property_categories', p.category))
    add('location', 'location', location(p))
    add('area', 'total_area', area(p.total_area, p.area_unit))
    add('facing', 'facing', directionsText(p.road_facings || (p.facing ? [p.facing] : [])) || null)
    add('price', 'expected_price', p.total_price ? inr(p.total_price) : null)
    add('negotiable', 'negotiable', p.negotiable ? t('common.yes') : t('common.no'))
    add('description', 'property_details', p.description || p.title)
  } else if (kind === 'buyer') {
    const r = d.requirement || {}
    const b = d.buyer || {}
    const loc = [r.village, r.mandal, r.district, stateLabel(r.state), ...(r.locations || [])].filter(Boolean).join(', ')
    const ar = r.min_area || r.max_area ? `${r.min_area ? area(r.min_area, r.area_unit) : any} – ${r.max_area ? area(r.max_area, r.area_unit) : any}` : null
    const budget = r.min_budget || r.max_budget
      ? `${r.min_budget ? inr(r.min_budget) : any} – ${r.max_budget ? inr(r.max_budget) : any}${r.budget_flexible ? ` (${t('share.flexible')})` : ''}` : null
    add('property_type', 'property_type', r.category ? enumLabel('property_categories', r.category) : null)
    add('location', 'preferred_location', loc)
    add('area', 'required_area', ar)
    add('budget', 'budget', budget)
    add('facing', 'facing', directionsText(r.facings || (r.facing ? [r.facing] : [])) || null)
    if (sel.area && r.area_unit) rows.push([t('share.rows.preferred_unit'), enumLabel('area_units', r.area_unit)])
    add('requirements', 'requirements', r.requirements)
    if (sel.customer_contact) rows.push([t('share.rows.buyer'), `${b.full_name} · ${displayPhone(b.mobile)}`])
    if (sel.notes && b.notes) rows.push([t('share.rows.notes'), b.notes])
  } else {
    const p = d.plan || {}
    add('title', 'plan', p.title)
    add('category', 'category', enumLabel('plan_categories', p.category))
    add('location', 'location', p.location)
    add('version', 'version', d.version ? t('share.version_line', { version: d.version.version, date: date(d.version.reviewed_at) }) : null)
    add('description', 'description', p.description)
  }
  return rows
}

export const shareSubject = (kind: Kind) => `${t('app.name')} — ${t(`share.subhead.${kind}`)}`

export function buildShareText(kind: Kind, d: any, sel: Record<string, boolean>, agent: any) {
  const brand = t('share.brand_upper')
  const lines = [brand, '', t(`share.heading.${kind}`), LINE, '']
  shareRows(kind, d, sel).forEach(([k, v]) => lines.push(`${k}: ${v}`))
  if (kind === 'plan') lines.push('', t('share.plan_note'))
  lines.push('', LINE)
  if (sel.agent && agent) lines.push('', agent.full_name, `${t('share.mobile')}: ${displayPhone(agent.mobile)}`)
  lines.push('', brand)
  return lines.join('\n')
}

/** Body for the backend's PDF brochure (Telugu-safe font on the server; agent contact added from the session). */
export function brochureBody(kind: Kind, d: any, sel: Record<string, boolean>, ref?: string) {
  return {
    heading: t('share.brand_upper'), subheading: t(`share.subhead.${kind}`),
    rows: shareRows(kind, d, sel).map(([k, v]) => ({ label: k, value: String(v) })),
    note: kind === 'plan' ? t('share.plan_note') : null, include_agent: !!sel.agent,
    agent_label: t('share.contact'), mobile_label: t('share.mobile'),
    footer_text: t('share.pdf_footer', { date: date(new Date().toISOString()) }), page_label: t('share.pdf_page'),
    filename: `chaganti-${kind}-${ref || 'details'}`,
  }
}
