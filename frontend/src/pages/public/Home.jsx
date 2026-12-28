import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Building2, CalendarClock, CheckCircle2, FileStack, KeyRound, Languages, LayoutDashboard, LockKeyhole, MessageSquareText, Send, Share2, Store, UserPlus, Users } from '../../components/ui/icons'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import PublicFooter from '../../components/public/PublicFooter'
import PublicNavbar from '../../components/public/PublicNavbar'
import FormInput from '../../components/forms/FormInput'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../services/api'

const FEATURES = [
  ['sellers', Store], ['buyers', Users], ['notebook', Building2], ['followups', CalendarClock],
  ['plans', FileStack], ['share', Share2], ['bilingual', Languages], ['privacy', LockKeyhole],
]

function ContactForm() {
  const { t } = useTranslation()
  const toast = useToast()
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState(false)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ mode: 'onTouched' })
  const inFlight = useRef(false) // blocks a second submit before React re-renders the disabled button
  const submit = async (v) => {
    if (inFlight.current) return
    inFlight.current = true
    setFailed(false)
    try { await api.post('/public/contact', v); reset(); setSent(true); toast.success(t('public.contact.sent')) } catch (e) { setFailed(true); toast.error(e) } finally { inFlight.current = false }
  }
  return (
    <div className="ct-form-panel">
      <h3 className="ct-form-title">{t('public.contact.form_title')}</h3>
      <p className="ct-form-text">{t('public.contact.form_text')}</p>
      {sent ? (
        <div className="ct-done" role="status">
          <CheckCircle2 aria-hidden="true" />
          <h4>{t('public.contact.thanks')}</h4>
          <p>{t('public.contact.thanks_text')}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSent(false)}>{t('public.contact.another')}</button>
        </div>
      ) : (
        <form className="ct-form" onSubmit={handleSubmit(submit)} noValidate aria-busy={isSubmitting}>
          <div className="ct-row">
            <FormInput label={t('public.contact.name')} required autoComplete="name" placeholder={t('public.contact.name_ph')} error={errors.name?.message}
              {...register('name', { required: t('validation.required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
            <FormInput label={t('fields.mobile')} required inputMode="tel" autoComplete="tel" placeholder={t('public.contact.mobile_ph')} error={errors.phone?.message}
              {...register('phone', { required: t('validation.mobile_required'), pattern: { value: /^[0-9+\- ]{7,16}$/, message: t('validation.invalid_mobile') } })} />
          </div>
          <div className="field">
            <label className="label" htmlFor="contact-msg">{t('public.contact.message')}<span className="req">*</span></label>
            <textarea id="contact-msg" className={`textarea ${errors.message ? 'invalid' : ''}`} rows={4} placeholder={t('public.contact.message_ph')} aria-invalid={!!errors.message}
              {...register('message', { required: t('validation.required'), minLength: { value: 5, message: t('validation.string_too_short', { min_length: 5 }) } })} />
            {errors.message && <span className="field-error">{errors.message.message}</span>}
          </div>
          {failed && <div className="ct-alert" role="alert"><AlertCircle aria-hidden="true" /> {t('public.contact.failed')}</div>}
          <button type="submit" className="ct-submit" disabled={isSubmitting}>
            {isSubmitting ? <span className="spinner" /> : <Send aria-hidden="true" />} {isSubmitting ? t('public.contact.sending') : t('public.contact.send')}
          </button>
          <p className="ct-privacy"><LockKeyhole aria-hidden="true" /> {t('public.contact.privacy')}</p>
        </form>
      )}
    </div>
  )
}

/** Low-opacity geometric detailing at the foot of the information panel (decorative). */
function ContactPattern() {
  return (
    <svg className="ct-pattern" viewBox="0 0 360 64" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <path d="M0 63.5h360" />
        <path d="M0 63L40 23l40 40M60 63L100 23l40 40M120 63L160 23l40 40" />
        <path d="M216 63V31h28v32M252 63V15h36v48M296 63V39h24v24" />
        <path d="M228 40h4M228 50h4M264 26h12M264 38h12M264 50h12M304 48h8" />
      </g>
    </svg>
  )
}

export function PublicPage({ children }) {
  return <div className="pub"><PublicNavbar /><main className="pub-main">{children}</main><PublicFooter /></div>
}

export function AboutSection() {
  const { t } = useTranslation()
  return (
      <section id="about" className="pub-section">
        <div className="pub-wrap pub-about">
          <div className="stack">
            <h2>{t('public.about.title')}</h2>
            <p>{t('public.about.p1')}</p>
            <p>{t('public.about.p2')}</p>
          </div>
          <ul className="pub-points">
            {['p1', 'p2', 'p3', 'p4'].map((k) => <li key={k}><CheckCircle2 />{t(`public.about.points.${k}`)}</li>)}
          </ul>
        </div>
      </section>
  )
}

export function ContactSection() {
  const { t } = useTranslation()
  const rows = [['general', MessageSquareText], ['agents', UserPlus], ['account', KeyRound]]
  return (
      <section id="contact" className="pub-section ct">
        <div className="ct-shell">
          <div className="ct-info">
            <span className="ct-eyebrow">{t('public.contact.eyebrow')}</span>
            <h2 className="ct-title">{t('public.contact.headline')}</h2>
            <p className="ct-lead">{t('public.contact.lead')}</p>
            <ul className="ct-rows">
              {rows.map(([k, Icon]) => <li key={k}><Icon aria-hidden="true" /><span>{t(`public.contact.cards.${k}.title`)}</span></li>)}
            </ul>
            <ContactPattern />
          </div>
          <ContactForm />
        </div>
      </section>
  )
}

/**
 * The Home page always shows the light design. The saved theme preference is left untouched and is put back
 * when the visitor leaves Home, so dashboards keep their own light/dark choice.
 */
function useLightPage() {
  useEffect(() => {
    const root = document.documentElement
    const force = () => { if (root.getAttribute('data-theme') !== 'light') { root.setAttribute('data-theme', 'light'); root.style.colorScheme = 'light' } }
    force()
    const mo = new MutationObserver(force)
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      mo.disconnect()
      let saved = 'light'
      try { saved = localStorage.getItem('cre-theme') === 'dark' ? 'dark' : 'light' } catch { /* private mode */ }
      root.setAttribute('data-theme', saved); root.style.colorScheme = saved
    }
  }, [])
}

export default function Home() {
  const { t } = useTranslation()
  useLightPage()
  const { user } = useAuth()
  return (
    <PublicPage>
      <section id="home" className="pub-hero">
        <div className="pub-wrap pub-hero-grid">
          <div className="stack lg">
            <span className="pub-eyebrow"><Building2 size={15} /> {t('public.hero.eyebrow')}</span>
            <h1>{t('public.hero.title')}</h1>
            <p className="pub-lead">{t('public.hero.text')}</p>
            <div className="row wrap">
              {user ? <Link to="/dashboard" className="btn btn-primary btn-lg"><LayoutDashboard /> {t('public.hero.open_dashboard')}</Link> : <>
                <Link to="/register" className="btn btn-primary btn-lg">{t('public.hero.get_started')}</Link>
                <Link to="/login" className="btn btn-secondary btn-lg">{t('public.nav.login')}</Link>
              </>}
            </div>
          </div>
          <div className="pub-hero-card" aria-hidden="true">
            <div className="pub-mock-head"><span /><span /><span /></div>
            {[[Store, 'sellers'], [Users, 'buyers'], [CalendarClock, 'followups'], [Share2, 'share']].map(([Icon, k]) => (
              <div key={k} className="pub-mock-row"><span className="pub-mock-icon"><Icon /></span><span className="grow">{t(`public.features.${k}.title`)}</span><CheckCircle2 size={16} /></div>
            ))}
          </div>
        </div>
      </section>
      <section className="pub-section">
        <div className="pub-wrap">
          <div className="pub-head"><h2>{t('public.features.title')}</h2><p>{t('public.features.text')}</p></div>
          <div className="pub-features">
            {FEATURES.map(([k, Icon]) => (
              <div key={k} className="pub-feature"><span className="pub-feature-icon"><Icon /></span><h3>{t(`public.features.${k}.title`)}</h3><p>{t(`public.features.${k}.text`)}</p></div>
            ))}
          </div>
        </div>
      </section>
    </PublicPage>
  )
}

