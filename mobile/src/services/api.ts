import { fetch as expoFetch } from 'expo/fetch'
import { File, Paths } from 'expo-file-system'
import { API_BASE, API_ORIGIN } from '../config'
import { translateError, translateValidation } from '../i18n'
import { currentSession } from './session'

/**
 * One client for the existing FastAPI backend. The session token travels as a bearer header (the backend accepts
 * it for agents in place of the browser cookie) and every change also carries the session's CSRF value, exactly
 * as the web app does. The backend stays the only authority for permissions and data.
 */
export class ApiError extends Error {
  status: number
  code: string
  details: any
  params: Record<string, any>
  constructor(status: number, code: string, message?: string, details?: any, params?: Record<string, any>) {
    super(translateError(code, params || {}, message))
    this.status = status
    this.code = code
    this.details = details
    this.params = params || {}
  }
  /** { field: message } for validation errors, keyed by the API field path. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {}
    if (Array.isArray(this.details)) {
      for (const d of this.details) {
        const f = String(d?.field || '').replace(/^body\./, '')
        if (f && !out[f]) out[f] = translateValidation(d)
      }
    }
    return out
  }
}

type Unauthorized = (code?: string) => void
let onUnauthorized: Unauthorized = () => {}
export const setUnauthorizedHandler = (fn: Unauthorized) => { onUnauthorized = fn }

type Query = Record<string, string | number | boolean | null | undefined>
const buildUrl = (path: string, query?: Query) => {
  const qs = Object.entries(query || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&')
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`
}

export function authHeaders(unsafe = false): Record<string, string> {
  const s = currentSession()
  const h: Record<string, string> = { Accept: 'application/json', 'X-Client-Platform': 'mobile' }
  if (s) {
    h.Authorization = `Bearer ${s.token}`
    if (unsafe) h['X-CSRF-Token'] = s.csrf_token
  }
  return h
}

async function parseError(res: Response, path: string): Promise<ApiError> {
  let body: any = null
  try { body = await res.json() } catch { /* not json */ }
  const err = body?.error || {}
  const code = err.code || (res.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'HTTP_ERROR')
  const authPath = path.startsWith('/auth/login') || path.startsWith('/auth/register') || path.startsWith('/auth/password/recovery')
  if (!authPath && (res.status === 401 || (res.status === 403 && code === 'ACCOUNT_SUSPENDED'))) onUnauthorized(code)
  return new ApiError(res.status, code, err.message, err.details, err.params)
}

const TIMEOUT_MS = 30000

export async function request<T = any>(method: string, path: string, opts: { body?: any; query?: Query; signal?: AbortSignal; timeout?: number } = {}): Promise<T> {
  const unsafe = method !== 'GET'
  const headers = authHeaders(unsafe)
  let payload: any
  if (opts.body instanceof FormData) payload = opts.body
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(opts.body) }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? TIMEOUT_MS)
  opts.signal?.addEventListener('abort', () => ctrl.abort())
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), { method, headers, body: payload, signal: ctrl.signal })
  } catch (e: any) {
    if (opts.signal?.aborted) throw e
    throw new ApiError(0, ctrl.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR')
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) throw await parseError(res, path)
  if (unsafe) writeListeners.forEach((fn) => { try { fn(path) } catch { /* listener errors never break a request */ } })
  if (res.status === 204) return null as T
  return (await res.json()) as T
}

type WriteListener = (path: string) => void
const writeListeners = new Set<WriteListener>()
/** Called after every successful change (POST, PATCH, PUT, DELETE), e.g. to re-sync phone reminders. */
export function onSuccessfulWrite(fn: WriteListener): () => void { writeListeners.add(fn); return () => { writeListeners.delete(fn) } }

export const api = {
  get: <T = any>(path: string, query?: Query, opts?: { signal?: AbortSignal }) => request<T>('GET', path, { query, ...opts }),
  post: <T = any>(path: string, body?: any) => request<T>('POST', path, { body: body ?? {} }),
  patch: <T = any>(path: string, body?: any) => request<T>('PATCH', path, { body }),
  put: <T = any>(path: string, body?: any) => request<T>('PUT', path, { body }),
  del: <T = any>(path: string) => request<T>('DELETE', path),
}

/** A file picked on the phone (camera, gallery or document picker). */
export type LocalFile = { uri: string; name: string; type: string; size?: number | null }

// The hosting platform limits one request to about 4.5 MB, so larger files go up in 4 MB parts first and the form
// carries a small placeholder the server swaps for the joined file (same protocol as the web app).
const STAGE_OVER = 3 * 1024 * 1024
const PART = 4 * 1024 * 1024
const STAGED_TYPE = 'application/x-cre-staged'
const newId = () => `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`

async function stage(path: string, f: LocalFile, onProgress?: (p: number) => void): Promise<LocalFile> {
  const file = new File(f.uri)
  const size = f.size ?? file.size
  if (!size || size <= STAGE_OVER) return f
  const bytes = await file.bytes()
  const id = newId()
  const total = Math.ceil(bytes.length / PART)
  for (let i = 0; i < total; i += 1) {
    const part = bytes.slice(i * PART, Math.min(bytes.length, (i + 1) * PART))
    let res: Response
    try {
      res = (await expoFetch(buildUrl('/uploads/chunks', { upload_id: id, index: i, total }), {
        method: 'POST', headers: { ...authHeaders(true), 'Content-Type': 'application/octet-stream' }, body: part,
      })) as unknown as Response
    } catch { throw new ApiError(0, 'NETWORK_ERROR') }
    if (!res.ok) throw await parseError(res, path)
    onProgress?.(Math.round(((i + 1) / total) * 90))
  }
  const placeholder = new File(Paths.cache, `staged-${id}.json`)
  placeholder.create({ overwrite: true })
  placeholder.write(JSON.stringify({ upload_id: id, total }))
  return { uri: placeholder.uri, name: f.name, type: STAGED_TYPE }
}

/** Multipart upload; `files` maps a form field to one or more files, `fields` adds plain values. */
export async function upload<T = any>(path: string, files: Record<string, LocalFile | LocalFile[]>, fields: Record<string, string> = {}, onProgress?: (p: number) => void): Promise<T> {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.append(k, v)
  for (const [k, list] of Object.entries(files)) {
    for (const f of Array.isArray(list) ? list : [list]) {
      const staged = await stage(path, f, onProgress)
      fd.append(k, { uri: staged.uri, name: staged.name, type: staged.type } as any)
    }
  }
  const out = await request<T>('POST', path, { body: fd, timeout: 120000 })
  onProgress?.(100)
  return out
}

/** Absolute URL for a file path returned by the API (e.g. /api/v1/files/...). */
export const fileUrl = (path?: string | null) => (!path ? '' : /^https?:/i.test(path) ? path : `${API_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`)

/** Image source with the session header, for expo-image. */
export const authedImage = (path?: string | null) => (path ? { uri: fileUrl(path), headers: authHeaders(false) } : undefined)

/** Download a protected file into the app cache and return it (for preview or sharing). */
export async function downloadToCache(path: string, filename: string): Promise<File> {
  const safe = filename.replace(/[^\w.\- ]+/g, '_').slice(-120) || 'file'
  const dest = new File(Paths.cache, `${Date.now()}-${safe}`)
  try {
    return await File.downloadFileAsync(fileUrl(path), dest, { headers: authHeaders(false) })
  } catch {
    throw new ApiError(0, 'DOWNLOAD_FAILED')
  }
}

/** POST JSON and save the binary answer (for example a PDF brochure) into the app cache. */
export async function postToFile(path: string, body: unknown, filename: string): Promise<File> {
  const headers = { ...authHeaders(true), 'Content-Type': 'application/json' }
  let res: any
  try { res = await expoFetch(buildUrl(path), { method: 'POST', headers, body: JSON.stringify(body) }) } catch { throw new ApiError(0, 'NETWORK_ERROR') }
  if (!res.ok) throw await parseError(res, path)
  const f = new File(Paths.cache, `${Date.now()}-${filename.replace(/[^\w.\-]+/g, '_')}`)
  f.create({ overwrite: true })
  f.write(new Uint8Array(await res.arrayBuffer()))
  return f
}
