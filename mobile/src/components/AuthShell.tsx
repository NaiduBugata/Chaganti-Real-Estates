import { useState, type ReactNode } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import i18n from '../i18n'
import { radius, space } from '../theme/tokens'
import { Row, T } from './ui'

/** The official Chaganti Real Estate mark (same artwork as the web logo, favicon and app icon). */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs><LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#2E8B57" /><Stop offset="1" stopColor="#134E4A" /></LinearGradient></Defs>
      <Rect width="64" height="64" rx="14" fill="url(#lg)" />
      <Path d="M17 50V25l15-10.5L47 25v25z" fill="#fff" />
      <Rect x="12" y="49" width="40" height="3.2" rx="1.6" fill="#fff" />
      <G fill="#186248">
        <Rect x="21.5" y="28" width="6" height="5.5" rx="0.9" /><Rect x="36.5" y="28" width="6" height="5.5" rx="0.9" />
        <Rect x="21.5" y="37" width="6" height="5.5" rx="0.9" /><Rect x="36.5" y="37" width="6" height="5.5" rx="0.9" />
        <Rect x="28.6" y="39.5" width="6.8" height="9.5" rx="0.9" />
      </G>
    </Svg>
  )
}

export function Brand({ compact }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  return (
    <Row gap={10}>
      <Logo size={compact ? 34 : 44} />
      <View>
        <T variant={compact ? 'h3' : 'h2'} color={c.secondary === '#12483C' ? '#12483C' : c.text}>{t('app.name')}</T>
        {!compact ? <T variant="xs" muted>{t('brand.agent_crm')}</T> : null}
      </View>
    </Row>
  )
}

/**
 * Language choice before sign-in: only the current language with a language icon and an arrow. Tapping it opens a
 * small menu with English and తెలుగు; a choice applies at once (and is saved to the account when signed in).
 */
export function LanguageSwitch() {
  const { c } = useTheme()
  const { t } = useTranslation()
  const { user, setLanguage } = useAuth()
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()
  const cur = i18n.language === 'te' ? 'te' : 'en'
  const set = (l: 'en' | 'te') => { setOpen(false); if (l !== cur) (user ? setLanguage(l) : i18n.changeLanguage(l)) }
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('settings.language')} hitSlop={6}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 12, paddingRight: 8, borderRadius: radius.pill,
          backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
        <Ionicons name="language-outline" size={18} color={c.primary} />
        <T variant="small" weight="600">{NAMES[cur]}</T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.text2} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} accessibilityLabel={t('actions.close')}>
          <View style={{ position: 'absolute', top: insets.top + 60, right: space.lg, minWidth: 180, padding: 6, borderRadius: radius.lg,
            backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, elevation: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}>
            {(['en', 'te'] as const).map((l) => {
              const on = cur === l
              return (
                <Pressable key={l} onPress={() => set(l)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46, paddingHorizontal: 12,
                    borderRadius: radius.md, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
                  <T weight={on ? '700' : '500'} color={on ? c.primary : c.text}>{NAMES[l]}</T>
                  {on ? <Ionicons name="checkmark" size={18} color={c.primary} /> : null}
                </Pressable>
              )
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  )
}
const NAMES = { en: 'English', te: 'తెలుగు' } as const

/** Sign-in screens: language menu at the top right, then one centred glass card with the official logo and name. */
export default function AuthShell({ children, title, subtitle }: { children: ReactNode; title: string; subtitle?: string }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, gap: space.md, flexGrow: 1 }}>
        <Row style={{ justifyContent: 'flex-end' }}><LanguageSwitch /></Row>
        <View style={{ flexGrow: 1, justifyContent: 'center' }}>
          <View style={{ backgroundColor: c.glass, borderRadius: radius.xl, borderWidth: 1, borderColor: c.glassBorder, padding: space.xl, gap: space.lg }}>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Logo size={56} />
              <View style={{ alignItems: 'center' }}>
                <T variant="h3" color={c.secondary === '#12483C' ? '#12483C' : c.text}>{t('app.name')}</T>
                <T variant="xs" muted style={{ letterSpacing: 1, textTransform: 'uppercase' }}>{t('auth_layout.agent_tag')}</T>
              </View>
            </View>
            <View style={{ gap: 4, alignItems: 'center' }}>
              <T variant="h2" style={{ textAlign: 'center' }}>{title}</T>
              {subtitle ? <T muted style={{ textAlign: 'center' }}>{subtitle}</T> : null}
            </View>
            {children}
          </View>
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}
