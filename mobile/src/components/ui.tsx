import { forwardRef, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useTheme } from '../context/ThemeContext'
import { font, radius, space, TOUCH } from '../theme/tokens'
import { initials } from '../utils/format'

export type IconName = keyof typeof Ionicons.glyphMap

/* ---------------- text ---------------- */
type Variant = 'title' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'xs' | 'label' | 'mono'
export function T({ variant = 'body', color, muted, weight, center, style, ...rest }: TextProps & { variant?: Variant; color?: string; muted?: boolean; weight?: TextStyle['fontWeight']; center?: boolean }) {
  const { c } = useTheme()
  const v: Record<Variant, TextStyle> = {
    title: { fontSize: font.title, fontWeight: font.bold, letterSpacing: -0.3 },
    h1: { fontSize: font.xxl, fontWeight: font.bold },
    h2: { fontSize: font.xl, fontWeight: font.bold },
    h3: { fontSize: font.lg, fontWeight: font.semibold },
    body: { fontSize: font.md },
    small: { fontSize: font.sm },
    xs: { fontSize: font.xs },
    label: { fontSize: font.sm, fontWeight: font.semibold },
    mono: { fontSize: font.sm, fontVariant: ['tabular-nums'], letterSpacing: 0.3 },
  }
  return <Text {...rest} style={[{ color: color || (muted ? c.text2 : c.text) }, v[variant], weight ? { fontWeight: weight } : null, center ? { textAlign: 'center' } : null, style]} />
}

/* ---------------- layout ---------------- */
export function Row({ children, gap = space.sm, style, between, wrap, align = 'center' }: { children?: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; between?: boolean; wrap?: boolean; align?: ViewStyle['alignItems'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap }, between && { justifyContent: 'space-between' }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>
}
export function Stack({ children, gap = space.md, style }: { children?: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ gap }, style]}>{children}</View>
}

/** Rounded glass-like surface used for every card. */
export function Card({ children, style, padded = true, onPress, tone }: { children?: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; onPress?: () => void; tone?: 'mint' | 'plain' }) {
  const { c, scheme } = useTheme()
  const base: ViewStyle = {
    backgroundColor: tone === 'mint' ? c.mint : c.glass, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.glassBorder,
    padding: padded ? space.lg : 0,
    shadowColor: c.shadow, shadowOpacity: scheme === 'dark' ? 0.3 : 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
    // Android draws elevation shadows through translucent backgrounds as a box inside the card, so glass cards use the border only there.
    elevation: 0,
  }
  if (!onPress) return <View style={[base, style]}>{children}</View>
  return <Pressable onPress={onPress} android_ripple={{ color: c.primarySoft }} style={({ pressed }) => [base, pressed && { opacity: 0.92, transform: [{ scale: 0.995 }] }, style]}>{children}</Pressable>
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme()
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }, style]} />
}

/* ---------------- buttons ---------------- */
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline'
type BtnProps = Omit<PressableProps, 'children' | 'style' | 'onPress'> & { onPress?: (...args: any[]) => unknown; title: string; icon?: IconName; kind?: BtnKind; loading?: boolean; small?: boolean; block?: boolean; style?: StyleProp<ViewStyle> }
export const Button = forwardRef<any, BtnProps>(function Button({ title, icon, kind = 'primary', loading, small, block, disabled, style, ...rest }, ref) {
  const { c } = useTheme()
  const look: Record<BtnKind, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.primary, fg: c.onPrimary },
    secondary: { bg: c.surface, fg: c.text, border: c.borderStrong },
    ghost: { bg: 'transparent', fg: c.primary },
    danger: { bg: c.danger, fg: '#fff' },
    dangerOutline: { bg: 'transparent', fg: c.danger, border: c.danger },
  }
  const l = look[kind]
  const off = disabled || loading
  return (
    <Pressable ref={ref} accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!loading }} disabled={off} {...rest}
      android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
      style={({ pressed }) => [{
        minHeight: small ? 38 : TOUCH + 4, paddingHorizontal: small ? space.md : space.lg, borderRadius: radius.md, backgroundColor: l.bg,
        borderWidth: l.border ? 1 : 0, borderColor: l.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        opacity: off ? 0.55 : pressed ? 0.85 : 1, alignSelf: block ? 'stretch' : 'auto',
      }, style]}>
      {loading ? <ActivityIndicator size="small" color={l.fg} /> : icon ? <Ionicons name={icon} size={small ? 17 : 19} color={l.fg} /> : null}
      <Text numberOfLines={1} style={{ color: l.fg, fontSize: small ? font.sm : font.md, fontWeight: font.semibold, flexShrink: 1 }}>{title}</Text>
    </Pressable>
  )
})

export function IconButton({ icon, onPress, label, color, size = 22, badge, style, disabled }: { icon: IconName; onPress?: () => void; label: string; color?: string; size?: number; badge?: number; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const { c } = useTheme()
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => [{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }, style]}>
      <Ionicons name={icon} size={size} color={color || c.text} />
      {badge ? (
        <View style={{ position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: font.bold }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  )
}

/* ---------------- badges ---------------- */
const TONE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'muted' | 'primary'> = {
  available: 'success', approved: 'success', sold: 'info', completed: 'success', closed: 'success', exact: 'success', sent: 'success', active: 'success', in_progress: 'info',
  under_negotiation: 'warning', on_hold: 'muted', withdrawn: 'muted', draft: 'warning', pending: 'warning', pending_sale: 'warning', scheduled: 'info', partial: 'warning',
  under_review: 'info', in_process: 'info', rejected: 'danger', overdue: 'danger', cancelled: 'muted', resubmission: 'warning', new: 'primary', upcoming: 'info', due: 'warning',
  high: 'danger', medium: 'warning', low: 'muted', urgent: 'danger', revoked: 'muted', suspended: 'danger',
}
export function Badge({ label, tone = 'muted', icon }: { label: string; tone?: 'success' | 'warning' | 'danger' | 'info' | 'muted' | 'primary'; icon?: IconName }) {
  const { c } = useTheme()
  const map = {
    success: [c.successSoft, c.success], warning: [c.warningSoft, c.warning], danger: [c.dangerSoft, c.danger], info: [c.infoSoft, c.info],
    muted: [c.surface2, c.text2], primary: [c.primarySoft, c.primary],
  } as const
  const [bg, fg] = map[tone]
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text numberOfLines={1} style={{ color: fg, fontSize: 12, fontWeight: font.semibold }}>{label}</Text>
    </View>
  )
}
export const StatusBadge = ({ status, label }: { status: string; label: string }) => <Badge label={label} tone={TONE[status] || 'muted'} />

/* ---------------- avatar & icon tile ---------------- */
export function Avatar({ name, uri, size = 44, headers }: { name?: string; uri?: string | null; size?: number; headers?: Record<string, string> }) {
  const { c } = useTheme()
  if (uri) return <Image source={{ uri, headers }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surface2 }} contentFit="cover" transition={150} />
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.primary, fontWeight: font.bold, fontSize: size * 0.36 }}>{initials(name || '')}</Text>
    </View>
  )
}
export function IconTile({ icon, tone = 'primary', size = 40 }: { icon: IconName; tone?: 'primary' | 'walnut' | 'info' | 'warning' | 'danger'; size?: number }) {
  const { c } = useTheme()
  const m = { primary: [c.primarySoft, c.primary], walnut: [c.walnutSoft, c.walnut], info: [c.infoSoft, c.info], warning: [c.warningSoft, c.warning], danger: [c.dangerSoft, c.danger] } as const
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: m[tone][0], alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.52} color={m[tone][1]} />
    </View>
  )
}

/** Label / value pair for detail screens. */
export function Field({ label, value, wide, mono }: { label: string; value?: ReactNode; wide?: boolean; mono?: boolean }) {
  return (
    <View style={{ width: wide ? '100%' : '48%', gap: 2, marginBottom: space.md }}>
      <T variant="xs" muted>{label}</T>
      {typeof value === 'string' || typeof value === 'number' || value == null
        ? <T variant={mono ? 'mono' : 'body'} weight={font.medium}>{value == null || value === '' ? '—' : String(value)}</T> : value}
    </View>
  )
}
export function Fields({ children }: { children?: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>{children}</View>
}

export function SectionTitle({ title, icon, action }: { title: string; icon?: IconName; action?: ReactNode }) {
  const { c } = useTheme()
  return (
    <Row between style={{ marginBottom: space.sm }}>
      <Row gap={6} style={{ flexShrink: 1 }}>{icon ? <Ionicons name={icon} size={18} color={c.primary} /> : null}<T variant="h3" style={{ flexShrink: 1 }}>{title}</T></Row>
      {action}
    </Row>
  )
}

/** A tappable list row with chevron. */
export function ListRow({ title, subtitle, icon, right, onPress, tone }: { title: string; subtitle?: string; icon?: IconName; right?: ReactNode; onPress?: () => void; tone?: 'primary' | 'walnut' | 'info' | 'warning' | 'danger' }) {
  const { c } = useTheme()
  return (
    <Pressable onPress={onPress} disabled={!onPress} android_ripple={{ color: c.primarySoft }} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: TOUCH + 8, opacity: pressed ? 0.7 : 1 }]}>
      {icon ? <IconTile icon={icon} tone={tone} size={38} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight={font.semibold} numberOfLines={1}>{title}</T>
        {subtitle ? <T variant="small" muted numberOfLines={2}>{subtitle}</T> : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={c.text3} /> : null}
    </Pressable>
  )
}
