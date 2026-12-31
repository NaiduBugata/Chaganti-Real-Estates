import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import i18n, { LANGUAGES, type Lang } from '../i18n'
import { api, setUnauthorizedHandler } from '../services/api'
import { clearSession, loadSession, saveSession, type Session } from '../services/session'
import { useTheme } from './ThemeContext'
import { clearDiskCache } from '../utils/cache'
import { clearTeluguCache } from '../features/share/telugu'

export type User = {
  id: string; full_name: string; email?: string; mobile?: string; status?: string; agent_id?: string; photo_url?: string | null
  display_name_te?: string | null; preferences?: { theme?: string; language?: Lang; language_selected?: boolean; tour_completed?: boolean; notifications?: Record<string, boolean> }
  [k: string]: any
}

type Ctx = {
  user: User | null
  loading: boolean
  suspended: boolean
  login: (identifier: string, password: string) => Promise<User>
  register: (data: Record<string, any>) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<User | null>
  setUser: (u: User | null) => void
  setLanguage: (lang: Lang) => Promise<boolean>
}

const AuthCtx = createContext<Ctx>(null as never)

/**
 * Signed-in agent. The backend issues the session; this device keeps only its token in secure storage.
 * Signing out (or an expired session) clears the token and every cached record of the agent.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const { setPref } = useTheme()
  const [user, setUserState] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [suspended, setSuspended] = useState(false)

  const applyPrefs = useCallback((u: User | null) => {
    const p = u?.preferences || {}
    if (p.language_selected && p.language && LANGUAGES.includes(p.language) && p.language !== i18n.language) i18n.changeLanguage(p.language)
    if (p.theme === 'light' || p.theme === 'dark' || p.theme === 'system') setPref(p.theme)
  }, [setPref])

  const wipe = useCallback(async () => {
    await clearSession()
    qc.cancelQueries()
    qc.clear()
    clearDiskCache()
    clearTeluguCache()
    setUserState(null)
  }, [qc])

  const refresh = useCallback(async () => {
    try {
      const s = await loadSession()
      if (!s) { setUserState(null); return null }
      const { user: u } = await api.get<{ user: User }>('/auth/me')
      applyPrefs(u)
      setUserState(u)
      return u
    } catch (e: any) {
      if (e?.status === 401 || e?.status === 403) await wipe()
      return null
    } finally {
      setLoading(false)
    }
  }, [applyPrefs, wipe])

  useEffect(() => { refresh() }, [refresh])
  useEffect(() => {
    setUnauthorizedHandler((code) => {
      if (code === 'ACCOUNT_SUSPENDED') setSuspended(true)
      wipe()
    })
  }, [wipe])

  const begin = useCallback(async (path: string, body: Record<string, any>) => {
    await wipe() // never mix two accounts' cached data
    const res = await api.post<{ user: User; session?: Session }>(path, body)
    if (!res.session?.token) throw new Error(i18n.t('errors.GENERIC'))
    await saveSession(res.session)
    setSuspended(false)
    applyPrefs(res.user)
    setUserState(res.user)
    return res.user
  }, [wipe, applyPrefs])

  const value = useMemo<Ctx>(() => ({
    user, loading, suspended,
    login: (identifier, password) => begin('/auth/login', { identifier, password }),
    register: (data) => begin('/auth/register', data),
    logout: async () => {
      try { await api.post('/auth/logout') } catch { /* already signed out */ }
      await wipe()
    },
    refresh,
    setUser: (u) => { setUserState(u); applyPrefs(u) },
    setLanguage: async (lang) => {
      const previous = i18n.language
      await i18n.changeLanguage(lang)
      try {
        const res = await api.patch<{ language: Lang; language_selected: boolean }>('/auth/preferences/language', { language: lang })
        setUserState((u) => (u ? { ...u, preferences: { ...(u.preferences || {}), language: res.language, language_selected: res.language_selected } } : u))
        return true
      } catch {
        await i18n.changeLanguage(previous)
        return false
      }
    },
  }), [user, loading, suspended, begin, refresh, wipe, applyPrefs])

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
