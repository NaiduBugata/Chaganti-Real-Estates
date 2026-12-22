import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import i18n, { LANGUAGES } from '../i18n'
import { api } from '../services/api'
import { useAdminAuth } from './AdminAuthContext'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const LanguageContext = createContext(null)

/**
 * Applies a language instantly through i18next and persists it to the signed-in account (MongoDB is authoritative).
 * If saving fails, the previous language is restored so the screen and the saved preference never disagree.
 */
export function LanguageProvider({ children }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const agent = useAuth()
  const adminCtx = useAdminAuth()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const isAdmin = pathname.startsWith('/admin')

  const current = LANGUAGES.includes(i18n.language) ? i18n.language : 'en'

  const persist = useCallback(async (language) => {
    const res = await api.patch(isAdmin ? '/admin/auth/preferences/language' : '/auth/preferences/language', { language })
    const merge = (u) => (u ? { ...u, preferences: { ...(u.preferences || {}), language: res.language, language_selected: res.language_selected } } : u)
    if (isAdmin) adminCtx.setAdmin(merge(adminCtx.admin))
    else agent.setUser(merge(agent.user))
    return res
  }, [isAdmin, adminCtx, agent])

  /** Change language for a signed-in user. Returns true on success. */
  const setLanguage = useCallback(async (language) => {
    if (!LANGUAGES.includes(language) || busy.current) return false
    busy.current = true
    setSaving(true)
    const previous = i18n.language
    await i18n.changeLanguage(language)
    try {
      await persist(language)
      return true
    } catch (e) {
      await i18n.changeLanguage(previous)
      toast.error(t('language.save_failed', { message: e.message }))
      return false
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [persist, toast, t])

  const toggleLanguage = useCallback(() => setLanguage(current === 'en' ? 'te' : 'en'), [current, setLanguage])

  /** Pre-login pages: switch the display language locally only (nothing is saved). */
  const previewLanguage = useCallback((language) => { if (LANGUAGES.includes(language)) i18n.changeLanguage(language) }, [])

  return (
    <LanguageContext.Provider value={{ language: current, saving, setLanguage, toggleLanguage, previewLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

export const useLanguage = () => useContext(LanguageContext)
