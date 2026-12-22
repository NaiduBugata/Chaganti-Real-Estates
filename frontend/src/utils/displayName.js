import i18n from '../i18n'

/** Telugu display name when Telugu is active (the registered name is never changed). */
export const displayName = (u) => (i18n.language === 'te' && u?.display_name_te) || u?.full_name || ''
