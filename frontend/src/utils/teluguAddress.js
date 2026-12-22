import { api } from '../services/api'

/**
 * English address / location text -> Telugu for sharing in Telugu (the stored record is never changed).
 * Results are cached per source text for this session, so an edited address is simply converted again.
 */
const cache = new Map()

/** @returns {Promise<Record<string, {text: string, guessed: string[]}>>} keyed by the original text */
export async function teluguTexts(texts) {
  const want = [...new Set(texts.filter((x) => typeof x === 'string' && /[A-Za-z]/.test(x)))]
  const missing = want.filter((x) => !cache.has(x))
  for (let i = 0; i < missing.length; i += 40) {
    const r = await api.post('/share/telugu-text', { texts: missing.slice(i, i + 40) })
    r.items.forEach((it) => cache.set(it.source, { text: it.text, guessed: it.guessed || [] }))
  }
  return Object.fromEntries(want.map((x) => [x, cache.get(x)]))
}

const LOCATION_KEYS = ['village', 'mandal', 'district', 'landmark', 'main_road_name', 'address']

/** Copy of a property / requirement with its location fields in Telugu, plus the words that were spelled by rule. */
export async function withTeluguLocation(obj, extraKeys = []) {
  if (!obj) return { value: obj, guessed: [] }
  const keys = [...LOCATION_KEYS, ...extraKeys]
  const lists = Array.isArray(obj.locations) ? obj.locations : []
  const map = await teluguTexts([...keys.map((k) => obj[k]), ...lists])
  const value = { ...obj }
  const guessed = []
  for (const k of keys) { const hit = map[obj[k]]; if (hit) { value[k] = hit.text; guessed.push(...hit.guessed) } }
  if (lists.length) value.locations = lists.map((x) => { const hit = map[x]; if (hit) guessed.push(...hit.guessed); return hit ? hit.text : x })
  return { value, guessed: [...new Set(guessed)] }
}
