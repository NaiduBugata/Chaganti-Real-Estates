import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { usePageHeaderSlots } from '../../context/PageHeaderContext'
import useMediaQuery from '../../hooks/useMediaQuery'

/**
 * Declares the current page's title, optional compact metadata (e.g. a record count) and actions.
 * Inside the agent/admin layouts they are shown in the shared top header, next to the sidebar toggle and
 * Back button; on narrow screens the actions sit in a slim bar at the top of the content instead.
 * `crumbs` is accepted for compatibility but no longer shown (Back + the sidebar cover navigation).
 */
export default function PageHeader({ title, description, actions, back = true, backTo }) {
  const ctx = usePageHeaderSlots()
  const narrow = useMediaQuery('(max-width: 1100px)')
  const setBackTo = ctx?.setBackTo
  const setHideBack = ctx?.setHideBack
  useEffect(() => {
    if (!setBackTo) return undefined
    setBackTo(backTo || null)
    setHideBack(!back)
    return () => { setBackTo(null); setHideBack(false) }
  }, [backTo, back, setBackTo, setHideBack])

  if (!ctx) {
    // Outside the portal layouts: plain inline heading.
    return <div className="page-head"><h2 className="truncate">{title}</h2>{actions && <div className="row wrap page-actions">{actions}</div>}</div>
  }
  const meta = description ? <span className="hdr-meta truncate">{description}</span> : null
  return (
    <>
      {ctx.slots.title && createPortal(<><h1 className="hdr-title truncate">{title}</h1>{!narrow && meta}</>, ctx.slots.title)}
      {actions && !narrow && ctx.slots.actions && createPortal(actions, ctx.slots.actions)}
      {narrow && (meta || actions) && <div className="page-bar">{meta}{actions && <div className="row wrap page-actions">{actions}</div>}</div>}
    </>
  )
}

