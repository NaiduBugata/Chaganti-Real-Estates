import { Calculator } from '../ui/icons'
import { useTranslation } from 'react-i18next'
import { inr, num2, unitShort } from '../../utils/format'

// [key, kind]: kind decides the formatting. "est" marks values derived from the four sides (estimates).
const ITEMS = {
  open_plot: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['area_sqft', 'sq_ft'], ['area_sq_yards', 'sq_yard'], ['area_cents', 'cent'], ['total_price', 'money']],
  agricultural_land: [['total_acres', 'acre'], ['total_cents', 'cent'], ['area_sq_yards', 'sq_yard'], ['area_sqft', 'sq_ft'], ['area_sqm', 'sq_m'], ['total_price', 'money']],
  apartment: [['price_per_sqft', 'money'], ['total_price', 'money']],
  commercial_building: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['est_area_sqft', 'sq_ft', 'est'], ['est_area_sq_yards', 'sq_yard', 'est'],
    ['built_up_sqft', 'sq_ft'], ['price_per_sqft', 'money'], ['monthly_rent', 'money'], ['annual_rent', 'money'], ['gross_yield_percent', 'pct'], ['recovery_years', 'years']],
  house_villa: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['est_area_sqft', 'sq_ft', 'est'], ['est_area_sq_yards', 'sq_yard', 'est'], ['est_area_cents', 'cent', 'est'],
    ['built_up_sqft', 'sq_ft'], ['price_per_sq_yard', 'money'], ['price_per_sqft', 'money']],
}

export function fmtCalc(kind, v, t) {
  if (v == null || !Number.isFinite(Number(v))) return null
  if (kind === 'money') return inr(Number(v))
  if (kind === 'pct') return `${num2(v)}%`
  if (kind === 'years') return t('calc.years', { value: num2(v) })
  if (kind === 'ft') return `${num2(v)} ${t('ads.ft')}`
  return `${num2(v)} ${unitShort(kind)}`
}

/** Read-only calculated values for a property category. calc: output of propertyCalc / savedCalc. */
export default function CalcValues({ category, calc = {}, title = true, skip = [] }) {
  const { t } = useTranslation()
  const items = (ITEMS[category] || []).filter(([k]) => !skip.includes(k)).map(([k, kind, est]) => [k, fmtCalc(kind, calc[k], t), est]).filter(([, v]) => v)
  if (!items.length) return null
  return (
    <>
      {title && <div className="calc-head"><Calculator />{t('calc.title')}</div>}
      <div className="calc-grid">
        {items.map(([k, v, est]) => (
          <div key={k} className="calc-item"><span className="k">{t(`calc.${k}`)}</span><span className="v">{v}</span>{est && <span className="s">{t('calc.estimate')}</span>}</div>
        ))}
      </div>
    </>
  )
}

