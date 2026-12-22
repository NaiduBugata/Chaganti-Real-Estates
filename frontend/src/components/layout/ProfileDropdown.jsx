import { useRef, useState } from 'react'
import { ArrowLeftRight, Languages, LogOut, Moon, Sun } from '../ui/icons'
import { Link } from 'react-router-dom'
import Avatar from '../ui/Avatar'
import useClickOutside from '../../hooks/useClickOutside'
import useThemeSwitch from '../../hooks/useThemeSwitch'
import { useLanguage } from '../../context/LanguageContext'
import { useTranslation } from 'react-i18next'

const NAMES = { en: 'English', te: 'తెలుగు' }

/** Avatar-only trigger. items: [{ to, icon, label }]; language and theme switch instantly from here. */
export default function ProfileDropdown({ name, subtitle, photo, avatarIcon: AvatarIcon, items = [], onLogout }) {
  const [open, setOpen] = useState(false)
  const { t } = useTranslation()
  const { theme, toggle } = useThemeSwitch()
  const { language, saving, toggleLanguage } = useLanguage()
  const ref = useRef(null)
  useClickOutside(ref, () => setOpen(false), open)
  const next = language === 'en' ? 'te' : 'en'
  return (
    <div className="dropdown" ref={ref}>
      <button className="avatar-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t('nav.account_menu')} title={name}>
        {AvatarIcon ? <span className="avatar sm"><AvatarIcon size={18} /></span> : <Avatar name={name} src={photo} size="sm" />}
      </button>
      {open && (
        <div className="dropdown-menu profile-menu" role="menu">
          <div className="profile-menu-head">
            {AvatarIcon ? <span className="avatar"><AvatarIcon size={20} /></span> : <Avatar name={name} src={photo} />}
            <div className="grow" style={{ minWidth: 0 }}><div className="truncate" style={{ fontWeight: 650 }}>{name}</div><div className="xs muted truncate">{subtitle}</div></div>
          </div>
          <div className="dropdown-sep" />
          {items.map((it) => (
            <Link key={it.label} to={it.to} className="dropdown-item" onClick={() => setOpen(false)} role="menuitem"><it.icon />{it.label}</Link>
          ))}
          <button className="dropdown-item" role="menuitem" onClick={toggleLanguage} disabled={saving}>
            <Languages /><span className="grow">{t('language.change')}</span><span className="xs muted row" style={{ gap: 4 }}>{NAMES[next]} <ArrowLeftRight size={12} /></span>
          </button>
          <button className="dropdown-item" role="menuitem" onClick={toggle}>
            {theme === 'dark' ? <Sun /> : <Moon />}<span className="grow">{t('theme.change')}</span><span className="xs muted">{theme === 'dark' ? t('settings.light') : t('settings.dark')}</span>
          </button>
          <div className="dropdown-sep" />
          <button className="dropdown-item danger" onClick={() => { setOpen(false); onLogout() }} role="menuitem"><LogOut />{t('nav.logout')}</button>
        </div>
      )}
    </div>
  )
}

