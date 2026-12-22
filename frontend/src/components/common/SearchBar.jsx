import { Search, X } from '../ui/icons'
import { useTranslation } from 'react-i18next'

export default function SearchBar({ value, onChange, placeholder }) {
  const { t } = useTranslation()
  const ph = placeholder || t('common.search_placeholder')
  return (
    <div className="input-group search">
      <Search />
      <input className="input" type="search" value={value} maxLength={100} placeholder={ph} onChange={(e) => onChange(e.target.value)} aria-label={ph} />
      {value && <span className="suffix"><button type="button" className="icon-btn sm" onClick={() => onChange('')} aria-label={t('common.clear_search')}><X /></button></span>}
    </div>
  )
}
