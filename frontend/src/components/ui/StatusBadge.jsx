import { useTranslation } from 'react-i18next'
import { enumLabel } from '../../i18n'
import { AlarmClock, CalendarClock, CheckCircle2, Clock, Info, RotateCcw, XCircle } from './icons'

const TONES = {
  approved: 'success', available: 'success', active: 'success', completed: 'success', purchased: 'success', deal_closed: 'success',
  pending: 'warning', in_process: 'info', under_review: 'info', under_negotiation: 'warning', negotiating: 'warning', on_hold: 'muted',
  correction_required: 'warning', resubmission: 'warning', site_visit_scheduled: 'info', property_suggested: 'info', contacted: 'info',
  rejected: 'danger', suspended: 'danger', withdrawn: 'muted', sold: 'primary', cancelled: 'muted', inactive: 'muted', draft: 'muted',
  new: 'primary', code_issued: 'info', scheduled: 'info', pending_sale: 'warning', in_progress: 'warning', closed: 'success', sent: 'success', upcoming: 'info', due: 'pastdue', open: 'warning', high: 'danger', medium: 'warning', low: 'muted', overdue: 'pastdue', exact: 'success', partial: 'warning',
}
const ICONS = { success: CheckCircle2, warning: Clock, info: Info, danger: XCircle, muted: XCircle, pastdue: AlarmClock, primary: CheckCircle2 }
const STATUS_ICONS = { scheduled: CalendarClock, upcoming: CalendarClock, correction_required: RotateCcw, resubmission: RotateCcw, new: Info, on_hold: Clock, draft: Clock, inactive: XCircle }

/** A compact status: icon + text, no pill. Status values are stable identifiers; only the label is translated. */
export default function StatusBadge({ status, label, tone, icon }) {
  useTranslation()
  if (!status && !label) return null
  const text = label || enumLabel('status', status)
  const tn = tone || TONES[status] || 'muted'
  const Icon = icon || STATUS_ICONS[status] || ICONS[tn] || Info
  return <span className={`smeta smeta-${tn}`}><Icon className="smeta-ico" />{text}</span>
}

/** Same look for any labelled metadata (type, priority, IDs). */
export function MetaItem({ icon: Icon, tone = 'muted', children, className = '', ...rest }) {
  return <span className={`smeta smeta-${tone} ${className}`.trim()} {...rest}>{Icon && <Icon className="smeta-ico" />}{children}</span>
}
