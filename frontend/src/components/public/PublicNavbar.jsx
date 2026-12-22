import { useEffect, useState } from 'react'
import { LayoutDashboard, Menu, X } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router-dom'
import LanguageSwitcher from '../common/LanguageSwitcher'
import Brand from '../ui/Brand'
import ThemeToggle from '../ui/ThemeToggle'
import { useAuth } from '../../context/AuthContext'

/** The one navbar shared by Home, About, Contact, Login, Signup and Forgot Password. Sticky; collapses to a menu below 960px. */
export default function PublicNavbar() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  const cls = ({ isActive }) => `pub-link ${isActive ? 'active' : ''}`
  return (
    <header className="pub-nav">
      <div className="pub-wrap pub-nav-inner">
        <Link to="/" className="pub-brand" aria-label={t('app.name')}><Brand /></Link>
        <nav className={`pub-links ${open ? 'open' : ''}`} aria-label={t('public.nav.label')}>
          <NavLink to="/" end className={cls}>{t('public.nav.home')}</NavLink>
          <NavLink to="/contact" className={cls}>{t('public.nav.contact')}</NavLink>
          {user ? <NavLink to="/dashboard" className="btn btn-primary btn-sm pub-cta"><LayoutDashboard /> {t('nav.dashboard')}</NavLink> : <>
            <NavLink to="/login" className={cls}>{t('public.nav.login')}</NavLink>
            <NavLink to="/register" className={({ isActive }) => `btn btn-primary btn-sm pub-cta ${isActive ? 'active' : ''}`}>{t('public.nav.signup')}</NavLink>
          </>}
          <div className="pub-utils-mobile"><LanguageSwitcher variant="segmented" /></div>
        </nav>
        <div className="pub-utils">
          <span className="pub-lang"><LanguageSwitcher variant="segmented" /></span>
          <ThemeToggle bordered />
          <button type="button" className="icon-btn bordered pub-menu-btn" onClick={() => setOpen((o) => !o)} aria-label={t('nav.toggle_sidebar')} aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        </div>
      </div>
    </header>
  )
}

