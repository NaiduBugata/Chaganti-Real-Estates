/** Downscale large photos in the browser before upload (keeps quality, saves bandwidth). */
export async function compressImage(file, { maxDim = 2560, quality = 0.85, minBytes = 1.5 * 1024 * 1024 } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < minBytes) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const type = file.type === 'image/png' ? 'image/jpeg' : file.type
    const blob = await new Promise((res) => canvas.toBlob(res, type, quality))
    if (!blob || blob.size >= file.size) return file
    const name = file.name.replace(/\.(png|jpe?g|webp)$/i, type === 'image/webp' ? '.webp' : '.jpg')
    return new File([blob], name, { type })
  } catch {
    return file
  }
}
