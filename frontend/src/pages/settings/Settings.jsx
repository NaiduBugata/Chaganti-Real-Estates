import { useEffect, useState } from 'react'
import { Bell, KeyRound, Languages, Moon, Palette, Sun } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import { useReauth } from '../../components/common/ReauthDialog'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { PASSWORD_RULE } from '../../constants/locations'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'

const LANGS = { en: 'English', te: 'తెలుగు' }

/** One switch for optional notifications. Account and security notices (account_updates) always stay on. */
export const notificationsOn = (prefs) => (prefs?.plan_updates ?? true) || (prefs?.follow_up_reminders ?? true)
export const notificationsPatch = (on) => ({ notifications: { account_updates: true, plan_updates: on, follow_up_reminders: on } })

export default function Settings() {
  const { t } = useTranslation()
  const { user, setUser } = useAuth()
  const { theme, setTheme } = useTheme()
  const { language, saving: langSaving, setLanguage } = useLanguage()
  const toast = useToast()
  const [notifOn, setNotifOn] = useState(notificationsOn(user.preferences?.notifications))
  const pw = useForm()
  const reauth = useReauth()
  const [params] = useSearchParams()
  useEffect(() => {
    if (params.get('section') === 'password') {
      const el = document.getElementById('password-section')
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el?.querySelector('input')?.focus({ preventScroll: true })
    }
  }, [params])

  const savePrefs = async (patch) => {
    try { const d = await api.patch('/agent/me/preferences', patch); setUser(d.user); toast.success(t('settings.prefs_saved')) } catch (e) { toast.error(e) }
  }
  const chooseTheme = (th) => { if (th !== theme) { setTheme(th); savePrefs({ theme: th }) } }
  const toggleNotifications = () => { const next = !notifOn; setNotifOn(next); savePrefs(notificationsPatch(next)) }
  const changePassword = async (v) => {
    try {
      await reauth.run(() => api.post('/auth/password/change', { new_password: v.new_password, confirm_password: v.confirm_password }))
      pw.reset(); toast.success(t('settings.password_updated'))
    } catch (e) {
      if (e?.cancelled) return
      toast.error(applyServerErrors(e, pw.setError, ['new_password', 'confirm_password']) || t('errors.ACTION_FAILED'))
    }
  }

  return (
    <div className="stack lg settings-page">
      <PageHeader title={t('nav.settings')} />
      <div className="settings-grid">
        <div className="settings-col">
        <section className="card card-pad settings-card">
          <div className="section-title"><Palette />{t('settings.appearance')}</div>
          <div className="segmented" role="group" aria-label={t('settings.appearance')}>
            <button type="button" className={theme === 'light' ? 'active' : ''} aria-pressed={theme === 'light'} onClick={() => chooseTheme('light')}><Sun /> {t('settings.light')}</button>
            <button type="button" className={theme === 'dark' ? 'active' : ''} aria-pressed={theme === 'dark'} onClick={() => chooseTheme('dark')}><Moon /> {t('settings.dark')}</button>
          </div>
        </section>

        <section className="card card-pad settings-card">
          <div className="section-title"><Languages />{t('settings.language')}</div>
          <div className="segmented" role="group" aria-label={t('settings.language')}>
            {['en', 'te'].map((l) => (
              <button key={l} type="button" lang={l} className={language === l ? 'active' : ''} aria-pressed={language === l} disabled={langSaving}
                onClick={() => language !== l && setLanguage(l)}>{LANGS[l]}</button>
            ))}
          </div>
        </section>

        <section className="card card-pad settings-card">
          <label className="switch settings-switch">
            <span className="section-title" style={{ margin: 0 }}><Bell />{t('settings.notifications')}</span>
            <span className="row" style={{ gap: 8 }}>
              <span className="small muted">{notifOn ? t('settings.on') : t('settings.off')}</span>
              <input type="checkbox" checked={notifOn} onChange={toggleNotifications} aria-label={t('settings.notifications')} />
            </span>
          </label>
        </section>
        </div>

        <form id="password-section" className="card card-pad settings-card stack" onSubmit={pw.handleSubmit(changePassword)} noValidate>
          <div className="section-title"><KeyRound />{t('nav.change_password')}</div>
          <PasswordInput label={t('fields.new_password')} autoComplete="new-password" hint={t('auth.password_hint')} error={pw.formState.errors.new_password?.message}
            {...pw.register('new_password', { required: t('validation.required'), ...PASSWORD_RULE })} />
          <PasswordInput label={t('fields.confirm_new_password')} autoComplete="new-password" error={pw.formState.errors.confirm_password?.message}
            {...pw.register('confirm_password', { required: t('validation.required'), validate: (v) => v === pw.watch('new_password') || t('validation.passwords_mismatch') })} />
          <div><button className="btn btn-primary" disabled={pw.formState.isSubmitting}>{pw.formState.isSubmitting && <span className="spinner" />}{t('settings.update_password')}</button></div>
        </form>
      </div>
      {reauth.dialog}
    </div>
  )
}
