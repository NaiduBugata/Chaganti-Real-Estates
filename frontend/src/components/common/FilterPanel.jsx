import { useEffect } from 'react'
import { Funnel, RotateCcw, X } from '../ui/icons'
import FormInput from '../forms/FormInput'
import SelectInput from '../forms/SelectInput'
import DirectionPicker from '../forms/DirectionPicker'
import { useTranslation } from 'react-i18next'

/**
 * Advanced filters in a side drawer. fields: [{ name, label, type: 'select'|'text'|'number'|'date'|'directions', options }]
 * 'directions' keeps a comma-separated list of facing ids (any of them matches). Values apply as they change.
 */
export default function FilterPanel({ open, onClose, fields, values, onChange, onClear, onReset }) {
  const { t } = useTranslation()
  const set = (name, v) => onChange({ ...values, [name]: v })
  useEffect(() => {
    if (!open) return undefined
    const k = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={t('filters.advanced')}>
        <div className="drawer-head">
          <h3><span className="section-ico"><Funnel weight="duotone" /></span>{t('filters.advanced')}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('actions.close')}><X /></button>
        </div>
        <div className="drawer-body">
          {fields.map((f) => f.type === 'directions'
            ? <DirectionPicker key={f.name} label={f.label} extra={null} value={(values[f.name] || '').split(',').filter(Boolean)} onChange={(x) => set(f.name, x.join(','))} />
            : f.type === 'select'
            ? <SelectInput key={f.name} label={f.label} options={f.options} placeholder={f.placeholder || t('common.any')} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
            : <FormInput key={f.name} label={f.label} type={f.type || 'text'} min={f.type === 'number' ? 0 : undefined} step={f.type === 'number' ? 'any' : undefined}
                placeholder={f.placeholder} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />)}
        </div>
        <div className="drawer-foot">
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}><X /> {t('filters.clear')}</button>
            {onReset && <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}><RotateCcw /> {t('filters.reset')}</button>}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>{t('filters.apply')}</button>
        </div>
      </aside>
    </>
  )
}

/** Active filters as removable chips. Shows the field label and a readable value. */
export function FilterChips({ fields, values, onChange, onClear }) {
  const { t } = useTranslation()
  const active = fields.filter((f) => values[f.name] !== '' && values[f.name] != null)
  if (!active.length) return null
  const show = (f) => {
    const v = values[f.name]
    if (f.type === 'select') return (f.options || []).find((o) => String(o.value) === String(v))?.label ?? v
    if (f.type === 'directions') return v.split(',').map((d) => t(`enums.facings.${d}`, { defaultValue: d })).join(', ')
    return v
  }
  return (
    <div className="filter-chips">
      {active.map((f) => (
        <span key={f.name} className="chip"><span className="muted-in-chip">{f.label}:</span> {show(f)}
          <button type="button" onClick={() => onChange({ ...values, [f.name]: '' })} aria-label={`${t('actions.remove')} ${f.label}`}><X /></button>
        </span>
      ))}
      <button type="button" className="btn btn-ghost btn-xs" onClick={onClear}>{t('filters.clear_all')}</button>
    </div>
  )
}
