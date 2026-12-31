/*
 * Advertisement engine for the mobile app. It bundles the web app's own poster code (frontend/src/studio) unchanged,
 * so the phone draws exactly the same templates. It runs in a hidden WebView only to get a 2D canvas; it never
 * loads the website and makes no network requests: the app passes in the property, the agent and photo data.
 */
import '@fontsource/noto-sans-telugu/400.css'
import '@fontsource/noto-sans-telugu/500.css'
import '@fontsource/noto-sans-telugu/600.css'
import '@fontsource/noto-sans-telugu/700.css'
import i18n from '../../../frontend/src/i18n'
import { templatesFor, renderPoster, SIZES_LIST } from './registry'
import { buildPosterData, agentNumbers } from '../../../frontend/src/studio/data'
import { loadFonts } from '../../../frontend/src/studio/engine'
import { posterPdf } from '../../../frontend/src/studio/pdf'

/** Same caption as the web studio: public property facts and the agent's own contact only. */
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

const post = (msg) => window.ReactNativeWebView?.postMessage(JSON.stringify(msg))
const imageCache = new Map()
async function decode(src) {
  if (imageCache.has(src)) return imageCache.get(src)
  const img = new Image()
  img.src = src
  await img.decode()
  imageCache.set(src, img)
  return img
}

let fontsReady = null
const ready = () => (fontsReady ||= loadFonts().catch(() => {}))

function dataFor(tpl, req) {
  const o = req.opts || {}
  const tt = i18n.getFixedT(req.lang)
  const prop = req.lang === 'te' && req.teProperty ? req.teProperty : req.property
  const numbers = agentNumbers(req.agent)
  return buildPosterData(prop, req.agent, req.lang, {
    location: o.location,
    quotation: o.quotation ?? tt(`studio.quotes.${tpl.id}`),
    subtitle: o.subtitle ?? tt(`studio.subtitles.${tpl.id}`),
    title: o.title, showPrice: o.showPrice, specs: o.specs, cta: o.cta,
    phone: o.phone ?? numbers[0], whatsapp: o.whatsapp === undefined ? numbers[0] : o.whatsapp,
  })
}

async function imgsFor(tpl, req) {
  const photos = req.photos || []
  if (!photos.length || tpl.photoFree) return []
  const o = req.opts || {}
  const mainIdx = photos[o.main] ? o.main : 0
  const secIdx = tpl.image.secondary ? (o.secondary?.length ? o.secondary : photos.map((_, i) => i).filter((i) => i !== mainIdx)).slice(0, tpl.image.secondary) : []
  return Promise.all([mainIdx, ...secIdx].filter((i) => photos[i]).map((i) => decode(photos[i])))
}

const canvas = document.createElement('canvas')

async function render(req) {
  await ready()
  const tpl = templatesFor(req.category).find((x) => x.id === req.tplId)
  if (!tpl) throw new Error('template')
  const o = req.opts || {}
  const data = dataFor(tpl, req)
  renderPoster(canvas, tpl, data, await imgsFor(tpl, req), { size: o.size || 'portrait', variant: o.variant, crop: o.crop })
  const format = req.format || 'preview'
  let image
  if (format === 'png') image = canvas.toDataURL('image/png')
  else if (format === 'pdf') {
    const jpg = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.95))
    const pdf = await posterPdf(jpg, canvas.width, canvas.height)
    image = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(pdf) })
  } else image = canvas.toDataURL('image/jpeg', format === 'jpeg' ? 0.95 : 0.85)
  return {
    image, width: canvas.width, height: canvas.height, caption: describe(data),
    specs: data.all_specs.map((s) => ({ key: s.key, label: s.label, value: s.value })),
    fields: { title: data.property_title, subtitle: data.subtitle, quotation: data.quotation, location: data.location },
    numbers: agentNumbers(req.agent),
  }
}

async function thumbs(req) {
  await ready()
  const small = document.createElement('canvas')
  const out = {}
  for (const tpl of templatesFor(req.category)) {
    const c = document.createElement('canvas')
    renderPoster(c, tpl, dataFor(tpl, req), await imgsFor(tpl, req), { size: 'portrait' })
    small.width = 270; small.height = Math.round((270 * c.height) / c.width)
    small.getContext('2d').drawImage(c, 0, 0, small.width, small.height)
    out[tpl.id] = small.toDataURL('image/jpeg', 0.8)
  }
  return out
}

window.__creAds = async (msg) => {
  try {
    if (msg.type === 'templates') post({ id: msg.id, ok: true, result: { templates: templatesFor(msg.category), sizes: SIZES_LIST } })
    else if (msg.type === 'render') post({ id: msg.id, ok: true, result: await render(msg) })
    else if (msg.type === 'thumbs') post({ id: msg.id, ok: true, result: await thumbs(msg) })
  } catch (e) {
    post({ id: msg.id, ok: false, error: String(e?.message || e) })
  }
}
ready().then(() => post({ type: 'ready' }))
