import { useRef, useState } from 'react'
import { MoreHorizontal } from './icons'
import { useTranslation } from 'react-i18next'
import useClickOutside from '../../hooks/useClickOutside'

/**
 * Overflow menu for secondary row actions. items: [{ label, icon, onClick, danger, hidden }]
 * Destructive items are placed last, after a separator.
 */
export default function RowMenu({ items }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useClickOutside(ref, () => setOpen(false), open)
  const list = items.filter((i) => !i.hidden)
  const safe = list.filter((i) => !i.danger)
  const danger = list.filter((i) => i.danger)
  const item = (i) => (
    <button type="button" key={i.label} className={`dropdown-item ${i.danger ? 'danger' : ''}`} onClick={() => { setOpen(false); i.onClick() }}>
      {i.icon && <i.icon />}{i.label}
    </button>
  )
  return (
    <div className="dropdown" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="icon-btn sm" aria-haspopup="menu" aria-expanded={open} title={t('common.more')} aria-label={t('common.more')} onClick={() => setOpen((o) => !o)}><MoreHorizontal /></button>
      {open && <div className="dropdown-menu row-menu" role="menu">{safe.map(item)}{danger.length > 0 && safe.length > 0 && <div className="dropdown-sep" />}{danger.map(item)}</div>}
    </div>
  )
}
