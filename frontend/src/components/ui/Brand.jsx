import { useTranslation } from 'react-i18next'

/** Official brand mark (building in a green tile; same artwork as the favicon and app icon) with the company name. */
export function BrandMark({ size = 36 }) {
  return (
    <svg className="brand-logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs><linearGradient id="cre-logo-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2E8B57" /><stop offset="1" stopColor="#134E4A" /></linearGradient></defs>
      <rect width="64" height="64" rx="14" fill="url(#cre-logo-g)" />
      <path d="M17 50V25l15-10.5L47 25v25z" fill="#fff" />
      <rect x="12" y="49" width="40" height="3.2" rx="1.6" fill="#fff" />
      <g fill="#186248">
        <rect x="21.5" y="28" width="6" height="5.5" rx=".9" /><rect x="36.5" y="28" width="6" height="5.5" rx=".9" />
        <rect x="21.5" y="37" width="6" height="5.5" rx=".9" /><rect x="36.5" y="37" width="6" height="5.5" rx=".9" />
        <rect x="28.6" y="39.5" width="6.8" height="9.5" rx=".9" />
      </g>
    </svg>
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
