import { useEffect, useState } from 'react'
import { Bell, BellRing, KeyRound, Languages, LogOut, Monitor, Moon, Palette, ShieldCheck, Sun } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import LanguageSwitcher from '../../components/common/LanguageSwitcher'
import PageHeader from '../../components/common/PageHeader'
import PasswordInput from '../../components/forms/PasswordInput'
import { applyServerErrors } from '../../components/forms/serverErrors'
import { PASSWORD_RULE } from '../../constants/locations'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'
import { relative } from '../../utils/format'
import { disablePush, enablePush, pushStatus, sendTestPush } from '../../utils/push'

const PREFS = ['account_updates', 'plan_updates', 'follow_up_reminders']
const PRIVACY = ['p1', 'p2', 'p3', 'p4', 'p5']

function DesktopNotifications() {
  const { t } = useTranslation()
  const toast = useToast()
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState(null)
  useEffect(() => { pushStatus().then(setStatus) }, [])
  const run = async (name, fn) => { setBusy(name); setResult(null); try { await fn() } catch (e) { toast.error(e) } finally { setBusy('') } }
  const enable = () => run('enable', async () => {
    const s = await enablePush(); setStatus(s)
    if (s === 'enabled') toast.success(t('push.enabled_toast')); else if (s === 'denied') toast.error(t('push.denied'))
  })
  const disable = () => run('disable', async () => { setStatus(await disablePush()) })
  const test = () => run('test', async () => {
    const r = await sendTestPush(); setResult(r)
    if (!r.accepted) setStatus(await pushStatus())
  })
  return (
    <div className="card card-pad stack mod-followups">
      <div className="section-title"><BellRing />{t('push.title')}</div>
      <p className="small muted" style={{ margin: 0 }}>{t('push.intro')}</p>
      {status && <div className={`alert ${status === 'enabled' ? 'alert-success' : status === 'off' ? 'alert-info' : 'alert-warning'}`}>{t(`push.settings_status.${status}`)}</div>}
      <div className="row wrap">
        {status !== 'enabled' && status !== 'unsupported' && status !== 'not_configured' && (
          <button className="btn btn-primary btn-sm" onClick={enable} disabled={!!busy || status === 'denied'}>{busy === 'enable' && <span className="spinner" />}<BellRing /> {t('push.enable_desktop')}</button>)}
        {status === 'enabled' && <>
          <button className="btn btn-primary btn-sm" onClick={test} disabled={!!busy}>{busy === 'test' && <span className="spinner" />}{t('push.send_test')}</button>
          <button className="btn btn-secondary btn-sm" onClick={disable} disabled={!!busy}>{t('push.disable')}</button>
        </>}
      </div>
      {result && <p className={`small ${result.accepted ? 'text-success' : 'text-danger'}`} style={{ margin: 0 }}>{result.accepted ? t('push.test_sent', { count: result.accepted }) : t('push.test_failed')}</p>}
      {status === 'enabled' && <p className="xs muted" style={{ margin: 0 }}>{t('push.os_hint')}</p>}
    </div>
  )
}

export default function Settings() {
  const { t } = useTranslation()
  const { user, setUser, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const [prefs, setPrefs] = useState({ account_updates: true, plan_updates: true, follow_up_reminders: true, ...(user.preferences?.notifications || {}) })
  const [sessions, setSessions] = useState([])
  const pw = useForm()
  const loadSessions = () => api.get('/auth/sessions').then((d) => setSessions(d.items)).catch(() => {})
  useEffect(() => { loadSessions() }, [])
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
  const chooseTheme = (th) => { setTheme(th); savePrefs({ theme: th }) }
  const toggle = (k) => { const next = { ...prefs, [k]: !prefs[k] }; setPrefs(next); savePrefs({ notifications: next }) }
  const changePassword = async (v) => {
    try { await api.post('/auth/password/change', v); pw.reset(); toast.success(t('settings.password_updated')); loadSessions() }
    catch (e) { toast.error(applyServerErrors(e, pw.setError, ['current_password', 'new_password', 'confirm_password']) || t('errors.ACTION_FAILED')) }
  }
  const revokeOthers = async () => { await api.post('/auth/sessions/revoke-others'); toast.success(t('settings.others_signed_out')); loadSessions() }
  const doLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  return (
    <div className="stack lg">
      <PageHeader title={t('nav.settings')} />
      <div className="grid grid-2">
        <div className="card card-pad stack mod-plans">
          <div className="section-title"><Palette />{t('settings.appearance')}</div>
          <div className="segmented" style={{ width: 'fit-content' }}>
            <button className={theme === 'light' ? 'active' : ''} onClick={() => chooseTheme('light')}><Sun size={14} /> {t('settings.light')}</button>
            <button className={theme === 'dark' ? 'active' : ''} onClick={() => chooseTheme('dark')}><Moon size={14} /> {t('settings.dark')}</button>
          </div>
          <p className="small muted">{t('settings.theme_hint')}</p>
          <div className="section-title" style={{ marginTop: 8 }}><Languages />{t('settings.language')}</div>
          <LanguageSwitcher variant="row" />
        </div>
        <div className="card card-pad stack mod-followups">
          <div className="section-title"><Bell />{t('settings.notification_prefs')}</div>
          {PREFS.map((k) => (
            <label key={k} className="checkbox switch"><input type="checkbox" checked={!!prefs[k]} onChange={() => toggle(k)} /><span><strong className="small">{t(`settings.prefs.${k}.title`)}</strong><div className="xs muted">{t(`settings.prefs.${k}.text`)}</div></span></label>
          ))}
          <p className="xs muted">{t('settings.in_app_only')}</p>
        </div>
        <DesktopNotifications />
        <form id="password-section" className="card card-pad stack mod-alerts" onSubmit={pw.handleSubmit(changePassword)} noValidate>
          <div className="section-title"><KeyRound />{t('nav.change_password')}</div>
          <PasswordInput label={t('fields.current_password')} error={pw.formState.errors.current_password?.message} {...pw.register('current_password', { required: t('validation.required') })} />
          <PasswordInput label={t('fields.new_password')} autoComplete="new-password" hint={t('auth.password_hint')} error={pw.formState.errors.new_password?.message} {...pw.register('new_password', { required: t('validation.required'), ...PASSWORD_RULE })} />
          <PasswordInput label={t('fields.confirm_new_password')} autoComplete="new-password" error={pw.formState.errors.confirm_password?.message}
            {...pw.register('confirm_password', { required: t('validation.required'), validate: (v) => v === pw.watch('new_password') || t('validation.passwords_mismatch') })} />
          <div><button className="btn btn-primary" disabled={pw.formState.isSubmitting}>{t('settings.update_password')}</button></div>
        </form>
        <div className="card card-pad stack mod-buyers">
          <div className="section-title"><Monitor />{t('settings.security')}</div>
          <p className="small muted">{t('settings.sessions_hint')}</p>
          {sessions.map((s) => (
            <div key={s.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <Monitor size={18} className="muted" />
              <div className="grow"><div className="small truncate">{(s.user_agent || t('settings.unknown_device')).slice(0, 70)}</div><div className="xs muted">{t('settings.last_active', { time: relative(s.last_seen) })}</div></div>
              {s.current && <span className="badge badge-success plain">{t('settings.this_device')}</span>}
            </div>
          ))}
          <div className="row wrap">
            <button className="btn btn-secondary btn-sm" onClick={revokeOthers} disabled={sessions.length < 2}>{t('settings.sign_out_others')}</button>
            <button className="btn btn-danger-outline btn-sm" onClick={doLogout}><LogOut /> {t('nav.logout')}</button>
          </div>
        </div>
        <div className="card card-pad stack mod-dashboard" style={{ gridColumn: '1 / -1' }}>
          <div className="section-title"><ShieldCheck />{t('settings.privacy')}</div>
          <ul className="small muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
            {PRIVACY.map((k) => <li key={k}>{t(`settings.privacy_points.${k}`)}</li>)}
          </ul>
        </div>
      </div>
    </div>
  )
}
