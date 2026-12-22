import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import i18n from '../i18n'
import { api } from '../services/api'
import { useTheme } from './ThemeContext'

const AdminAuthContext = createContext(null)

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null)
  const [loading, setLoading] = useState(true)
  const { syncAccount } = useTheme()

  const applyAdmin = useCallback((u) => {
    setAdmin(u)
    const p = u?.preferences || {}
    const push = syncAccount(p.theme)
    if (push) api.patch('/admin/auth/preferences/theme', { theme: push }).catch(() => {})
    if (p.language_selected && p.language && p.language !== i18n.language) i18n.changeLanguage(p.language)
  }, [syncAccount])

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.get('/admin/auth/me')
      applyAdmin(user)
      return user
    } catch {
      setAdmin(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [applyAdmin])

  // Only check the admin session when the admin portal is actually opened.
  const { pathname } = useLocation()
  const checked = useRef(false)
  useEffect(() => {
    if (!checked.current && pathname.startsWith('/admin')) {
      checked.current = true
      refresh()
    }
  }, [pathname, refresh])
  useEffect(() => {
    const onExpired = (e) => {
      if (!e.detail?.admin) return
      if (e.detail.code === 'PASSWORD_SETUP_REQUIRED') refresh()
      else setAdmin(null)
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [refresh])

  const login = async (email, password) => {
    const { user } = await api.post('/admin/auth/login', { email, password })
    applyAdmin(user)
    return user
  }
  const logout = async () => {
    try { await api.post('/admin/auth/logout') } catch { /* ignore */ }
    setAdmin(null)
  }
  return <AdminAuthContext.Provider value={{ admin, loading, login, logout, refresh, setAdmin }}>{children}</AdminAuthContext.Provider>
}

export const useAdminAuth = () => useContext(AdminAuthContext)
