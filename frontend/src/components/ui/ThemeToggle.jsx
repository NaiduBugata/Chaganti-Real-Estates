import { Moon, Sun } from './icons'
import useThemeSwitch from '../../hooks/useThemeSwitch'
import { useTranslation } from 'react-i18next'

export default function ThemeToggle({ onChange, bordered = false }) {
  const { theme, toggle } = useThemeSwitch()
  const { t } = useTranslation()
  const label = theme === 'dark' ? t('theme.switch_light') : t('theme.switch_dark')
  const click = () => { toggle(); onChange?.(theme === 'dark' ? 'light' : 'dark') }
  return (
    <button className={`icon-btn ${bordered ? 'bordered' : ''}`} onClick={click} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun /> : <Moon />}
    </button>
  )
}
