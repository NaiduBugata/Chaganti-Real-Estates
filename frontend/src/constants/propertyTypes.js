import { Apartment, Home, LandPlot, Sprout, Storefront } from '../components/ui/icons'
import i18n from '../i18n'
import { area, num } from '../utils/format'

/** The five property categories (stable ids stored in MongoDB). */
export const CATEGORIES = ['open_plot', 'agricultural_land', 'apartment', 'commercial_building', 'house_villa']
export const CATEGORY_ICON = { open_plot: LandPlot, agricultural_land: Sprout, apartment: Apartment, commercial_building: Storefront, house_villa: Home }
export const DIMS = ['dim_east', 'dim_west', 'dim_north', 'dim_south']

// sq ft per unit: 1 acre = 100 cents = 4,840 sq yd = 43,560 sq ft; 1 cent = 48.4 sq yd; 1 sq yd = 9 sq ft
export const SQFT = { acre: 43560, cent: 435.6, sq_yard: 9, sq_ft: 1, sq_m: 10.76391041671 }

const n = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null }

/** Open plot estimate: average length = (E + W) / 2, average width = (N + S) / 2, sq yd = length × width / 9. */
export function plotEstimate(d = {}) {
  const [e, w, no, s] = DIMS.map((k) => n(d[k]))
  if ([e, w, no, s].some((x) => x == null)) return null
  const len = (e + w) / 2, wid = (no + s) / 2
  const sqyd = Math.round(((len * wid) / 9) * 100) / 100
  return sqyd > 0 ? { len, wid, sqyd } : null
}

/** Fields that must be filled before a property can leave draft (mirrors the backend). */
export const REQUIRED = {
  open_plot: ['details.venture_name', 'details.plot_number', 'price_per_unit'],
  agricultural_land: [],
  apartment: ['details.apartment_name', 'total_area', 'details.entrance_facing'],
  commercial_building: ['details.building_name', 'total_area', 'total_price'],
  house_villa: ['details.house_name', 'total_price'],
}
/** Categories that need at least one road-facing choice (apartments use Main Entrance Facing instead). */
export const ROAD_FACING_REQUIRED = ['open_plot', 'agricultural_land', 'commercial_building', 'house_villa']

/** One-line, category-specific summary for listings. */
export function propertySummary(p) {
  const d = p?.details || {}
  const t = (k, o) => i18n.t(k, o)
  const parts = {
    open_plot: [d.venture_name, d.plot_number && t('ads.plot_no_short', { no: d.plot_number }), area(p.total_area, p.area_unit)],
    agricultural_land: [area(p.total_area, p.area_unit)],
    apartment: [d.apartment_name, d.bhk && t(`propertyOptions.${d.bhk}`), d.floor_number && t('ads.floor_short', { no: d.floor_number }), p.total_area && `${num(p.total_area)} ${t('units.short.sq_ft')}`],
    commercial_building: [d.building_name, d.floors && t('ads.floors_short', { count: Number(d.floors) }), p.total_area && `${num(p.total_area)} ${t('units.short.sq_ft')}`],
    house_villa: [d.house_name, d.door_number && t('ads.door_short', { no: d.door_number })],
  }[p?.category] || []
  return parts.filter((x) => x && x !== '—').join(' · ')
}

export function dimsText(d = {}, tt = i18n.t.bind(i18n)) {
  const dirs = { dim_east: 'east', dim_west: 'west', dim_north: 'north', dim_south: 'south' }
  return DIMS.filter((k) => d[k]).map((k) => `${tt(`enums.facings.${dirs[k]}`)} ${num(d[k])} ${tt('ads.ft')}`).join(', ')
}
