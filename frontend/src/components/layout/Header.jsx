import { Menu } from '../ui/icons'
import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import NotificationBell from './NotificationBell'
import ProfileDropdown from './ProfileDropdown'
import BackButton from '../common/BackButton'
import { usePageHeaderSlots } from '../../context/PageHeaderContext'

const ROOTS = ['/home', '/admin/dashboard']

/**
 * The one page header: Back (hidden on the dashboards), the page title (from <PageHeader />,
 * or the section name when a page declares none), page actions, notifications and the profile avatar.
 */
export default function Header({ title, mobile, onToggleSidebar, admin = false, profile }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const ctx = usePageHeaderSlots()
  const setSlots = ctx?.setSlots
  const titleRef = useCallback((el) => setSlots?.((s) => (s.title === el ? s : { ...s, title: el })), [setSlots])
  const actionsRef = useCallback((el) => setSlots?.((s) => (s.actions === el ? s : { ...s, actions: el })), [setSlots])
  const showBack = !ROOTS.includes(pathname) && !ctx?.hideBack
  return (
    <header className="header">
      {mobile && onToggleSidebar && <button type="button" className="icon-btn" onClick={onToggleSidebar} aria-label={t('nav.toggle_sidebar')}><Menu /></button>}
      {showBack && <BackButton fallback={ctx?.backTo || undefined} />}
      <div className="hdr-main">
        <div className="hdr-title-slot" ref={titleRef} />
        <h1 className="hdr-title hdr-default truncate">{title}</h1>
      </div>
      <div className="hdr-actions" ref={actionsRef} />
      <NotificationBell admin={admin} />
      <ProfileDropdown {...profile} />
    </header>
  )
}


