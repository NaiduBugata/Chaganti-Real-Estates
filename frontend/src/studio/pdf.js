/**
 * One-page PDF that holds the rendered poster as a JPEG, sized to the poster (1 px = 0.5 pt), so the PDF is the
 * same picture as the preview. Built in the browser without any library or server call.
 */
export async function posterPdf(jpegBlob, widthPx, heightPx) {
  const img = new Uint8Array(await jpegBlob.arrayBuffer())
  const w = (widthPx / 2).toFixed(2)
  const h = (heightPx / 2).toFixed(2)
  const enc = new TextEncoder()
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`
  const parts = []
  const offsets = []
  let size = 0
  const push = (chunk) => { const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(b); size += b.length }
  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n') }

  push('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n')
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'))
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'))
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`))
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`)
    push(img)
    push('\nendstream')
  })
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`))
  const xref = size
  push(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new Blob(parts, { type: 'application/pdf' })
}
