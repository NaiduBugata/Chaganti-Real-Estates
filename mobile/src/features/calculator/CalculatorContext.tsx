import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { TourTarget } from '../tour/AppTour'
import AreaCalculator, { type CalcInitial, type CalcResult } from './AreaCalculator'

/**
 * One calculator for the whole app. It opens as an overlay on top of the current screen (no navigation), so
 * anything typed in a form stays where it is. A form can register itself as the target: the calculator then starts
 * from the form's sides and offers "Use Calculated Area", which hands the result back to that form only.
 */
type Target = { initial: () => CalcInitial | undefined; onUse: (r: CalcResult) => void }
type Ctx = { open: () => void; setTarget: (t: Target | null) => void }
const CalcCtx = createContext<Ctx>({ open: () => {}, setTarget: () => {} })

export function CalculatorProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false)
  const target = useRef<Target | null>(null)
  const [snapshot, setSnapshot] = useState<{ initial?: CalcInitial; onUse?: (r: CalcResult) => void }>({})
  const open = useCallback(() => {
    const tg = target.current
    setSnapshot(tg ? { initial: tg.initial(), onUse: tg.onUse } : {})
    setVisible(true)
  }, [])
  const setTarget = useCallback((t: Target | null) => { target.current = t }, [])
  return (
    <CalcCtx.Provider value={{ open, setTarget }}>
      {children}
      <AreaCalculator visible={visible} onClose={() => setVisible(false)} initial={snapshot.initial} onUse={snapshot.onUse} />
    </CalcCtx.Provider>
  )
}

export const useCalculator = () => useContext(CalcCtx)

/** A form screen calls this so the floating button on that screen fills the form. */
export function useCalculatorTarget(initial: () => CalcInitial | undefined, onUse: (r: CalcResult) => void, enabled = true) {
  const { setTarget } = useCalculator()
  const ref = useRef({ initial, onUse })
  useEffect(() => { ref.current = { initial, onUse } })
  useFocusEffect(useCallback(() => {
    if (!enabled) return undefined
    setTarget({ initial: () => ref.current.initial(), onUse: (r) => ref.current.onUse(r) })
    return () => setTarget(null)
  }, [enabled, setTarget]))
}

/**
 * Round Sea Green calculator button, bottom-right, above the tab bar on tab screens.
 * Shown on every agent screen except Home (Home has its own tile).
 */
export function FloatingCalculator({ aboveTabs = false, lift = 0 }: { aboveTabs?: boolean; lift?: number }) {
  const { open } = useCalculator()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const bottom = (aboveTabs ? 16 : insets.bottom + 20) + lift
  return (
    <View style={{ position: 'absolute', right: 18, bottom }}>
    <TourTarget name={aboveTabs ? 'calc' : 'calc-screen'}>
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={t('areaCalc.title')}
      style={({ pressed }) => ({
        width: 52, height: 52, borderRadius: 26, backgroundColor: '#287D56',
        alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1,
        shadowColor: '#0b2f24', shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
      })}>
      <Ionicons name="calculator" size={24} color="#FFFFFF" />
    </Pressable>
    </TourTarget>
    </View>
  )
}
