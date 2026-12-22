import { ArrowLeftRight, Languages } from '../ui/icons'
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

  if (variant === 'segmented') {
    // Public and sign-in pages: "English | తెలుగు", current language highlighted; switches instantly (saved in this browser).
    return (
      <div className="lang-seg" role="group" aria-label={t('settings.language')}>
        {['en', 'te'].map((l) => (
          <button key={l} type="button" lang={l} className={language === l ? 'active' : ''} aria-pressed={language === l} onClick={() => language !== l && previewLanguage(l)}>{NAMES[l]}</button>
        ))}
      </div>
    )
  }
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
