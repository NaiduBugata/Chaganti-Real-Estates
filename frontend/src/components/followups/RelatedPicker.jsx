import { useEffect, useRef, useState } from 'react'
import { Search, X } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { api } from '../../services/api'
import useClickOutside from '../../hooks/useClickOutside'
import useDebounce from '../../hooks/useDebounce'

/** Searchable picker for the agent's own sellers, buyers or properties (name, mobile, reference ID). */
export default function RelatedPicker({ type, value, onChange, error, required }) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const ref = useRef(null)
  const dq = useDebounce(q, 250)
  useClickOutside(ref, () => setOpen(false), open)

  useEffect(() => {
    if (!open || !type) return undefined
    let alive = true
    setLoading(true)
    api.get('/follow-ups/related-search', { type, q: dq || undefined })
      .then((d) => { if (alive) setItems(d.items) }).catch(() => alive && setItems([])).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [open, type, dq])

  const label = t(`followups.related_types.${type}`)
  return (
    <div className="field" ref={ref}>
      <label className="label">{label}{required && <span className="req">*</span>}</label>
      {value ? (
        <div className={`related-chosen ${error ? 'invalid' : ''}`}>
          <div className="grow truncate"><strong>{value.name}</strong>
            <span className="xs muted">{[value.ref, value.mobile].filter(Boolean).join(' · ')}</span></div>
          <button type="button" className="icon-btn sm" aria-label={t('actions.clear')} onClick={() => { onChange(null); setOpen(true) }}><X /></button>
        </div>
      ) : (
        <div className="related-search">
          <div className="input-group"><Search />
            <input className={`input ${error ? 'invalid' : ''}`} value={q} placeholder={t('followups.search_related', { type: label })}
              onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true) }} aria-invalid={!!error} />
          </div>
          {open && (
            <div className="dropdown-menu related-menu">
              {loading && items.length === 0 ? <div className="xs muted" style={{ padding: 10 }}>{t('common.loading')}</div>
                : items.length === 0 ? <div className="xs muted" style={{ padding: 10 }}>{t('followups.no_matches')}</div>
                  : items.map((it) => (
                    <button type="button" key={it.id} className="dropdown-item related-option" onClick={() => { onChange(it); setOpen(false); setQ('') }}>
                      <span className="grow truncate"><strong>{it.name}</strong><span className="xs muted">{[it.ref, it.mobile, it.extra].filter(Boolean).join(' · ')}</span></span>
                    </button>
                  ))}
            </div>
          )}
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
