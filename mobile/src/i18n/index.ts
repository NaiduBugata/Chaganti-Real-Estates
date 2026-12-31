import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { getLocales } from 'expo-localization'
import en from '../shared/generated/locales/en.json'
import te from '../shared/generated/locales/te.json'
import { mobileEn, mobileTe } from './mobile'

/** The web app's own English and Telugu translations (copied by `npm run sync`), so both apps say the same thing. */
export const LANGUAGES = ['en', 'te'] as const
export type Lang = (typeof LANGUAGES)[number]

const deviceLang = (): Lang => (getLocales()[0]?.languageCode === 'te' ? 'te' : 'en')

i18n.use(initReactI18next).init({
  resources: { en: { translation: { ...en, mobile: mobileEn } }, te: { translation: { ...te, mobile: mobileTe } } },
  lng: deviceLang(),
  fallbackLng: 'en',
  supportedLngs: [...LANGUAGES],
  interpolation: { escapeValue: false },
  returnNull: false,
  react: { useSuspense: false },
})

export default i18n
export const t = (key: string, opts?: Record<string, unknown>): string => i18n.t(key, opts as never) as unknown as string
export const currentLanguage = (): Lang => (i18n.language === 'te' ? 'te' : 'en')
export const dateLocale = () => (currentLanguage() === 'te' ? 'te-IN' : 'en-IN')

const humanize = (k: string) => String(k).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** Translated label of a stored option value (same keys and rules as the web app). */
export function enumLabel(group: string, key?: string | null, fallback?: string): string {
  if (key === null || key === undefined || key === '') return '—'
  if (group === 'status' || /_statuses$/.test(group)) return t(`status.${key}`, { defaultValue: fallback || humanize(key) })
  return t(`enums.${group}.${key}`, { defaultValue: fallback || humanize(key) })
}
export const fieldLabel = (key: string, fallback?: string) => t(`propertyFields.${key}`, { defaultValue: fallback || humanize(key) })
export const optionLabel = (key: string) => t(`propertyOptions.${key}`, { defaultValue: humanize(key) })

/** Message for an API error code (mirrors the web app's translateError). */
export function translateError(code?: string, params: Record<string, any> = {}, fallback?: string): string {
  const p = { ...params }
  if (p.entity) p.entity = t(`entities.${String(p.entity).toLowerCase().replace(/[\s-]+/g, '_')}`, { defaultValue: p.entity })
  if (p.status) p.status = enumLabel('status', p.status)
  if (p.field) p.field = t(`propertyFields.${p.field}`, { defaultValue: t(`fields.${p.field}`, { defaultValue: humanize(p.field) }) })
  if (p.kind) p.kind = t(`entities.${p.kind}_plural`, { defaultValue: p.kind })
  if (p.type) p.type = t(`entities.${p.type}`, { defaultValue: p.type })
  if (code === 'NOT_FOUND' && !p.entity) return t('errors.ROUTE_NOT_FOUND')
  if (code && i18n.exists(`errors.${code}`)) {
    const msg = t(`errors.${code}`, p)
    if (!/\{\{\s*\w+\s*\}\}/.test(msg)) return msg
  }
  return fallback && !/^[A-Z_]+$/.test(fallback) ? fallback : t('errors.GENERIC')
}

/** Message for one validation detail from the API ({ type, field, params, message }). */
export function translateValidation(detail: any): string {
  const type = detail?.type || 'value_error'
  const field = detail?.field || ''
  if (type === 'value_error' && /email/i.test(field)) return t('validation.invalid_email')
  if (i18n.exists(`validation.${type}`)) return t(`validation.${type}`, detail?.params || {})
  return detail?.message || t('validation.invalid')
}
