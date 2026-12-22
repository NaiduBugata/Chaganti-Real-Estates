/** Map API validation errors onto react-hook-form fields; returns a general message for the rest. */
export function applyServerErrors(err, setError, known = []) {
  const fields = err?.fieldErrors?.() || {}
  let general = null
  for (const [field, message] of Object.entries(fields)) {
    if (field && (known.length === 0 || known.includes(field))) setError(field, { type: 'server', message })
    else general = general || message
  }
  if (!Object.keys(fields).length) general = err?.message
  return general
}
