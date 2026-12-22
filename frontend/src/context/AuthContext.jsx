import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import i18n from '../i18n'
import { api } from '../services/api'
import { useTheme } from './ThemeContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const { syncAccount } = useTheme()

  /** Language comes from the account; the theme the user picked in this browser is kept and saved to the account. */
  const applyPrefs = useCallback((u) => {
    const p = u?.preferences || {}
    const push = syncAccount(p.theme)
    if (push) api.patch('/agent/me/preferences', { theme: push }).catch(() => {})
    if (p.language_selected && p.language && p.language !== i18n.language) i18n.changeLanguage(p.language)
  }, [syncAccount])

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.get('/auth/me')
      applyPrefs(user)
      setUser(user)
      return user
    } catch {
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [applyPrefs])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    const onExpired = (e) => {
      if (e.detail?.admin) return
      if (e.detail?.code === 'ACCOUNT_SUSPENDED') sessionStorage.setItem('cre-suspended', '1')
      setUser(null)
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [refresh])

  const applyUser = useCallback((u) => {
    setUser(u)
    applyPrefs(u)
  }, [applyPrefs])

  const login = async (identifier, password) => {
    const { user } = await api.post('/auth/login', { identifier, password })
    applyUser(user)
    return user
  }
  const register = async (data) => {
    const { user } = await api.post('/auth/register', data)
    applyUser(user)
    return user
  }
  const logout = async () => {
    try { await api.post('/auth/logout') } catch { /* already signed out */ }
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, setUser: applyUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
