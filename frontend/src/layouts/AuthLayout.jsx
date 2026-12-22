import { CheckCircle2, LockKeyhole, ShieldCheck, Users } from '../components/ui/icons'
import { useTranslation } from 'react-i18next'
import BackButton from '../components/common/BackButton'
import LanguageSwitcher from '../components/common/LanguageSwitcher'
import PublicNavbar from '../components/public/PublicNavbar'
import Brand, { BrandMark } from '../components/ui/Brand'
import ThemeToggle from '../components/ui/ThemeToggle'

/**
 * Sign-in pages. Agent pages (login, signup, forgot password) use the shared public navbar; the admin pages keep
 * a minimal top bar. The branding panel is one vertically centred group, aligned with the form.
 */
export default function AuthLayout({ children, admin = false, wide = false, noBack = false }) {
  const { t } = useTranslation()
  return (
    <div className={`auth-page ${admin ? 'admin' : ''}`}>
      {admin ? (
        <header className="pub-nav">
          <div className="pub-wrap pub-nav-inner">
            <Brand subtitle={t('brand.admin_portal')} />
            <div className="pub-utils" style={{ display: 'flex' }}><LanguageSwitcher variant="segmented" /><ThemeToggle bordered /></div>
          </div>
        </header>
      ) : <PublicNavbar />}
      <div className="pub-wrap auth-shell">
        <aside className={`auth-aside ${admin ? 'admin' : ''}`}>
          <div className="auth-aside-brand">
            <BrandMark />
            <div><strong>{t('app.name')}</strong><div className="auth-aside-tag">{admin ? t('auth_layout.admin_tag') : t('auth_layout.agent_tag')}</div></div>
          </div>
          {admin ? (
            <>
              <h2>{t('auth_layout.admin_title')}</h2>
              <p>{t('auth_layout.admin_text')}</p>
              <ul className="auth-features">
                <li className="auth-feature"><LockKeyhole /><span>{t('auth_layout.admin_f1')}</span></li>
                <li className="auth-feature"><ShieldCheck /><span>{t('auth_layout.admin_f2')}</span></li>
              </ul>
            </>
          ) : (
            <>
              <h2>{t('auth_layout.agent_title')}</h2>
              <p>{t('auth_layout.agent_text')}</p>
              <ul className="auth-features">
                <li className="auth-feature"><Users /><span>{t('auth_layout.agent_f1')}</span></li>
                <li className="auth-feature"><CheckCircle2 /><span>{t('auth_layout.agent_f2')}</span></li>
                <li className="auth-feature"><LockKeyhole /><span>{t('auth_layout.agent_f3')}</span></li>
              </ul>
            </>
          )}
        </aside>
        <main className="auth-main">
          {!noBack && <div className="auth-back"><BackButton fallback="/" /></div>}
          <div className={`auth-card ${wide ? 'wide' : ''}`}>{children}</div>
        </main>
      </div>
    </div>
  )
}

