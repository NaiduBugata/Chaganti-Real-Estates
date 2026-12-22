import { useEffect } from 'react'
import { ArrowLeft } from '../ui/icons'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/** In-app navigation trail (paths only), used so Back never leaves the current portal. */
const trail = []
const PUBLIC = ['/', '/login', '/register', '/forgot-password', '/admin/login']
const portal = (p) => (PUBLIC.includes(p) ? 'public' : p.startsWith('/admin') ? 'admin' : 'agent')

export function NavTracker() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if (type === 'POP' && trail.length > 1 && trail[trail.length - 2] === pathname) trail.pop()
    else if (type === 'REPLACE' && trail.length) trail[trail.length - 1] = pathname
    else if (trail[trail.length - 1] !== pathname) trail.push(pathname)
    if (trail.length > 50) trail.splice(0, trail.length - 50)
  }, [pathname, type])
  return null
}

/** Parent route used when there is no safe history entry: /sellers/1/edit -> /sellers/1 -> /sellers -> dashboard. */
export function parentPath(pathname) {
  const admin = pathname.startsWith('/admin')
  const parts = pathname.split('/').filter(Boolean)
  const parent = '/' + parts.slice(0, -1).join('/')
  if (admin) return parts.length > 2 ? parent : '/admin/dashboard'
  if (PUBLIC.includes(pathname)) return '/'
  return parts.length > 1 ? parent : '/dashboard'
}

export default function BackButton({ fallback, className = '' }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const go = () => {
    const prev = trail[trail.length - 2]
    if (prev && portal(prev) === portal(pathname)) navigate(-1)
    else navigate(fallback || parentPath(pathname), { replace: true })
  }
  return (
    <button type="button" className={`back-btn ${className}`} onClick={go} aria-label={t('actions.back')} title={t('actions.back')}>
      <ArrowLeft /><span>{t('actions.back')}</span>
    </button>
  )
}
