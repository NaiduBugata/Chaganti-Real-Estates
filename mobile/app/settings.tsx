import { useEffect, useState } from 'react'
import { Switch, View } from 'react-native'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import Constants from 'expo-constants'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Row, SectionTitle, T } from '../src/components/ui'
import { FText, Segmented } from '../src/components/forms'
import { Notice, Screen, useToast } from '../src/components/feedback'
import { useAuth } from '../src/context/AuthContext'
import { useTheme, type ThemePref } from '../src/context/ThemeContext'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { api } from '../src/services/api'
import { passwordProblem } from '../src/constants/locations'
import { relative } from '../src/utils/format'
import { space } from '../src/theme/tokens'

const PREFS = ['account_updates', 'plan_updates', 'follow_up_reminders']
const PRIVACY = ['p1', 'p2', 'p3', 'p4', 'p5']

/** Settings: language, theme, in-app alert preferences, password, signed-in devices, privacy (same backend as the web). */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { c, pref, setPref } = useTheme()
  const { user, setUser, setLanguage, logout } = useAuth()
  const toast = useToast()
  const [prefs, setPrefs] = useState<Record<string, boolean>>({ account_updates: true, plan_updates: true, follow_up_reminders: true, ...(user?.preferences?.notifications || {}) })
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api.get<any>('/auth/sessions').then((d) => d.items || []) })
  const pw = useForm<any>({ defaultValues: { current_password: '', new_password: '', confirm_password: '' } })
  useEffect(() => { if (user?.preferences?.notifications) setPrefs((p) => ({ ...p, ...user.preferences!.notifications })) }, [user?.preferences?.notifications])

  const savePrefs = async (patch: any) => {
    try { const d = await api.patch<any>('/agent/me/preferences', patch); if (d?.user) setUser(d.user); toast.success(t('settings.prefs_saved')) } catch (e: any) { toast.error(e.message) }
  }
  const chooseTheme = (p: string) => { setPref(p as ThemePref); if (p !== 'system') savePrefs({ theme: p }) }
  const toggle = (k: string) => { const next = { ...prefs, [k]: !prefs[k] }; setPrefs(next); savePrefs({ notifications: next }) }
  const chooseLang = async (l: string) => { if (!(await setLanguage(l as 'en' | 'te'))) toast.error(t('errors.ACTION_FAILED')) }
  const changePassword = pw.handleSubmit(async (v) => {
    try { await api.post('/auth/password/change', v); pw.reset(); toast.success(t('settings.password_updated')); sessions.refetch() }
    catch (e: any) {
      let general = ''
      for (const [k, m] of Object.entries(e?.fieldErrors?.() || {})) { if (['current_password', 'new_password', 'confirm_password'].includes(k)) pw.setError(k, { message: m as string }); else general ||= m as string }
      toast.error(general || e?.message || t('errors.ACTION_FAILED'))
    }
  })
  const revokeOthers = async () => { try { await api.post('/auth/sessions/revoke-others'); toast.success(t('settings.others_signed_out')); sessions.refetch() } catch (e: any) { toast.error(e.message) } }
  const items: any[] = sessions.data || []
  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Card style={{ gap: space.md }}>
          <SectionTitle icon="language-outline" title={t('settings.language')} />
          <Segmented value={i18n.language === 'te' ? 'te' : 'en'} onChange={chooseLang} options={[{ value: 'en', label: 'English' }, { value: 'te', label: 'తెలుగు' }]} />
          <SectionTitle icon="color-palette-outline" title={t('settings.appearance')} />
          <Segmented value={pref} onChange={chooseTheme} options={[{ value: 'system', label: t('mobile.theme_system') }, { value: 'light', label: t('mobile.theme_light') }, { value: 'dark', label: t('mobile.theme_dark') }]} />
          <T variant="xs" muted>{t('settings.theme_hint')}</T>
        </Card>
        <Card style={{ gap: space.md }}>
          <SectionTitle icon="notifications-outline" title={t('settings.notification_prefs')} />
          {PREFS.map((k) => (
            <Row key={k} gap={space.md}>
              <View style={{ flex: 1 }}><T weight="600" variant="small">{t(`settings.prefs.${k}.title`)}</T><T variant="xs" muted>{t(`settings.prefs.${k}.text`)}</T></View>
              <Switch value={!!prefs[k]} onValueChange={() => toggle(k)} trackColor={{ true: c.primary, false: c.borderStrong }} thumbColor={c.surface} accessibilityLabel={t(`settings.prefs.${k}.title`)} />
            </Row>
          ))}
          <Notice tone="info"><T variant="xs">{t('mobile.push_note')}</T></Notice>
        </Card>
        <Card style={{ gap: space.md }}>
          <SectionTitle icon="key-outline" title={t('nav.change_password')} />
          <FText control={pw.control} name="current_password" label={t('fields.current_password')} secure rules={{ required: t('validation.required') }} />
          <FText control={pw.control} name="new_password" label={t('fields.new_password')} secure hint={t('auth.password_hint')} rules={{ required: t('validation.required'), validate: (x: string) => !passwordProblem(x) || passwordProblem(x)! }} />
          <FText control={pw.control} name="confirm_password" label={t('fields.confirm_new_password')} secure rules={{ required: t('validation.required'), validate: (x: string) => x === pw.getValues('new_password') || t('validation.passwords_mismatch') }} />
          <Button title={t('settings.update_password')} loading={pw.formState.isSubmitting} onPress={changePassword} />
        </Card>
        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="phone-portrait-outline" title={t('settings.security')} />
          <T variant="xs" muted>{t('settings.sessions_hint')}</T>
          {items.map((s) => (
            <Row key={s.id} gap={space.sm} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Ionicons name="phone-portrait-outline" size={18} color={c.text2} />
              <View style={{ flex: 1, minWidth: 0 }}><T variant="small" numberOfLines={1}>{(s.user_agent || t('settings.unknown_device')).slice(0, 70)}</T><T variant="xs" muted>{t('settings.last_active', { time: relative(s.last_seen) })}</T></View>
              {s.current ? <T variant="xs" color={c.success}>{t('settings.this_device')}</T> : null}
            </Row>
          ))}
          <Row gap={space.sm} wrap>
            <Button small kind="secondary" title={t('settings.sign_out_others')} disabled={items.length < 2} onPress={revokeOthers} />
            <Button small kind="dangerOutline" icon="log-out-outline" title={t('nav.logout')} onPress={() => logout()} />
          </Row>
        </Card>
        <Card style={{ gap: space.sm }}>
          <SectionTitle icon="shield-checkmark-outline" title={t('settings.privacy')} />
          {PRIVACY.map((k) => <T key={k} variant="small" muted>• {t(`settings.privacy_points.${k}`)}</T>)}
        </Card>
        <T variant="xs" muted center>{t('mobile.app_version')} {Constants.expoConfig?.version || ''}</T>
      </Screen>
      <FloatingCalculator />
    </View>
  )
}
