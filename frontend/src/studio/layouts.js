import { PALETTE, corners, draw, fit, gold, goldCurve, goldRule, linear, logo, photo, quote, rr, shadowed, shapePath, strokeShape, SANS } from './engine'
import { footer, locationLine, price, specs, titleBlock } from './blocks'

/**
 * Poster compositions. Each archetype arranges the same sections (brand + quotation, heading, photograph,
 * price, specifications, agent footer) in its own geometry; templates pick an archetype plus section styles.
 * All positions derive from the canvas width (1080) and height (1080, 1350 or 1920).
 */
const PAD = 56
const FOOT = { band: 168, split: 176, glass: 196, centered: 236, line: 200 }

function header(ctx, d, W, y, t, tone = 'light', qw = 430) {
  logo(ctx, d, PAD, y, 68, tone, { theme: t })
  quote(ctx, d, W - PAD - qw, y + 2, qw, tone === 'light' ? 'rgba(248,245,236,0.88)' : t.inkSoft, { accent: t.accent })
  return y + 104
}
function paper(ctx, W, H, color, line = 'rgba(6,45,38,0.035)') {
  ctx.fillStyle = color; ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = line; ctx.lineWidth = 1
  for (let i = -H; i < W; i += 14) { ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H, 0); ctx.stroke() }
}
function deep(ctx, W, H, t) {
  ctx.fillStyle = linear(ctx, 0, 0, W * 0.4, H, [[0, t.bg], [1, t.dark]]); ctx.fillRect(0, 0, W, H)
  const g = ctx.createRadialGradient(W * 0.85, H * 0.1, 10, W * 0.85, H * 0.1, W * 0.9)
  g.addColorStop(0, 'rgba(233,211,154,0.10)'); g.addColorStop(1, 'rgba(233,211,154,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
}
const shade = (top, bottom) => (ctx, b) => linear(ctx, 0, b.y, 0, b.y + b.h, [[0, top], [0.5, 'rgba(0,0,0,0)'], [1, bottom]])

/* 1. Full-bleed photograph, title over the image, specifications on a deep panel */
function fullbleed(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  const ph = Math.round(H * (H > 1500 ? 0.5 : 0.53))
  photo(ctx, d, imgs[0], { x: 0, y: 0, w: W, h: ph }, { crop: s.crop, theme: t, overlay: (c, b) => linear(c, 0, b.y, 0, b.y + b.h, [[0, 'rgba(4,20,18,0.72)'], [0.3, 'rgba(4,20,18,0.12)'], [0.55, 'rgba(4,20,18,0.6)'], [1, t.dark]]) })
  header(ctx, d, W, 44, t)
  titleBlock(ctx, d, { x: PAD, y: ph - Math.min(300, ph * 0.46), w: W - PAD * 2, h: Math.min(280, ph * 0.44) }, t, { heading: s.heading, titleMax: 76 })
  const fh = FOOT[s.footer]
  let y = ph + 26
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent }) + 22
  const ph2 = price(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 140 }, s.price, t)
  y += ph2 ? ph2 + 26 : 0
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 24 }, s.specs, t, { cols: 2 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 2. Ivory editorial page with a double-ruled framed photograph */
function framed(ctx, d, imgs, { W, H, t, s }) {
  paper(ctx, W, H, t.paper || PALETTE.ivory)
  ctx.fillStyle = t.dark; ctx.fillRect(0, 0, W, 10)
  let y = header(ctx, d, W, 40, t, 'dark')
  y = titleBlock(ctx, d, { x: PAD, y: y + 6, w: W - PAD * 2, h: 190 }, t, { align: 'center', heading: s.heading, light: false, titleMax: 70 }) + 22
  const fh = FOOT[s.footer]
  const ph = Math.round((H - y - fh) * 0.56)
  const b = { x: PAD + 20, y, w: W - PAD * 2 - 40, h: ph }
  strokeShape(ctx, 'rect', { x: b.x - 14, y: b.y - 14, w: b.w + 28, h: b.h + 28 }, PALETTE.gold, 2)
  shadowed(ctx, () => { ctx.fillStyle = '#fff'; ctx.fillRect(b.x, b.y, b.w, b.h) }, 'rgba(6,45,38,0.25)', 30, 12)
  photo(ctx, d, imgs[0], b, { crop: s.crop, theme: t })
  corners(ctx, { x: b.x - 26, y: b.y - 26, w: b.w + 52, h: b.h + 52 }, 46, PALETTE.gold, 3)
  y += ph + 40
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: t.ink, iconColor: t.accent, align: 'center' }) + 16
  const room = H - fh - y - 18
  const pw = 380
  const ph2 = price(ctx, d, { x: PAD, y, w: pw, h: 150 }, s.price, t)
  specs(ctx, d, { x: ph2 ? PAD + pw + 30 : PAD, y, w: ph2 ? W - PAD * 2 - pw - 30 : W - PAD * 2, h: room }, s.specs, t, { light: false })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 3. Split: tall photograph left, information column right */
function split(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  let y = header(ctx, d, W, 42, t)
  y = titleBlock(ctx, d, { x: PAD, y: y + 6, w: W - PAD * 2, h: 210 }, t, { heading: s.heading, titleMax: 72 }) + 22
  const fh = FOOT[s.footer]
  const mh = H - y - fh - 40
  const pw = Math.round(W * 0.52)
  photo(ctx, d, imgs[0], { x: 0, y, w: pw, h: mh }, { shape: 'leaf', crop: s.crop, theme: t })
  ctx.fillStyle = gold(ctx, pw, y, 6, mh); ctx.fillRect(pw - 3, y + 30, 6, mh - 60)
  const cx = pw + 40; const cw = W - cx - PAD
  let yy = y
  const sealR = Math.min(220, cw)
  const p = price(ctx, d, { x: cx + (cw - sealR) / 2, y: yy, w: sealR, h: sealR }, s.price, t)
  yy += p ? p + 24 : 0
  yy = locationLine(ctx, d, cx, yy, cw, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, size: 22, maxLines: 3 }) + 18
  specs(ctx, d, { x: cx, y: yy, w: cw, h: y + mh - yy }, s.specs, t, { cols: 1 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 4. Arch-framed photograph, centred classical composition */
function arch(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  goldCurve(ctx, -40, H * 0.32, W + 40, H * 0.22, -160, 2, 0.16)
  let y = header(ctx, d, W, 42, t)
  y = titleBlock(ctx, d, { x: PAD, y: y + 4, w: W - PAD * 2, h: 196 }, t, { align: 'center', heading: s.heading, titleMax: 66 }) + 18
  const fh = FOOT[s.footer]
  const room = H - y - fh
  const aw = Math.min(640, W - 200)
  const ah = Math.round(room * (H > 1500 ? 0.52 : 0.46))
  const b = { x: (W - aw) / 2, y, w: aw, h: ah }
  strokeShape(ctx, 'arch', { x: b.x - 18, y: b.y - 18, w: b.w + 36, h: b.h + 18 }, PALETTE.gold, 3)
  photo(ctx, d, imgs[0], b, { shape: 'arch', crop: s.crop, theme: t })
  y += ah + 22
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, align: 'center', maxLines: 1 }) + 14
  const p = price(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 130 }, s.price, t)
  y += p ? p + 22 : 0
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 10 }, s.specs, t, { cols: 3 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 5. Circular photograph breaking the right edge, text column left */
function circle(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  let y = header(ctx, d, W, 42, t)
  const fh = FOOT[s.footer]
  const r = Math.round(Math.min(W * 0.34, (H - y - fh) * 0.28))
  const cx = W - r * 0.82; const cy = y + r + 30
  ctx.beginPath(); ctx.arc(cx, cy, r + 26, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(201,154,56,0.35)'; ctx.lineWidth = 2; ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.strokeStyle = gold(ctx, cx - r, cy - r, r * 2, r * 2); ctx.lineWidth = 6; ctx.stroke()
  photo(ctx, d, imgs[0], { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, { shape: 'circle', crop: s.crop, theme: t })
  const tw = cx - r - PAD - 30
  titleBlock(ctx, d, { x: PAD, y: y + 30, w: tw, h: r * 2 - 10 }, t, { heading: s.heading, titleMax: 64, titleLines: 3 })
  y = cy + r + 50
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent }) + 22
  const p = price(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 140 }, s.price, t)
  y += p ? p + 26 : 0
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 16 }, s.specs, t, { cols: 2 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 6. Diagonal cut photograph with the price tag riding the edge */
function diagonal(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  const ph = Math.round(H * 0.5)
  photo(ctx, d, imgs[0], { x: 0, y: 0, w: W, h: ph }, { shape: 'diagonal', crop: s.crop, theme: t, overlay: shade('rgba(4,20,18,0.7)', 'rgba(0,0,0,0.05)') })
  ctx.save(); ctx.strokeStyle = gold(ctx, 0, ph * 0.84, W, ph * 0.16); ctx.lineWidth = 6
  ctx.beginPath(); ctx.moveTo(0, ph + 4); ctx.lineTo(W, ph * 0.84 + 4); ctx.stroke(); ctx.restore()
  header(ctx, d, W, 42, t)
  const p = price(ctx, d, { x: W - PAD - 520, y: ph * 0.84 - 40, w: 520, h: 120 }, s.price, t)
  let y = ph + (p ? 70 : 34)
  const fh = FOOT[s.footer]
  y = titleBlock(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 200 }, t, { heading: s.heading, titleMax: 68 }) + 14
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, maxLines: 1 }) + 22
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 16 }, s.specs, t, { cols: 2 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 7. Gallery collage: main photograph plus up to two secondary photographs */
function collage(ctx, d, imgs, { W, H, t, s }) {
  paper(ctx, W, H, t.paper || PALETTE.ivory)
  ctx.fillStyle = t.dark; ctx.fillRect(0, 0, W, 150)
  header(ctx, d, W, 40, t)
  let y = 178
  y = titleBlock(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 190 }, t, { heading: s.heading, light: false, titleMax: 66 }) + 18
  const fh = FOOT[s.footer]
  const gh = Math.round((H - y - fh) * 0.5)
  const extra = imgs.slice(1, 3).filter(Boolean)
  const gap = 14
  const mw = extra.length ? Math.round((W - PAD * 2) * 0.64) : W - PAD * 2
  photo(ctx, d, imgs[0], { x: PAD, y, w: mw, h: gh }, { shape: 'round', crop: s.crop, theme: t })
  if (extra.length) {
    const sh = (gh - gap * (extra.length - 1)) / extra.length
    extra.forEach((img, i) => photo(ctx, d, img, { x: PAD + mw + gap, y: y + i * (sh + gap), w: W - PAD * 2 - mw - gap, h: sh }, { shape: 'round', theme: t }))
  }
  y += gh + 22
  const p = price(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 104 }, s.price, t)
  y += p ? p + 20 : 0
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: t.ink, iconColor: t.accent, maxLines: 1 }) + 16
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 12 }, s.specs, t, { light: false })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 8. Magazine cover: oversized serif title left, tall photograph right */
function magazine(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  const fh = FOOT[s.footer]
  const pw = Math.round(W * 0.42)
  photo(ctx, d, imgs[0], { x: W - pw, y: 0, w: pw, h: H - fh }, { shape: 'slant', crop: s.crop, theme: t, overlay: shade('rgba(0,0,0,0.35)', 'rgba(0,0,0,0.25)') })
  logo(ctx, d, PAD, 44, 64, 'light', { theme: t })
  quote(ctx, d, W - pw + 30, 50, pw - 30 - PAD, 'rgba(248,245,236,0.92)', { align: 'right', max: 24, accent: t.accent })
  const lw = W - pw - PAD - 20
  let y = 170
  y = titleBlock(ctx, d, { x: PAD, y, w: lw, h: Math.min(420, (H - fh) * 0.36) }, t, { heading: s.heading, titleMax: 90, titleLines: 4 }) + 26
  goldRule(ctx, PAD, y, 160, { diamond: false, h: 3 }); y += 30
  y = locationLine(ctx, d, PAD, y, lw, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, size: 22, maxLines: 3 }) + 24
  const p = price(ctx, d, { x: PAD, y, w: lw, h: 150 }, s.price, t)
  y += p ? p + 28 : 0
  specs(ctx, d, { x: PAD, y, w: lw, h: H - fh - y - 20 }, s.specs, t, { cols: 1 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 9. Photograph as the whole backdrop with a frosted information card */
function backdrop(ctx, d, imgs, { W, H, t, s }) {
  ctx.fillStyle = t.dark; ctx.fillRect(0, 0, W, H)
  photo(ctx, d, imgs[0], { x: 0, y: 0, w: W, h: H }, { crop: s.crop, theme: t, overlay: (c) => linear(c, 0, 0, 0, H, [[0, 'rgba(4,16,24,0.78)'], [0.2, 'rgba(4,16,24,0.2)'], [0.34, 'rgba(4,16,24,0.62)'], [0.55, 'rgba(4,16,24,0.85)'], [1, 'rgba(4,16,24,0.96)']]) })
  header(ctx, d, W, 44, t)
  const fh = FOOT[s.footer]
  const cardH = Math.min(H * 0.44, 560)
  const cy = H - fh - cardH - 10
  let y = titleBlock(ctx, d, { x: PAD, y: cy - 250, w: W - PAD * 2, h: 236 }, t, { align: 'center', heading: s.heading, titleMax: 72 })
  y = Math.max(y + 10, cy)
  ctx.save(); rr(ctx, PAD - 10, y, W - PAD * 2 + 20, H - fh - y - 6, 28); ctx.fillStyle = 'rgba(7,26,46,0.55)'; ctx.fill()
  ctx.strokeStyle = 'rgba(233,211,154,0.35)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore()
  let yy = y + 30
  yy = locationLine(ctx, d, PAD + 24, yy, W - PAD * 2 - 48, { color: PALETTE.ivory, iconColor: t.accent, align: 'center', maxLines: 1 }) + 18
  const p = price(ctx, d, { x: PAD + 24, y: yy, w: W - PAD * 2 - 48, h: 120 }, s.price, t)
  yy += p ? p + 22 : 0
  specs(ctx, d, { x: PAD + 24, y: yy, w: W - PAD * 2 - 48, h: H - fh - yy - 26 }, s.specs, t, {})
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 10. Polaroid print on a deep field with gold flourishes and a price seal */
function polaroid(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  goldCurve(ctx, -60, H * 0.62, W * 0.7, H * 0.95, 120, 2, 0.16)
  goldCurve(ctx, W * 0.3, -20, W + 60, H * 0.3, 140, 2, 0.16)
  let y = header(ctx, d, W, 42, t)
  const fh = FOOT[s.footer]
  const room = H - y - fh
  const pw = W - 220; const phh = Math.round(room * (H > 1500 ? 0.46 : 0.42))
  const px = 110; const py = y + 20
  ctx.save(); ctx.translate(W / 2, py + phh / 2); ctx.rotate(-0.025); ctx.translate(-W / 2, -(py + phh / 2))
  shadowed(ctx, () => { ctx.fillStyle = '#FBF8F0'; ctx.fillRect(px - 18, py - 18, pw + 36, phh + 86) }, 'rgba(0,0,0,0.45)', 40, 18)
  photo(ctx, d, imgs[0], { x: px, y: py, w: pw, h: phh }, { crop: s.crop, theme: t })
  const cap = fit(ctx, d.project_name || d.property_type, { weight: 400, family: '"Playfair Display", "Noto Sans Telugu", serif', italic: true, max: 30, min: 18, maxW: pw - 40 })
  draw(ctx, cap, px + pw / 2, py + phh + 18, { color: PALETTE.emerald, align: 'center' })
  ctx.restore()
  if (d.price) price(ctx, d, { x: W - 290, y: py + phh - 150, w: 230, h: 230 }, 'seal', t)
  y = py + phh + 110
  y = titleBlock(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 180 }, t, { heading: s.heading, titleMax: 62, align: 'center' }) + 12
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, align: 'center', maxLines: 1 }) + 20
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 14 }, s.specs, t, { cols: 3 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 11. Rounded window photograph on ivory with an overlapping seal */
function windowed(ctx, d, imgs, { W, H, t, s }) {
  paper(ctx, W, H, t.paper || PALETTE.ivory)
  ctx.fillStyle = linear(ctx, 0, 0, W, 0, [[0, t.bg], [1, t.dark]]); rr(ctx, 0, -40, W, 190, 40); ctx.fill()
  header(ctx, d, W, 34, t)
  const fh = FOOT[s.footer]
  let y = 176
  const room = H - y - fh
  const ph = Math.round(room * (H > 1500 ? 0.5 : 0.46))
  const b = { x: PAD, y, w: W - PAD * 2, h: ph }
  shadowed(ctx, () => { ctx.fillStyle = '#fff'; shapePath(ctx, 'round', b); ctx.fill() }, 'rgba(6,45,38,0.25)', 34, 14)
  photo(ctx, d, imgs[0], b, { shape: 'round', crop: s.crop, theme: t })
  if (d.price) price(ctx, d, { x: W - PAD - 250, y: y + ph - 170, w: 230, h: 230 }, 'seal', t)
  y += ph + 30
  y = titleBlock(ctx, d, { x: PAD, y, w: W - PAD * 2 - (d.price ? 250 : 0), h: 190 }, t, { heading: s.heading, light: false, titleMax: 62 }) + 10
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: t.ink, iconColor: t.accent, maxLines: 1 }) + 22
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 14 }, s.specs, t, { cols: 3, light: false })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

/* 12. Vertical gold stripe carrying the category, photograph and details beside it */
function stripe(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  const sw = 92
  ctx.fillStyle = gold(ctx, 0, 0, sw, H); ctx.fillRect(0, 0, sw, H)
  ctx.save(); ctx.translate(sw / 2, H * 0.5); ctx.rotate(-Math.PI / 2)
  const vf = fit(ctx, d.property_type.toUpperCase(), { weight: 700, max: 34, min: 18, maxW: H * 0.7, ls: 0.4, family: SANS })
  draw(ctx, vf, 0, -vf.size / 2, { color: PALETTE.emerald, align: 'center' }); ctx.restore()
  const x0 = sw + 44; const w0 = W - x0 - PAD
  logo(ctx, d, x0, 42, 64, 'light', { theme: t })
  quote(ctx, d, W - PAD - 380, 44, 380, 'rgba(248,245,236,0.88)', { accent: t.accent, max: 26 })
  const fh = FOOT[s.footer]
  let y = 160
  const ph = Math.round((H - y - fh) * 0.44)
  photo(ctx, d, imgs[0], { x: x0, y, w: W - x0, h: ph }, { crop: s.crop, theme: t })
  y += ph + 30
  y = titleBlock(ctx, d, { x: x0, y, w: w0, h: 170 }, t, { heading: 'none', titleMax: 62 }) + 12
  y = locationLine(ctx, d, x0, y, w0, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, maxLines: 1 }) + 18
  const p = price(ctx, d, { x: x0, y, w: W - x0, h: 104 }, s.price, t)
  y += p ? p + 18 : 0
  specs(ctx, d, { x: x0, y, w: w0, h: H - fh - y - 10 }, s.specs, t, { cols: 2 })
  footer(ctx, d, { x: sw, y: H - fh, w: W - sw, h: fh }, s.footer, t)
}

/* 13. Panoramic strip between a title crown and an icon grid */
function panorama(ctx, d, imgs, { W, H, t, s }) {
  deep(ctx, W, H, t)
  let y = header(ctx, d, W, 42, t)
  y = titleBlock(ctx, d, { x: PAD, y: y + 6, w: W - PAD * 2, h: 196 }, t, { align: 'center', heading: s.heading, titleMax: 70 }) + 20
  const fh = FOOT[s.footer]
  const ph = Math.round(Math.min((W - PAD * 2) * 0.5, (H - y - fh) * 0.42))
  const b = { x: PAD, y, w: W - PAD * 2, h: ph }
  photo(ctx, d, imgs[0], b, { shape: 'pill', crop: s.crop, theme: t })
  strokeShape(ctx, 'pill', { x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 }, 'rgba(201,154,56,0.7)', 2)
  y += ph + 30
  const p = price(ctx, d, { x: PAD, y, w: W - PAD * 2, h: 130 }, s.price, t)
  y += p ? p + 20 : 0
  y = locationLine(ctx, d, PAD, y, W - PAD * 2, { color: 'rgba(248,245,236,0.85)', iconColor: t.accent, align: 'center', maxLines: 1 }) + 20
  specs(ctx, d, { x: PAD, y, w: W - PAD * 2, h: H - fh - y - 12 }, s.specs, t, { cols: 3 })
  footer(ctx, d, { x: 0, y: H - fh, w: W, h: fh }, s.footer, t)
}

export const LAYOUTS = { fullbleed, framed, split, arch, circle, diagonal, collage, magazine, backdrop, polaroid, windowed, stripe, panorama }
