import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Brand } from '../src/components/AuthShell'
import { Button, Card, T } from '../src/components/ui'
import { Notice, useToast } from '../src/components/feedback'
import { useAuth } from '../src/context/AuthContext'
import { useTheme } from '../src/context/ThemeContext'
import { radius, space } from '../src/theme/tokens'

/**
 * Shown after sign-in when the account cannot use the CRM yet: waiting for approval, rejected or suspended
 * (the backend decides), or when the agent has not chosen a language yet (same first step as the web app).
 */
export default function Pending() {
  const { t, i18n } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const { user, refresh, logout, setLanguage } = useAuth()
  const [busy, setBusy] = useState(false)
  const [lang, setLang] = useState<'en' | 'te'>(i18n.language === 'te' ? 'te' : 'en')
  const approved = user?.status === 'approved'
  const status = user?.status || 'pending'

  if (approved) {
    const save = async () => {
      setBusy(true)
      const ok = await setLanguage(lang)
      setBusy(false)
      if (!ok) toast.error(t('language.save_failed', { message: '' }))
    }
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, padding: space.lg, gap: space.xl, justifyContent: 'center' }}>
        <Brand />
        <Card style={{ gap: space.lg }}>
          <T variant="h2">{t('mobile.choose_language')}</T>
          {(['en', 'te'] as const).map((l) => {
            const on = lang === l
            return (
              <Pressable key={l} onPress={() => { setLang(l); i18n.changeLanguage(l) }} accessibilityRole="radio" accessibilityState={{ checked: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 2, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.surface }}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.primary : c.text3} />
                <T variant="h3">{l === 'en' ? 'English' : 'తెలుగు'}</T>
              </Pressable>
            )
          })}
          <T variant="small" muted>{t('language.selection_hint')}</T>
          <Button title={t('language.continue')} icon="arrow-forward" onPress={save} loading={busy} block />
        </Card>
      </SafeAreaView>
    )
  }

  const known = ['pending', 'under_review', 'correction_required', 'rejected', 'suspended'].includes(status) ? status : 'pending'
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background, padding: space.lg, gap: space.xl, justifyContent: 'center' }}>
      <Brand />
      <Card style={{ gap: space.md, alignItems: 'center', paddingVertical: space.xxl }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: known === 'rejected' || known === 'suspended' ? c.dangerSoft : c.warningSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={known === 'suspended' ? 'lock-closed' : known === 'rejected' ? 'close-circle' : 'hourglass-outline'} size={30} color={known === 'rejected' || known === 'suspended' ? c.danger : c.warning} />
        </View>
        <T variant="h2" center>{t(`account_status.${known}.title`)}</T>
        <T muted center>{t(`account_status.${known}.text`)}</T>
        {user?.admin_remarks ? <Notice tone="warning"><T variant="small" weight="600">{t('account_status.admin_remarks')}</T><T variant="small">{user.admin_remarks}</T></Notice> : null}
        <T variant="xs" muted center>{t('account_status.signed_in_as', { name: user?.full_name, email: user?.email })}</T>
        <Button title={t('mobile.check_again')} icon="refresh" kind="secondary" loading={busy} block
          onPress={async () => { setBusy(true); await refresh(); setBusy(false); toast.info(t('account_status.refreshed')) }} />
        <Button title={t('nav.logout')} icon="log-out-outline" kind="ghost" onPress={logout} />
      </Card>
    </SafeAreaView>
  )
}
