import LoadingSkeleton from '../ui/LoadingSkeleton'

/**
 * Responsive table. Desktop: table; mobile (<860px): stacked cards via `mobileRender`.
 * columns: [{ key, header, render(row), className, align }]
 */
export default function DataTable({ columns, rows, loading, empty, onRowClick, mobileRender, rowKey = 'id' }) {
  if (loading && !rows?.length) return <div style={{ padding: 20 }}><LoadingSkeleton rows={6} height={22} /></div>
  if (!rows?.length) return empty || null
  return (
    <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
      <div className={`table-wrap ${mobileRender ? 'responsive' : ''}`}>
        <table className="table">
          <thead><tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align || 'left' }} className={c.className}>{c.header}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[rowKey]} className={onRowClick ? 'clickable' : ''} onClick={onRowClick ? (e) => { if (!e.target.closest('button,a,input,select')) onRowClick(r) } : undefined}>
                {columns.map((c) => <td key={c.key} style={{ textAlign: c.align || 'left' }} className={c.className}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mobileRender && <div className="mobile-cards">{rows.map((r) => <div key={r[rowKey]} className="m-card">{mobileRender(r)}</div>)}</div>}
    </div>
  )
}
