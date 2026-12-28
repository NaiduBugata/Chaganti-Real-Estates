import { PALETTE, SANS, SERIF, draw, fit, font, glass, gold, goldRule, icon, rr, shadowed } from './engine'

/**
 * Poster sections shared by all templates: title block, price, specifications, location and agent footer.
 * Each has several visual treatments; templates pick a combination and place them in their own composition.
 * Every block skips itself when its data is missing, so layouts never show empty labels.
 */

/* ---------- title block ---------- */
export function titleBlock(ctx, d, b, t, { align = 'left', heading = 'caps', titleMax = 78, titleLines = 2, light = true } = {}) {
  const ink = light ? PALETTE.ivory : t.ink
  const soft = light ? 'rgba(248,245,236,0.78)' : t.inkSoft
  const ax = align === 'center' ? b.x + b.w / 2 : align === 'right' ? b.x + b.w : b.x
  let y = b.y
  const hf = heading === 'none' ? { lines: [], size: 0 } : fit(ctx, d.property_type.toUpperCase(), { weight: 700, max: 24, min: 16, maxW: b.w * (heading === 'rule' ? 0.7 : 1), ls: 0.22 })
  ctx.font = font(hf.weight, hf.size)
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${hf.size * (hf.ls ?? 0.22)}px`
  const hw = hf.lines.length ? ctx.measureText(hf.lines[0]).width : 0
  if (heading === 'none') {
    // the category is shown elsewhere in this composition
  } else if (heading === 'ribbon') {
    const pad = 18
    const rx = align === 'center' ? ax - hw / 2 - pad : align === 'right' ? ax - hw - pad * 2 : ax
    ctx.fillStyle = gold(ctx, rx, y, hw + pad * 2, hf.size + 18); rr(ctx, rx, y, hw + pad * 2, hf.size + 18, 6); ctx.fill()
    draw(ctx, hf, align === 'left' ? ax + pad : align === 'right' ? ax - pad : ax, y + 9, { color: PALETTE.emerald, align })
    y += hf.size + 34
  } else if (heading === 'rule') {
    draw(ctx, hf, ax, y, { color: t.accent, align })
    const ly = y + hf.size / 2
    ctx.fillStyle = t.accent
    if (align === 'center') { ctx.fillRect(ax - hw / 2 - 70, ly, 50, 2); ctx.fillRect(ax + hw / 2 + 20, ly, 50, 2) } else if (align === 'left') ctx.fillRect(ax + hw + 18, ly, 60, 2)
    else ctx.fillRect(ax - hw - 78, ly, 60, 2)
    y += hf.size + 20
  } else if (heading === 'bar') {
    ctx.fillStyle = t.accent; ctx.fillRect(align === 'right' ? ax - 6 : ax, y - 2, 6, hf.size + 6)
    draw(ctx, hf, align === 'right' ? ax - 20 : ax + 20, y, { color: t.accent, align })
    y += hf.size + 20
  } else {
    draw(ctx, hf, ax, y, { color: t.accent, align })
    y += hf.size + 18
  }
  const room = b.y + b.h - y
  const tf = fit(ctx, d.property_title, { weight: 700, family: SERIF, max: titleMax, min: 34, maxW: b.w, maxLines: titleLines, maxH: room * 0.72, lh: 1.08 })
  y = draw(ctx, tf, ax, y, { color: ink, align }) + 10
  const sub = [d.project_name, d.subtitle].filter(Boolean).join(' · ')
  if (sub && b.y + b.h - y > 24) {
    const sf = fit(ctx, sub, { weight: 500, max: 26, min: 17, maxW: b.w, maxLines: 2, maxH: b.y + b.h - y, lh: 1.3 })
    y = draw(ctx, sf, ax, y, { color: soft, align })
  }
  return y
}

/* ---------- location ---------- */
export function locationLine(ctx, d, x, y, w, { color, iconColor, size = 25, maxLines = 2, align = 'left' } = {}) {
  if (!d.location) return y
  const s = size * 1.15
  const f = fit(ctx, d.location, { weight: 500, max: size, min: 16, maxW: w - s - 12, maxLines, lh: 1.3 })
  ctx.font = font(500, f.size)
  const lw = Math.max(...f.lines.map((l) => ctx.measureText(l).width))
  const x0 = align === 'center' ? x + (w - lw - s - 12) / 2 : x
  icon(ctx, 'pin', x0, y + (f.size * 1.3 - s) / 2, s, iconColor, 'fill')
  return draw(ctx, f, x0 + s + 12, y, { color })
}

/* ---------- price ---------- */
export function price(ctx, d, b, style, t) {
  if (!d.price) return 0
  const label = d.labels.price.toUpperCase()
  if (style === 'pill') {
    const lf = fit(ctx, label, { weight: 700, max: 18, min: 14, maxW: 200, ls: 0.2 })
    const vf = fit(ctx, d.price, { weight: 700, max: 52, min: 30, maxW: b.w - 80 })
    ctx.font = font(700, vf.size)
    const w = Math.min(b.w, ctx.measureText(vf.lines[0]).width + 80)
    const h = vf.size + lf.size + 46
    shadowed(ctx, () => { ctx.fillStyle = gold(ctx, b.x, b.y, w, h); rr(ctx, b.x, b.y, w, h, h / 2); ctx.fill() }, 'rgba(0,0,0,0.3)', 24, 8)
    draw(ctx, lf, b.x + 40, b.y + 16, { color: 'rgba(6,45,38,0.75)' })
    draw(ctx, vf, b.x + 40, b.y + 22 + lf.size, { color: PALETTE.emerald })
    return h
  }
  if (style === 'bar') {
    const h = Math.min(b.h, 104)
    ctx.fillStyle = t.dark; ctx.fillRect(b.x, b.y, b.w, h)
    ctx.fillStyle = gold(ctx, b.x, b.y, 10, h); ctx.fillRect(b.x, b.y, 10, h)
    const lf = fit(ctx, label, { weight: 700, max: 20, min: 14, maxW: 260, ls: 0.24 })
    draw(ctx, lf, b.x + 36, b.y + (h - lf.size) / 2, { color: PALETTE.champagne })
    const vf = fit(ctx, d.price, { weight: 700, family: SERIF, max: 60, min: 30, maxW: b.w - 320 })
    draw(ctx, vf, b.x + b.w - 34, b.y + (h - vf.size * 1.18) / 2, { color: PALETTE.champagne, align: 'right' })
    if (d.price_note) {
      const nf = fit(ctx, d.price_note, { weight: 500, max: 16, min: 12, maxW: 220 })
      draw(ctx, nf, b.x + 36, b.y + h / 2 + lf.size * 0.7, { color: 'rgba(248,245,236,0.6)' })
    }
    return h
  }
  if (style === 'seal') {
    const r = Math.min(b.w, b.h) / 2
    const cx = b.x + r; const cy = b.y + r
    shadowed(ctx, () => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = gold(ctx, cx - r, cy - r, r * 2, r * 2); ctx.fill() }, 'rgba(0,0,0,0.35)', 30, 10)
    ctx.beginPath(); ctx.arc(cx, cy, r - 10, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(6,45,38,0.35)'; ctx.lineWidth = 2; ctx.stroke()
    const lf = fit(ctx, label, { weight: 700, max: 17, min: 12, maxW: r * 1.4, ls: 0.2 })
    const vf = fit(ctx, d.price, { weight: 700, family: SERIF, max: r * 0.44, min: 14, maxW: r * 1.55, maxLines: 1 })
    const total = lf.size + 8 + vf.height
    draw(ctx, lf, cx, cy - total / 2, { color: 'rgba(6,45,38,0.75)', align: 'center' })
    draw(ctx, vf, cx, cy - total / 2 + lf.size + 8, { color: PALETTE.emerald, align: 'center' })
    return r * 2
  }
  if (style === 'tag') {
    const vf = fit(ctx, d.price, { weight: 700, max: 48, min: 28, maxW: b.w - 120 })
    ctx.font = font(700, vf.size)
    const w = Math.min(b.w, ctx.measureText(vf.lines[0]).width + 120)
    const h = vf.size + 40
    ctx.beginPath(); ctx.moveTo(b.x + h * 0.45, b.y); ctx.lineTo(b.x + w, b.y); ctx.lineTo(b.x + w, b.y + h); ctx.lineTo(b.x + h * 0.45, b.y + h); ctx.lineTo(b.x, b.y + h / 2); ctx.closePath()
    ctx.fillStyle = gold(ctx, b.x, b.y, w, h); ctx.fill()
    ctx.beginPath(); ctx.arc(b.x + h * 0.42, b.y + h / 2, 7, 0, Math.PI * 2); ctx.fillStyle = PALETTE.emerald; ctx.fill()
    draw(ctx, vf, b.x + h * 0.42 + 30, b.y + 20, { color: PALETTE.emerald })
    return h
  }
  if (style === 'box') {
    const lf = fit(ctx, label, { weight: 600, max: 18, min: 13, maxW: b.w - 40, ls: 0.3 })
    const vf = fit(ctx, d.price, { weight: 700, family: SERIF, max: 56, min: 28, maxW: b.w - 40 })
    const h = lf.size + vf.size + 52
    ctx.strokeStyle = gold(ctx, b.x, b.y, b.w, h); ctx.lineWidth = 3; ctx.strokeRect(b.x, b.y, b.w, h)
    ctx.strokeStyle = 'rgba(201,154,56,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(b.x + 8, b.y + 8, b.w - 16, h - 16)
    draw(ctx, lf, b.x + b.w / 2, b.y + 20, { color: t.accent, align: 'center' })
    draw(ctx, vf, b.x + b.w / 2, b.y + 28 + lf.size, { color: t.priceInk || t.ink, align: 'center' })
    return h
  }
  // 'serif': large serif figure with a small label and gold underline
  const lf = fit(ctx, label, { weight: 700, max: 18, min: 13, maxW: b.w, ls: 0.28 })
  const vf = fit(ctx, d.price, { weight: 700, family: SERIF, max: 74, min: 34, maxW: b.w })
  const ax = style === 'serif-center' ? b.x + b.w / 2 : b.x
  const align = style === 'serif-center' ? 'center' : 'left'
  draw(ctx, lf, ax, b.y, { color: t.accent, align })
  const y = draw(ctx, vf, ax, b.y + lf.size + 8, { color: t.priceInk || t.ink, align })
  ctx.font = font(700, vf.size, SERIF)
  const w = Math.min(b.w, ctx.measureText(vf.lines[0]).width)
  goldRule(ctx, align === 'center' ? ax - w / 2 : ax, y + 6, w * 0.6, { diamond: false, h: 3 })
  return y + 10 - b.y
}

/* ---------- specifications ---------- */
export function specs(ctx, d, b, style, t, { cols = 2, light = true, max = 8 } = {}) {
  const items = d.specs.slice(0, max)
  if (!items.length) return b.y
  const ink = light ? PALETTE.ivory : t.ink
  const soft = light ? 'rgba(248,245,236,0.68)' : t.inkSoft
  const ic = t.accent
  if (style === 'list') {
    const rowH = Math.max(52, Math.min(78, b.h / Math.max(items.length, 1)))
    const n = Math.min(items.length, Math.floor(b.h / rowH))
    items.slice(0, n).forEach((s, i) => {
      const y = b.y + i * rowH
      icon(ctx, s.icon, b.x, y + (rowH - 34) / 2, 34, ic, 'duotone')
      const lf = fit(ctx, s.label, { weight: 500, max: 22, min: 15, maxW: b.w * 0.4 })
      draw(ctx, lf, b.x + 50, y + (rowH - lf.size) / 2, { color: soft })
      const vf = fit(ctx, s.value, { weight: 700, max: 25, min: 15, maxW: b.w * 0.55 - 50, maxLines: 2, maxH: rowH - 8, lh: 1.15 })
      draw(ctx, vf, b.x + b.w, y + (rowH - vf.height) / 2, { color: ink, align: 'right' })
      if (i < n - 1) { ctx.fillStyle = light ? 'rgba(233,211,154,0.18)' : 'rgba(18,24,32,0.1)'; ctx.fillRect(b.x, y + rowH - 1, b.w, 1) }
    })
    return b.y + n * rowH
  }
  if (style === 'chips') {
    let x = b.x; let y = b.y
    const h = 58; const gap = 12
    for (const s of items) {
      const vf = fit(ctx, s.value, { weight: 600, max: 22, min: 15, maxW: b.w - 90 })
      ctx.font = font(600, vf.size)
      const w = Math.min(b.w, ctx.measureText(vf.lines[0]).width + 82)
      if (x + w > b.x + b.w) { x = b.x; y += h + gap }
      if (y + h > b.y + b.h) break
      ctx.save(); rr(ctx, x, y, w, h, h / 2)
      ctx.fillStyle = light ? 'rgba(248,245,236,0.10)' : t.chip || 'rgba(6,45,38,0.06)'; ctx.fill()
      ctx.strokeStyle = light ? 'rgba(233,211,154,0.45)' : 'rgba(201,154,56,0.55)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore()
      icon(ctx, s.icon, x + 20, y + (h - 28) / 2, 28, ic, 'duotone')
      draw(ctx, vf, x + 58, y + (h - vf.size) / 2, { color: ink })
      x += w + gap
    }
    return y + h
  }
  // tiles (icon in a circle, label, value) and columns (dividers, centred)
  const centred = style === 'columns'
  const colW = (b.w - (cols - 1) * 18) / cols
  const rowH = centred ? 150 : 112
  const rows = Math.floor((b.h + 18) / (rowH + 18))
  if (rows < 1) return b.y
  const n = Math.min(items.length, rows * cols)
  items.slice(0, n).forEach((s, i) => {
    const col = i % cols; const row = Math.floor(i / cols)
    const x = b.x + col * (colW + 18); const y = b.y + row * (rowH + 18)
    if (centred) {
      if (col > 0) { ctx.fillStyle = light ? 'rgba(233,211,154,0.3)' : 'rgba(201,154,56,0.4)'; ctx.fillRect(x - 9, y + 14, 1.5, rowH - 28) }
      icon(ctx, s.icon, x + colW / 2 - 22, y + 8, 44, ic, 'duotone')
      const vf = fit(ctx, s.value, { weight: 700, max: 26, min: 15, maxW: colW - 16, maxLines: 2, lh: 1.15 })
      const vy = draw(ctx, vf, x + colW / 2, y + 64, { color: ink, align: 'center' })
      const lf = fit(ctx, s.label.toUpperCase(), { weight: 600, max: 15, min: 11, maxW: colW - 16, ls: 0.14 })
      draw(ctx, lf, x + colW / 2, vy + 6, { color: soft, align: 'center' })
    } else {
      ctx.save(); rr(ctx, x, y, colW, rowH, 14)
      ctx.fillStyle = light ? 'rgba(248,245,236,0.07)' : t.tile || '#FFFFFF'; ctx.fill()
      ctx.strokeStyle = light ? 'rgba(233,211,154,0.22)' : 'rgba(18,24,32,0.08)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore()
      ctx.beginPath(); ctx.arc(x + 46, y + rowH / 2, 28, 0, Math.PI * 2); ctx.fillStyle = light ? 'rgba(201,154,56,0.16)' : 'rgba(201,154,56,0.14)'; ctx.fill()
      icon(ctx, s.icon, x + 28, y + rowH / 2 - 18, 36, ic, 'duotone')
      const lf = fit(ctx, s.label, { weight: 500, max: 18, min: 12, maxW: colW - 100 })
      draw(ctx, lf, x + 88, y + 20, { color: soft })
      const vf = fit(ctx, s.value, { weight: 700, max: 26, min: 14, maxW: colW - 100, maxLines: 2, maxH: rowH - 30 - lf.size, lh: 1.12 })
      draw(ctx, vf, x + 88, y + 26 + lf.size, { color: ink })
    }
  })
  return b.y + Math.ceil(n / cols) * (rowH + 18) - 18
}

/* ---------- agent footer ---------- */
function contactRows(d) {
  const out = []
  if (d.phone) out.push({ icon: 'phone', text: `${d.labels.call}: ${d.phone}` })
  if (d.whatsapp && d.whatsapp !== d.phone) out.push({ icon: 'whatsapp', text: `${d.labels.whatsapp}: ${d.whatsapp}` })
  return out
}
function cta(ctx, d, x, y, w, h, { fill, ink }) {
  shadowed(ctx, () => { ctx.fillStyle = fill; rr(ctx, x, y, w, h, h / 2); ctx.fill() }, 'rgba(0,0,0,0.25)', 18, 6)
  const f = fit(ctx, d.cta.toUpperCase(), { weight: 700, max: 24, min: 13, maxW: w - 40, ls: 0.12 })
  draw(ctx, f, x + w / 2, y + (h - f.size) / 2, { color: ink, align: 'center' })
}
function refText(ctx, d, x, y, color, align = 'right') {
  if (!d.property_id) return
  const f = fit(ctx, `${d.labels.ref} ${d.property_id}`, { weight: 500, max: 15, min: 11, maxW: 360, ls: 0.12 })
  draw(ctx, f, x, y, { color, align })
}
function agentText(ctx, d, x, y, w, { ink, soft, align = 'left', nameMax = 30 }) {
  let yy = y
  if (d.agent_name) yy = draw(ctx, fit(ctx, d.agent_name, { weight: 700, max: nameMax, min: 18, maxW: w, maxLines: 2, lh: 1.1 }), x, yy, { color: ink, align }) + 6
  if (d.company_name) yy = draw(ctx, fit(ctx, d.company_name, { weight: 500, max: 20, min: 13, maxW: w, maxLines: 1 }), x, yy, { color: soft, align }) + 4
  return yy
}
function contacts(ctx, d, x, y, w, { ink, iconColor, size = 26, align = 'left', gap = 10 }) {
  let yy = y
  for (const c of contactRows(d)) {
    const f = fit(ctx, c.text, { weight: 700, max: size, min: 15, maxW: w - size - 12 })
    ctx.font = font(700, f.size)
    const tw = ctx.measureText(f.lines[0]).width
    const x0 = align === 'right' ? x - tw - f.size - 12 : align === 'center' ? x - (tw + f.size + 12) / 2 : x
    icon(ctx, c.icon, x0, yy + f.size * 0.06, f.size * 1.05, iconColor, c.icon === 'whatsapp' ? 'fill' : 'duotone')
    draw(ctx, f, x0 + f.size + 12, yy, { color: ink })
    yy += f.size * 1.18 + gap
  }
  return yy
}

export function footer(ctx, d, b, style, t) {
  const pad = 56
  if (style === 'band') {
    ctx.fillStyle = t.dark; ctx.fillRect(b.x, b.y, b.w, b.h)
    goldRule(ctx, b.x, b.y, b.w, { diamond: false, h: 4 })
    const colW = (b.w - pad * 2) / 3
    agentText(ctx, d, b.x + pad, b.y + 34, colW - 10, { ink: PALETTE.ivory, soft: 'rgba(248,245,236,0.7)' })
    contacts(ctx, d, b.x + pad + colW, b.y + 34, colW, { ink: PALETTE.ivory, iconColor: PALETTE.gold })
    cta(ctx, d, b.x + b.w - pad - colW + 20, b.y + 34, colW - 20, 66, { fill: gold(ctx, b.x, b.y, b.w, 60), ink: PALETTE.emerald })
    refText(ctx, d, b.x + b.w - pad, b.y + b.h - 30, 'rgba(248,245,236,0.45)')
    return
  }
  if (style === 'split') {
    const lw = b.w * 0.56
    ctx.fillStyle = t.paper || PALETTE.ivory; ctx.fillRect(b.x, b.y, lw, b.h)
    ctx.fillStyle = t.dark; ctx.fillRect(b.x + lw, b.y, b.w - lw, b.h)
    const yy = agentText(ctx, d, b.x + pad, b.y + 30, lw - pad - 20, { ink: PALETTE.emerald, soft: '#4b5b55' })
    contacts(ctx, d, b.x + pad, yy + 8, lw - pad - 20, { ink: PALETTE.charcoal, iconColor: PALETTE.forest, size: 24, gap: 6 })
    cta(ctx, d, b.x + lw + 40, b.y + 34, b.w - lw - 80, 68, { fill: gold(ctx, b.x + lw, b.y, b.w - lw, 60), ink: PALETTE.emerald })
    refText(ctx, d, b.x + b.w - 40, b.y + b.h - 34, 'rgba(248,245,236,0.5)')
    return
  }
  if (style === 'glass') {
    const g = { x: b.x + 40, y: b.y + 14, w: b.w - 80, h: b.h - 40 }
    glass(ctx, g, 26, { fill: 'rgba(6,45,38,0.55)', edge: 'rgba(233,211,154,0.35)' })
    const colW = (g.w - 80) / 2
    const yy = agentText(ctx, d, g.x + 36, g.y + 28, colW, { ink: PALETTE.ivory, soft: 'rgba(248,245,236,0.72)' })
    contacts(ctx, d, g.x + 36, yy + 6, colW, { ink: PALETTE.ivory, iconColor: PALETTE.champagne, size: 24, gap: 4 })
    cta(ctx, d, g.x + g.w - 36 - colW * 0.85, g.y + (g.h - 70) / 2, colW * 0.85, 70, { fill: gold(ctx, g.x, g.y, g.w, 60), ink: PALETTE.emerald })
    refText(ctx, d, b.x + b.w - 44, b.y + b.h - 22, 'rgba(248,245,236,0.55)')
    return
  }
  if (style === 'centered') {
    const cx = b.x + b.w / 2
    const ink = t.footerInk || PALETTE.ivory
    goldRule(ctx, cx - 160, b.y + 6, 320)
    const ctaW = 420
    cta(ctx, d, cx - ctaW / 2, b.y + 34, ctaW, 70, { fill: t.ctaFill === 'emerald' ? PALETTE.emerald : gold(ctx, cx - ctaW / 2, b.y, ctaW, 70), ink: t.ctaFill === 'emerald' ? PALETTE.champagne : PALETTE.emerald })
    let y = contacts(ctx, d, cx, b.y + 128, b.w - 120, { ink, iconColor: t.accent, size: 30, align: 'center', gap: 4 })
    if (d.agent_name) y = draw(ctx, fit(ctx, d.agent_name, { weight: 700, max: 26, min: 15, maxW: b.w - 120 }), cx, y + 2, { color: ink, align: 'center' })
    if (d.company_name) y = draw(ctx, fit(ctx, d.company_name, { weight: 500, max: 18, min: 12, maxW: b.w - 120 }), cx, y + 4, { color: t.footerSoft || 'rgba(248,245,236,0.7)', align: 'center' })
    refText(ctx, d, b.x + b.w - 40, b.y + b.h - 30, t.refInk || 'rgba(248,245,236,0.4)')
    return
  }
  // 'line': light paper footer with a gold hairline, agent left, contacts right, CTA under contacts
  const ink = t.footerInk || PALETTE.emerald
  goldRule(ctx, b.x + pad, b.y, b.w - pad * 2, { diamond: true })
  const colW = (b.w - pad * 2) / 2
  agentText(ctx, d, b.x + pad, b.y + 30, colW, { ink, soft: t.inkSoft || '#4b5b55' })
  const yy = contacts(ctx, d, b.x + b.w - pad, b.y + 28, colW, { ink, iconColor: t.accent, align: 'right', size: 25, gap: 4 })
  const ctaW = Math.min(colW, 330)
  if (yy + 60 < b.y + b.h) cta(ctx, d, b.x + b.w - pad - ctaW, yy + 4, ctaW, 58, { fill: PALETTE.emerald, ink: PALETTE.champagne })
  refText(ctx, d, b.x + pad, b.y + b.h - 28, t.refInk || 'rgba(6,45,38,0.45)', 'left')
}

export { SANS, SERIF }
