import { translateError, translateValidation } from '../i18n'

const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1'

/** API error with a stable machine-readable `code`; `message` is translated into the current language. */
export class ApiError extends Error {
  constructor(status, code, fallbackMessage, details, params) {
    super(translateError(code, params || {}, fallbackMessage))
    this.status = status
    this.code = code
    this.params = params || {}
    this.details = details
  }
  fieldErrors() {
    const out = {}
    for (const d of this.details || []) if (d?.field !== undefined) out[d.field] = translateValidation(d)
    return out
  }
}

function readCookie(name) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : ''
}

const isAdminPath = (path) => path.startsWith('/admin')
const csrfFor = (path) => readCookie(isAdminPath(path) ? 'cre_admin_csrf' : 'cre_csrf')

function buildUrl(path, query) {
  const url = new URL(BASE + path, window.location.origin)
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === '') continue
      url.searchParams.set(k, v)
    }
  }
  return url.pathname + url.search
}

function emitExpired(path, code) {
  window.dispatchEvent(new CustomEvent('auth:expired', { detail: { admin: isAdminPath(path), code } }))
}

async function parseError(res, path) {
  let body = null
  try { body = await res.json() } catch { /* not json */ }
  const err = body?.error || {}
  const code = err.code || (res.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'HTTP_ERROR')
  if (res.status === 401 && !path.includes('/login') && !path.endsWith('/auth/me')) emitExpired(path, err.code)
  if (res.status === 403 && ['ACCOUNT_SUSPENDED', 'PASSWORD_SETUP_REQUIRED'].includes(err.code)) emitExpired(path, err.code)
  return new ApiError(res.status, code, err.message, err.details, err.params)
}

export async function request(method, path, { body, query, signal } = {}) {
  const headers = { Accept: 'application/json' }
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfFor(path)
  let payload
  if (body instanceof FormData) payload = body
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
  let res
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, credentials: 'same-origin', signal })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError(0, 'NETWORK_ERROR')
  }
  if (!res.ok) throw await parseError(res, path)
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  get: (path, query, opts) => request('GET', path, { query, ...opts }),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path),
}

/** Multipart upload with progress via XHR (fetch has no upload progress events). */
// One request is limited to about 4.5 MB by the hosting platform, so larger files go up in parts first
// (POST /uploads/chunks) and the form carries a small placeholder that the server swaps for the joined file.
const STAGE_OVER = 3 * 1024 * 1024
const PART = 4 * 1024 * 1024
const STAGED_TYPE = 'application/x-cre-staged'
const newUploadId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`)

async function stageLargeFiles(path, formData, onProgress, signal) {
  const entries = [...formData.entries()]
  const big = entries.filter(([, v]) => v instanceof Blob && v.size > STAGE_OVER)
  if (!big.length) return formData
  const totalBytes = big.reduce((n, [, v]) => n + v.size, 0)
  let sent = 0
  const out = new FormData()
  for (const [k, v] of entries) {
    if (!(v instanceof Blob && v.size > STAGE_OVER)) { out.append(k, v); continue }
    const id = newUploadId()
    const total = Math.ceil(v.size / PART)
    for (let i = 0; i < total; i += 1) {
      if (signal.aborted) throw new ApiError(0, 'ABORTED')
      const part = v.slice(i * PART, Math.min(v.size, (i + 1) * PART))
      let res
      try {
        res = await fetch(`${BASE}/uploads/chunks?upload_id=${id}&index=${i}&total=${total}`, { method: 'POST', credentials: 'include', signal,
          headers: { 'Content-Type': 'application/octet-stream', Accept: 'application/json', 'X-CSRF-Token': csrfFor(path) }, body: part })
      } catch (e) { throw new ApiError(0, e.name === 'AbortError' ? 'ABORTED' : 'NETWORK_ERROR') }
      if (!res.ok) {
        const err = (await res.json().catch(() => ({})))?.error || {}
        if (res.status === 401) emitExpired(path, err.code)
        throw new ApiError(res.status, err.code || 'UPLOAD_FAILED', err.message, err.details, err.params)
      }
      sent += part.size
      if (onProgress) onProgress(Math.min(95, Math.round((sent / totalBytes) * 95)))
    }
    out.append(k, new File([JSON.stringify({ upload_id: id, total })], v.name || 'file', { type: STAGED_TYPE }))
  }
  return out
}

export function upload(path, formData, onProgress) {
  let xhr
  const ctrl = new AbortController()
  const promise = stageLargeFiles(path, formData, onProgress, ctrl.signal).then((body) => new Promise((resolve, reject) => {
    xhr = new XMLHttpRequest()
    xhr.open('POST', BASE + path)
    xhr.withCredentials = true
    xhr.setRequestHeader('X-CSRF-Token', csrfFor(path))
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => {
      let body = null
      try { body = JSON.parse(xhr.responseText) } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body)
      const err = body?.error || {}
      if (xhr.status === 401) emitExpired(path, err.code)
      reject(new ApiError(xhr.status, err.code || (xhr.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_FAILED'), err.message, err.details, err.params))
    }
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR'))
    xhr.onabort = () => reject(new ApiError(0, 'ABORTED'))
    xhr.send(body)
  }))
  promise.abort = () => { ctrl.abort(); xhr?.abort() }
  return promise
}

/** Download an authorized file as a blob and save it with its server-provided name. */
export async function downloadFile(url, fallbackName = 'download') {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw await parseError(res, url.replace(BASE, ''))
  const blob = await res.blob()
  const cd = res.headers.get('Content-Disposition') || ''
  const m = cd.match(/filename\*=UTF-8''([^;]+)/) || cd.match(/filename="([^"]+)"/)
  const name = m ? decodeURIComponent(m[1]) : fallbackName
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return { blob, name }
}

/** POST JSON and receive a binary response (e.g. generated PDF). */
export async function postForBlob(path, body) {
  let res
  try {
    res = await fetch(BASE + path, { method: 'POST', credentials: 'same-origin', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Accept: 'application/pdf', 'X-CSRF-Token': csrfFor(path) } })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR')
  }
  if (!res.ok) throw await parseError(res, path)
  return res.blob()
}

export async function fetchBlob(url) {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw await parseError(res, url.replace(BASE, ''))
  return res.blob()
}

export const apiBase = BASE
