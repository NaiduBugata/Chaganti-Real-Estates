import { useState } from 'react'
import { CheckCircle2 } from '../../components/ui/icons'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import Brand from '../../components/ui/Brand'
import ThemeToggle from '../../components/ui/ThemeToggle'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import i18n from '../../i18n'

const OPTIONS = [
  { value: 'en', glyph: 'A', name: 'English', note: 'Use the app in English' },
  { value: 'te', glyph: 'అ', name: 'తెలుగు', note: 'యాప్‌ను తెలుగులో ఉపయోగించండి' },
]

/** Shown once, right after the first successful sign-in (agents and administrators). */
export default function LanguageSelection({ admin = false }) {
  const { t } = useTranslation()
  const { setLanguage, saving } = useLanguage()
  const { user } = useAuth()
  const adminCtx = useAdminAuth()
  const navigate = useNavigate()
  const [choice, setChoice] = useState(null)

  const pick = (value) => { setChoice(value); i18n.changeLanguage(value) }
  const proceed = async () => {
    if (!choice) return
    const ok = await setLanguage(choice)
    if (!ok) return
    if (admin) navigate('/admin/dashboard', { replace: true })
    else navigate('/dashboard', { replace: true })
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }} className="bg-ambient-mesh">
      <div style={{ position: 'fixed', top: 16, right: 16 }}><ThemeToggle bordered /></div>
      <div className="card card-pad" style={{ width: '100%', maxWidth: 560 }}>
        <div className="stack">
          <Brand subtitle={admin ? t('brand.admin_portal') : t('brand.agent_crm')} />
          <div className="stack sm" style={{ marginTop: 6 }}>
            <h2 lang="en">Choose your preferred language</h2>
            <h2 lang="te" style={{ color: 'var(--secondary)' }}>మీకు నచ్చిన భాషను ఎంచుకోండి</h2>
            <p className="small muted">{t('language.selection_hint')}</p>
          </div>
          <div className="lang-cards" role="radiogroup" aria-label="Language / భాష">
            {OPTIONS.map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={choice === o.value} lang={o.value}
                className={`lang-card ${choice === o.value ? 'selected' : ''}`} onClick={() => pick(o.value)}>
                {choice === o.value && <CheckCircle2 className="check" />}
                <span className="lang-glyph">{o.glyph}</span>
                <span className="lang-name">{o.name}</span>
                <span className="xs muted">{o.note}</span>
              </button>
            ))}
          </div>
          <button className="btn btn-primary btn-lg btn-block" onClick={proceed} disabled={!choice || saving}>
            {saving && <span className="spinner" />}{choice ? t('language.continue') : 'Continue / కొనసాగించండి'}
          </button>
        </div>
      </div>
    </div>
  )
}
