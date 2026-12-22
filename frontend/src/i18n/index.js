import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import te from './locales/te.json'

export const LANGUAGES = ['en', 'te']
const CACHE_KEY = 'cre-lang'

/** localStorage only caches the language for fast first paint; MongoDB (via the API) is authoritative. */
export function cachedLanguage() {
  try { const v = localStorage.getItem(CACHE_KEY); return LANGUAGES.includes(v) ? v : null } catch { return null }
}

const applyDocument = (lng) => {
  document.documentElement.lang = lng
  document.documentElement.dataset.lang = lng
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, te: { translation: te } },
  lng: cachedLanguage() || 'en',
  fallbackLng: 'en',
  supportedLngs: LANGUAGES,
  interpolation: { escapeValue: false },
  returnNull: false,
  react: { useSuspense: false },
})

applyDocument(i18n.language)
i18n.on('languageChanged', (lng) => {
  applyDocument(lng)
  try { localStorage.setItem(CACHE_KEY, lng) } catch { /* storage unavailable */ }
})

export const t = (...args) => i18n.t(...args)
export const currentLanguage = () => (LANGUAGES.includes(i18n.language) ? i18n.language : 'en')
/** Locale used for dates/numbers. Currency always uses Indian grouping (en-IN digits) for consistency. */
export const dateLocale = () => (currentLanguage() === 'te' ? 'te-IN' : 'en-IN')

const humanize = (k) => String(k).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** Display label for a stored enum value. Statuses share one dictionary; other groups are namespaced. */
export function enumLabel(group, key, fallback) {
  if (key === null || key === undefined || key === '') return '—'
  if (group === 'status' || /_statuses$/.test(group)) return i18n.t(`status.${key}`, { defaultValue: fallback || humanize(key) })
  return i18n.t(`enums.${group}.${key}`, { defaultValue: fallback || humanize(key) })
}

export const fieldLabel = (key, fallback) => i18n.t(`propertyFields.${key}`, { defaultValue: fallback || humanize(key) })
export const optionLabel = (key) => i18n.t(`propertyOptions.${key}`, { defaultValue: humanize(key) })

/** Translate a stable backend error code (with params) into the current language. */
export function translateError(code, params = {}, fallback) {
  const p = { ...params }
  if (p.entity) p.entity = i18n.t(`entities.${String(p.entity).toLowerCase().replace(/[\s-]+/g, "_")}`, { defaultValue: p.entity })
  if (p.status) p.status = enumLabel('status', p.status)
  if (p.field) p.field = i18n.t(`propertyFields.${p.field}`, { defaultValue: i18n.t(`fields.${p.field}`, { defaultValue: humanize(p.field) }) })
  if (p.kind) p.kind = i18n.t(`entities.${p.kind}_plural`, { defaultValue: p.kind })
  if (p.type) p.type = i18n.t(`entities.${p.type}`, { defaultValue: p.type })
  // An old server answers an unknown address with NOT_FOUND and no entity: say what that means instead of "{{entity}}".
  if (code === 'NOT_FOUND' && !p.entity) return i18n.t('errors.ROUTE_NOT_FOUND')
  if (code && i18n.exists(`errors.${code}`)) {
    const msg = i18n.t(`errors.${code}`, p)
    if (!/\{\{\s*\w+\s*\}\}/.test(msg)) return msg // never show an unfilled placeholder
  }
  return i18n.t('errors.GENERIC')
}

/** Translate one validation detail from the API ({ type, params, message }). */
export function translateValidation(detail) {
  const type = detail?.type || 'value_error'
  const field = detail?.field || ''
  if (type === 'value_error' && /email/i.test(field)) return i18n.t('validation.invalid_email')
  // A field the server does not know: almost always a backend still running older code than the frontend
  if (type === 'extra_forbidden') {
    const name = field.split('.').pop()
    const label = i18n.exists(`fieldNames.${name}`) ? i18n.t(`fieldNames.${name}`) : name.replace(/_/g, ' ')
    return i18n.t('validation.extra_forbidden_field', { field: label })
  }
  if (i18n.exists(`validation.${type}`)) return i18n.t(`validation.${type}`, detail?.params || {})
  return i18n.t('validation.invalid')
}

export default i18n
