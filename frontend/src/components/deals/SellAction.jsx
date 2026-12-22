import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Eye, Handshake } from '../ui/icons'

/** Can this property be offered for sale now? (drafts, withdrawn and properties with a live deal cannot) */
export const canSell = (p) => !p.is_draft && !p.deal_id && !['sold', 'withdrawn'].includes(p.status)

/** Sell beside the Ad button; a property with a deal shows View Deal, a sold one Sold Out. */
export default function SellAction({ property: p, onSell, compact = false }) {
  const { t } = useTranslation()
  if (p.is_draft) return null
  if (p.deal_id) {
    const sold = p.status === 'sold'
    const Icon = sold ? CheckCircle2 : Eye
    const text = sold ? t('deals.sold_out_view') : t('deals.view_deal')
    return compact
      ? <Link className="icon-btn sm" to={`/deals?open=${p.deal_id}`} title={text} aria-label={text}><Icon /></Link>
      : <Link className={`btn btn-sm ${sold ? 'btn-ghost sell-done' : 'btn-secondary'}`} to={`/deals?open=${p.deal_id}`} title={text}><Icon /> {sold ? t('deals.sold_out') : t('deals.view_deal')}</Link>
  }
  if (!canSell(p)) return null
  return compact
    ? <button type="button" className="icon-btn sm" onClick={() => onSell(p)} title={t('deals.sell')} aria-label={t('deals.sell')}><Handshake /></button>
    : <button type="button" className="btn btn-primary btn-sm" onClick={() => onSell(p)} title={t('deals.sell')}><Handshake /> {t('deals.sell')}</button>
}
