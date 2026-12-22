import { ChevronLeft, ChevronRight } from './icons'
import { useTranslation } from 'react-i18next'

export default function Pagination({ page, pages, total, pageSize, onPage, onPageSize }) {
  const { t } = useTranslation()
  if (!total) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const nums = []
  const start = Math.max(1, Math.min(page - 2, pages - 4))
  for (let i = start; i <= Math.min(pages, start + 4); i++) nums.push(i)
  return (
    <div className="pagination">
      <div className="row small muted">
        <span>{t('pagination.showing', { from, to, total })}</span>
        {onPageSize && (
          <select className="select" style={{ height: 32, width: 84 }} value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label={t('pagination.rows_per_page')}>
            {[10, 20, 50].map((n) => <option key={n} value={n}>{t('pagination.per_page', { count: n })}</option>)}
          </select>
        )}
      </div>
      <div className="pages">
        <button className="page-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('pagination.previous')}><ChevronLeft size={16} /></button>
        {nums.map((n) => <button key={n} className={`page-btn ${n === page ? 'active' : ''}`} onClick={() => onPage(n)}>{n}</button>)}
        <button className="page-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('pagination.next')}><ChevronRight size={16} /></button>
      </div>
    </div>
  )
}
