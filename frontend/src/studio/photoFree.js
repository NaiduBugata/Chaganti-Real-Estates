import { SANS, SERIF, draw, fit, font, gold, icon, linear, logo, rr, shadowed } from './engine'

/**
 * Image-free compositions for properties without photographs. They never draw an image box or a missing-photo
 * icon: typography, icons, line patterns and structured information blocks carry the design. Category,
 * location and price lead the hierarchy. Each composition has its own geometry, not just its own colours.
 * Only the public placeholders from buildPosterData are read (seller data is removed there).
 */

const PAD = 64

/* ---------- shared helpers ---------- */
/** Telugu glyphs read smaller than Latin caps at the same size: small labels get a larger size in Telugu. */
const L = (d, n) => (d.lang === 'te' ? Math.round(n * 1.3) : n)
const showTitle = (d) => d.property_title && d.property_title !== d.property_id
function items(d, { withApproval = true } = {}) {
  const out = d.specs.map((s) => ({ icon: s.icon, label: s.label, value: s.value }))
  if (d.rate && !out.some((s) => s.value === d.rate)) out.push({ icon: 'tag', label: d.labels.rate, value: d.rate })
  if (withApproval && d.approval_status) out.push({ icon: 'seal', label: d.labels.approval, value: d.approval_status })
  return out
}
function contactLine(ctx, d, x, y, w, { ink, iconColor, size = 28, align = 'left' }) {
  const rows = []
  if (d.phone) rows.push({ icon: 'phone', text: `${d.labels.call}: ${d.phone}` })
  if (d.whatsapp && d.whatsapp !== d.phone) rows.push({ icon: 'whatsapp', text: `${d.labels.whatsapp}: ${d.whatsapp}` })
  if (!rows.length) return y
  ctx.font = font(700, size)
  const gap = 34
  const widths = rows.map((r) => ctx.measureText(r.text).width + size + 12)
  let total = widths.reduce((a, b) => a + b, 0) + gap * (rows.length - 1)
  let s = size
  while (total > w && s > 16) { s -= 2; ctx.font = font(700, s); total = rows.reduce((a, r) => a + ctx.measureText(r.text).width + s + 12, 0) + gap * (rows.length - 1) }
  let cx = align === 'center' ? x + (w - total) / 2 : align === 'right' ? x + w - total : x
  rows.forEach((r) => {
    icon(ctx, r.icon, cx, y + s * 0.04, s * 1.05, iconColor, r.icon === 'whatsapp' ? 'fill' : 'duotone')
    draw(ctx, fit(ctx, r.text, { weight: 700, max: s, min: s, maxW: w }), cx + s + 12, y, { color: ink })
    ctx.font = font(700, s)
    cx += ctx.measureText(r.text).width + s + 12 + gap
  })
  return y + s * 1.2
}
function pill(ctx, text, x, y, h, { fill, ink, stroke, align = 'left', size = 22, ls = 0.14, weight = 700 }) {
  const f = fit(ctx, text, { weight, max: size, min: 12, maxW: 520, ls })
  ctx.font = font(weight, f.size)
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${f.size * ls}px`
  const w = ctx.measureText(f.lines[0] || '').width + h * 0.9
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  ctx.save(); rr(ctx, x0, y, w, h, h / 2)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke() }
  ctx.restore()
  draw(ctx, f, x0 + w / 2, y + (h - f.size) / 2, { color: ink, align: 'center' })
  return { x: x0, w }
}
function diamond(ctx, cx, cy, r, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = color; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore()
}

/* =====================================================================
 * 1. Corporate Executive: deep sea green with white panels, gold accents and architectural line work
 * ===================================================================== */
const EX = { green: '#0B4F40', deep: '#062F27', white: '#FFFFFF', paper: '#F5F8F6', gold: '#C9A24B', ink: '#0B2F27', soft: '#53665F', line: 'rgba(11,79,64,0.12)' }

function skyline(ctx, x, y, w, h, color) {
  // Minimal architectural elevation: towers with window grids, drawn as hairlines
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2
  const towers = [[0, 0.55, 0.16], [0.14, 0.9, 0.18], [0.34, 0.7, 0.14], [0.5, 1, 0.2], [0.72, 0.62, 0.15], [0.86, 0.8, 0.14]]
  towers.forEach(([ox, th, tw]) => {
    const bx = x + ox * w; const bw = tw * w; const bh = th * h; const by = y + h - bh
    ctx.strokeRect(bx, by, bw, bh)
    for (let wy = by + 18; wy < y + h - 14; wy += 26) {
      for (let wx = bx + 12; wx < bx + bw - 14; wx += 22) ctx.strokeRect(wx, wy, 8, 12)
    }
  })
  ctx.beginPath(); ctx.moveTo(x - 20, y + h); ctx.lineTo(x + w + 20, y + h); ctx.stroke()
  ctx.restore()
}

function executive(ctx, d, _imgs, { W, H }) {
  // background
  ctx.fillStyle = linear(ctx, 0, 0, W * 0.5, H, [[0, EX.green], [1, EX.deep]]); ctx.fillRect(0, 0, W, H)
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 1
  for (let gx = 0; gx < W; gx += 54) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke() }
  for (let gy = 0; gy < H; gy += 54) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke() }
  ctx.restore()

  // white brand bar
  const barH = 132
  ctx.fillStyle = EX.white; ctx.fillRect(0, 0, W, barH)
  ctx.fillStyle = gold(ctx, 0, barH, W, 6); ctx.fillRect(0, barH, W, 6)
  logo(ctx, d, PAD, (barH - 72) / 2, 72, 'dark', { theme: { ink: EX.ink, accent: EX.gold } })
  if (d.property_id) {
    const lf = fit(ctx, d.labels.property_id.toUpperCase(), { weight: 600, max: L(d, 15), min: L(d, 11), maxW: 260, ls: 0.2 })
    draw(ctx, lf, W - PAD, 30, { color: EX.soft, align: 'right' })
    const f = fit(ctx, d.property_id, { weight: 700, max: 40, min: 22, maxW: 300, ls: 0.04 })
    draw(ctx, f, W - PAD, 30 + lf.size + 8, { color: EX.green, align: 'right' })
  }

  // hero: category, title, location over a skyline
  const footH = H > 1500 ? 230 : 196
  const sq = H < 1200
  skyline(ctx, W * 0.56, barH + 40, W * 0.4, sq ? 170 : 230, 'rgba(255,255,255,0.10)')
  let y = barH + (sq ? 40 : 62)
  ctx.fillStyle = EX.gold; ctx.fillRect(PAD, y + 4, 8, 34)
  const cf = fit(ctx, d.property_type.toUpperCase(), { weight: 700, max: 34, min: 20, maxW: W * 0.62, ls: 0.16 })
  draw(ctx, cf, PAD + 26, y + 4 + (34 - cf.size) / 2, { color: EX.gold })
  y += 60
  if (showTitle(d)) {
    const tf = fit(ctx, d.property_title, { weight: 700, family: SERIF, max: sq ? 54 : 66, min: 32, maxW: W * 0.62, maxLines: 2, lh: 1.08 })
    y = draw(ctx, tf, PAD, y, { color: EX.white }) + 10
  }
  if (d.project_name) y = draw(ctx, fit(ctx, d.project_name, { weight: 500, max: 26, min: 16, maxW: W * 0.62 }), PAD, y, { color: 'rgba(255,255,255,0.75)' }) + 8
  if (d.location) {
    const lf = fit(ctx, d.location, { weight: 500, max: 28, min: 17, maxW: W * 0.62 - 44, maxLines: 2, lh: 1.3 })
    icon(ctx, 'pin', PAD, y + 2, 32, EX.gold, 'fill')
    y = draw(ctx, lf, PAD + 44, y, { color: 'rgba(255,255,255,0.92)' })
  }
  y += sq ? 26 : 40

  // price
  if (d.price) {
    const lf = fit(ctx, d.labels.selling_price.toUpperCase(), { weight: 700, max: L(d, 20), min: L(d, 13), maxW: 520, ls: 0.24 })
    draw(ctx, lf, PAD, y, { color: EX.gold })
    y += lf.size + 10
    const pf = fit(ctx, d.price, { weight: 700, family: SERIF, max: sq ? 92 : 112, min: 48, maxW: W - PAD * 2 })
    y = draw(ctx, pf, PAD, y, { color: EX.white })
    const extra = [d.price_note, d.rate].filter(Boolean).join('  ·  ')
    if (extra) y = draw(ctx, fit(ctx, extra, { weight: 600, max: 24, min: 15, maxW: W - PAD * 2 }), PAD, y + 6, { color: 'rgba(255,255,255,0.78)' })
    y += sq ? 24 : 36
  }

  // specification card, two columns
  const list = items(d).filter((s) => s.value !== d.rate || !d.price)
  const avail = H - footH - y - 30
  const head = 30 + 17 + 26 + 4
  const nRows = Math.ceil(list.length / 2)
  const rowGoal = 92
  const cardB = { x: PAD - 16, y, w: W - (PAD - 16) * 2, h: Math.min(avail, head + nRows * rowGoal + 24) }
  // spare room below the card: a short highlight from the public description
  const spare = avail - cardB.h
  if (d.highlights && spare > 100) {
    const hf = fit(ctx, d.highlights, { weight: 500, family: SERIF, italic: true, max: 30, min: 18, maxW: W - PAD * 2 - 30, maxLines: Math.min(3, Math.floor((spare - 40) / 38)), lh: 1.3 })
    const hy = cardB.y + cardB.h + (spare - hf.height) / 2
    ctx.fillStyle = EX.gold; ctx.fillRect(PAD, hy, 4, hf.height)
    draw(ctx, hf, PAD + 26, hy, { color: 'rgba(255,255,255,0.9)' })
  } else if (spare > 0) cardB.y += spare / 2
  if (list.length && cardB.h > 110) {
    shadowed(ctx, () => { ctx.fillStyle = EX.white; rr(ctx, cardB.x, cardB.y, cardB.w, cardB.h, 20); ctx.fill() }, 'rgba(0,0,0,0.28)', 34, 12)
    const hf = fit(ctx, d.labels.specs.toUpperCase(), { weight: 700, max: L(d, 17), min: L(d, 12), maxW: cardB.w - 60, ls: 0.2 })
    draw(ctx, hf, cardB.x + 34, cardB.y + 26, { color: EX.green })
    ctx.fillStyle = gold(ctx, cardB.x + 34, 0, 60, 3); ctx.fillRect(cardB.x + 34, cardB.y + 30 + hf.size + 6, 60, 3)
    const top = cardB.y + 30 + hf.size + 26
    const colW = (cardB.w - 68) / 2
    const rowH = Math.min(rowGoal, Math.max(66, (cardB.y + cardB.h - top - 14) / nRows))
    const rows = Math.max(0, Math.floor((cardB.y + cardB.h - top - 10) / rowH))
    list.slice(0, rows * 2).forEach((s, i) => {
      const col = i % 2; const row = Math.floor(i / 2)
      const x = cardB.x + 34 + col * colW; const yy = top + row * rowH
      if (col === 1) { ctx.fillStyle = EX.line; ctx.fillRect(x - 12, yy + 8, 1.5, rowH - 16) }
      if (row > 0) { ctx.fillStyle = EX.line; ctx.fillRect(x, yy, colW - 24, 1.5) }
      ctx.beginPath(); ctx.arc(x + 26, yy + rowH / 2, 25, 0, Math.PI * 2); ctx.fillStyle = 'rgba(11,79,64,0.08)'; ctx.fill()
      icon(ctx, s.icon, x + 10, yy + rowH / 2 - 16, 32, EX.green, 'duotone')
      const lf = fit(ctx, s.label.toUpperCase(), { weight: 600, max: L(d, 14), min: L(d, 11), maxW: colW - 100, ls: 0.12 })
      const vf = fit(ctx, s.value, { weight: 700, max: 25, min: 14, maxW: colW - 100, maxLines: 2, lh: 1.12, maxH: rowH - lf.size - 18 })
      const by = yy + (rowH - (lf.size + 6 + vf.height)) / 2
      draw(ctx, lf, x + 66, by, { color: EX.soft })
      draw(ctx, vf, x + 66, by + lf.size + 6, { color: EX.ink })
    })
  }

  // footer
  const fy = H - footH
  ctx.fillStyle = EX.deep; ctx.fillRect(0, fy, W, footH)
  ctx.fillStyle = gold(ctx, 0, fy, W, 4); ctx.fillRect(0, fy, W, 4)
  const lw = W * 0.55
  let ay = fy + 26
  ay = draw(ctx, fit(ctx, d.lang === 'te' ? d.company_name : d.company_name.toUpperCase(), { weight: 600, max: L(d, 16), min: 11, maxW: lw - PAD, ls: 0.2 }), PAD, ay, { color: EX.gold }) + 8
  if (d.agent_name) ay = draw(ctx, fit(ctx, d.agent_name, { weight: 700, family: SERIF, max: 36, min: 18, maxW: lw - PAD }), PAD, ay, { color: EX.white }) + 8
  contactLine(ctx, d, PAD, ay, lw - PAD + 40, { ink: EX.white, iconColor: EX.gold, size: 26 })
  const ctaW = W - lw - PAD - 20
  const ch = 70
  shadowed(ctx, () => { ctx.fillStyle = gold(ctx, lw, fy, ctaW, ch); rr(ctx, lw + 20, fy + (footH - ch) / 2, ctaW, ch, ch / 2); ctx.fill() }, 'rgba(0,0,0,0.3)', 18, 6)
  const cf2 = fit(ctx, d.cta.toUpperCase(), { weight: 700, max: 24, min: 13, maxW: ctaW - 40, ls: 0.12 })
  draw(ctx, cf2, lw + 20 + ctaW / 2, fy + (footH - cf2.size) / 2, { color: EX.deep, align: 'center' })
}

/* =====================================================================
 * 2. Luxury Minimalist: ivory editorial page, charcoal type, champagne gold hairlines and geometric frame
 * ===================================================================== */
const LX = { ivory: '#F7F2E7', ink: '#1F2326', soft: '#6A6560', gold: '#B89656', champ: '#D9BF86', hair: 'rgba(31,35,38,0.14)' }

function minimal(ctx, d, _imgs, { W, H }) {
  ctx.fillStyle = LX.ivory; ctx.fillRect(0, 0, W, H)
  // subtle paper grain
  ctx.save(); ctx.strokeStyle = 'rgba(184,150,86,0.05)'; ctx.lineWidth = 1
  for (let i = -H; i < W; i += 18) { ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H, 0); ctx.stroke() }
  ctx.restore()
  // double frame with geometric corners
  ctx.save(); ctx.strokeStyle = LX.gold; ctx.lineWidth = 2; ctx.strokeRect(34, 34, W - 68, H - 68)
  ctx.lineWidth = 1; ctx.strokeRect(46, 46, W - 92, H - 92); ctx.restore()
  ;[[46, 46], [W - 46, 46], [46, H - 46], [W - 46, H - 46]].forEach(([cx, cy]) => {
    ctx.fillStyle = LX.ivory; ctx.fillRect(cx - 18, cy - 18, 36, 36)
    ctx.save(); ctx.strokeStyle = LX.gold; ctx.lineWidth = 1.5; ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.strokeRect(-11, -11, 22, 22); ctx.restore()
    diamond(ctx, cx, cy, 4, LX.gold)
  })

  const cx = W / 2
  const sq = H < 1200
  const inner = W - 220
  let y = sq ? 86 : 104
  // brand, centred
  const mark = 58
  ctx.font = font(700, 30, SERIF)
  logo(ctx, d, cx - mark / 2, y, mark, 'dark', { withName: false })
  y += mark + 14
  const bn = fit(ctx, d.company_name.toUpperCase(), { weight: 600, max: L(d, 17), min: L(d, 12), maxW: inner, ls: 0.34 })
  y = draw(ctx, bn, cx, y, { color: LX.ink, align: 'center' }) + (sq ? 26 : 44)

  // eyebrow + category + location
  const eb = fit(ctx, d.labels.exclusive.toUpperCase(), { weight: 600, max: L(d, 16), min: L(d, 11), maxW: inner, ls: 0.4 })
  ctx.font = font(600, eb.size); if ('letterSpacing' in ctx) ctx.letterSpacing = `${eb.size * 0.4}px`
  const ew = ctx.measureText(eb.lines[0] || '').width; if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  ctx.fillStyle = LX.gold; ctx.fillRect(cx - ew / 2 - 70, y + eb.size / 2, 50, 1.5); ctx.fillRect(cx + ew / 2 + 20, y + eb.size / 2, 50, 1.5)
  y = draw(ctx, eb, cx, y, { color: LX.gold, align: 'center' }) + 16
  const cf = fit(ctx, d.property_type, { weight: 600, family: SERIF, max: sq ? 78 : 96, min: 40, maxW: inner, maxLines: 2, lh: 1.05 })
  y = draw(ctx, cf, cx, y, { color: LX.ink, align: 'center' }) + 8
  if (showTitle(d)) y = draw(ctx, fit(ctx, d.property_title, { weight: 600, max: 26, min: 16, maxW: inner, maxLines: 1, ls: 0.06 }), cx, y, { color: LX.soft, align: 'center' }) + 6
  if (d.location) y = draw(ctx, fit(ctx, d.location, { weight: 400, family: SERIF, italic: true, max: 34, min: 19, maxW: inner, maxLines: 2, lh: 1.25 }), cx, y + 4, { color: LX.ink, align: 'center' }) + 6

  // price with sophisticated divider
  y += sq ? 22 : 36
  const divider = (yy) => {
    ctx.fillStyle = LX.gold; ctx.fillRect(cx - 200, yy, 170, 1); ctx.fillRect(cx + 30, yy, 170, 1)
    diamond(ctx, cx, yy + 0.5, 6, LX.gold); diamond(ctx, cx - 18, yy + 0.5, 2.5, LX.gold); diamond(ctx, cx + 18, yy + 0.5, 2.5, LX.gold)
  }
  divider(y)
  y += sq ? 26 : 38
  if (d.price) {
    const of = fit(ctx, d.labels.offered_at.toUpperCase(), { weight: 600, max: L(d, 16), min: L(d, 11), maxW: inner, ls: 0.34 })
    y = draw(ctx, of, cx, y, { color: LX.soft, align: 'center' }) + 10
    const pf = fit(ctx, d.price, { weight: 600, family: SERIF, max: sq ? 86 : 104, min: 46, maxW: inner })
    y = draw(ctx, pf, cx, y, { color: LX.ink, align: 'center' }) + 4
    const extra = [d.price_note, d.rate].filter(Boolean).join('   ·   ')
    if (extra) y = draw(ctx, fit(ctx, extra, { weight: 500, max: 20, min: 13, maxW: inner, ls: 0.06 }), cx, y + 4, { color: LX.soft, align: 'center' })
    y += sq ? 22 : 34
    divider(y)
    y += sq ? 28 : 44
  }

  // specifications: minimal outline icons in a 3-column grid with hairlines
  const footH = sq ? 150 : 176
  const list = items(d).filter((s) => s.value !== d.rate || !d.price)
  const area = { x: 110, y, w: W - 220, h: H - footH - y - 40 }
  const cols = 3
  const colW = area.w / cols
  let rowH = sq ? 118 : 138
  if (Math.floor((area.h + 10) / rowH) * cols < list.length) rowH = sq ? 104 : 116
  const rows = Math.max(0, Math.floor((area.h + 10) / rowH))
  const shown = list.slice(0, rows * cols)
  const lastRow = Math.ceil(shown.length / cols) - 1
  shown.forEach((s, i) => {
    const row = Math.floor(i / cols)
    const inRow = row === lastRow ? shown.length - row * cols : cols
    const offset = (cols - inRow) * colW / 2
    const col = i % cols
    const x = area.x + offset + col * colW; const yy = area.y + row * rowH
    if (col > 0) { ctx.fillStyle = LX.hair; ctx.fillRect(x, yy + 10, 1, rowH - 30) }
    icon(ctx, s.icon, x + colW / 2 - 19, yy + 4, 38, LX.gold, 'light')
    const vf = fit(ctx, s.value, { weight: 600, max: 24, min: 14, maxW: colW - 30, maxLines: 2, lh: 1.12 })
    const vy = draw(ctx, vf, x + colW / 2, yy + 52, { color: LX.ink, align: 'center' })
    draw(ctx, fit(ctx, s.label.toUpperCase(), { weight: 600, max: L(d, 13), min: L(d, 10), maxW: colW - 30, ls: 0.2 }), x + colW / 2, vy + 6, { color: LX.soft, align: 'center' })
  })

  // refined footer
  const fy = H - footH - 46
  const specEnd = area.y + Math.ceil(shown.length / cols) * rowH
  if (d.highlights && fy - specEnd > 90) {
    const hf = fit(ctx, d.highlights, { weight: 400, family: SERIF, italic: true, max: 28, min: 18, maxW: W - 300, maxLines: Math.min(3, Math.floor((fy - specEnd - 30) / 36)), lh: 1.3 })
    draw(ctx, hf, cx, specEnd + (fy - specEnd - hf.height) / 2, { color: LX.soft, align: 'center' })
  }
  ctx.fillStyle = LX.hair; ctx.fillRect(110, fy, W - 220, 1)
  let ay = fy + 22
  const pb = fit(ctx, d.lang === 'te' ? d.company_name : d.company_name.toUpperCase(), { weight: 600, max: L(d, 14), min: L(d, 10), maxW: inner, ls: 0.34 })
  ay = draw(ctx, pb, cx, ay, { color: LX.gold, align: 'center' }) + 8
  if (d.agent_name) ay = draw(ctx, fit(ctx, d.agent_name, { weight: 600, family: SERIF, max: 36, min: 20, maxW: inner }), cx, ay, { color: LX.ink, align: 'center' }) + 8
  ay = contactLine(ctx, d, 110, ay, W - 220, { ink: LX.ink, iconColor: LX.gold, size: 24, align: 'center' })
  if (d.property_id) draw(ctx, fit(ctx, `${d.labels.ref} ${d.property_id}`, { weight: 500, max: 14, min: 10, maxW: 300, ls: 0.16 }), W - 70, H - 72, { color: LX.soft, align: 'right' })
}

/* =====================================================================
 * 3. Modern Property Showcase: deep teal angled hero, bold category, three highlight cards, info blocks
 * ===================================================================== */
const MS = { teal: '#0E4F57', deep: '#0A3940', sea: '#2E8B57', mint: '#EAF5F0', white: '#FFFFFF', ink: '#10343A', soft: '#557276' }

function showcase(ctx, d, _imgs, { W, H }) {
  ctx.fillStyle = MS.white; ctx.fillRect(0, 0, W, H)
  const sq = H < 1200
  const heroH = Math.round(H * (sq ? 0.42 : 0.4))
  // hero with angled cut
  ctx.save()
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, heroH - 90); ctx.lineTo(0, heroH); ctx.closePath()
  ctx.fillStyle = linear(ctx, 0, 0, W, heroH, [[0, MS.sea], [0.55, MS.teal], [1, MS.deep]]); ctx.fill()
  ctx.clip()
  // geometric pattern: concentric rings and triangles
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 2
  for (let r = 60; r < 420; r += 48) { ctx.beginPath(); ctx.arc(W - 60, 40, r, 0, Math.PI * 2); ctx.stroke() }
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  for (let i = 0; i < 7; i++) { const tx = 40 + i * 86; ctx.beginPath(); ctx.moveTo(tx, heroH); ctx.lineTo(tx + 43, heroH - 74); ctx.lineTo(tx + 86, heroH); ctx.closePath(); ctx.fill() }
  ctx.restore()

  logo(ctx, d, PAD, 44, 64, 'light', { theme: { accent: '#BFE6D3' } })
  if (d.property_id) pill(ctx, d.property_id, W - PAD, 52, 50, { fill: 'rgba(255,255,255,0.14)', stroke: 'rgba(255,255,255,0.45)', ink: MS.white, align: 'right', size: 22, ls: 0.08 })
  let y = sq ? 140 : 170
  icon(ctx, d.category, PAD, y, 54, '#BFE6D3', 'duotone')
  const cardTop = heroH - (sq ? 60 : 70)
  const hasSub = showTitle(d) || d.project_name
  const cf = fit(ctx, d.property_type.toUpperCase(), { weight: 700, max: sq ? 84 : 100, min: 36, maxW: W - PAD * 2, maxLines: 2, lh: 1.0, ls: 0.02, maxH: cardTop - (y + 66) - (hasSub ? 52 : 16) })
  y = draw(ctx, cf, PAD, y + 66, { color: MS.white }) + 8
  if (hasSub) {
    const sub = [showTitle(d) ? d.property_title : '', d.project_name].filter(Boolean).join(' · ')
    draw(ctx, fit(ctx, sub, { weight: 500, max: 28, min: 16, maxW: W - PAD * 2, maxLines: 1 }), PAD, y, { color: 'rgba(255,255,255,0.85)' })
  }

  // three highlight cards over the cut
  const cards = [
    d.price && { icon: 'coins', label: d.labels.price, value: d.price, big: true },
    d.area && { icon: 'ruler', label: d.labels.total_area, value: d.area },
    d.location && { icon: 'pin', label: d.labels.location, value: d.location },
  ].filter(Boolean)
  const cy = heroH - (sq ? 60 : 70)
  const ch = sq ? 150 : 176
  if (cards.length) {
    const gap = 20
    const total = W - PAD * 2 + 16
    const widths = cards.length === 3 ? [0.38, 0.27, 0.35] : cards.length === 2 ? [0.5, 0.5] : [1]
    let x = PAD - 8
    cards.forEach((c, i) => {
      const w = (total - gap * (cards.length - 1)) * widths[i]
      shadowed(ctx, () => { ctx.fillStyle = MS.white; rr(ctx, x, cy, w, ch, 18); ctx.fill() }, 'rgba(10,57,64,0.22)', 30, 10)
      ctx.fillStyle = i === 0 ? MS.sea : MS.teal; rr(ctx, x, cy, w, 6, 3); ctx.fill()
      ctx.beginPath(); ctx.arc(x + 42, cy + 48, 24, 0, Math.PI * 2); ctx.fillStyle = MS.mint; ctx.fill()
      icon(ctx, c.icon, x + 27, cy + 33, 30, MS.sea, c.icon === 'pin' ? 'fill' : 'duotone')
      draw(ctx, fit(ctx, c.label.toUpperCase(), { weight: 700, max: L(d, 15), min: L(d, 11), maxW: w - 90, ls: 0.16 }), x + 78, cy + 40, { color: MS.soft })
      const vf = fit(ctx, c.value, { weight: 700, family: c.big ? SERIF : SANS, max: c.big ? 58 : (c.icon === 'pin' ? 24 : 34), min: 14, maxW: w - 40, maxLines: c.icon === 'pin' ? 3 : 2, maxH: ch - 96, lh: 1.14 })
      draw(ctx, vf, x + 22, cy + 84, { color: MS.ink })
      x += w + gap
    })
  }

  // structured info blocks
  const footH = sq ? 150 : 172
  let top = cy + ch + (sq ? 30 : 44)
  if (d.price_note || (d.rate && d.price)) {
    const t2 = [d.price_note, d.rate && `${d.labels.rate}: ${d.rate}`].filter(Boolean).join('  ·  ')
    top = draw(ctx, fit(ctx, t2, { weight: 600, max: 22, min: 14, maxW: W - PAD * 2 }), PAD, top - (sq ? 14 : 20), { color: MS.teal }) + (sq ? 16 : 22)
  }
  const list = items(d).filter((s) => !(d.area && s.value === d.area) && !(d.price && s.value === d.rate))
  const cols = 2; const gap = 16
  const colW = (W - PAD * 2 - gap) / cols
  const rowH = sq ? 84 : 96
  const hlSize = L(d, 18)
  const avail = H - footH - top - 26 - (hlSize + 30)
  const rows = Math.max(0, Math.floor((avail + gap) / (rowH + gap)))
  let shown = list.slice(0, rows * cols)
  // few specifications and no description: centre the block instead of leaving a gap above the contact bar
  const blockH = Math.ceil(shown.length / cols) * (rowH + gap) - gap
  if (!d.highlights && avail - blockH > 40) top += Math.min(120, (avail - blockH) / 2)
  if (shown.length) {
    const hl = fit(ctx, d.labels.specs.toUpperCase(), { weight: 700, max: hlSize, min: L(d, 12), maxW: W - PAD * 2, ls: 0.2 })
    draw(ctx, hl, PAD, top, { color: MS.teal })
    ctx.fillStyle = MS.sea; ctx.fillRect(PAD, top + hl.size + 8, 46, 4)
  }
  top += hlSize + 30
  shown.forEach((s, i) => {
    const col = i % cols; const row = Math.floor(i / cols)
    const x = PAD + col * (colW + gap); const yy = top + row * (rowH + gap)
    ctx.fillStyle = MS.mint; rr(ctx, x, yy, colW, rowH, 12); ctx.fill()
    ctx.fillStyle = MS.sea; rr(ctx, x, yy, 6, rowH, 3); ctx.fill()
    icon(ctx, s.icon, x + 24, yy + rowH / 2 - 17, 34, MS.teal, 'duotone')
    const lf = fit(ctx, s.label.toUpperCase(), { weight: 600, max: L(d, 14), min: L(d, 10), maxW: colW - 96, ls: 0.12 })
    const vf = fit(ctx, s.value, { weight: 700, max: 24, min: 13, maxW: colW - 96, maxLines: 2, lh: 1.12, maxH: rowH - lf.size - 20 })
    const by = yy + (rowH - (lf.size + 6 + vf.height)) / 2
    draw(ctx, lf, x + 76, by, { color: MS.soft })
    draw(ctx, vf, x + 76, by + lf.size + 6, { color: MS.ink })
  })
  // spare room: short highlight from the public description
  const used = top + Math.ceil(shown.length / cols) * (rowH + gap)
  if (d.highlights && H - footH - used > 90) {
    const hf = fit(ctx, d.highlights, { weight: 500, max: 24, min: 15, maxW: W - PAD * 2 - 40, maxLines: Math.min(4, Math.floor((H - footH - used - 30) / 32)), lh: 1.35 })
    ctx.fillStyle = MS.sea; ctx.fillRect(PAD, used + 4, 4, hf.height)
    draw(ctx, hf, PAD + 24, used + 4, { color: MS.ink })
  }
  shown = null

  // contact bar
  const fy = H - footH
  ctx.fillStyle = linear(ctx, 0, fy, W, fy + footH, [[0, MS.sea], [1, MS.teal]]); ctx.fillRect(0, fy, W, footH)
  const lw = W * 0.58
  let ay = fy + (sq ? 18 : 24)
  ay = draw(ctx, fit(ctx, d.lang === 'te' ? d.company_name : d.company_name.toUpperCase(), { weight: 600, max: L(d, 16), min: 11, maxW: lw - PAD, ls: 0.18 }), PAD, ay, { color: '#CFF0E0' }) + 6
  if (d.agent_name) ay = draw(ctx, fit(ctx, d.agent_name, { weight: 700, max: 32, min: 16, maxW: lw - PAD }), PAD, ay, { color: MS.white }) + 8
  contactLine(ctx, d, PAD, ay, lw - PAD + 30, { ink: MS.white, iconColor: '#CFF0E0', size: 26 })
  const ctaW = W - lw - PAD
  const chh = 68
  ctx.fillStyle = MS.white; rr(ctx, lw, fy + (footH - chh) / 2, ctaW, chh, chh / 2); ctx.fill()
  const tf = fit(ctx, d.cta.toUpperCase(), { weight: 700, max: 24, min: 13, maxW: ctaW - 40, ls: 0.12 })
  draw(ctx, tf, lw + ctaW / 2, fy + (footH - tf.size) / 2, { color: MS.teal, align: 'center' })
}

export const PHOTO_FREE_LAYOUTS = { executive, minimal, showcase }
