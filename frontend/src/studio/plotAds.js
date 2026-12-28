import { draw, fit, font, icon, logo, rr } from './engine'
import { num } from '../utils/format'

/**
 * Plot diagram advertisements. The plot is drawn from the property's stored boundary dimensions and road
 * facings only (see plotFacts in data.js): East at the top, West at the bottom, North on the left, South on the
 * right, with roads on the sides the property records. When the sides do not confirm a rectangle, the drawing is
 * schematic and says "Not to scale". Only public placeholders are read (seller data is removed upstream).
 */

const SIDE_OF = { east: 'top', west: 'bottom', north: 'left', south: 'right' }
const DIM_OF = { top: 'e', bottom: 'w', left: 'n', right: 's' }
const DIR_OF = { top: 'east', bottom: 'west', left: 'north', right: 'south' }
const L = (d, n) => (d.lang === 'te' ? Math.round(n * 1.2) : n)
const avg = (a, b) => (a && b ? (a + b) / 2 : a || b || null)
const caps = (d, s) => (d.lang === 'te' ? s : String(s).toUpperCase())

function arrowHead(ctx, x, y, ang, size) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - size * Math.cos(ang - 0.42), y - size * Math.sin(ang - 0.42))
  ctx.lineTo(x - size * Math.cos(ang + 0.42), y - size * Math.sin(ang + 0.42))
  ctx.closePath(); ctx.fill()
}
/** Centred text, optionally rotated, on an opaque chip so lines never run through it. */
function label(ctx, str, cx, cy, { size, weight = 700, color, bg, rot = 0, pad = 10, maxW = 600 }) {
  const f = fit(ctx, str, { weight, max: size, min: Math.max(12, size * 0.6), maxW })
  ctx.font = font(weight, f.size)
  const tw = ctx.measureText(f.lines[0] || '').width
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot)
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(-tw / 2 - pad, -f.size * 0.72, tw + pad * 2, f.size * 1.44) }
  draw(ctx, f, 0, -f.size * 0.56, { color, align: 'center' })
  ctx.restore()
}

/** Compass with North pointing left, matching the diagram's orientation. */
function compass(ctx, d, cx, cy, r, st) {
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = st.compassBg; ctx.fill()
  ctx.lineWidth = Math.max(2, r * 0.06); ctx.strokeStyle = st.compassRing; ctx.stroke()
  ctx.fillStyle = st.needle
  ctx.beginPath(); ctx.moveTo(cx - r * 0.78, cy); ctx.lineTo(cx, cy - r * 0.2); ctx.lineTo(cx, cy + r * 0.2); ctx.closePath(); ctx.fill()
  ctx.fillStyle = st.needleTail
  ctx.beginPath(); ctx.moveTo(cx + r * 0.78, cy); ctx.lineTo(cx, cy - r * 0.2); ctx.lineTo(cx, cy + r * 0.2); ctx.closePath(); ctx.fill()
  ctx.restore()
  const n = d.lang === 'te' ? d.plot.dirs.north.slice(0, 1) : 'N'
  label(ctx, n, cx - r - r * 0.42, cy, { size: r * 0.5, color: st.needle })
}

/**
 * Draw the plot inside box b. st: colours and line weights of the template.
 * Returns the plot rectangle so a template can place text around it.
 */
export function drawPlot(ctx, d, b, st) {
  const P = d.plot
  const has = (side) => P.roads.includes(DIR_OF[side])
  const dirSize = L(d, st.dirSize)
  const DIM = st.dimBand; const ROAD = st.roadBand; const DIR = dirSize * 1.9
  const margin = (side) => DIM + (has(side) ? ROAD + 10 : 0) + DIR
  const mT = margin('top'); const mB = margin('bottom'); const mL = margin('left'); const mR = margin('right')
  const aw = b.w - mL - mR; const ah = b.h - mT - mB
  const horiz = avg(P.e, P.w); const vert = avg(P.n, P.s)
  const raw = horiz && vert ? horiz / vert : 1.25
  const ratio = Math.min(2.2, Math.max(0.5, raw))
  const toScale = P.rect && ratio === raw
  const pw = Math.min(aw, ah * ratio); const ph = pw / ratio
  const px = b.x + mL + (aw - pw) / 2; const py = b.y + mT + (ah - ph) / 2

  // roads (adjacent sides only where the property records one)
  for (const side of ['top', 'bottom', 'left', 'right']) {
    if (!has(side)) continue
    const off = DIM + 4
    const r = side === 'top' ? { x: px - off - 20, y: py - off - ROAD, w: pw + (off + 20) * 2, h: ROAD }
      : side === 'bottom' ? { x: px - off - 20, y: py + ph + off, w: pw + (off + 20) * 2, h: ROAD }
        : side === 'left' ? { x: px - off - ROAD, y: py - off - 20, w: ROAD, h: ph + (off + 20) * 2 }
          : { x: px + pw + off, y: py - off - 20, w: ROAD, h: ph + (off + 20) * 2 }
    ctx.save()
    ctx.fillStyle = st.road; ctx.fillRect(r.x, r.y, r.w, r.h)
    if (st.roadEdge) { ctx.strokeStyle = st.roadEdge; ctx.lineWidth = 2; ctx.strokeRect(r.x, r.y, r.w, r.h) }
    if (st.lane) {
      ctx.strokeStyle = st.lane; ctx.lineWidth = 4; ctx.setLineDash([22, 16]); ctx.beginPath()
      if (r.w > r.h) { ctx.moveTo(r.x + 10, r.y + r.h / 2); ctx.lineTo(r.x + r.w - 10, r.y + r.h / 2) } else { ctx.moveTo(r.x + r.w / 2, r.y + 10); ctx.lineTo(r.x + r.w / 2, r.y + r.h - 10) }
      ctx.stroke(); ctx.setLineDash([])
    }
    ctx.restore()
    const vertical = r.h > r.w
    label(ctx, caps(d, P.labels.road), r.x + r.w / 2, r.y + r.h / 2, { size: L(d, Math.min(26, ROAD * 0.36)), color: st.roadInk, bg: st.roadLabelBg, rot: vertical ? (side === 'left' ? -Math.PI / 2 : Math.PI / 2) : 0, pad: 12 })
  }

  // plot
  ctx.save()
  if (st.plotFill) { ctx.fillStyle = st.plotFill; ctx.fillRect(px, py, pw, ph) }
  ctx.strokeStyle = st.line; ctx.lineWidth = st.lineW; ctx.lineJoin = 'miter'
  ctx.strokeRect(px, py, pw, ph)
  ctx.restore()

  // dimension arrows and their lengths
  ctx.save(); ctx.strokeStyle = st.dim; ctx.fillStyle = st.dim; ctx.lineWidth = 3
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const v = P[DIM_OF[side]]
    if (!v) continue
    const g = DIM * 0.48
    let x0; let y0; let x1; let y1
    if (side === 'top') { x0 = px; x1 = px + pw; y0 = y1 = py - g } else if (side === 'bottom') { x0 = px; x1 = px + pw; y0 = y1 = py + ph + g } else if (side === 'left') { y0 = py; y1 = py + ph; x0 = x1 = px - g } else { y0 = py; y1 = py + ph; x0 = x1 = px + pw + g }
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
    const ang = Math.atan2(y1 - y0, x1 - x0)
    arrowHead(ctx, x1, y1, ang, 16); arrowHead(ctx, x0, y0, ang + Math.PI, 16)
    const rot = side === 'left' ? -Math.PI / 2 : side === 'right' ? Math.PI / 2 : 0
    label(ctx, `${num(v)} ${P.ft}`, (x0 + x1) / 2, (y0 + y1) / 2, { size: st.dimSize, color: st.dimInk, bg: st.bg, rot, pad: 8 })
  }
  ctx.restore()

  // direction names outside everything else
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const off = margin(side) - DIR / 2
    const cx = side === 'left' ? px - off : side === 'right' ? px + pw + off : px + pw / 2
    const cy = side === 'top' ? py - off : side === 'bottom' ? py + ph + off : py + ph / 2
    const rot = side === 'left' ? -Math.PI / 2 : side === 'right' ? Math.PI / 2 : 0
    label(ctx, caps(d, P.dirs[DIR_OF[side]]), cx, cy, { size: dirSize, weight: 800, color: st.dirInk, rot })
  }

  // plot number and area inside the plot
  const inner = []
  if (P.plot_no) inner.push({ text: `${P.labels.plot_no} ${P.plot_no}`, size: L(d, Math.min(34, ph * 0.13)), weight: 700, color: st.innerSoft })
  if (P.area) inner.push({ text: P.area, size: L(d, Math.min(60, ph * 0.22)), weight: 800, color: st.innerInk })
  const fits = inner.map((r) => fit(ctx, r.text, { weight: r.weight, max: r.size, min: 16, maxW: pw * 0.84, maxLines: 2 }))
  const total = fits.reduce((a, f) => a + f.height, 0) + (fits.length - 1) * 10
  let iy = py + (ph - total) / 2
  fits.forEach((f, i) => { iy = draw(ctx, f, px + pw / 2, iy, { color: inner[i].color, align: 'center' }) + 10 })

  // compass in the corner with no road; schematic note under it
  const cr = st.compassR
  compass(ctx, d, b.x + b.w - cr - 6, b.y + cr + 6, cr, st)
  if (!toScale) draw(ctx, fit(ctx, `* ${P.labels.not_to_scale}`, { weight: 600, max: L(d, 18), min: 12, maxW: b.w * 0.4 }), b.x + 4, b.y + b.h - L(d, 18) - 2, { color: st.note })
  return { x: px, y: py, w: pw, h: ph }
}

/* ---------- shared pieces ---------- */
/** Footer: agent's registered name in bold with Chaganti Real Estate branding under it; the number goes on the right. */
function agentBlock(ctx, d, x, y, w, { ink, soft, nameSize = 34 }) {
  let yy = y
  if (d.agent_name) yy = draw(ctx, fit(ctx, d.agent_name, { weight: 800, max: L(d, nameSize), min: 16, maxW: w }), x, yy, { color: ink }) + 4
  draw(ctx, fit(ctx, d.company_name, { weight: 600, max: L(d, 20), min: 12, maxW: w }), x, yy, { color: soft })
}
function facts(d) {
  const P = d.plot
  const out = []
  if (P.area) out.push({ icon: 'ruler', label: P.labels.total_area, value: P.area })
  if (d.rate) out.push({ icon: 'tag', label: P.labels.rate, value: d.rate })
  if (d.price) out.push({ icon: 'coins', label: P.labels.total_price, value: d.price })
  return out
}
function extras(d) {
  const P = d.plot
  const out = []
  if (d.facing) out.push({ icon: 'compass', label: P.labels.facing, value: d.facing })
  if (d.approval_status) out.push({ icon: 'seal', label: P.labels.approval, value: d.approval_status })
  return out
}
const heading = (d) => d.plot.venture || (d.property_title && d.property_title !== d.property_id ? d.property_title : '') || d.property_type
function subline(d) {
  return [d.location, d.plot.plot_no && `${d.plot.labels.plot_no} ${d.plot.plot_no}`].filter(Boolean).join('  •  ')
}
function contact(ctx, d, x, y, w, { ink, iconInk, size = 32, align = 'right' }) {
  if (!d.phone) return
  const str = `${d.plot.labels.call}: ${d.phone}`
  const f = fit(ctx, str, { weight: 800, max: size, min: 18, maxW: w - size - 14 })
  ctx.font = font(800, f.size)
  const tw = ctx.measureText(f.lines[0]).width + f.size + 14
  const x0 = align === 'right' ? x + w - tw : align === 'center' ? x + (w - tw) / 2 : x
  icon(ctx, 'phone', x0, y + f.size * 0.06, f.size, iconInk, 'fill')
  draw(ctx, f, x0 + f.size + 14, y, { color: ink })
}

/* =====================================================================
 * 1. Classic Plot Blueprint: white sheet, bold black frame, black line work
 * ===================================================================== */
function blueprint(ctx, d, _imgs, { W, H }) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H)
  ctx.lineWidth = 12; ctx.strokeStyle = '#111111'; ctx.strokeRect(22, 22, W - 44, H - 44)
  ctx.lineWidth = 2; ctx.strokeRect(40, 40, W - 80, H - 80)
  const X = 72; const IW = W - 144
  let y = 70
  y = draw(ctx, fit(ctx, caps(d, heading(d)), { weight: 800, max: L(d, 62), min: 34, maxW: IW, maxLines: 2 }), W / 2, y, { color: '#111111', align: 'center' }) + 10
  const sub = subline(d)
  if (sub) y = draw(ctx, fit(ctx, sub, { weight: 600, max: L(d, 30), min: 18, maxW: IW, maxLines: 2 }), W / 2, y, { color: '#333333', align: 'center' }) + 8
  ctx.fillStyle = '#111111'; ctx.fillRect(W / 2 - 90, y + 4, 180, 4)
  const fs = facts(d); const ex = extras(d)
  const footH = 116; const infoH = (fs.length ? 150 : 0) + (ex.length ? 52 : 0)
  const box = { x: X, y: y + 24, w: IW, h: H - 44 - footH - infoH - (y + 24) - 18 }
  drawPlot(ctx, d, box, {
    bg: '#FFFFFF', line: '#111111', lineW: 8, plotFill: null, dim: '#111111', dimInk: '#111111', dimSize: L(d, 30), dimBand: 64,
    road: '#E6E6E6', roadEdge: '#111111', lane: '#FFFFFF', roadInk: '#111111', roadLabelBg: '#E6E6E6', roadBand: 70,
    dirSize: 30, dirInk: '#111111', innerInk: '#111111', innerSoft: '#444444', note: '#555555',
    compassR: 44, compassBg: '#FFFFFF', compassRing: '#111111', needle: '#111111', needleTail: '#BBBBBB',
  })
  let iy = box.y + box.h + 14
  if (fs.length) {
    ctx.fillStyle = '#111111'; ctx.fillRect(X, iy, IW, 3); ctx.fillRect(X, iy + 134, IW, 3)
    const cw = IW / fs.length
    fs.forEach((f, i) => {
      const cx = X + cw * i + cw / 2
      if (i) ctx.fillRect(X + cw * i, iy + 22, 2, 92)
      draw(ctx, fit(ctx, caps(d, f.label), { weight: 700, max: L(d, 22), min: 14, maxW: cw - 24 }), cx, iy + 26, { color: '#555555', align: 'center' })
      draw(ctx, fit(ctx, f.value, { weight: 800, max: i === fs.length - 1 ? 44 : 38, min: 20, maxW: cw - 24 }), cx, iy + 64, { color: '#111111', align: 'center' })
    })
    iy += 150
  }
  if (ex.length) draw(ctx, fit(ctx, ex.map((e) => `${e.label}: ${e.value}`).join('   |   '), { weight: 700, max: L(d, 26), min: 16, maxW: IW }), W / 2, iy + 6, { color: '#222222', align: 'center' })
  const fy = H - 44 - footH
  ctx.fillStyle = '#111111'; ctx.fillRect(44, fy, W - 88, footH - 2)
  agentBlock(ctx, d, X, fy + 22, IW * 0.5, { ink: '#FFFFFF', soft: '#CCCCCC' })
  contact(ctx, d, X + IW * 0.5, fy + 38, IW * 0.5, { ink: '#FFFFFF', iconInk: '#FFFFFF', size: 34 })
}

/* =====================================================================
 * 2. Corporate Plot Blueprint: deep teal header, sea green line work, soft white sheet
 * ===================================================================== */
const CP = { teal: '#174C3C', sea: '#36745F', paper: '#F7FAF8', ink: '#163A30', soft: '#5C6F67', mint: '#E4F0EA', grey: '#E9EDEB' }
function corpPlot(ctx, d, _imgs, { W, H }) {
  ctx.fillStyle = CP.paper; ctx.fillRect(0, 0, W, H)
  const headH = 236
  ctx.fillStyle = CP.teal; ctx.fillRect(0, 0, W, headH)
  ctx.fillStyle = CP.sea; ctx.fillRect(0, headH, W, 8)
  logo(ctx, d, 64, 44, 56, 'light', { withName: true, theme: { accent: '#9AD4BC' } })
  draw(ctx, fit(ctx, d.property_type, { weight: 700, max: L(d, 22), min: 14, maxW: 360, ls: 0.12 }), W - 64, 60, { color: '#9AD4BC', align: 'right' })
  let y = 124
  y = draw(ctx, fit(ctx, heading(d), { weight: 800, max: L(d, 50), min: 28, maxW: W - 128, maxLines: 1 }), 64, y, { color: '#FFFFFF' }) + 6
  const sub = subline(d)
  if (sub) draw(ctx, fit(ctx, sub, { weight: 500, max: L(d, 26), min: 16, maxW: W - 128 }), 64, y, { color: '#D6E8E0' })
  const fs = facts(d); const ex = extras(d)
  const footH = 112; const cardH = fs.length ? 150 : 0; const exH = ex.length ? 48 : 0
  const box = { x: 56, y: headH + 34, w: W - 112, h: H - footH - cardH - exH - headH - 34 - 36 }
  drawPlot(ctx, d, box, {
    bg: CP.paper, line: CP.sea, lineW: 7, plotFill: 'rgba(54,116,95,0.06)', dim: CP.teal, dimInk: CP.teal, dimSize: L(d, 28), dimBand: 62,
    road: CP.grey, roadEdge: null, lane: '#FFFFFF', roadInk: CP.soft, roadLabelBg: CP.grey, roadBand: 64,
    dirSize: 26, dirInk: CP.teal, innerInk: CP.teal, innerSoft: CP.soft, note: CP.soft,
    compassR: 40, compassBg: '#FFFFFF', compassRing: CP.sea, needle: CP.teal, needleTail: '#B9CEC5',
  })
  let cy = box.y + box.h + 16
  if (fs.length) {
    const gap = 18; const cw = (W - 112 - gap * (fs.length - 1)) / fs.length
    fs.forEach((f, i) => {
      const x = 56 + i * (cw + gap)
      const strong = f.label === d.plot.labels.total_price || f.label === d.plot.labels.total_area
      ctx.save(); rr(ctx, x, cy, cw, 128, 18); ctx.fillStyle = strong ? (f.label === d.plot.labels.total_price ? CP.teal : CP.sea) : '#FFFFFF'; ctx.fill()
      if (!strong) { ctx.strokeStyle = 'rgba(23,76,60,0.18)'; ctx.lineWidth = 2; ctx.stroke() }
      ctx.restore()
      draw(ctx, fit(ctx, caps(d, f.label), { weight: 700, max: L(d, 20), min: 13, maxW: cw - 32, ls: 0.08 }), x + cw / 2, cy + 24, { color: strong ? '#D6E8E0' : CP.soft, align: 'center' })
      draw(ctx, fit(ctx, f.value, { weight: 800, max: 40, min: 20, maxW: cw - 32 }), x + cw / 2, cy + 62, { color: strong ? '#FFFFFF' : CP.ink, align: 'center' })
    })
    cy += cardH
  }
  if (ex.length) draw(ctx, fit(ctx, ex.map((e) => `${e.label}: ${e.value}`).join('   •   '), { weight: 600, max: L(d, 24), min: 15, maxW: W - 128 }), W / 2, cy + 4, { color: CP.ink, align: 'center' })
  const fy = H - footH
  ctx.fillStyle = CP.teal; ctx.fillRect(0, fy, W, footH)
  agentBlock(ctx, d, 64, fy + 20, (W - 128) * 0.5, { ink: '#FFFFFF', soft: '#BFD8CD', nameSize: 32 })
  contact(ctx, d, W / 2, fy + 36, W / 2 - 64, { ink: '#FFFFFF', iconInk: '#9AD4BC', size: 32 })
}

/* =====================================================================
 * 3. Modern Property Map: soft green plot, grey road with dashed lanes, information blocks
 * ===================================================================== */
const MM = { deep: '#0F3D33', green: '#2E7D57', fill: '#DCEFE3', bg0: '#EEF6F1', bg1: '#FFFFFF', road: '#5B6770', ink: '#163A30', soft: '#5F716A' }
function plotMap(ctx, d, _imgs, { W, H }) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, MM.bg0); g.addColorStop(1, MM.bg1)
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = MM.green; ctx.fillRect(0, 0, W, 14)
  const X = 60; const IW = W - 120
  // category chip and heading
  const chip = d.plot.plot_no ? `${d.property_type}  •  ${d.plot.labels.plot_no} ${d.plot.plot_no}` : d.property_type
  const cf = fit(ctx, chip, { weight: 700, max: L(d, 22), min: 14, maxW: IW })
  ctx.font = font(700, cf.size)
  const cwid = ctx.measureText(cf.lines[0]).width + 40
  ctx.save(); rr(ctx, X, 50, cwid, cf.size + 22, (cf.size + 22) / 2); ctx.fillStyle = MM.green; ctx.fill(); ctx.restore()
  draw(ctx, cf, X + 20, 61, { color: '#FFFFFF' })
  let y = 50 + cf.size + 40
  y = draw(ctx, fit(ctx, heading(d), { weight: 800, max: L(d, 60), min: 30, maxW: IW, maxLines: 2 }), X, y, { color: MM.deep }) + 8
  if (d.location) {
    icon(ctx, 'pin', X, y + 2, 30, MM.green, 'fill')
    y = draw(ctx, fit(ctx, d.location, { weight: 600, max: L(d, 28), min: 16, maxW: IW - 44, maxLines: 2 }), X + 42, y, { color: MM.soft }) + 6
  }
  const fs = facts(d); const ex = extras(d)
  const price = fs.find((f) => f.label === d.plot.labels.total_price)
  const blocks = [...fs.filter((f) => f !== price), ...ex]
  const footH = 116; const priceH = price ? 120 : 0; const rows = Math.ceil(blocks.length / 2); const blocksH = rows ? rows * 104 + 10 : 0
  const box = { x: X - 10, y: y + 18, w: IW + 20, h: H - footH - priceH - blocksH - (y + 18) - 40 }
  drawPlot(ctx, d, box, {
    bg: MM.bg1, line: MM.green, lineW: 6, plotFill: MM.fill, dim: MM.deep, dimInk: MM.deep, dimSize: L(d, 30), dimBand: 62,
    road: MM.road, roadEdge: null, lane: '#FFFFFF', roadInk: '#FFFFFF', roadLabelBg: MM.road, roadBand: 72,
    dirSize: 26, dirInk: MM.green, innerInk: MM.deep, innerSoft: MM.soft, note: MM.soft,
    compassR: 40, compassBg: '#FFFFFF', compassRing: MM.green, needle: MM.green, needleTail: '#C7D9CF',
  })
  let by = box.y + box.h + 18
  const bw = (IW - 18) / 2
  blocks.forEach((b, i) => {
    const bx = X + (i % 2) * (bw + 18); const yy = by + Math.floor(i / 2) * 104
    ctx.save(); rr(ctx, bx, yy, bw, 90, 16); ctx.fillStyle = '#FFFFFF'; ctx.shadowColor = 'rgba(15,61,51,0.10)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; ctx.fill(); ctx.restore()
    icon(ctx, b.icon, bx + 22, yy + 26, 38, MM.green, 'duotone')
    draw(ctx, fit(ctx, b.label, { weight: 600, max: L(d, 20), min: 13, maxW: bw - 96 }), bx + 76, yy + 16, { color: MM.soft })
    draw(ctx, fit(ctx, b.value, { weight: 800, max: 30, min: 16, maxW: bw - 96 }), bx + 76, yy + 44, { color: MM.ink })
  })
  by += blocksH
  if (price) {
    ctx.save(); rr(ctx, X, by, IW, 102, 20); ctx.fillStyle = MM.deep; ctx.fill(); ctx.restore()
    draw(ctx, fit(ctx, caps(d, price.label), { weight: 700, max: L(d, 22), min: 14, maxW: IW * 0.4, ls: 0.1 }), X + 30, by + 38, { color: '#9AD4BC' })
    draw(ctx, fit(ctx, price.value, { weight: 800, max: 54, min: 24, maxW: IW * 0.56 }), X + IW - 30, by + 22, { color: '#FFFFFF', align: 'right' })
    by += priceH
  }
  const fy = H - footH + 8
  ctx.save(); rr(ctx, X, fy, IW, footH - 34, 18); ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = 'rgba(46,125,87,0.3)'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.restore()
  agentBlock(ctx, d, X + 26, fy + 12, IW * 0.48, { ink: MM.deep, soft: MM.soft, nameSize: 28 })
  contact(ctx, d, X + IW * 0.5, fy + 24, IW * 0.5 - 26, { ink: MM.deep, iconInk: MM.green, size: 30 })
}

export const PLOT_LAYOUTS = { blueprint, corpPlot, plotMap }
