import { useId } from 'react'

/** Text-like input. Works with react-hook-form's register() (ref passed as a prop in React 19). */
export default function FormInput({ label, error, hint, required, icon: Icon, className = '', suffix, ref, ...props }) {
  const id = useId()
  const input = <input id={id} ref={ref} className={`input ${error ? 'invalid' : ''}`} aria-invalid={!!error} {...props} />
  return (
    <div className={`field ${className}`}>
      {label && <label className="label" htmlFor={id}>{label}{required && <span className="req">*</span>}</label>}
      {Icon || suffix ? <div className="input-group">{Icon && <Icon />}{input}{suffix && <span className="suffix">{suffix}</span>}</div> : input}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}

