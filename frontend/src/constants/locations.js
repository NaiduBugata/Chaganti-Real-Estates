import i18n from '../i18n'

/** State names are stored in English (stable values); only the dropdown label is translated. */
const STATES = [
  'Andhra Pradesh', 'Telangana', 'Karnataka', 'Tamil Nadu', 'Kerala', 'Maharashtra', 'Odisha', 'Andaman and Nicobar Islands', 'Arunachal Pradesh',
  'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
export const STATE_NAMES = STATES
export const stateKey = (name) => name.toLowerCase().replace(/[^a-z]+/g, '_')
export const stateLabel = (name) => (name ? i18n.t(`indian_states.${stateKey(name)}`, { defaultValue: name }) : '')
export const stateOptions = () => STATES.map((s) => ({ value: s, label: stateLabel(s) }))

const MOBILE_RE = /^(\+?91[\s-]?)?0?[6-9]\d{4}[\s-]?\d{5}$/
const t = (k) => i18n.t(k)

// Getters so each render (spread into react-hook-form rules) picks up the current language.
export const MOBILE_RULE = { get pattern() { return { value: MOBILE_RE, message: t('validation.invalid_mobile') } } }
export const OPTIONAL_MOBILE_RULE = { validate: (v) => !v || MOBILE_RE.test(v) || t('validation.invalid_mobile') }
export const EMAIL_RULE = { get pattern() { return { value: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, message: t('validation.invalid_email') } } }
export const PASSWORD_RULE = {
  get minLength() { return { value: 10, message: t('validation.password_min') } },
  validate: (v) => (/[A-Za-z]/.test(v) && /\d/.test(v)) || t('validation.weak_password'),
}
