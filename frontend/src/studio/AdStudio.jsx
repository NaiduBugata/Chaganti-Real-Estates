import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Copy, Download, ImageOff, MessageCircle, RotateCcw, Share2 } from '../components/ui/icons'
import { useTranslation } from 'react-i18next'
import Modal from '../components/ui/Modal'
import { useToast } from '../context/ToastContext'
import { api, apiBase, fetchBlob } from '../services/api'
import { saveBlob } from '../utils/share'
import { withTeluguLocation } from '../utils/teluguAddress'
import { displayPhone } from '../utils/phone'
import { loadFonts } from './engine'
import { agentNumbers, buildPosterData } from './data'
import { posterPdf } from './pdf'
import { renderPoster, templatesFor } from './templates'

/**
 * Advertisement Studio. Loads one of the agent's own properties, its own photographs and the agent's own profile,
 * renders the category's templates as real thumbnails, and opens a live editor. Edits stay in this window and
 * never change the property record. The poster is a single image; sharing hands it to the device's share sheet
 * (or downloads it), and the agent chooses the chat and sends it themselves.
 */
const CTAS = ['call_now', 'site_visit', 'contact_us']
const SIZES = ['portrait', 'tall', 'square', 'story']
const FORMATS = ['png', 'jpeg', 'pdf']

/** Plain-text description for chats: public property facts and the agent's own contact only (built from poster data). */
function describe(d) {
  const lines = [d.property_type + (d.property_id ? ` · ${d.property_id}` : '')]
  if (d.property_title && d.property_title !== d.property_id) lines.push(d.property_title)
  if (d.project_name) lines.push(d.project_name)
  if (d.location) lines.push(`📍 ${d.location}`)
  if (d.price) lines.push(`${d.labels.price}: ${d.price}${d.price_note ? ` (${d.price_note})` : ''}`)
  d.specs.forEach((s) => { if (s.key !== 'negotiable') lines.push(`• ${s.label}: ${s.value}`) })
  if (d.approval_status) lines.push(`• ${d.labels.approval}: ${d.approval_status}`)
  if (d.highlights) lines.push('', d.highlights)
  const contact = [d.agent_name, d.phone && `📞 ${d.labels.call}: ${d.phone}`, d.whatsapp && d.whatsapp !== d.phone && `${d.labels.whatsapp}: ${d.whatsapp}`].filter(Boolean)
  if (contact.length) lines.push('', ...contact)
  lines.push(d.company_name)
  return lines.join('\n')
}

async function loadImage(blob) {
  const url = URL.createObjectURL(blob)
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}

export default function AdStudio({ open, onClose, propertyId }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [state, setState] = useState(null) // { property, agent, photos: [{id, img, name}] }
  const [error, setError] = useState('')
  const [tplId, setTplId] = useState(null)
  const [thumbs, setThumbs] = useState({})
  const [o, setO] = useState({})
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null)
  const [filter, setFilter] = useState('all')
  const canvasRef = useRef(null)
  // Telugu copy of the property's location fields (the record itself is never changed)
  const [te, setTe] = useState({ property: null, guessed: [], failed: false })

  const reset = (lang) => ({
    lang, size: 'portrait', variant: null, main: 0, secondary: [], crop: { zoom: 1, ox: 0, oy: 0 },
    title: undefined, subtitle: undefined, quotation: undefined, location: undefined, showPrice: true, specs: {}, phone: undefined, whatsapp: undefined, cta: 'call_now', format: 'png',
  })

  useEffect(() => {
    if (!open || !propertyId) return undefined
    let cancelled = false
    setState(null); setError(''); setTplId(null); setThumbs({}); setNotice(null)
    setO(reset(i18n.language === 'te' ? 'te' : 'en'))
    ;(async () => {
      try {
        const [pr, me] = await Promise.all([api.get(`/properties/${propertyId}`), api.get('/agent/me'), loadFonts()])
        // Only this property's own photographs, through the agent- and property-checked endpoint.
        const media = (pr.media || []).filter((m) => m.kind === 'photo' || m.kind === 'location_photo')
          .sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary))
        const photos = []
        for (const m of media) {
          try { photos.push({ id: m.id, name: m.filename, img: await loadImage(await fetchBlob(`${apiBase}/properties/${propertyId}/media/${m.id}/file`)) }) } catch { /* unreadable file: skipped */ }
        }
        if (!cancelled) { setState({ property: pr.property, agent: me, photos }); setFilter(photos.length ? 'all' : 'no_photos') }
      } catch (e) { if (!cancelled) { toast.error(e); onClose() } }
    })()
    return () => { cancelled = true }
  }, [open, propertyId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!state?.property) return undefined
    let cancelled = false
    setTe({ property: null, guessed: [], failed: false })
    withTeluguLocation(state.property)
      .then(({ value, guessed }) => { if (!cancelled) setTe({ property: value, guessed, failed: false }) })
      .catch(() => { if (!cancelled) setTe({ property: null, guessed: [], failed: true }) })
    return () => { cancelled = true }
  }, [state?.property])

  const templates = useMemo(() => (state ? templatesFor(state.property.category) : []), [state])
  const noPhotos = !!state && !state.photos.length
  // Without photos: the image-free designs lead the gallery (recommended); they stay selectable with photos too.
  const gallery = useMemo(() => {
    const list = filter === 'no_photos' ? templates.filter((x) => x.photoFree) : templates
    return noPhotos ? [...list.filter((x) => x.photoFree), ...list.filter((x) => !x.photoFree)] : list
  }, [templates, filter, noPhotos])
  const numbers = useMemo(() => agentNumbers(state?.agent), [state])

  const dataFor = useCallback((tpl, opts) => {
    const tt = i18n.getFixedT(opts.lang)
    const prop = opts.lang === 'te' && te.property ? te.property : state.property
    return buildPosterData(prop, state.agent, opts.lang, {
      location: opts.location,
      quotation: opts.quotation ?? tt(`studio.quotes.${tpl.id}`),
      subtitle: opts.subtitle ?? tt(`studio.subtitles.${tpl.id}`),
      title: opts.title, showPrice: opts.showPrice, specs: opts.specs, cta: opts.cta,
      phone: opts.phone ?? numbers[0], whatsapp: opts.whatsapp === undefined ? numbers[0] : opts.whatsapp,
    })
  }, [state, numbers, i18n, te.property])
  const imgsFor = useCallback((tpl, opts) => {
    if (!state?.photos.length || tpl.photoFree) return []
    const main = state.photos[opts.main]?.img || state.photos[0].img
    const sec = tpl.image.secondary ? (opts.secondary.length ? opts.secondary : state.photos.map((_, i) => i).filter((i) => i !== opts.main))
      .slice(0, tpl.image.secondary).map((i) => state.photos[i]?.img).filter(Boolean) : []
    return [main, ...sec]
  }, [state])

  // Populated thumbnails of every template for this category.
  useEffect(() => {
    if (!state || tplId) return
    const out = {}
    const c = document.createElement('canvas')
    const small = document.createElement('canvas')
    for (const tpl of templates) {
      renderPoster(c, tpl, dataFor(tpl, o), imgsFor(tpl, o), { size: 'portrait' })
      small.width = 324; small.height = 405
      small.getContext('2d').drawImage(c, 0, 0, 324, 405)
      out[tpl.id] = small.toDataURL('image/jpeg', 0.85)
    }
    setThumbs(out)
  }, [state, templates, tplId, o.lang, te.property]) // eslint-disable-line react-hooks/exhaustive-deps

  const tpl = templates.find((x) => x.id === tplId)
  const data = useMemo(() => (tpl ? dataFor(tpl, o) : null), [tpl, o, dataFor])
  useEffect(() => {
    if (!tpl || !canvasRef.current) return
    const id = requestAnimationFrame(() => renderPoster(canvasRef.current, tpl, data, imgsFor(tpl, o), { size: o.size, variant: o.variant, crop: o.crop }))
    return () => cancelAnimationFrame(id)
  }, [tpl, data, o, imgsFor])
  useEffect(() => { setNotice(null) }, [o, tplId])

  const set = (patch) => setO((s) => ({ ...s, ...patch }))
  const ref = state?.property.property_ref || 'property'
  const fileFor = async (format = o.format) => {
    await loadFonts()
    renderPoster(canvasRef.current, tpl, data, imgsFor(tpl, o), { size: o.size, variant: o.variant, crop: o.crop })
    const base = `${ref}-${tpl.id}-${o.size}`
    if (format === 'pdf') {
      const jpg = await new Promise((res) => canvasRef.current.toBlob(res, 'image/jpeg', 0.95))
      return new File([await posterPdf(jpg, canvasRef.current.width, canvasRef.current.height)], `${base}.pdf`, { type: 'application/pdf' })
    }
    const type = format === 'jpeg' ? 'image/jpeg' : 'image/png'
    const blob = await new Promise((res) => canvasRef.current.toBlob(res, type, 0.93))
    return new File([blob], `${base}.${format === 'jpeg' ? 'jpg' : 'png'}`, { type })
  }
  const download = async (format) => {
    setBusy(format)
    try { const f = await fileFor(format); saveBlob(f, f.name); setNotice({ kind: 'saved', name: f.name }) } finally { setBusy('') }
  }
  /** Device share sheet with the image file; where files can't be shared, download it for WhatsApp Web. */
  const share = async (whatsapp) => {
    setBusy(whatsapp ? 'wa' : 'share')
    try {
      const f = await fileFor(o.format === 'pdf' ? 'png' : o.format)
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: data.property_title || data.property_type, text: describe(data) }); setNotice({ kind: 'handed' }) } catch (e) { if (e?.name !== 'AbortError') setNotice({ kind: 'failed' }) }
        return
      }
      saveBlob(f, f.name)
      setNotice({ kind: whatsapp ? 'whatsapp_web' : 'no_share', name: f.name })
    } finally { setBusy('') }
  }

  const copyText = async () => {
    try { await navigator.clipboard.writeText(describe(data)); toast.success(t('studio.copied')) } catch { toast.error(t('studio.copy_failed')) }
  }

  const title = state ? t('studio.title', { ref }) : t('studio.loading')
  return (
    <Modal open={open} onClose={onClose} title={title} size="xl studio-modal" closeOnBackdrop={false}>
      {!state ? <div className="studio-loading"><span className="spinner lg" /><span className="muted">{t('studio.preparing')}</span></div>
        : !tpl ? (
          <div className="stack">
            <div className="row between wrap">
              <p className="small muted" style={{ margin: 0 }}>{t('studio.choose_template', { category: t(`enums.property_categories.${state.property.category}`) })}</p>
              <div className="segmented" role="group" aria-label={t('studio.language')}>
                {['en', 'te'].map((l) => <button key={l} type="button" className={o.lang === l ? 'active' : ''} onClick={() => set({ lang: l, quotation: undefined, subtitle: undefined, location: undefined })}>{l === 'en' ? 'English' : 'తెలుగు'}</button>)}
              </div>
            </div>
            {noPhotos && <div className="alert alert-info"><ImageOff /><div className="alert-body">{t('studio.no_photos_recommend')}</div></div>}
            <div className="segmented" role="group" aria-label={t('studio.filter_label')}>
              {['all', 'no_photos'].map((f) => <button key={f} type="button" className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{t(`studio.filter.${f}`)}</button>)}
            </div>
            <div className="studio-gallery">
              {gallery.map((x) => (
                <button key={x.id} type="button" className="studio-thumb" onClick={() => { setTplId(x.id); set({ variant: x.variants[0], ...(x.diagram ? { size: 'tall' } : {}) }) }}>
                  {thumbs[x.id] ? <img src={thumbs[x.id]} alt="" /> : <span className="skeleton" style={{ display: 'block', aspectRatio: '4 / 5' }} />}
                  <span className="studio-thumb-name"><strong>{x.name}</strong>{x.photoFree && noPhotos ? <span className="badge badge-success plain xs">{t('studio.recommended')}</span> : <span className="xs muted mono">{x.id}</span>}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="studio-editor">
            <div className="studio-preview">
              <canvas ref={canvasRef} className={`studio-canvas ${o.size}`} aria-label={t('studio.preview')} />
            </div>
            <div className="studio-controls">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTplId(null)}><ArrowLeft /> {t('studio.all_templates')}</button>
              <section>
                <h4>{t('studio.template')}</h4>
                <select className="select" value={tplId} onChange={(e) => { const nx = templates.find((x) => x.id === e.target.value); setTplId(nx.id); set({ variant: nx.variants[0], quotation: undefined, subtitle: undefined, ...(nx.diagram ? { size: 'tall' } : {}) }) }}>
                  {templates.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}
                </select>
                {tpl.variants.length > 1 && <div className="segmented">{tpl.variants.map((v) => <button key={v} type="button" className={(o.variant || tpl.variants[0]) === v ? 'active' : ''} onClick={() => set({ variant: v })}><span className={`swatch sw-${v}`} />{t(`studio.colours.${v}`)}</button>)}</div>}
              </section>
              <section>
                <h4>{t('studio.size_language')}</h4>
                <div className="segmented">{SIZES.map((s) => <button key={s} type="button" className={o.size === s ? 'active' : ''} onClick={() => set({ size: s })}>{t(`studio.sizes.${s}`)}</button>)}</div>
                <div className="segmented">{['en', 'te'].map((l) => <button key={l} type="button" className={o.lang === l ? 'active' : ''} onClick={() => set({ lang: l, quotation: undefined, subtitle: undefined, location: undefined })}>{l === 'en' ? 'English' : 'తెలుగు'}</button>)}</div>
              </section>
              <section>
                <h4>{t('studio.photo')}</h4>
                {tpl.photoFree ? <p className="xs muted">{t('studio.photo_free_note')}</p> : state.photos.length ? <>
                  <div className="studio-photos">
                    {state.photos.map((p, i) => (
                      <button key={p.id} type="button" className={`studio-photo ${o.main === i ? 'on' : ''}`} onClick={() => set({ main: i, crop: { zoom: 1, ox: 0, oy: 0 }, secondary: o.secondary.filter((x) => x !== i) })} title={p.name} aria-pressed={o.main === i}>
                        <img src={p.img.src} alt="" />
                      </button>
                    ))}
                  </div>
                  {tpl.image.secondary > 0 && state.photos.length > 1 && (
                    <div className="stack sm">
                      <span className="xs muted">{t('studio.secondary', { count: tpl.image.secondary })}</span>
                      <div className="studio-photos">
                        {state.photos.map((p, i) => i !== o.main && (
                          <label key={p.id} className={`studio-photo sm ${o.secondary.includes(i) ? 'on' : ''}`}>
                            <input type="checkbox" hidden checked={o.secondary.includes(i)} onChange={() => set({ secondary: o.secondary.includes(i) ? o.secondary.filter((x) => x !== i) : [...o.secondary, i].slice(-tpl.image.secondary) })} />
                            <img src={p.img.src} alt="" />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="studio-sliders">
                    <label className="xs">{t('studio.zoom')}<input type="range" min="1" max="3" step="0.05" value={o.crop.zoom} onChange={(e) => set({ crop: { ...o.crop, zoom: Number(e.target.value) } })} /></label>
                    <label className="xs">{t('studio.move_x')}<input type="range" min="-1" max="1" step="0.02" value={o.crop.ox} onChange={(e) => set({ crop: { ...o.crop, ox: Number(e.target.value) } })} /></label>
                    <label className="xs">{t('studio.move_y')}<input type="range" min="-1" max="1" step="0.02" value={o.crop.oy} onChange={(e) => set({ crop: { ...o.crop, oy: Number(e.target.value) } })} /></label>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => set({ crop: { zoom: 1, ox: 0, oy: 0 } })}><RotateCcw /> {t('studio.reset_crop')}</button>
                  </div>
                </> : <p className="xs muted">{t('studio.no_photos')}</p>}
              </section>
              <section>
                <h4>{t('studio.text')}</h4>
                <label className="field"><span className="label">{t('studio.title_label')}</span><input className="input" maxLength={90} value={o.title ?? data.property_title} onChange={(e) => set({ title: e.target.value })} /></label>
                {!tpl.photoFree && <label className="field"><span className="label">{t('studio.subtitle_label')}</span><input className="input" maxLength={90} value={o.subtitle ?? data.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></label>}
                {!tpl.photoFree && <label className="field"><span className="label">{t('studio.quote_label')}</span><textarea className="textarea" rows={2} maxLength={120} value={o.quotation ?? data.quotation} onChange={(e) => set({ quotation: e.target.value })} /></label>}
                {data.location !== undefined && <label className="field"><span className="label">{t('studio.location_label')}</span><input className="input" maxLength={160} value={o.location ?? data.location} onChange={(e) => set({ location: e.target.value })} /></label>}
                {o.lang === 'te' && te.failed && <p className="xs text-warning">{t('studio.te_address_failed')}</p>}
                {o.lang === 'te' && !te.failed && te.guessed.length > 0 && o.location === undefined && <p className="xs muted">{t('studio.te_address_check', { words: te.guessed.join(', ') })}</p>}
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => set({ title: undefined, subtitle: undefined, quotation: undefined, location: undefined })}><RotateCcw /> {t('studio.reset_text')}</button>
              </section>
              <section>
                <h4>{t('studio.details')}</h4>
                <label className="checkbox switch"><input type="checkbox" checked={o.showPrice} disabled={!state.property.total_price} onChange={() => set({ showPrice: !o.showPrice })} /><span className="small">{t('studio.show_price')}</span></label>
                {data.all_specs.map((s) => (
                  <label key={s.key} className="checkbox"><input type="checkbox" checked={o.specs[s.key] !== false} onChange={() => set({ specs: { ...o.specs, [s.key]: o.specs[s.key] === false } })} />
                    <span className="small">{s.label}: <span className="muted">{s.value}</span></span></label>
                ))}
              </section>
              <section>
                <h4>{t('studio.contact')}</h4>
                <label className="field"><span className="label">{t('studio.phone')}</span>
                  <select className="select" value={o.phone ?? numbers[0] ?? ''} onChange={(e) => set({ phone: e.target.value })}>{numbers.map((n) => <option key={n} value={n}>{displayPhone(n)}</option>)}</select></label>
                <label className="field"><span className="label">{t('studio.whatsapp')}</span>
                  <select className="select" value={o.whatsapp === undefined ? numbers[0] ?? '' : o.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })}>
                    <option value="">{t('studio.whatsapp_none')}</option>{numbers.map((n) => <option key={n} value={n}>{displayPhone(n)}</option>)}</select></label>
                <label className="field"><span className="label">{t('studio.cta_label')}</span>
                  <select className="select" value={o.cta} onChange={(e) => set({ cta: e.target.value })}>{CTAS.map((c) => <option key={c} value={c}>{t(`studio.cta.${c}`)}</option>)}</select></label>
                <p className="xs muted">{t('studio.contact_note')}</p>
              </section>
            </div>
            <div className="studio-actions">
              {notice && <div className={`alert ${notice.kind === 'failed' ? 'alert-danger' : 'alert-info'}`}><div className="alert-body small">
                {t(`studio.notice.${notice.kind}`, { name: notice.name })}
                {notice.kind === 'whatsapp_web' && <> <a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer">{t('studio.open_whatsapp_web')}</a></>}
              </div></div>}
              <div className="row wrap end">
                <div className="segmented" role="group" aria-label={t('studio.format')}>
                  {FORMATS.map((f) => <button key={f} type="button" className={o.format === f ? 'active' : ''} onClick={() => set({ format: f })}>{f.toUpperCase()}</button>)}
                </div>
                <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => download(o.format)}>{busy === 'png' || busy === 'jpeg' ? <span className="spinner" /> : <Download />} {t('studio.download', { format: o.format.toUpperCase() })}</button>
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={copyText}><Copy /> {t('studio.copy_text')}</button>
                <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => share(false)}>{busy === 'share' ? <span className="spinner" /> : <Share2 />} {t('studio.share')}</button>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => share(true)}>{busy === 'wa' ? <span className="spinner" /> : <MessageCircle />} {t('studio.share_whatsapp')}</button>
              </div>
            </div>
          </div>
        )}
      {error && <div className="alert alert-danger">{error}</div>}
    </Modal>
  )
}
