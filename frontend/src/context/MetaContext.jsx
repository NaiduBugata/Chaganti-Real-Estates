import { createContext, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { enumLabel, fieldLabel, optionLabel } from '../i18n'
import { api } from '../services/api'
import FALLBACK from '../constants/metaFallback.json'

const MetaContext = createContext(null)

/**
 * Option lists start from a bundled copy of the backend constants (constants/metaFallback.json), so every
 * dropdown has its options on the first render, even before /meta answers or while the backend is still
 * starting. The live /meta response then replaces it; failed loads keep retrying with backoff.
 */
export function MetaProvider({ children }) {
  const [meta, setMeta] = useState(FALLBACK)
  const [error, setError] = useState(null)
  useEffect(() => {
    let alive = true
    let timer
    const load = (attempt = 0) => api.get('/meta').then((m) => { if (alive && m && typeof m === 'object') { setMeta({ ...FALLBACK, ...m }); setError(null) } }).catch((e) => {
      if (!alive) return
      if (attempt >= 2) setError(e)
      timer = setTimeout(() => load(attempt + 1), Math.min(30000, 1500 * 2 ** attempt))
    })
    load()
    return () => { alive = false; clearTimeout(timer) }
  }, [])
  return <MetaContext.Provider value={{ meta, error }}>{children}</MetaContext.Provider>
}

/**
 * Domain option maps. Values are stable identifiers stored in MongoDB; labels are translated
 * only for display (`label(group, key)`, `options(group)`), so switching language never changes data.
 */
export function useMeta() {
  const { meta, error } = useContext(MetaContext)
  useTranslation() // re-render consumers when the language changes
  const label = (group, key) => (key ? enumLabel(group, key, meta?.[group]?.[key]) : '—')
  const options = (group) => Object.entries(meta?.[group] || FALLBACK[group] || {})
    .filter(([value]) => value !== '' && value != null)
    .map(([value, en]) => ({ value, label: enumLabel(group, value, en) || en || value }))
  const field = (key, fallback) => fieldLabel(key, fallback)
  const option = (key) => optionLabel(key)
  return { meta, error, label, options, field, option }
}

