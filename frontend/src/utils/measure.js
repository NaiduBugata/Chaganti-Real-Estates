/**
 * The one measurement table for the frontend (mirrors backend/app/utils/common.py SQFT_PER_UNIT / FT_PER_LENGTH_UNIT).
 * Linear units are for plot sides; area units are for land and built-up areas. Never mix the two.
 * Full precision is kept; round only when displaying.
 */

/** Feet per linear unit. Plot sides are stored in feet. */
export const FT_PER = { ft: 1, yd: 3, m: 3.280839895013123 }
export const LENGTH_UNITS = ['ft', 'yd', 'm']

/** Square feet per area unit. */
export const SQFT = { sq_ft: 1, sq_yard: 9, sq_m: 10.76391041671, cent: 435.6, acre: 43560, gunta: 1089, hectare: 107639.1041671 }
/** Display order for area units (sq yd first: the usual unit for plots here). */
export const AREA_UNITS = ['sq_yard', 'sq_ft', 'sq_m', 'cent', 'acre', 'gunta', 'hectare']

/** A positive finite number, or null (empty, zero, negative and non-numeric values are rejected). */
export const positive = (v) => {
  if (v === '' || v == null) return null
  const x = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim())
  return Number.isFinite(x) && x > 0 ? x : null
}

/** Converts a length between linear units. */
export const convertLength = (v, from, to) => {
  const x = positive(v)
  return x != null && FT_PER[from] && FT_PER[to] ? (x * FT_PER[from]) / FT_PER[to] : null
}

/** Converts an area between area units. */
export const convertArea = (v, from, to) => {
  const x = typeof v === 'number' ? v : positive(v)
  return x != null && Number.isFinite(x) && SQFT[from] && SQFT[to] ? (x * SQFT[from]) / SQFT[to] : null
}

/** Rounds for an input box (no float noise such as 32.80839895013123 -> 32.8084). */
export const roundInput = (x, places = 4) => (x == null ? '' : String(Math.round(x * 10 ** places) / 10 ** places))

/**
 * Area from four sides typed in `unit`.
 * Opposite sides equal: length × width, which assumes square corners (equal opposite sides alone do not prove it).
 * Otherwise: ((E + W) / 2) × ((N + S) / 2), an estimate only.
 * Returns null until all four sides are valid; `invalid` lists sides that were typed but are not positive numbers.
 */
export function plotArea({ east, west, north, south }, unit = 'ft') {
  const raw = { east, west, north, south }
  const vals = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, positive(v)]))
  const invalid = Object.keys(raw).filter((k) => String(raw[k] ?? '').trim() !== '' && vals[k] == null)
  if (invalid.length || Object.values(vals).some((x) => x == null)) return { invalid, result: null }
  const f = FT_PER[unit] || 1
  const [e, w, n, s] = [vals.east, vals.west, vals.north, vals.south].map((x) => x * f)
  const rect = e === w && n === s
  const lengthFt = (e + w) / 2, widthFt = (n + s) / 2
  const sqft = lengthFt * widthFt
  return { invalid, result: { sqft, rect, estimated: !rect, lengthFt, widthFt, sides: vals } }
}

/** The same area in every area unit. */
export const areaInAll = (sqft) => (sqft > 0 ? Object.fromEntries(AREA_UNITS.map((u) => [u, sqft / SQFT[u]])) : null)
