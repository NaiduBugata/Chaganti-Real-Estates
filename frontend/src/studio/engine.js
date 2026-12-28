import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  Bed, BuildingApartment, Buildings, CalendarCheck, Clock, Coins, Compass, FrameCorners, Handshake, Hash, HouseLine, ImageSquare,
  MapPin, MapTrifold, Path, Phone, Plant, Quotes, Ruler, SealCheck, Sparkle, Stack, Storefront, Tag, User, WhatsappLogo,
} from '@phosphor-icons/react'
import '@fontsource/playfair-display/600.css'
import '@fontsource/playfair-display/700.css'
import '@fontsource/playfair-display/400-italic.css'
import '@fontsource/montserrat/400.css'
import '@fontsource/montserrat/500.css'
import '@fontsource/montserrat/600.css'
import '@fontsource/montserrat/700.css'

/**
 * Deterministic poster rendering primitives on a 2D canvas. The preview canvas and the exported file are the
 * same pixels, so a download always matches what the agent saw.
 */

export const PALETTE = {
  emerald: '#062D26', navy: '#071A2E', forest: '#174C3C', gold: '#C99A38', champagne: '#E9D39A', ivory: '#F8F5EC', charcoal: '#121820',
}
export const SIZES = { portrait: [1080, 1350], tall: [1080, 1440], square: [1080, 1080], story: [1080, 1920] }
export const SERIF = '"Playfair Display", "Noto Sans Telugu", Georgia, serif'
export const SANS = 'Montserrat, "Noto Sans Telugu", Arial, sans-serif'
export const font = (weight, size, family = SANS, italic = false) => `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${family}`

/** Wait for every face the posters use (Latin and Telugu) before drawing or exporting. */
export async function loadFonts() {
  const faces = [
    font(600, 40, SERIF), font(700, 40, SERIF), font(400, 40, SERIF, true),
    font(400, 30), font(500, 30), font(600, 30), font(700, 30),
  ]
  await Promise.all(faces.map((f) => document.fonts.load(f, 'Aa₹0')))
  await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 30px "Noto Sans Telugu"`, 'తెలుగు')))
  await document.fonts.ready
}

/* ---------------- icons (Phosphor paths drawn as vectors) ---------------- */
const ICON_COMPONENTS = {
  ruler: Ruler, compass: Compass, frame: FrameCorners, road: Path, hash: Hash, tag: Tag, handshake: Handshake, plant: Plant, bed: Bed,
  stack: Stack, sparkle: Sparkle, seal: SealCheck, coins: Coins, clock: Clock, pin: MapPin, phone: Phone, whatsapp: WhatsappLogo,
  quote: Quotes, user: User, calendar: CalendarCheck, image: ImageSquare,
  open_plot: MapTrifold, agricultural_land: Plant, apartment: BuildingApartment, commercial_building: Storefront, house_villa: HouseLine, buildings: Buildings,
}
const iconCache = new Map()
function iconPaths(name, weight) {
  const key = `${name}:${weight}`
  if (iconCache.has(key)) return iconCache.get(key)
  const C = ICON_COMPONENTS[name] || ICON_COMPONENTS.tag
  const markup = renderToStaticMarkup(createElement(C, { weight, size: 256 }))
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
  const paths = [...doc.querySelectorAll('path')].map((el) => ({ d: new Path2D(el.getAttribute('d')), opacity: Number(el.getAttribute('opacity') ?? 1) }))
  iconCache.set(key, paths)
  return paths
}
export function icon(ctx, name, x, y, size, color, weight = 'regular') {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 256, size / 256)
  ctx.fillStyle = color
  for (const p of iconPaths(name, weight)) { ctx.globalAlpha = p.opacity; ctx.fill(p.d) }
  ctx.restore()
}

/* ---------------- shapes ---------------- */
export function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + k, y); ctx.arcTo(x + w, y, x + w, y + h, k); ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k); ctx.arcTo(x, y, x + w, y, k); ctx.closePath()
}
export function shapePath(ctx, shape, b) {
  const { x, y, w, h } = b
  ctx.beginPath()
  if (shape === 'arch') {
    const r = w / 2
    ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath()
  } else if (shape === 'circle') {
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2)
  } else if (shape === 'diagonal') {
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h * 0.84); ctx.lineTo(x, y + h); ctx.closePath()
  } else if (shape === 'slant') {
    ctx.moveTo(x + w * 0.12, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath()
  } else if (shape === 'round') {
    rr(ctx, x, y, w, h, Math.min(w, h) * 0.08)
  } else if (shape === 'pill') {
    rr(ctx, x, y, w, h, Math.min(w, h) / 2)
  } else if (shape === 'leaf') {
    const k = Math.min(w, h) * 0.22
    ctx.moveTo(x + k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - k); ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h)
    ctx.lineTo(x, y + h); ctx.lineTo(x, y + k); ctx.quadraticCurveTo(x, y, x + k, y); ctx.closePath()
  } else {
    ctx.rect(x, y, w, h)
  }
}

export function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([o, c]) => g.addColorStop(o, c))
  return g
}
export const gold = (ctx, x, y, w, h) => linear(ctx, x, y, x + w, y + h, [[0, '#9C7425'], [0.35, PALETTE.gold], [0.6, PALETTE.champagne], [1, '#B88A2E']])

/* ---------------- text ---------------- */
function breakWord(ctx, word, maxW) {
  const out = []
  let cur = ''
  for (const ch of Array.from(word)) {
    if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}
export function wrap(ctx, text, maxW) {
  const lines = []
  for (const para of String(text).split('\n')) {
    let line = ''
    for (const raw of para.split(/\s+/).filter(Boolean)) {
      const parts = ctx.measureText(raw).width > maxW ? breakWord(ctx, raw, maxW) : [raw]
      for (const w of parts) {
        const test = line ? `${line} ${w}` : w
        if (ctx.measureText(test).width <= maxW || !line) line = test
        else { lines.push(line); line = w }
      }
    }
    if (line) lines.push(line)
  }
  return lines
}
/** Largest size between min and max at which text fits maxW × maxLines (and maxH); the last line is shortened if needed. */
export function fit(ctx, text, { weight = 400, family = SANS, italic = false, max, min, maxW, maxLines = 1, maxH = Infinity, lh = 1.18, ls = 0 }) {
  if (!text) return { lines: [], size: 0, height: 0 }
  if (/[\u0C00-\u0C7F]/.test(text)) ls = 0 // letter spacing breaks Telugu conjuncts
  let size = max
  for (; size >= min; size -= 2) {
    ctx.font = font(weight, size, family, italic)
    setLs(ctx, ls * size)
    const lines = wrap(ctx, text, maxW)
    const wordsFit = String(text).split(/\s+/).every((w) => ctx.measureText(w).width <= maxW)
    if (wordsFit && lines.length <= maxLines && lines.length * size * lh <= maxH) return { lines, size, height: lines.length * size * lh, weight, family, italic, lh, ls }
  }
  size = min
  ctx.font = font(weight, size, family, italic)
  setLs(ctx, ls * size)
  let lines = wrap(ctx, text, maxW)
  const room = Math.max(1, Math.min(maxLines, Math.floor(maxH / (size * lh))))
  if (lines.length > room) {
    lines = lines.slice(0, room)
    let last = lines[room - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
    lines[room - 1] = `${last.trimEnd()}…`
  }
  return { lines, size, height: lines.length * size * lh, weight, family, italic, lh, ls }
}
function setLs(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px` }
/** Draw fitted text; y is the top of the first line. Returns the bottom y. */
export function draw(ctx, f, x, y, { color, align = 'left', shadow } = {}) {
  if (!f.lines?.length) return y
  ctx.save()
  ctx.font = font(f.weight, f.size, f.family, f.italic)
  setLs(ctx, (f.ls || 0) * f.size)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  if (shadow) { ctx.shadowColor = shadow; ctx.shadowBlur = f.size * 0.4; ctx.shadowOffsetY = 2 }
  f.lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * f.size * f.lh))
  ctx.restore()
  return y + f.height
}
export function text(ctx, str, x, y, opts) {
  const f = fit(ctx, str, opts)
  return { f, bottom: draw(ctx, f, x, y, opts) }
}

/* ---------------- photographs ---------------- */
/** Cover-fit an image into a box (no distortion). crop: { zoom 1..3, ox -1..1, oy -1..1 } moves the visible window. */
export function cover(ctx, img, b, crop = {}) {
  const zoom = Math.max(1, crop.zoom || 1)
  const s = Math.max(b.w / img.width, b.h / img.height) * zoom
  const dw = img.width * s
  const dh = img.height * s
  const px = b.x - (dw - b.w) * (0.5 + (crop.ox || 0) / 2)
  const py = b.y - (dh - b.h) * (0.5 + (crop.oy || 0) / 2)
  ctx.drawImage(img, px, py, dw, dh)
}

/** Photo in a shape, or a clearly labelled non-photographic panel when the property has no photograph. */
export function photo(ctx, d, img, b, { shape = 'rect', crop, theme, overlay } = {}) {
  ctx.save()
  shapePath(ctx, shape, b)
  ctx.clip()
  if (img) {
    cover(ctx, img, b, crop)
    if (overlay) { ctx.fillStyle = overlay(ctx, b); ctx.fillRect(b.x, b.y, b.w, b.h) }
  } else {
    ctx.fillStyle = linear(ctx, b.x, b.y, b.x + b.w, b.y + b.h, [[0, theme.dark], [1, theme.panel || PALETTE.forest]])
    ctx.fillRect(b.x, b.y, b.w, b.h)
    ctx.strokeStyle = 'rgba(233,211,154,0.10)'; ctx.lineWidth = 2
    for (let i = -b.h; i < b.w; i += 36) { ctx.beginPath(); ctx.moveTo(b.x + i, b.y + b.h); ctx.lineTo(b.x + i + b.h, b.y); ctx.stroke() }
    const s = Math.min(b.w, b.h) * 0.28
    icon(ctx, d.category, b.x + b.w / 2 - s / 2, b.y + b.h / 2 - s * 0.75, s, PALETTE.champagne, 'duotone')
    const f = fit(ctx, d.labels.no_photo, { weight: 600, max: 30, min: 18, maxW: b.w * 0.8, maxLines: 2, ls: 0.04 })
    draw(ctx, f, b.x + b.w / 2, b.y + b.h / 2 + s * 0.45, { color: PALETTE.champagne, align: 'center' })
  }
  ctx.restore()
}

/* ---------------- brand ---------------- */
const HOUSE = new Path2D('M18 46V26l14-9 14 9v20H36V35h-8v11z')
/** Official mark (same as the app icon) and company name. tone: 'light' text on dark, 'dark' text on light. */
export function logo(ctx, d, x, y, size, tone = 'light', { withName = true, theme } = {}) {
  ctx.save()
  ctx.fillStyle = linear(ctx, x, y, x + size, y + size, [[0, '#2E8B57'], [1, '#134E4A']])
  rr(ctx, x, y, size, size, size * 0.22)
  ctx.fill()
  ctx.translate(x, y); ctx.scale(size / 64, size / 64); ctx.fillStyle = '#fff'; ctx.fill(HOUSE)
  ctx.restore()
  if (!withName) return x + size
  const ink = tone === 'light' ? PALETTE.ivory : (theme?.ink || PALETTE.emerald)
  const parts = d.company_name.split(' ')
  const first = d.lang === 'te' ? d.company_name : parts[0].toUpperCase()
  const rest = d.lang === 'te' ? '' : parts.slice(1).join(' ').toUpperCase()
  const a = fit(ctx, first, { weight: 700, family: SERIF, max: size * 0.52, min: size * 0.3, maxW: 360, ls: 0.06 })
  draw(ctx, a, x + size * 1.25, y + (rest ? size * 0.06 : size * 0.22), { color: ink })
  if (rest) {
    const b = fit(ctx, rest, { weight: 600, max: size * 0.24, min: size * 0.16, maxW: 360, ls: 0.32 })
    draw(ctx, b, x + size * 1.27, y + size * 0.66, { color: theme?.accent || PALETTE.gold })
  }
  return x + size * 1.25 + Math.max(a.lines.length ? ctx.measureText(a.lines[0]).width : 0, 120)
}

/** Category quotation, top right. */
export function quote(ctx, d, x, y, w, color, { align = 'right', max = 30, accent = PALETTE.gold } = {}) {
  if (!d.quotation) return y
  const f = fit(ctx, `“${d.quotation}”`, { weight: 400, family: SERIF, italic: true, max, min: 18, maxW: w, maxLines: 3, lh: 1.25 })
  const ax = align === 'right' ? x + w : align === 'center' ? x + w / 2 : x
  const bottom = draw(ctx, f, ax, y, { color, align })
  ctx.fillStyle = accent
  const lw = 54
  ctx.fillRect(align === 'right' ? x + w - lw : align === 'center' ? x + w / 2 - lw / 2 : x, bottom + 10, lw, 3)
  return bottom + 13
}

/* ---------------- decorations ---------------- */
export function goldRule(ctx, x, y, w, { diamond = true, h = 2 } = {}) {
  ctx.save()
  ctx.fillStyle = gold(ctx, x, y, w, h)
  ctx.fillRect(x, y, w, h)
  if (diamond) {
    const cx = x + w / 2
    ctx.translate(cx, y + h / 2); ctx.rotate(Math.PI / 4)
    ctx.fillRect(-7, -7, 14, 14)
  }
  ctx.restore()
}
export function goldCurve(ctx, x0, y0, x1, y1, bend, width = 3, alpha = 1) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = gold(ctx, x0, y0, x1 - x0 || 1, y1 - y0 || 1)
  ctx.lineWidth = width
  ctx.beginPath(); ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + bend, x1, y1)
  ctx.stroke(); ctx.restore()
}
export function corners(ctx, b, len, color, width = 3, inset = 0) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width
  const { x, y, w, h } = { x: b.x + inset, y: b.y + inset, w: b.w - inset * 2, h: b.h - inset * 2 }
  ;[[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([cx, cy, sx, sy]) => {
    ctx.beginPath(); ctx.moveTo(cx, cy + sy * len); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * len, cy); ctx.stroke()
  })
  ctx.restore()
}
export function strokeShape(ctx, shape, b, color, width) {
  ctx.save(); shapePath(ctx, shape, b); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.restore()
}
export function shadowed(ctx, fn, color = 'rgba(0,0,0,0.35)', blur = 40, oy = 14) {
  ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = oy; fn(); ctx.restore()
}
/** Frosted panel: translucent fill with a fine highlight edge (no real blur on canvas; kept subtle on purpose). */
export function glass(ctx, b, r, { fill = 'rgba(255,255,255,0.12)', edge = 'rgba(255,255,255,0.28)' } = {}) {
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, r); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore()
}
