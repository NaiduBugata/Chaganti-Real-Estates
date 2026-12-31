import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import i18n from '../i18n'
import { radius, space } from '../theme/tokens'
import { Row, T } from './ui'

/** The Chaganti Real Estate mark (same artwork as the web favicon). */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs><LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#2E8B57" /><Stop offset="1" stopColor="#134E4A" /></LinearGradient></Defs>
      <Rect width="64" height="64" rx="14" fill="url(#lg)" />
      <Path d="M18 46V26l14-9 14 9v20H36V35h-8v11z" fill="#fff" />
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

/** Small English / తెలుగు switch for screens before sign-in (no duplicate selectors elsewhere). */
export function LanguageSwitch() {
  const { c } = useTheme()
  const { user, setLanguage } = useAuth()
  useTranslation()
  const set = (l: 'en' | 'te') => (user ? setLanguage(l) : i18n.changeLanguage(l))
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: radius.pill, padding: 3 }}>
      {(['en', 'te'] as const).map((l) => {
        const on = i18n.language === l
        return (
          <Pressable key={l} onPress={() => set(l)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={{ paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: on ? c.surface : 'transparent' }}>
            <T variant="small" weight="600" color={on ? c.primary : c.text2}>{l === 'en' ? 'English' : 'తెలుగు'}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function AuthShell({ children, title, subtitle }: { children: ReactNode; title: string; subtitle?: string }) {
  const { c } = useTheme()
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.lg, flexGrow: 1 }}>
        <Row between><Brand compact /><LanguageSwitch /></Row>
        <View style={{ backgroundColor: c.glass, borderRadius: radius.xl, borderWidth: 1, borderColor: c.glassBorder, padding: space.xl, gap: space.lg }}>
          <View style={{ gap: 4 }}>
            <T variant="h1">{title}</T>
            {subtitle ? <T muted>{subtitle}</T> : null}
          </View>
          {children}
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}
