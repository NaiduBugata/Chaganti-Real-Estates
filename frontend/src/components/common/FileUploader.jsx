import { useRef, useState } from 'react'
import { CheckCircle2, FileText, RotateCw, UploadCloud, X } from '../ui/icons'
import { bytes } from '../../utils/format'
import { compressImage } from '../../utils/image'
import { useTranslation } from 'react-i18next'

let uid = 0

/**
 * Drag-and-drop uploader with previews, per-file progress, failure handling and retry.
 * uploadFn(file, onProgress) must return a promise (see services/api.upload).
 */
export default function FileUploader({ accept = 'image/jpeg,image/png,image/webp', multiple = true, maxFiles = 10, maxSizeMB = 10, uploadFn, onUploaded, label, hint, compress = true, disabled }) {
  const inputRef = useRef(null)
  const { t } = useTranslation()
  const [drag, setDrag] = useState(false)
  const [items, setItems] = useState([])
  const update = (id, patch) => setItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const allowed = accept.split(',').map((s) => s.trim())

  const run = async (item) => {
    update(item.id, { status: 'uploading', progress: 0, error: null })
    try {
      const res = await uploadFn(item.file, (p) => update(item.id, { progress: p }))
      update(item.id, { status: 'done', progress: 100 })
      onUploaded?.(res)
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== item.id)), 1500)
    } catch (e) {
      update(item.id, { status: 'error', error: e.message || t('errors.UPLOAD_FAILED') })
    }
  }

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, maxFiles)
    const next = []
    for (const raw of files) {
      const id = ++uid
      if (!allowed.includes(raw.type)) { next.push({ id, file: raw, status: 'error', error: t('errors.UNSUPPORTED_FILE_LOCAL'), progress: 0 }); continue }
      const file = compress && raw.type.startsWith('image/') ? await compressImage(raw) : raw
      if (file.size > maxSizeMB * 1024 * 1024) { next.push({ id, file, status: 'error', error: t('upload.too_large', { limit: maxSizeMB }), progress: 0 }); continue }
      next.push({ id, file, status: 'queued', progress: 0, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null })
    }
    setItems((l) => [...l, ...next])
    for (const it of next) if (it.status === 'queued') await run(it)
  }

  return (
    <div>
      <div className={`dropzone ${drag ? 'drag' : ''}`} role="button" tabIndex={0} aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click() }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled) addFiles(e.dataTransfer.files) }}
        style={disabled ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}>
        <UploadCloud />
        <div style={{ fontWeight: 600 }}>{label || t('upload.drop_here')}</div>
        <div className="small muted">{hint || t('upload.size_hint', { limit: maxSizeMB })}</div>
        <input ref={inputRef} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      </div>
      {items.length > 0 && (
        <div className="upload-list">
          {items.map((it) => (
            <div key={it.id} className="upload-item">
              {it.preview ? <img src={it.preview} alt="" /> : <div className="file-ico"><FileText size={20} /></div>}
              <div className="grow">
                <div className="row between"><span className="small truncate" style={{ fontWeight: 560 }}>{it.file.name}</span><span className="xs muted nowrap">{bytes(it.file.size)}</span></div>
                {it.status === 'error' ? <div className="field-error">{it.error}</div> : <div className="progress"><div style={{ width: `${it.progress}%` }} /></div>}
              </div>
              {it.status === 'done' && <CheckCircle2 className="text-success" size={20} />}
              {it.status === 'error' && it.file && allowed.includes(it.file.type) && <button className="icon-btn sm" onClick={() => run(it)} aria-label={t('actions.retry')}><RotateCw /></button>}
              {it.status !== 'uploading' && <button className="icon-btn sm" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))} aria-label={t('actions.remove')}><X /></button>}
              {it.status === 'uploading' && <span className="xs muted">{it.progress}%</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
