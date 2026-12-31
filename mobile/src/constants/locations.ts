import { t } from '../i18n'

/** State names are stored in English (stable values); only the label is translated. Same list as the web app. */
export const STATES = [
  'Andhra Pradesh', 'Telangana', 'Karnataka', 'Tamil Nadu', 'Kerala', 'Maharashtra', 'Odisha', 'Andaman and Nicobar Islands', 'Arunachal Pradesh',
  'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
export const DEFAULT_STATE = 'Andhra Pradesh'
export const stateKey = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '_')
export const stateLabel = (name?: string | null) => (name ? t(`indian_states.${stateKey(name)}`, { defaultValue: name }) : '')
export const stateOptions = () => STATES.map((s) => ({ value: s, label: stateLabel(s) }))

export const MOBILE_RE = /^(\+?91[\s-]?)?0?[6-9]\d{4}[\s-]?\d{5}$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
/** Same password rule as the web app and backend: at least 10 characters with a letter and a digit. */
export const passwordProblem = (v: string): string | null =>
  !v ? t('validation.required') : v.length < 10 ? t('validation.password_min') : !(/[A-Za-z]/.test(v) && /\d/.test(v)) ? t('validation.weak_password') : null
