import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BackHandler, Modal, Pressable, View, useWindowDimensions, type LayoutRectangle } from 'react-native'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { api } from '../../services/api'
import { radius, space } from '../../theme/tokens'
import { Button, T } from '../../components/ui'

/**
 * Guided tour of the real app: a spotlight on each element with a small card beside it. It only navigates between
 * tabs and reads where things are on screen; it never creates, changes or deletes records. Shown once per account
 * (the flag is saved on the account, shared with the web app) and replayed from Help & Support.
 */
type Rect = { x: number; y: number; width: number; height: number }
const STEPS: { key: string; tab: string; target: string }[] = [
  { key: 'home', tab: '/(tabs)', target: 'tab:index' },
  { key: 'properties', tab: '/(tabs)/properties', target: 'tab:properties' },
  { key: 'buyers', tab: '/(tabs)/buyers', target: 'tab:buyers' },
  { key: 'locker', tab: '/(tabs)/locker', target: 'tab:locker' },
  { key: 'bell', tab: '/(tabs)', target: 'bell' },
  { key: 'calc', tab: '/(tabs)/properties', target: 'calc' },
]

/* ---- where tour targets are on screen (filled by the elements themselves) ---- */
const targets = new Map<string, Rect>()
const startListeners = new Set<() => void>()
export function startAppTour() { startListeners.forEach((f) => f()) }

/** Wrap an element so the tour can find it. */
export function TourTarget({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<any>(null)
  const measure = () => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => { if (width > 0 && height > 0) targets.set(name, { x, y, width, height }) })
  return <View ref={ref} collapsable={false} onLayout={() => setTimeout(measure, 50)}>{children}</View>
}

export default function AppTour() {
  const { user, setUser } = useAuth()
  const [step, setStep] = useState(-1)
  const shownThisRun = useRef(false)
  useEffect(() => {
    const f = () => setStep(0)
    startListeners.add(f)
    return () => { startListeners.delete(f) }
  }, [])
  useEffect(() => {
    if (!user || user.status !== 'approved' || !user.preferences?.language_selected || user.preferences?.tour_completed !== false || shownThisRun.current) return
    // the user object is refreshed right after sign-in; only the timer that actually fires counts
    const id = setTimeout(() => { shownThisRun.current = true; setStep((s) => (s < 0 ? 0 : s)) }, 900)
    return () => clearTimeout(id)
  }, [user])
  const end = () => {
    setStep(-1)
    router.navigate('/(tabs)')
    if (user && user.preferences?.tour_completed !== true) {
      setUser({ ...user, preferences: { ...(user.preferences || {}), tour_completed: true } })
      api.patch('/auth/preferences/tour', { completed: true }).catch(() => {})
    }
  }
  if (step < 0 || !user) return null
  return <TourLayer step={step} setStep={setStep} end={end} />
}

function TourLayer({ step, setStep, end }: { step: number; setStep: (n: number) => void; end: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { width: W, height: H } = useWindowDimensions()
  const s = STEPS[step]
  const [rect, setRect] = useState<Rect | null>(null)
  const [card, setCard] = useState<LayoutRectangle | null>(null)
  useEffect(() => { router.navigate(s.tab as any) }, [s.tab])
  useEffect(() => {
    setRect(null)
    let n = 0
    const id = setInterval(() => {
      const r = targets.get(s.target)
      if (r) setRect((p) => (p && p.x === r.x && p.y === r.y && p.width === r.width && p.height === r.height ? p : r))
      if (++n > 40) clearInterval(id)
    }, 100)
    return () => clearInterval(id)
  }, [s.target])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (step > 0) setStep(step - 1); else end(); return true })
    return () => sub.remove()
  })
  const last = step === STEPS.length - 1
  // tab icons are small: widen the spotlight to cover the label as well
  const tab = s.target.startsWith('tab:')
  const pad = 8
  const hole = rect && (tab
    ? { x: rect.x - 18, y: rect.y - 8, width: rect.width + 36, height: rect.height + 30 }
    : { x: rect.x - pad, y: rect.y - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 })
  const cardW = Math.min(320, W - space.lg * 2)
  const ch = card?.height || 180
  let top = H / 2 - ch / 2
  let left = (W - cardW) / 2
  if (hole) {
    const below = hole.y + hole.height + 12
    top = below + ch < H - 12 ? below : Math.max(12, hole.y - 12 - ch)
    left = Math.max(space.lg, Math.min(hole.x + hole.width / 2 - cardW / 2, W - cardW - space.lg))
  }
  const dim = 'rgba(8,20,16,0.62)'
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (step > 0 ? setStep(step - 1) : end())}>
      <View style={{ flex: 1 }} accessibilityViewIsModal>
        {hole ? (
          <>
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.max(0, hole.y), backgroundColor: dim }} />
            <View style={{ position: 'absolute', left: 0, right: 0, top: hole.y + hole.height, bottom: 0, backgroundColor: dim }} />
            <View style={{ position: 'absolute', left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.height, backgroundColor: dim }} />
            <View style={{ position: 'absolute', left: hole.x + hole.width, right: 0, top: hole.y, height: hole.height, backgroundColor: dim }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: radius.md, borderWidth: 2, borderColor: '#5FD3A1' }} />
          </>
        ) : <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: dim }} />}
        <Pressable style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => {}} accessible={false} />
        <View onLayout={(e) => setCard(e.nativeEvent.layout)}
          style={{ position: 'absolute', top, left, width: cardW, padding: space.lg, gap: space.sm, borderRadius: radius.lg, backgroundColor: c.surface,
            borderWidth: 1, borderColor: c.border, elevation: 10, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T variant="xs" weight="700" color={c.primary} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>{t('tour.progress', { n: step + 1, total: STEPS.length })}</T>
            <Pressable onPress={end} hitSlop={10} accessibilityRole="button"><T variant="small" weight="600" muted>{t('tour.skip')}</T></Pressable>
          </View>
          <T variant="h3">{t(`tour.steps.${s.key}.title`)}</T>
          <T variant="small" muted>{t(`tour.steps.${s.key}.text`)}</T>
          <View style={{ flexDirection: 'row', gap: 5, marginVertical: 2 }}>
            {STEPS.map((x, i) => <View key={x.key} style={{ height: 6, width: i === step ? 18 : 6, borderRadius: 3, backgroundColor: i === step ? c.primary : i < step ? c.primarySoft : c.border }} />)}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
            {step > 0 ? <Button kind="secondary" small title={t('tour.back')} onPress={() => setStep(step - 1)} /> : <View />}
            <Button small title={last ? t('tour.finish') : t('tour.next')} onPress={() => (last ? end() : setStep(step + 1))} />
          </View>
        </View>
      </View>
    </Modal>
  )
}
