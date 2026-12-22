import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const KEY = 'cre-theme'
const valid = (t) => t === 'dark' || t === 'light'
const stored = () => { try { const t = localStorage.getItem(KEY); return valid(t) ? t : null } catch { return null } }

/**
 * The one theme source for the whole app. The browser's saved choice (localStorage) always wins; an account's saved
 * theme is only used on a browser that has never chosen one. Changes apply at once, in every open tab.
 */
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => stored() || 'light')
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.documentElement.style.colorScheme = theme
  }, [theme])
  useEffect(() => {
    const onStorage = (e) => { if (e.key === KEY && valid(e.newValue)) setThemeState(e.newValue) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  /** A deliberate choice by the user: apply and remember it in this browser. */
  const setTheme = useCallback((t) => {
    const next = t === 'dark' ? 'dark' : 'light'
    try { localStorage.setItem(KEY, next) } catch { /* private mode */ }
    setThemeState(next)
  }, [])
  const toggle = useCallback(() => setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'), [setTheme])
  /**
   * Reconcile with a signed-in account's saved theme. Returns the theme the account should be updated to, or null.
   * Never overrides what the user picked in this browser.
   */
  const syncAccount = useCallback((accountTheme) => {
    const local = stored()
    if (local) return local !== accountTheme ? local : null
    if (valid(accountTheme)) { setTheme(accountTheme); return null }
    return null
  }, [setTheme])
  return <ThemeContext.Provider value={{ theme, setTheme, toggle, syncAccount }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
