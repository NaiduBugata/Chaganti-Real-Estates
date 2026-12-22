import { useCallback, useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Shared dropdown. Option values are the stable ids stored in MongoDB; labels are display text only.
 * Options with an empty value are dropped and a missing label falls back to the value, so no option is ever blank.
 * With placeholder={null} (a required choice such as a status) the field never shows empty: if the current value
 * is not one of the options (e.g. options arrived after the value was set), the first option is selected and the
 * form is told about it.
 */
export default function SelectInput({ label, error, hint, required, options = [], placeholder, className = '', ref, ...props }) {
  const id = useId()
  const { t } = useTranslation()
  const own = useRef(null)
  const setRef = useCallback((el) => {
    own.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }, [ref])
  const list = options
    .map((o) => (typeof o === 'string' || typeof o === 'number' ? { value: String(o), label: String(o) } : o))
    .filter((o) => o && o.value !== '' && o.value != null)
    .map((o) => ({ value: String(o.value), label: o.label === '' || o.label == null ? String(o.value) : o.label }))
  const keys = list.map((o) => o.value).join('|')

  useLayoutEffect(() => {
    const el = own.current
    if (!el || placeholder !== null || !list.length || props.value !== undefined) return
    if (el.selectedIndex === -1 || !list.some((o) => o.value === el.value)) {
      el.value = list[0].value
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }, [keys, placeholder]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`field ${className}`}>
      {label && <label className="label" htmlFor={id}>{label}{required && <span className="req">*</span>}</label>}
      <select id={id} ref={setRef} className={`select ${error ? 'invalid' : ''}`} aria-invalid={!!error} {...props}>
        {placeholder !== null && <option value="">{placeholder ?? t('common.select')}</option>}
        {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}


