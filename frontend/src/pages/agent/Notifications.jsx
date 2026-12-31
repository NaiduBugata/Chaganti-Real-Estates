import { useState } from 'react'
import { Bell, CheckCheck, Trash2 } from '../../components/ui/icons'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import LoadingSkeleton from '../../components/ui/LoadingSkeleton'
import Pagination from '../../components/ui/Pagination'
import useFetch from '../../hooks/useFetch'
import { api } from '../../services/api'
import { dateTime } from '../../utils/format'
import { useTranslation } from 'react-i18next'
import { notificationMessage, notificationTitle } from '../../utils/notifications'
import CallNow, { ContactLine } from '../../components/followups/CallNow'

export default function Notifications() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const navigate = useNavigate()
  const { data, error, loading, reload } = useFetch(() => api.get('/notifications', { page, page_size: 20, unread_only: unreadOnly }), [page, unreadOnly])
  const refreshBell = () => window.dispatchEvent(new Event('notifications:refresh'))
  const open = async (n) => {
    if (!n.read) { await api.post(`/notifications/${n.id}/read`); refreshBell() }
    if (/^https?:\/\//.test(n.link || "")) { window.open(n.link, "_blank", "noopener"); reload(true) } else if (n.link) navigate(n.link); else reload(true)
  }
  const readAll = async () => { await api.post('/notifications/read-all'); refreshBell(); reload(true) }
  const remove = async (n) => { await api.del(`/notifications/${n.id}`); refreshBell(); reload(true) }
  return (
    <div>
      <PageHeader title={t('nav.notifications')}
        actions={<><div className="segmented"><button className={!unreadOnly ? 'active' : ''} onClick={() => { setUnreadOnly(false); setPage(1) }}>{t('common.all')}</button><button className={unreadOnly ? 'active' : ''} onClick={() => { setUnreadOnly(true); setPage(1) }}>{t('notifications.unread')}</button></div>
          <button className="btn btn-secondary" onClick={readAll} disabled={!data?.unread}><CheckCheck /> {t('notifications.mark_all_read')}</button></>} />
      <div className="card">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <div className="card-body"><LoadingSkeleton /></div>
          : data.items.length === 0 ? <EmptyState icon={Bell} title={t('notifications.empty')} message={t('notifications.all_caught_up')} />
            : data.items.map((n) => (
              <div key={n.id} className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => open(n)} role="button" tabIndex={0}>
                {!n.read ? <span className="dot" /> : <span style={{ width: 8 }} />}
                <div className="grow"><div style={{ fontWeight: 600 }}>{notificationTitle(n)}</div><div className="small muted">{notificationMessage(n)}</div>
                  {n.contact && <div className="notif-contact"><ContactLine contact={n.contact} /></div>}
                  <div className="xs muted">{dateTime(n.created_at)}</div>
                  {n.contact && <div className="notif-call"><CallNow contact={n.contact} size="xs" /></div>}</div>
                <button className="icon-btn sm danger" onClick={(e) => { e.stopPropagation(); remove(n) }} aria-label={t('notifications.delete')}><Trash2 /></button>
              </div>
            ))}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPage={setPage} />}
      </div>
    </div>
  )
}
