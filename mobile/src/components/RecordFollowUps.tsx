import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useRecord } from '../hooks/data'
import { useMeta } from '../context/MetaContext'
import { istDateTime } from '../utils/format'
import { Button, Card, ListRow, SectionTitle, StatusBadge, T } from './ui'

/** Follow-ups of one seller, buyer or property, with a shortcut to add one already linked to it. */
export default function RecordFollowUps({ type, id, name }: { type: 'buyer' | 'seller' | 'property'; id: string; name?: string }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  const fus = useRecord<{ items: any[] }>(['follow-ups', 'record', id], '/follow-ups', { view: 'all', related_id: id, page_size: 10 })
  return (
    <Card style={{ gap: 4 }}>
      <SectionTitle icon="calendar-outline" title={t('nav.followups')}
        action={<Button small kind="secondary" icon="add" title={t('followups.add')} onPress={() => router.push({ pathname: '/follow-ups/new', params: { related_type: type, related_id: id, related_name: name || '' } })} />} />
      {!fus.data?.items?.length ? <T variant="small" muted>{t('followups.none_for_record')}</T> : fus.data.items.map((f) => (
        <ListRow key={f.id} title={f.title} subtitle={istDateTime(f.due_at)} onPress={() => router.push(`/follow-ups/${f.id}`)}
          right={<StatusBadge status={f.overdue ? 'overdue' : f.status} label={f.overdue ? t('followups.views.overdue') : label('followup_statuses', f.status)} />} />
      ))}
    </Card>
  )
}
