import { useTranslation } from 'react-i18next'

/** Approved brand mark (building in a green tile) with the company name and the workspace subtitle. */
export function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18" />
        <path d="M5 21V7l7-4 7 4v14" fill="rgba(232, 240, 233, 0.22)" />
        <path d="M9 21v-4h6v4" stroke="#EDE3D8" />
        <path d="M9 10h1" /><path d="M14 10h1" /><path d="M9 14h1" /><path d="M14 14h1" />
      </svg>
    </div>
  )
}

export default function Brand({ subtitle, compact = false }) {
  const { t } = useTranslation()
  return (
    <div className="row brand" style={{ gap: 12 }}>
      <BrandMark />
      {!compact && <div className="brand-text hide-collapsed"><strong>{t('app.name')}</strong><span>{subtitle || t('brand.agent_crm')}</span></div>}
    </div>
  )
}
