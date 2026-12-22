import { useEffect, useRef } from 'react'

/** Run `fn` whenever one of the window events fires (e.g. 'deals:changed'), so lists refresh without a reload. */
export default function useWindowEvent(names, fn) {
  const ref = useRef(fn)
  ref.current = fn
  const key = [].concat(names).join(',')
  useEffect(() => {
    const h = () => ref.current()
    const list = key.split(',')
    list.forEach((n) => window.addEventListener(n, h))
    return () => list.forEach((n) => window.removeEventListener(n, h))
  }, [key])
}
