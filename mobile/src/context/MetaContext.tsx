import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import FALLBACK from '../shared/generated/metaFallback.json'
import { enumLabel, fieldLabel, optionLabel } from '../i18n'
import { api } from '../services/api'

type Meta = Record<string, any>
const MetaCtx = createContext<Meta>(FALLBACK as Meta)

/** Option lists: the bundled copy of the backend constants first, then the live /meta answer (retries with backoff). */
export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta>(FALLBACK as Meta)
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const load = (attempt = 0) => api.get('/meta').then((m) => { if (alive && m && typeof m === 'object') setMeta({ ...(FALLBACK as Meta), ...m }) })
      .catch(() => { if (alive) timer = setTimeout(() => load(attempt + 1), Math.min(30000, 1500 * 2 ** attempt)) })
    load()
    return () => { alive = false; clearTimeout(timer) }
  }, [])
  return <MetaCtx.Provider value={meta}>{children}</MetaCtx.Provider>
}

export type Option = { value: string; label: string }

export function useMeta() {
  const meta = useContext(MetaCtx)
  useTranslation() // re-render on language change
  const label = (group: string, key?: string | null) => (key ? enumLabel(group, key, meta?.[group]?.[key]) : '—')
  const options = (group: string): Option[] => Object.entries((meta?.[group] || (FALLBACK as Meta)[group] || {}) as Record<string, string>)
    .filter(([value]) => value !== '' && value != null)
    .map(([value, en]) => ({ value, label: enumLabel(group, value, en) || en || value }))
  return { meta, label, options, field: (k: string, f?: string) => fieldLabel(k, f), option: (k: string) => optionLabel(k) }
}
