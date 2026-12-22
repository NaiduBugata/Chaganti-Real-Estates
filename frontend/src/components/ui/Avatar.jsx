import { initials } from '../../utils/format'
import { useTranslation } from 'react-i18next'

export default function Avatar({ name, src, size = '' }) {
  const { t } = useTranslation()
  return <div className={`avatar ${size}`}>{src ? <img src={src} alt={name || t('common.profile_photo')} loading="lazy" /> : initials(name)}</div>
}
