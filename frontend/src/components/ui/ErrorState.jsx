import { AlertOctagon, RotateCw } from './icons'
import { useTranslation } from 'react-i18next'

export default function ErrorState({ error, onRetry, title }) {
  const { t } = useTranslation()
  return (
    <div className="state error">
      <div className="state-icon"><AlertOctagon /></div>
      <h3>{error?.status === 404 ? t('states.not_found_title') : title || t('states.error_title')}</h3>
      <p className="small">{error?.status === 404 ? t('states.not_found_message') : error?.message || t('states.try_again')}</p>
      {onRetry && error?.status !== 404 && <button className="btn btn-secondary btn-sm" onClick={() => onRetry()}><RotateCw /> {t('actions.retry')}</button>}
    </div>
  )
}
