import { t, enumLabel } from '../../i18n'
import { inrShort } from '../../utils/format'

export const budgetText = (r: any) => (!r || (!r.min_budget && !r.max_budget) ? '—'
  : `${r.min_budget ? inrShort(r.min_budget) : t('common.any')} – ${r.max_budget ? inrShort(r.max_budget) : t('common.any')}`)
export const reqLocation = (r: any) => (r ? [r.village, r.mandal, r.district].filter(Boolean).join(', ') || r.state || '—' : '—')
export const reqCategory = (r: any) => (r?.category ? enumLabel('property_categories', r.category) : t('buyers.any_category'))
