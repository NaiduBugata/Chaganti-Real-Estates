import { useTranslation } from 'react-i18next'

export const DIRECTIONS = ['east', 'west', 'north', 'south', 'north_east', 'north_west', 'south_east', 'south_west']

/** Options for a single-direction dropdown: the eight directions plus "Not Specified" (properties) or "Any Facing" (buyers). */
export function directionOptions(t, extra = 'not_specified') {
  return [...DIRECTIONS, extra].filter(Boolean).map((k) => ({ value: k, label: t(`enums.facings.${k}`) }))
}

/** Translated, comma-separated directions, leaving out empty, "not specified" and "any". */
export function directionsText(list, tt) {
  return (list || []).filter((k) => DIRECTIONS.includes(k)).map((k) => tt(`enums.facings.${k}`)).join(', ')
}

/**
 * Multi-select direction chips (stable ids are stored, labels are translated).
 * extra: 'not_specified' for property road facing, 'any' for buyer preferences; it stands alone when chosen.
 */
export default function DirectionPicker({ label, value = [], onChange, extra = 'not_specified', hint, error, required, className = '' }) {
  const { t } = useTranslation()
  const list = Array.isArray(value) ? value : value ? [value] : []
  const toggle = (k) => {
    if (k === extra) return onChange(list.includes(k) ? [] : [k])
    const base = list.filter((x) => x !== extra)
    onChange(base.includes(k) ? base.filter((x) => x !== k) : [...base, k])
  }
  return (
    <div className={`field ${className}`}>
      {label && <span className="label">{label}{required && <span className="req">*</span>}</span>}
      <div className={`dir-picker ${error ? 'invalid' : ''}`} role="group" aria-label={label} aria-invalid={!!error} tabIndex={-1}>
        {[...DIRECTIONS, extra].filter(Boolean).map((k) => (
          <button key={k} type="button" aria-pressed={list.includes(k)} className={`dir-chip ${list.includes(k) ? 'on' : ''} ${k === extra ? 'extra' : ''}`} onClick={() => toggle(k)}>
            {t(`enums.facings.${k}`)}
          </button>
        ))}
      </div>
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}

