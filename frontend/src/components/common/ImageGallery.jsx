import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Repeat, Star, Trash2, X } from '../ui/icons'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

/** Grid gallery with full-screen lightbox; optional set-primary / replace / delete actions. */
export default function ImageGallery({ items, onSetPrimary, onDelete, onReplace }) {
  const [index, setIndex] = useState(null)
  const replaceRef = useRef(null)
  const [replaceTarget, setReplaceTarget] = useState(null)
  const { t } = useTranslation()
  const open = index !== null
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setIndex(null)
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % items.length)
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + items.length) % items.length)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, items.length])
  if (!items.length) return null
  return (
    <>
      <div className="gallery">
        {items.map((m, i) => (
          <div key={m.id} className="gallery-item">
            <img src={m.url} alt={m.filename} loading="lazy" onClick={() => setIndex(i)} />
            {m.is_primary && <span className="badge badge-primary plain primary-flag"><Star size={12} /> {t('media.primary')}</span>}
            {(onSetPrimary || onDelete || onReplace) && (
              <div className="g-actions">
                {onSetPrimary && !m.is_primary && <button className="icon-btn sm" title={t('media.set_primary')} aria-label={t('media.set_primary')} onClick={() => onSetPrimary(m)}><Star /></button>}
                {onReplace && <button className="icon-btn sm" title={t('media.replace')} aria-label={t('media.replace')} onClick={() => { setReplaceTarget(m); replaceRef.current?.click() }}><Repeat /></button>}
                {onDelete && <button className="icon-btn sm danger" title={t('media.remove')} aria-label={t('media.remove')} onClick={() => onDelete(m)}><Trash2 /></button>}
              </div>
            )}
          </div>
        ))}
      </div>
      <input ref={replaceRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f && replaceTarget) onReplace(replaceTarget, f) }} />
      {open && createPortal(
        <div className="lightbox" onClick={(e) => { if (e.target === e.currentTarget) setIndex(null) }}>
          <button className="icon-btn" style={{ top: 16, right: 16 }} onClick={() => setIndex(null)} aria-label={t('actions.close')}><X /></button>
          {items.length > 1 && <button className="icon-btn" style={{ left: 16 }} onClick={() => setIndex((index - 1 + items.length) % items.length)} aria-label={t('pagination.previous')}><ChevronLeft /></button>}
          <img src={items[index].url} alt={items[index].filename} />
          {items.length > 1 && <button className="icon-btn" style={{ right: 16 }} onClick={() => setIndex((index + 1) % items.length)} aria-label={t('pagination.next')}><ChevronRight /></button>}
          <div style={{ position: 'absolute', bottom: 18, color: '#fff', fontSize: 13, opacity: 0.8 }}>{index + 1} / {items.length}</div>
        </div>, document.body)}
    </>
  )
}
