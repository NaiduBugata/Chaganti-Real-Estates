import { useEffect, useRef, useState } from 'react'
import { FileText, ImagePlus, MapPin, Paperclip, Star, X } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { bytes } from '../../utils/format'

const IMAGES = 'image/jpeg,image/png,image/webp'
const DOCS = 'application/pdf,image/jpeg,image/png,image/webp'
let uid = 0
const wrap = (file) => ({ id: ++uid, file, url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null })

/**
 * Media chosen while filling in a new property. Nothing is uploaded here: the parent uploads the files
 * after the property has been saved (the property ID must exist first). value/onChange:
 * { photos: [], cover: id|null, documents: [], location: item|null }
 */
export function emptyMedia() { return { photos: [], cover: null, documents: [], location: null } }

export default function PendingMedia({ value, onChange, showLocation, maxPhotos = 30 }) {
  const { t } = useTranslation()
  const photoIn = useRef(null)
  const docIn = useRef(null)
  const locIn = useRef(null)
  const [warn, setWarn] = useState('')
  const set = (patch) => onChange({ ...value, ...patch })
  useEffect(() => () => [...value.photos, ...value.documents, value.location].forEach((x) => x?.url && URL.revokeObjectURL(x.url)), []) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (files, accept) => Array.from(files || []).filter((f) => {
    const ok = accept.split(',').includes(f.type) && f.size <= 10 * 1024 * 1024
    if (!ok) setWarn(t('media.skipped_file', { name: f.name }))
    return ok
  })
  const addPhotos = (files) => {
    const list = pick(files, IMAGES).slice(0, Math.max(0, maxPhotos - value.photos.length)).map(wrap)
    const photos = [...value.photos, ...list]
    set({ photos, cover: value.cover ?? photos[0]?.id ?? null })
  }
  const removePhoto = (id) => {
    const photos = value.photos.filter((p) => p.id !== id)
    set({ photos, cover: value.cover === id ? photos[0]?.id ?? null : value.cover })
  }

  return (
    <div className="stack">
      {warn && <div className="alert alert-warning small" role="status">{warn}</div>}
      <div className="media-block">
        <div className="row between wrap"><span className="label row"><ImagePlus size={15} /> {t('media.photos')} ({value.photos.length})</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => photoIn.current?.click()}><ImagePlus /> {t('media.add_photos')}</button></div>
        <input ref={photoIn} type="file" hidden multiple accept={IMAGES} onChange={(e) => { setWarn(''); addPhotos(e.target.files); e.target.value = '' }} />
        {value.photos.length ? (
          <div className="pm-grid">
            {value.photos.map((p) => (
              <div key={p.id} className={`pm-photo ${value.cover === p.id ? 'cover' : ''}`}>
                <img src={p.url} alt={p.file.name} />
                <button type="button" className="pm-cover" onClick={() => set({ cover: p.id })} aria-pressed={value.cover === p.id} title={t('media.set_cover')}>
                  <Star /> {value.cover === p.id ? t('media.cover') : t('media.set_cover')}</button>
                <button type="button" className="ad-remove" onClick={() => removePhoto(p.id)} aria-label={t('actions.remove')}><X /></button>
              </div>
            ))}
          </div>
        ) : <p className="xs muted">{t('media.photos_hint')}</p>}
      </div>

      {showLocation && (
        <div className="media-block">
          <div className="row between wrap"><span className="label row"><MapPin size={15} /> {t('media.location_photo')}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => locIn.current?.click()}><MapPin /> {value.location ? t('media.replace_location_photo') : t('media.add_location_photo')}</button></div>
          <input ref={locIn} type="file" hidden accept={IMAGES} onChange={(e) => { setWarn(''); const f = pick(e.target.files, IMAGES)[0]; if (f) set({ location: wrap(f) }); e.target.value = '' }} />
          {value.location ? <div className="pm-grid"><div className="pm-photo"><img src={value.location.url} alt="" /><button type="button" className="ad-remove" onClick={() => set({ location: null })} aria-label={t('actions.remove')}><X /></button></div></div>
            : <p className="xs muted">{t('media.location_photo_hint')}</p>}
        </div>
      )}

      <div className="media-block">
        <div className="row between wrap"><span className="label row"><Paperclip size={15} /> {t('media.documents')} ({value.documents.length})</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => docIn.current?.click()}><Paperclip /> {t('media.add_documents')}</button></div>
        <input ref={docIn} type="file" hidden multiple accept={DOCS} onChange={(e) => { setWarn(''); set({ documents: [...value.documents, ...pick(e.target.files, DOCS).map(wrap)] }); e.target.value = '' }} />
        {value.documents.map((d) => (
          <div key={d.id} className="pm-file"><FileText size={16} /><span className="grow truncate small">{d.file.name}</span><span className="xs muted">{bytes(d.file.size)}</span>
            <button type="button" className="icon-btn sm" onClick={() => set({ documents: value.documents.filter((x) => x.id !== d.id) })} aria-label={t('actions.remove')}><X /></button></div>
        ))}
        {!value.documents.length && <p className="xs muted">{t('media.documents_hint')}</p>}
      </div>
    </div>
  )
}

