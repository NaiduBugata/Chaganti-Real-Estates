import { useTranslation } from 'react-i18next'
export default function LoadingSkeleton({ rows = 5, height = 18, card = false }) {
  const { t } = useTranslation()
  const body = (
    <div className="stack sm" style={{ padding: card ? 20 : 0 }} aria-busy="true" aria-label={t('states.loading')}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height, width: `${92 - ((i * 13) % 35)}%` }} />
      ))}
    </div>
  )
  return card ? <div className="card">{body}</div> : body
}

export function PageLoader() {
  const { t } = useTranslation()
  return <div className="page-loading" role="status" aria-label={t('states.loading')}><span className="spinner lg" /></div>
}
