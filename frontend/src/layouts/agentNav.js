import { AccountCircle, Apartment, Home, Lock, Users } from '../components/ui/icons'

/** The five primary agent sections and the routes that belong to each (used for active highlighting). */
export const AGENT_NAV = [
  { key: 'home', to: '/home', icon: Home, label: 'nav.home', match: ['/home', '/dashboard', '/follow-ups', '/notifications'] },
  { key: 'properties', to: '/properties', icon: Apartment, label: 'nav.properties', match: ['/properties', '/sellers', '/deals'] },
  { key: 'buyers', to: '/buyers', icon: Users, label: 'nav.buyers', match: ['/buyers'] },
  { key: 'locker', to: '/locker', icon: Lock, label: 'nav.locker', match: ['/locker', '/plans', '/share'] },
  { key: 'account', to: '/account', icon: AccountCircle, label: 'nav.account', match: ['/account', '/profile', '/settings', '/help'] },
]

const within = (pathname, p) => pathname === p || pathname.startsWith(p + '/')
export const sectionFor = (pathname) => AGENT_NAV.find((s) => s.match.some((p) => within(pathname, p)))?.key || 'home'
