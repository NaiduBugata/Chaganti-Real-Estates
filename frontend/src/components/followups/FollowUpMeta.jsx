import { useMeta } from '../../context/MetaContext'
import StatusBadge, { MetaItem } from '../ui/StatusBadge'
import { CheckCircle2, ClipboardList, Clock, FileText, Flag, Handshake, IndianRupee, MapPin, Phone, Users, XCircle } from '../ui/icons'

const TYPE_ICONS = { call: Phone, site_visit: MapPin, meeting: Users, negotiation: Handshake, payment: IndianRupee, documents: FileText, other: ClipboardList }
const PRIORITY_TONES = { low: 'muted', medium: 'warning', high: 'pastdue', urgent: 'danger' }
const STATUS_ICONS = { pending: Clock, completed: CheckCircle2, cancelled: XCircle }

export function FollowUpType({ f }) {
  const { label } = useMeta()
  return <MetaItem icon={TYPE_ICONS[f.followup_type] || ClipboardList}>{label('followup_types', f.followup_type)}</MetaItem>
}
export function FollowUpPriority({ f }) {
  const { label } = useMeta()
  return <MetaItem icon={Flag} tone={PRIORITY_TONES[f.priority] || 'muted'}>{label('followup_priorities', f.priority)}</MetaItem>
}
export function FollowUpStatus({ f }) {
  const { label } = useMeta()
  if (f.overdue) return <StatusBadge status="overdue" />
  return <StatusBadge status={f.status} label={label('followup_statuses', f.status)} icon={STATUS_ICONS[f.status]} />
}
