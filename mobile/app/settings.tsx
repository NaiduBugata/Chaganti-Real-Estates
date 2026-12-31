import { useEffect, useState } from 'react'
import { Switch, View } from 'react-native'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import Constants from 'expo-constants'
import { Button, Card, Row, SectionTitle, T } from '../src/components/ui'
import { FText, Segmented } from '../src/components/forms'
import { Screen, useToast } from '../src/components/feedback'
import { useAuth } from '../src/context/AuthContext'
import { useTheme, type ThemePref } from '../src/context/ThemeContext'
import { useReauth } from '../src/features/account/useReauth'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { api } from '../src/services/api'
import { passwordProblem } from '../src/constants/locations'
import { space } from '../src/theme/tokens'

/** One switch for optional notifications (same rule as the web). Account and security notices always stay on. */
const notificationsOn = (p?: Record<string, boolean>) => (p?.plan_updates ?? true) || (p?.follow_up_reminders ?? true)
const notificationsPatch = (on: boolean) => ({ notifications: { account_updates: true, plan_updates: on, follow_up_reminders: on } })

/** Settings: appearance, language, notifications and password only. Logout lives on the Account tab. */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { c, scheme, setPref } = useTheme()
  const { user, setUser, setLanguage } = useAuth()
  const toast = useToast()
  const reauth = useReauth()
  const [notifOn, setNotifOn] = useState(notificationsOn(user?.preferences?.notifications))
  useEffect(() => { setNotifOn(notificationsOn(user?.preferences?.notifications)) }, [user?.preferences?.notifications])
  const pw = useForm<any>({ defaultValues: { new_password: '', confirm_password: '' } })

  const savePrefs = async (patch: any) => {
    try { const d = await api.patch<any>('/agent/me/preferences', patch); if (d?.user) setUser(d.user); toast.success(t('settings.prefs_saved')) } catch (e: any) { toast.error(e.message) }
  }
  const chooseTheme = (p: string) => { if (p !== scheme) { setPref(p as ThemePref); savePrefs({ theme: p }) } }
  const toggleNotifications = (on: boolean) => { setNotifOn(on); savePrefs(notificationsPatch(on)) }
  const chooseLang = async (l: string) => { if (!(await setLanguage(l as 'en' | 'te'))) toast.error(t('errors.ACTION_FAILED')) }
  const changePassword = pw.handleSubmit(async (v) => {
    try {
      await reauth.run(() => api.post('/auth/password/change', { new_password: v.new_password, confirm_password: v.confirm_password }))
      pw.reset(); toast.success(t('settings.password_updated'))
    } catch (e: any) {
      if (e?.cancelled) return
      let general = ''
      for (const [k, m] of Object.entries(e?.fieldErrors?.() || {})) { if (['new_password', 'confirm_password'].includes(k)) pw.setError(k, { message: m as string }); else general ||= m as string }
      toast.error(general || e?.message || t('errors.ACTION_FAILED'))
    }
  })
  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="color-palette-outline" title={t('settings.appearance')} />
          <Segmented value={scheme} onChange={chooseTheme} options={[{ value: 'light', label: t('settings.light'), icon: 'sunny-outline' }, { value: 'dark', label: t('settings.dark'), icon: 'moon-outline' }]} />
        </Card>
        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="language-outline" title={t('settings.language')} />
          <Segmented value={i18n.language === 'te' ? 'te' : 'en'} onChange={chooseLang} options={[{ value: 'en', label: 'English' }, { value: 'te', label: 'తెలుగు' }]} />
        </Card>
        <Card>
          <Row between gap={space.md}>
            <View style={{ flex: 1 }}><SectionTitle icon="notifications-outline" title={t('settings.notifications')} /></View>
            <T variant="small" muted>{notifOn ? t('settings.on') : t('settings.off')}</T>
            <Switch value={notifOn} onValueChange={toggleNotifications} trackColor={{ true: c.primary, false: c.borderStrong }} thumbColor={c.surface} accessibilityLabel={t('settings.notifications')} />
          </Row>
        </Card>
        <Card style={{ gap: space.md }}>
          <SectionTitle icon="key-outline" title={t('nav.change_password')} />
          <FText control={pw.control} name="new_password" label={t('fields.new_password')} secure hint={t('auth.password_hint')} autoComplete="new-password"
            rules={{ required: t('validation.required'), validate: (x: string) => !passwordProblem(x) || passwordProblem(x)! }} />
          <FText control={pw.control} name="confirm_password" label={t('fields.confirm_new_password')} secure autoComplete="new-password"
            rules={{ required: t('validation.required'), validate: (x: string) => x === pw.getValues('new_password') || t('validation.passwords_mismatch') }} />
          <Button title={t('settings.update_password')} loading={pw.formState.isSubmitting} onPress={changePassword} />
        </Card>
        <T variant="xs" muted center>{t('mobile.app_version')} {Constants.expoConfig?.version || ''}</T>
      </Screen>
      {reauth.sheet}
      <FloatingCalculator />
    </View>
  )
}
