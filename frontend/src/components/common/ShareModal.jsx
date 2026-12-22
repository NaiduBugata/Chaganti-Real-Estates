import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, Mail, MessageCircle, Printer, Share2, ShieldAlert } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { withTeluguLocation } from '../../utils/teluguAddress'
import Modal from '../ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useMeta } from '../../context/MetaContext'
import { useToast } from '../../context/ToastContext'
import { fetchBlob } from '../../services/api'
import { buildShareText, defaultSelection, downloadBrochure, printText, shareFields, shareSubject } from '../../utils/share'

/**
 * Editable share preview, generated in the current language. Nothing is sent anywhere automatically:
 * every channel requires the agent's click.
 * kind: 'property' | 'buyer' | 'plan'; data: { property, seller } | { buyer, requirement } | { plan, version }
 */
export default function ShareModal({ open, onClose, kind, data, title, fileUrl, fileName }) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { label } = useMeta()
  const toast = useToast()
  const [sel, setSel] = useState(() => defaultSelection(kind))
  const [text, setText] = useState('')
  const [edited, setEdited] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const lang = i18n.language
  // In Telugu, the location fields are converted to Telugu for the shared text (the record is never changed).
  const [teData, setTeData] = useState({ data: null, guessed: [], failed: false })
  useEffect(() => {
    if (!open || lang !== 'te' || !data || kind === 'plan') { setTeData({ data: null, guessed: [], failed: false }); return undefined }
    let cancelled = false
    const key = kind === 'property' ? 'property' : 'requirement'
    withTeluguLocation(data[key])
      .then(({ value, guessed }) => { if (!cancelled) setTeData({ data: { ...data, [key]: value }, guessed, failed: false }) })
      .catch(() => { if (!cancelled) setTeData({ data: null, guessed: [], failed: true }) })
    return () => { cancelled = true }
  }, [open, lang, data, kind])
  const shareData = lang === 'te' && teData.data ? teData.data : data
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const generated = useMemo(() => (shareData ? buildShareText(kind, shareData, sel, label, user) : ''), [kind, shareData, sel, user, lang])
  const fields = useMemo(() => shareFields(kind), [kind, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (open) { setSel(defaultSelection(kind)); setEdited(false) } }, [open, kind])
  useEffect(() => { if (!edited) setText(generated) }, [generated, edited])

  const toggle = (key) => { setSel((s) => ({ ...s, [key]: !s[key] })); setEdited(false) }
  const sensitiveOn = fields.some((f) => f.sensitive && sel[f.key])
  const subject = shareSubject(kind)

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success(t('share.copied')) }
    catch { toast.error(t('share.clipboard_unavailable')) }
  }
  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  const email = () => { window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}` }
  const canNative = typeof navigator.share === 'function'
  const native = async () => {
    try {
      const payload = { title: subject, text }
      if (fileUrl && navigator.canShare) {
        const blob = await fetchBlob(fileUrl)
        const file = new File([blob], fileName || 'document', { type: blob.type })
        if (navigator.canShare({ files: [file] })) payload.files = [file]
      }
      await navigator.share(payload)
    } catch (e) { if (e.name !== 'AbortError') toast.error(t('share.not_completed')) }
  }
  const pdf = async () => {
    setPdfBusy(true)
    try {
      const ref = data?.property?.property_ref || data?.buyer?.buyer_ref || data?.plan?.plan_ref
      await downloadBrochure(kind, shareData, sel, label, ref)
    } catch (e) { toast.error(e.message) } finally { setPdfBusy(false) }
  }
  const print = () => printText(subject, text)

  return (
    <Modal open={open} onClose={onClose} title={title || t('actions.share')} size="lg" footer={<>
      <button className="btn btn-secondary" onClick={copy}><Copy /> {t('share.copy')}</button>
      <button className="btn btn-secondary" onClick={whatsapp}><MessageCircle /> {t('share.whatsapp')}</button>
      <button className="btn btn-secondary" onClick={email}><Mail /> {t('share.email')}</button>
      <button className="btn btn-secondary" onClick={pdf} disabled={pdfBusy}>{pdfBusy ? <span className="spinner" /> : <Download />} {t('share.pdf')}</button>
      <button className="btn btn-secondary" onClick={print}><Printer /> {t('share.print')}</button>
      {canNative && <button className="btn btn-primary" onClick={native}><Share2 /> {t('share.native')}</button>}
    </>}>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(180px, 240px) minmax(0, 1fr)', gap: 20 }}>
        <div className="stack sm">
          <div className="label">{t('share.include')}</div>
          {fields.map((f) => (
            <label key={f.key} className="checkbox small">
              <input type="checkbox" checked={!!sel[f.key]} onChange={() => toggle(f.key)} />
              <span>{f.label}{f.sensitive && <span className="badge badge-warning plain" style={{ marginLeft: 6, padding: '0 6px' }}>{t('share.private')}</span>}</span>
            </label>
          ))}
          {!canNative && <p className="xs muted" style={{ marginTop: 8 }}>{t('share.native_unsupported')}</p>}
        </div>
        <div className="stack sm">
          <div className="row between"><span className="label">{t('share.preview')}</span>{edited && <button className="btn btn-ghost btn-sm" onClick={() => setEdited(false)}>{t('share.reset_text')}</button>}</div>
          {lang === 'te' && teData.failed && <p className="xs text-warning">{t('studio.te_address_failed')}</p>}
          {lang === 'te' && teData.guessed.length > 0 && <p className="xs muted">{t('studio.te_address_check', { words: teData.guessed.join(', ') })}</p>}
          <textarea className="textarea share-preview" value={text} onChange={(e) => { setText(e.target.value); setEdited(true) }} rows={16} />
          {sensitiveOn && <div className="alert alert-warning"><ShieldAlert /><span className="alert-body small">{t('share.private_warning')}</span></div>}
        </div>
      </div>
      <style>{`@media (max-width: 680px){ .modal .grid { grid-template-columns: 1fr !important; } }`}</style>
    </Modal>
  )
}
