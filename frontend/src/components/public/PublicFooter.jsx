import { useTranslation } from 'react-i18next'

export default function PublicFooter() {
  const { t } = useTranslation()
  return (
    <footer className="pub-footer">
      <div className="pub-wrap pub-footer-inner">
        <span className="xs muted">© {new Date().getFullYear()} {t('app.name')}. {t('public.footer.rights')}</span>
      </div>
    </footer>
  )
}
