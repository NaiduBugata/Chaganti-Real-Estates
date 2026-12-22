/**
 * Shared property and buyer calculations (mirrors backend/app/services/calc.py, which recomputes on save).
 * Values keep full precision here; round only for display. Missing, negative, zero divisors, NaN and
 * Infinity give null, so the UI leaves the field empty.
 * Dimension-based areas are estimates: four sides do not give the exact area of an irregular plot.
 */
export const SQFT = { acre: 43560, cent: 435.6, sq_yard: 9, sq_ft: 1, sq_m: 10.76391041671 }
export const AREA_UNITS = ['acre', 'cent', 'sq_yard', 'sq_ft', 'sq_m']
export const SQM_PER_ACRE = 4046.8564224

/** A non-negative finite number, or null. */
export const num = (v) => {
  if (v === '' || v == null) return null
  const x = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''))
  return Number.isFinite(x) && x >= 0 ? x : null
}
const ok = (x) => (Number.isFinite(x) ? x : null)
const div = (a, b) => (a != null && b ? ok(a / b) : null)

/** Converts an area between units (null when either side is missing). */
export const convert = (area, from, to) => (num(area) != null && SQFT[from] && SQFT[to] ? ok((num(area) * SQFT[from]) / SQFT[to]) : null)

/** The same area in every supported unit. */
export const allUnits = (area, unit) => (num(area) != null && SQFT[unit] ? Object.fromEntries(AREA_UNITS.map((u) => [u, convert(area, unit, u)])) : null)

/** Floor areas typed as "1200, 1200, 800" -> [1200, 1200, 800] (positive numbers only). */
export const floorList = (text) => String(text || '').split(/[,;]/).map((s) => num(s.trim())).filter((x) => x != null && x > 0)

/** Average length = (E + W) / 2, average width = (N + S) / 2, area = length × width (an estimate). */
export function dimsEstimate(d = {}) {
  const [e, w, n, s] = ['dim_east', 'dim_west', 'dim_north', 'dim_south'].map((k) => num(d[k]))
  if ([e, w, n, s].some((x) => x == null)) return null
  const len = (e + w) / 2, wid = (n + s) / 2, sqft = len * wid
  return sqft > 0 ? { len, wid, sqft, sqyd: sqft / 9, cents: sqft / SQFT.cent } : null
}

/**
 * Derived values for a property. v: { details, total_area, area_unit, area_basis, price_per_unit, price_unit, total_price, price_mode }
 * (form values or a saved property). Returns plain numbers; keys match the backend `calc` keys.
 */
export function propertyCalc(category, v = {}) {
  const d = v.details || {}
  const out = {}
  const est = ['open_plot', 'commercial_building', 'house_villa'].includes(category) ? dimsEstimate(d) : null
  if (est) Object.assign(out, { avg_length_ft: est.len, avg_width_ft: est.wid, est_area_sqft: est.sqft, est_area_sq_yards: est.sqyd, est_area_cents: est.cents })
  const ppu = num(v.price_per_unit)
  let price = num(v.total_price)

  if (category === 'open_plot') {
    const sqyd = v.area_basis === 'verified' ? num(v.total_area) : est?.sqyd ?? null
    if (sqyd) Object.assign(out, { area_sq_yards: sqyd, area_sqft: sqyd * 9, area_cents: (sqyd * 9) / SQFT.cent })
    if (sqyd && ppu != null) price = sqyd * ppu
  } else if (category === 'agricultural_land') {
    // Total acres = acres + cents / 100; the entered land area is used, not the four sides
    const typed = num(d.acres) != null || num(d.cents) != null
    const acres = typed ? (num(d.acres) || 0) + (num(d.cents) || 0) / 100 : convert(v.total_area, v.area_unit, 'acre')
    if (acres) Object.assign(out, { total_acres: acres, total_cents: acres * 100, area_sq_yards: acres * 4840, area_sqft: acres * 43560, area_sqm: acres * SQM_PER_ACRE })
    if (acres && v.price_mode === 'per_unit' && ppu != null) price = convert(acres, 'acre', v.price_unit || 'acre') * ppu
  } else if (category === 'apartment') {
    const flat = num(v.total_area)
    if (flat && v.price_mode === 'per_unit' && ppu != null) price = flat * ppu
    if (flat && price != null) out.price_per_sqft = div(price, flat)
  } else if (category === 'commercial_building') {
    const floors = floorList(d.floor_areas)
    const built = floors.length ? floors.reduce((a, b) => a + b, 0) : num(v.total_area)
    if (built) { out.built_up_sqft = built; if (price != null) out.price_per_sqft = div(price, built) }
    const rent = num(d.rental_amount)
    if (rent) {
      const annual = d.rental_period === 'yearly' ? rent : rent * 12
      Object.assign(out, { annual_rent: annual, monthly_rent: annual / 12 })
      if (price) Object.assign(out, { gross_yield_percent: (annual / price) * 100, recovery_years: price / annual })
    }
  } else if (category === 'house_villa') {
    if (est && price != null) out.price_per_sq_yard = div(price, est.sqyd)
    const built = num(d.built_up_sft)
    if (built) { out.built_up_sqft = built; if (price != null) out.price_per_sqft = div(price, built) }
  }
  if (price != null) out.total_price = price
  return Object.fromEntries(Object.entries(out).filter(([, x]) => x != null && Number.isFinite(x)))
}

/** Calculated values from a saved property: the backend's stored values, completed by a live recalculation. */
export function savedCalc(p) {
  if (!p) return {}
  const live = propertyCalc(p.category, { ...p, total_price: p.total_price?.rupees, price_per_unit: p.price_per_unit?.rupees })
  const stored = Object.fromEntries(Object.entries(p.calc || {}).map(([k, x]) => [k, num(x)]).filter(([, x]) => x != null))
  return { ...live, ...stored }
}

/**
 * Buyer budget estimates. Area and price are converted to the price unit before multiplying.
 * r: { min_area, max_area, area_unit, min_budget, max_budget, expected_price_per_unit, price_unit }
 */
export function buyerCalc(r = {}) {
  const unit = r.area_unit
  const pu = r.price_unit || unit
  const ppu = num(r.expected_price_per_unit)
  const out = {}
  if (unit && pu && ppu) {
    const lo = convert(r.min_area, unit, pu), hi = convert(r.max_area, unit, pu)
    if (lo != null) out.est_min_budget = lo * ppu
    if (hi != null) out.est_max_budget = hi * ppu
    const maxB = num(r.max_budget)
    if (maxB != null) { out.max_affordable_area = convert(maxB / ppu, pu, unit); out.max_affordable_unit = unit }
  }
  return out
}

