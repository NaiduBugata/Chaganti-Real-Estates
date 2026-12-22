export default function Checkbox({ label, error, className = '', ref, ...props }) {
  return (
    <div className={`field ${className}`}>
      <label className="checkbox"><input type="checkbox" ref={ref} {...props} /><span>{label}</span></label>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

