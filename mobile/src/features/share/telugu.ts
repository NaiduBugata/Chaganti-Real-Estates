import { api } from '../../services/api'

/** English location text -> Telugu for sharing in Telugu (the stored record is never changed). Same API as the web. */
const cache = new Map<string, { text: string; guessed: string[] }>()

export async function teluguTexts(texts: unknown[]) {
  const want = [...new Set(texts.filter((x): x is string => typeof x === 'string' && /[A-Za-z]/.test(x)))]
  const missing = want.filter((x) => !cache.has(x))
  for (let i = 0; i < missing.length; i += 40) {
    const r = await api.post('/share/telugu-text', { texts: missing.slice(i, i + 40) })
    r.items.forEach((it: any) => cache.set(it.source, { text: it.text, guessed: it.guessed || [] }))
  }
  return Object.fromEntries(want.map((x) => [x, cache.get(x)!]))
}

const LOCATION_KEYS = ['village', 'mandal', 'district', 'landmark', 'address']

export async function withTeluguLocation<T extends Record<string, any>>(obj: T | null | undefined): Promise<{ value: T | null | undefined; guessed: string[] }> {
  if (!obj) return { value: obj, guessed: [] }
  const lists: string[] = Array.isArray(obj.locations) ? obj.locations : []
  const map = await teluguTexts([...LOCATION_KEYS.map((k) => obj[k]), ...lists])
  const value: any = { ...obj }
  const guessed: string[] = []
  for (const k of LOCATION_KEYS) { const hit = map[obj[k]]; if (hit) { value[k] = hit.text; guessed.push(...hit.guessed) } }
  if (lists.length) value.locations = lists.map((x) => { const hit = map[x]; if (hit) guessed.push(...hit.guessed); return hit ? hit.text : x })
  return { value, guessed: [...new Set(guessed)] }
}

/** Clear the cache on logout. */
export const clearTeluguCache = () => cache.clear()
