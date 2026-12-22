import { FileText } from '../ui/icons'
import { useTranslation } from 'react-i18next'

/** Safe preview container for private PDFs and images served by authorized API endpoints. */
export default function DocumentPreview({ url, contentType, title: titleProp }) {
  const { t } = useTranslation()
  const title = titleProp || t('documents.preview')
  if (!url) return <div className="state"><div className="state-icon"><FileText /></div><p className="small">{t('documents.none_attached')}</p></div>
  if (contentType?.startsWith('image/')) return <img className="doc-preview-img" src={url} alt={title} loading="lazy" />
  if (contentType === 'application/pdf') return <iframe className="doc-preview" src={url} title={title} />
  return <p className="muted small">{t('documents.no_preview')}</p>
}
