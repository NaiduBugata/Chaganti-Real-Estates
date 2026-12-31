import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Animated, Pressable, ScrollView, View, RefreshControl, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { radius, space } from '../theme/tokens'
import { Button, Card, T, type IconName } from './ui'

/* ---------------- screen ---------------- */
/** Scrollable screen with the app background, pull-to-refresh and room for the bottom bar / floating button. */
export function Screen({ children, refreshing, onRefresh, scroll = true, padded = true, style, bottomPad = 96, ...rest }:
  { children?: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean; padded?: boolean; style?: StyleProp<ViewStyle>; bottomPad?: number } & ScrollViewProps) {
  const { c } = useTheme()
  const body = [{ padding: padded ? space.lg : 0, gap: space.md, paddingBottom: bottomPad }, style]
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.background }, ...body]}>{children}</View>
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={body} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} /> : undefined} {...rest}>
      {children}
    </ScrollView>
  )
}

/* ---------------- states ---------------- */
export function Loading({ label }: { label?: string }) {
  const { c } = useTheme()
  return <View style={{ padding: space.xxl, alignItems: 'center', gap: space.sm }}><ActivityIndicator color={c.primary} size="large" />{label ? <T muted>{label}</T> : null}</View>
}

export function EmptyState({ icon = 'file-tray-outline', title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const { c } = useTheme()
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={26} color={c.primary} /></View>
      <T variant="h3" center>{title}</T>
      {message ? <T muted center>{message}</T> : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </Card>
  )
}

export function ErrorState({ error, onRetry }: { error: any; onRetry?: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const offline = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT'
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <Ionicons name={offline ? 'cloud-offline-outline' : 'alert-circle-outline'} size={34} color={c.danger} />
      <T variant="h3" center>{offline ? t('mobile.offline_title') : t('states.error_title', { defaultValue: t('errors.GENERIC') })}</T>
      <T muted center>{offline ? t('mobile.offline_text') : error?.message || t('errors.GENERIC')}</T>
      {onRetry ? <Button title={t('actions.retry')} icon="refresh" kind="secondary" small onPress={onRetry} /> : null}
    </Card>
  )
}

export function Notice({ tone = 'info', icon, children }: { tone?: 'info' | 'warning' | 'danger' | 'success'; icon?: IconName; children: ReactNode }) {
  const { c } = useTheme()
  const m = { info: [c.infoSoft, c.info], warning: [c.warningSoft, c.warning], danger: [c.dangerSoft, c.danger], success: [c.successSoft, c.success] } as const
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, backgroundColor: m[tone][0], borderRadius: radius.md, padding: space.md, alignItems: 'flex-start' }}>
      <Ionicons name={icon || (tone === 'danger' ? 'alert-circle' : tone === 'warning' ? 'warning' : tone === 'success' ? 'checkmark-circle' : 'information-circle')} size={19} color={m[tone][1]} />
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <T variant="small" color={m[tone][1]}>{children}</T> : children}</View>
    </View>
  )
}

/* ---------------- toast ---------------- */
type ToastKind = 'success' | 'error' | 'info'
type ToastApi = { success: (m: string) => void; error: (e: unknown) => void; info: (m: string) => void }
const ToastCtx = createContext<ToastApi>({ success: () => {}, error: () => {}, info: () => {} })

/** Small message at the top of the screen; errors show the translated server message. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const [msg, setMsg] = useState<{ text: string; kind: ToastKind } | null>(null)
  const anim = useRef(new Animated.Value(0)).current
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const show = useCallback((text: string, kind: ToastKind) => {
    if (timer.current) clearTimeout(timer.current)
    setMsg({ text, kind })
    Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }).start()
    timer.current = setTimeout(() => Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null)), kind === 'error' ? 4500 : 2800)
  }, [anim])
  const api: ToastApi = {
    success: (m) => show(m, 'success'),
    info: (m) => show(m, 'info'),
    error: (e: any) => show(typeof e === 'string' ? e : e?.message || 'Error', 'error'),
  }
  const color = msg?.kind === 'error' ? c.danger : msg?.kind === 'success' ? c.success : c.info
  return (
    <ToastCtx.Provider value={api}>
      {children}
      {msg ? (
        <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: insets.top + 8, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }}>
          <Pressable onPress={() => setMsg(null)} accessibilityRole="alert"
            style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.md, padding: space.md, borderLeftWidth: 4, borderLeftColor: color, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, elevation: 6 }}>
            <Ionicons name={msg.kind === 'error' ? 'alert-circle' : msg.kind === 'success' ? 'checkmark-circle' : 'information-circle'} size={20} color={color} />
            <T variant="small" style={{ flex: 1 }}>{msg.text}</T>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)
