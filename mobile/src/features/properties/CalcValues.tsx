import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { Row, T } from '../../components/ui'
import { inr, num2, unitShort } from '../../utils/format'
import { radius, space } from '../../theme/tokens'

// [key, kind, estimate?] per category, same list and order as the web app (components/property/CalcValues).
const ITEMS: Record<string, [string, string, string?][]> = {
  open_plot: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['area_sqft', 'sq_ft'], ['area_sq_yards', 'sq_yard'], ['area_cents', 'cent'], ['total_price', 'money']],
  agricultural_land: [['total_acres', 'acre'], ['total_cents', 'cent'], ['area_sq_yards', 'sq_yard'], ['area_sqft', 'sq_ft'], ['area_sqm', 'sq_m'], ['total_price', 'money']],
  apartment: [['price_per_sqft', 'money'], ['total_price', 'money']],
  commercial_building: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['est_area_sqft', 'sq_ft', 'est'], ['est_area_sq_yards', 'sq_yard', 'est'],
    ['built_up_sqft', 'sq_ft'], ['price_per_sqft', 'money'], ['monthly_rent', 'money'], ['annual_rent', 'money'], ['gross_yield_percent', 'pct'], ['recovery_years', 'years']],
  house_villa: [['avg_length_ft', 'ft', 'est'], ['avg_width_ft', 'ft', 'est'], ['est_area_sqft', 'sq_ft', 'est'], ['est_area_sq_yards', 'sq_yard', 'est'], ['est_area_cents', 'cent', 'est'],
    ['built_up_sqft', 'sq_ft'], ['price_per_sq_yard', 'money'], ['price_per_sqft', 'money']],
}

export function fmtCalc(kind: string, v: unknown, t: (...args: any[]) => any): string | null {
  if (v == null || !Number.isFinite(Number(v))) return null
  if (kind === 'money') return inr(Number(v))
  if (kind === 'pct') return `${num2(v)}%`
  if (kind === 'years') return t('calc.years', { value: num2(v) })
  if (kind === 'ft') return `${num2(v)} ${t('ads.ft')}`
  return `${num2(v)} ${unitShort(kind)}`
}

/** Read-only calculated values (from the shared calc.js used by the web app). */
export default function CalcValues({ category, calc = {}, skip = [] }: { category: string; calc?: Record<string, any>; skip?: string[] }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const items = (ITEMS[category] || []).filter(([k]) => !skip.includes(k)).map(([k, kind, est]) => [k, fmtCalc(kind, calc[k], t), est] as const).filter(([, v]) => v)
  if (!items.length) return null
  return (
    <View style={{ backgroundColor: c.mint, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
      <Row gap={6}><Ionicons name="calculator-outline" size={17} color={c.primary} /><T variant="label">{t('calc.title')}</T></Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {items.map(([k, v, est]) => (
          <View key={k} style={{ backgroundColor: c.surface, borderRadius: radius.sm, padding: space.sm, flexBasis: '47%', flexGrow: 1, gap: 2 }}>
            <T variant="xs" muted>{t(`calc.${k}`)}</T>
            <T weight="700">{v}</T>
            {est ? <T variant="xs" muted>{t('calc.estimate')}</T> : null}
          </View>
        ))}
      </View>
    </View>
  )
}
