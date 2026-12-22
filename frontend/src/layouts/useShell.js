import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import useMediaQuery from '../hooks/useMediaQuery'

export default function useShell(storageKey) {
  const mobile = useMediaQuery('(max-width: 960px)')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(storageKey) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  useEffect(() => { setMobileOpen(false) }, [location.pathname])
  useEffect(() => { localStorage.setItem(storageKey, collapsed ? '1' : '0') }, [collapsed, storageKey])
  const toggle = () => (mobile ? setMobileOpen((o) => !o) : setCollapsed((c) => !c))
  const cls = `shell ${collapsed && !mobile ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`
  return { cls, collapsed, toggle, mobileOpen, close: () => setMobileOpen(false), mobile }
}
