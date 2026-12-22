import { useId } from 'react'

export default function TextArea({ label, error, hint, required, className = '', ref, ...props }) {
  const id = useId()
  return (
    <div className={`field ${className}`}>
      {label && <label className="label" htmlFor={id}>{label}{required && <span className="req">*</span>}</label>}
      <textarea id={id} ref={ref} className={`textarea ${error ? 'invalid' : ''}`} aria-invalid={!!error} {...props} />
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}

