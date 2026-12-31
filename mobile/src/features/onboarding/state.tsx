import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import * as SecureStore from 'expo-secure-store'

/** Whether the intro screens were already seen on this phone (kept across app updates). */
const KEY = 'cre.onboarded.v1'
const Ctx = createContext<{ done: boolean | null; finish: () => void }>({ done: true, finish: () => {} })
export const useOnboarding = () => useContext(Ctx)

export function OnboardingProvider({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const [done, setDone] = useState<boolean | null>(null)
  useEffect(() => { SecureStore.getItemAsync(KEY).then((v) => setDone(v === '1')).catch(() => setDone(true)) }, [])
  const finish = useCallback(() => { setDone(true); SecureStore.setItemAsync(KEY, '1').catch(() => {}) }, [])
  // someone already signed in (e.g. after an update) never sees the intro
  useEffect(() => { if (signedIn && done === false) finish() }, [signedIn, done, finish])
  return <Ctx.Provider value={{ done, finish }}>{children}</Ctx.Provider>
}
