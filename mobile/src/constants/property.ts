import i18n, { t } from '../i18n'
import { area, num } from '../utils/format'

/** The five property categories (stable ids stored in MongoDB), same as the web app. */
export const CATEGORIES = ['open_plot', 'agricultural_land', 'apartment', 'commercial_building', 'house_villa'] as const
export type Category = (typeof CATEGORIES)[number]
export const CATEGORY_ICON: Record<string, string> = {
  open_plot: 'map-outline', agricultural_land: 'leaf-outline', apartment: 'business-outline', commercial_building: 'storefront-outline', house_villa: 'home-outline',
}
export const DIMS = ['dim_east', 'dim_west', 'dim_north', 'dim_south'] as const

/** Fields that must be filled before a property can leave draft (mirrors the backend). */
export const REQUIRED: Record<string, string[]> = {
  open_plot: ['details.venture_name', 'details.plot_number', 'price_per_unit'],
  agricultural_land: [],
  apartment: ['details.apartment_name', 'total_area', 'details.entrance_facing'],
  commercial_building: ['details.building_name', 'total_area', 'total_price'],
  house_villa: ['details.house_name', 'total_price'],
}
export const ROAD_FACING_REQUIRED = ['open_plot', 'agricultural_land', 'commercial_building', 'house_villa']
export const DEAL_STATUSES = ['scheduled', 'pending_sale', 'sold']
export const STATUS_TABS = ['all', 'available', 'scheduled', 'pending_sale', 'under_negotiation', 'sold', 'on_hold', 'withdrawn', 'draft']

export const DIRECTIONS = ['east', 'west', 'north', 'south', 'north_east', 'north_west', 'south_east', 'south_west']
export const directionOptions = (extra: string | null = 'not_specified') =>
  [...DIRECTIONS, extra].filter(Boolean).map((k) => ({ value: k as string, label: t(`enums.facings.${k}`) }))
export const directionsText = (list?: string[] | null) => (list || []).filter((k) => DIRECTIONS.includes(k)).map((k) => t(`enums.facings.${k}`)).join(', ')

/** One-line, category-specific summary for listings (web: propertySummary). */
export function propertySummary(p: any): string {
  const d = p?.details || {}
  const parts: Record<string, unknown[]> = {
    open_plot: [d.venture_name, d.plot_number && t('ads.plot_no_short', { no: d.plot_number }), area(p.total_area, p.area_unit)],
    agricultural_land: [area(p.total_area, p.area_unit)],
    apartment: [d.apartment_name, d.bhk && t(`propertyOptions.${d.bhk}`), d.floor_number && t('ads.floor_short', { no: d.floor_number }), p.total_area && `${num(p.total_area)} ${t('units.short.sq_ft')}`],
    commercial_building: [d.building_name, d.floors && t('ads.floors_short', { count: Number(d.floors) }), p.total_area && `${num(p.total_area)} ${t('units.short.sq_ft')}`],
    house_villa: [d.house_name, d.door_number && t('ads.door_short', { no: d.door_number })],
  }
  return (parts[p?.category] || []).filter((x) => x && x !== '—').join(' · ')
}

/** Can this property be offered for sale now? (drafts, withdrawn and properties with a live deal cannot) */
export const canSell = (p: any) => !p.is_draft && !p.deal_id && !['sold', 'withdrawn'].includes(p.status)

export const lang = () => i18n.language
