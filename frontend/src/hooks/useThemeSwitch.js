import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { useAdminAuth } from '../context/AdminAuthContext'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { api } from '../services/api'

/** Theme switching that saves to the signed-in account (agent or admin); public pages keep it in the browser only. */
export default function useThemeSwitch() {
  const { theme, setTheme } = useTheme()
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { admin } = useAdminAuth()
  const isAdmin = pathname.startsWith('/admin')
  const save = useCallback((th) => {
    setTheme(th)
    if (isAdmin && admin) api.patch('/admin/auth/preferences/theme', { theme: th }).catch(() => {})
    else if (!isAdmin && user) api.patch('/agent/me/preferences', { theme: th }).catch(() => {})
  }, [setTheme, isAdmin, admin, user])
  const toggle = useCallback(() => save(theme === 'dark' ? 'light' : 'dark'), [save, theme])
  return { theme, setTheme: save, toggle }
}
