import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import * as SystemUI from 'expo-system-ui'
import { dark, light, type Palette } from '../theme/tokens'

export type ThemePref = 'light' | 'dark' | 'system'
type Ctx = { c: Palette; scheme: 'light' | 'dark'; pref: ThemePref; setPref: (p: ThemePref) => void }

const ThemeCtx = createContext<Ctx>({ c: light, scheme: 'light', pref: 'system', setPref: () => {} })
const KEY = 'cre.theme'

/** Light, dark or follow the phone; the choice is kept on this device (and also saved to the account by Settings). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [pref, setPrefState] = useState<ThemePref>('system')
  useEffect(() => { SecureStore.getItemAsync(KEY).then((v) => { if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v) }).catch(() => {}) }, [])
  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref
  const c = scheme === 'dark' ? dark : light
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.background).catch(() => {}) }, [c.background])
  const value = useMemo(() => ({
    c, scheme, pref,
    setPref: (p: ThemePref) => { setPrefState(p); SecureStore.setItemAsync(KEY, p).catch(() => {}) },
  }), [c, scheme, pref])
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
