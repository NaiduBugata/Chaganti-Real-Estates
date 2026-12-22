import { PanelLeftClose, PanelLeftOpen, X } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import Brand from '../ui/Brand'

/** Sidebar top row: logo + name, with the expand/collapse toggle on the right (only the toggle when collapsed). */
export default function SidebarBrand({ subtitle, collapsed, mobile, onToggle }) {
  const { t } = useTranslation()
  const Icon = mobile ? X : collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <div className="sidebar-brand">
      <span className="sidebar-brand-name hide-collapsed"><Brand subtitle={subtitle} /></span>
      <button type="button" className="sidebar-toggle" onClick={onToggle} aria-label={t('nav.toggle_sidebar')} title={t('nav.toggle_sidebar')} aria-expanded={mobile ? true : !collapsed}>
        <Icon />
      </button>
    </div>
  )
}

