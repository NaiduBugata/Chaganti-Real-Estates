import { useState } from 'react'
import { BellRing, Building2, CalendarClock, CheckCircle2, FileStack, Languages, LayoutDashboard, LockKeyhole, MessageSquareText, Send, Share2, Smartphone, Store, Users } from '../../components/ui/icons'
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
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm()
  const submit = async (v) => {
    try { await api.post('/public/contact', v); reset(); setSent(true); toast.success(t('public.contact.sent')) } catch (e) { toast.error(e) }
  }
  if (sent) return <div className="card card-pad stack" style={{ alignItems: 'center', textAlign: 'center' }}><CheckCircle2 size={36} color="var(--primary)" /><h3>{t('public.contact.thanks')}</h3><p className="muted small">{t('public.contact.thanks_text')}</p><button className="btn btn-secondary btn-sm" onClick={() => setSent(false)}>{t('public.contact.another')}</button></div>
  return (
    <form className="card card-pad stack" onSubmit={handleSubmit(submit)} noValidate>
      <FormInput label={t('public.contact.name')} required error={errors.name?.message} {...register('name', { required: t('validation.required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } })} />
      <FormInput label={t('fields.mobile')} required inputMode="tel" error={errors.phone?.message} {...register('phone', { required: t('validation.mobile_required'), pattern: { value: /^[0-9+\- ]{7,16}$/, message: t('validation.invalid_mobile') } })} />
      <div className="field">
        <label className="label" htmlFor="contact-msg">{t('public.contact.message')}<span className="req">*</span></label>
        <textarea id="contact-msg" className={`textarea ${errors.message ? 'invalid' : ''}`} rows={4} {...register('message', { required: t('validation.required'), minLength: { value: 5, message: t('validation.string_too_short', { min_length: 2 }) } })} />
        {errors.message && <div className="field-error">{errors.message.message}</div>}
      </div>
      <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? <span className="spinner" /> : <Send />} {t('public.contact.send')}</button>
    </form>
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
  return (
      <section id="contact" className="pub-section">
        <div className="pub-wrap pub-contact">
          <div className="stack">
            <h2>{t('public.contact.title')}</h2>
            <p>{t('public.contact.text')}</p>
            <div className="pub-contact-item"><MessageSquareText /><span>{t('public.contact.response')}</span></div>
            <div className="pub-contact-item"><Smartphone /><span>{t('public.contact.agents')}</span></div>
            <div className="pub-contact-item"><BellRing /><span>{t('public.contact.support')}</span></div>
          </div>
          <ContactForm />
        </div>
      </section>
  )
}

export default function Home() {
  const { t } = useTranslation()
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

