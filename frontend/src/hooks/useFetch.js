import { useCallback, useEffect, useRef, useState } from 'react'

/** Load data with loading/error state; `reload()` re-runs. `deps` controls automatic reloads. */
export default function useFetch(fn, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const load = useCallback(async (silent = false) => {
    const id = ++seq.current
    if (!silent) setLoading(true)
    setError(null)
    try {
      const d = await fnRef.current()
      if (id === seq.current) setData(d)
    } catch (e) {
      if (id === seq.current && e.name !== 'AbortError') setError(e)
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, deps)
  return { data, error, loading, reload: load, setData }
}
