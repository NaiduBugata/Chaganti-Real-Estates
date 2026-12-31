import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Check, ChevronDown, Languages } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { useLanguage } from '../../context/LanguageContext'

const NAMES = { en: 'English', te: 'తెలుగు' }

/**
 * variant="row": the "Change Language" settings row. The whole row is one button; a click switches
 * English ⇄ Telugu instantly and saves it to the account (no dropdown, modal or save button).
 * variant="compact": pre-login toggle that only changes the display language locally.
 */
export default function LanguageSwitcher({ variant = 'row' }) {
  const { t } = useTranslation()
  const { language, saving, toggleLanguage, previewLanguage } = useLanguage()
  const nextLanguage = language === 'en' ? 'te' : 'en'

  if (variant === 'segmented' || variant === 'menu') return <LanguageMenu />
  if (variant === 'compact') {
    return (
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => previewLanguage(nextLanguage)}
        aria-label={t('language.switch_to', { language: NAMES[nextLanguage] })} title={t('language.switch_to', { language: NAMES[nextLanguage] })}>
        <Languages /> {NAMES[nextLanguage]}
      </button>
    )
  }
  return (
    <button type="button" className="setting-row" onClick={toggleLanguage} disabled={saving} aria-busy={saving}
      aria-label={`${t('language.change')}: ${t('language.switch_to', { language: NAMES[nextLanguage] })}`}>
      <span className="setting-icon"><Languages /></span>
      <span className="grow">
        <span style={{ display: 'block', fontWeight: 620 }}>{t('language.change')}</span>
        <span className="xs muted">{t('language.current', { language: NAMES[language] })} · {t('language.switch_to', { language: NAMES[nextLanguage] })}</span>
      </span>
      {saving ? <span className="spinner" /> : <ArrowLeftRight className="switch-icon" />}
    </button>
  )
}

/**
 * Public and sign-in pages: only the current language with a language icon and an arrow. A click opens a small
 * menu with English and తెలుగు; a choice applies at once (saved in this browser, and to the account once signed in).
 */
function LanguageMenu() {
  const { t } = useTranslation()
  const { language, previewLanguage } = useLanguage()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  const choose = (l) => { setOpen(false); if (l !== language) previewLanguage(l) }
  return (
    <div className="lang-menu" ref={ref}>
      <button type="button" className="lang-menu-btn" aria-haspopup="menu" aria-expanded={open} aria-label={t('settings.language')}
        onClick={() => setOpen((o) => !o)}>
        <Languages size={18} /><span lang={language}>{NAMES[language]}</span><ChevronDown size={18} className={open ? 'up' : ''} />
      </button>
      {open && (
        <div className="lang-menu-pop" role="menu">
          {['en', 'te'].map((l) => (
            <button key={l} type="button" role="menuitemradio" aria-checked={language === l} lang={l} className={language === l ? 'on' : ''} onClick={() => choose(l)}>
              <span>{NAMES[l]}</span>{language === l && <Check size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
