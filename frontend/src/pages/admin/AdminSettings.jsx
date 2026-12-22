import { useEffect } from 'react'
import { KeyRound, Languages, Moon, Palette, Sun } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { PASSWORD_RULE } from '../../constants/locations'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { useToast } from '../../context/ToastContext'
import useThemeSwitch from '../../hooks/useThemeSwitch'
import { api } from '../../services/api'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from '../../components/common/LanguageSwitcher'

export default function AdminSettings() {
  const { t } = useTranslation()
  const { admin } = useAdminAuth()
  const { theme, setTheme } = useThemeSwitch()
  const toast = useToast()
  const [params] = useSearchParams()
  const pw = useForm()
  useEffect(() => {
    if (params.get('section') === 'password') document.getElementById('password-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [params])
  const changePassword = async (v) => {
    try { await api.post('/admin/auth/password/change', v); pw.reset(); toast.success(t('admin.settings.password_updated')) }
    catch (e) { toast.error(applyServerErrors(e, pw.setError) || t('errors.ACTION_FAILED')) }
  }
  return (
    <div className="stack lg">
      <PageHeader title={t('nav.account_settings')} description={admin.email} />
      <div className="grid grid-2">
        <form id="password-section" className="card card-pad stack" onSubmit={pw.handleSubmit(changePassword)} noValidate>
          <div className="section-title"><KeyRound />{t('admin.settings.change_password')}</div>
          <PasswordInput label={t('fields.current_password')} error={pw.formState.errors.current_password?.message} {...pw.register('current_password', { required: t('validation.required') })} />
          <PasswordInput label={t('fields.new_password')} autoComplete="new-password" hint={t('auth.password_hint')} error={pw.formState.errors.new_password?.message} {...pw.register('new_password', { required: t('validation.required'), ...PASSWORD_RULE })} />
          <PasswordInput label={t('fields.confirm_new_password')} autoComplete="new-password" error={pw.formState.errors.confirm_password?.message}
            {...pw.register('confirm_password', { required: t('validation.required'), validate: (v) => v === pw.watch('new_password') || t('validation.passwords_mismatch') })} />
          <div><button className="btn btn-primary" disabled={pw.formState.isSubmitting}>{t('settings.update_password')}</button></div>
        </form>
        <div className="stack">
          <div className="card card-pad stack">
            <div className="section-title"><Palette />{t('settings.appearance')}</div>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}><Sun size={14} /> {t('settings.light')}</button>
              <button className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}><Moon size={14} /> {t('settings.dark')}</button>
            </div>
          </div>
          <div className="card card-pad stack">
            <div className="section-title"><Languages />{t('settings.language')}</div>
            <LanguageSwitcher variant="row" />
          </div>
        </div>
      </div>
    </div>
  )
}
