import { View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Row, StatusBadge, T } from '../../components/ui'
import { EmptyState, ErrorState, Loading } from '../../components/feedback'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { useRecord } from '../../hooks/data'
import { directionsText } from '../../constants/property'
import { authedImage } from '../../services/api'
import { area, inr, location, num2, unitShort } from '../../utils/format'
import { radius, space } from '../../theme/tokens'

/** Properties matching a buyer, straight from the backend's matching (same results as the web app). */
export default function MatchList({ buyerId }: { buyerId: string }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const q = useRecord<{ items: any[] }>(['matches', buyerId], `/buyers/${buyerId}/matches`)
  const crit = (x: string) => t(`match.${x.replace(/ /g, '_')}`, { defaultValue: x })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const items = q.data?.items || []
  if (!items.length) return <EmptyState icon="sparkles-outline" title={t('match.empty')} message={t('match.empty_text')} />
  return (
    <View style={{ gap: space.md }}>
      <T variant="small" muted>{t('match.summary', { exact: items.filter((m) => m.match_type === 'exact').length, partial: items.filter((m) => m.match_type === 'partial').length })}</T>
      {items.map((m) => {
        const p = m.property
        const cmp = m.comparison
        const img = p.primary_image_url ? authedImage(p.primary_image_url) : null
        const line = (k: string, v: string, color?: string) => <Row key={k} between gap={8}><T variant="xs" muted style={{ flex: 1 }}>{k}</T><T variant="xs" weight="600" color={color} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></Row>
        return (
          <Card key={p.id} onPress={() => router.push(`/properties/${p.id}`)} style={{ gap: space.sm, borderLeftWidth: 4, borderLeftColor: m.match_type === 'exact' ? c.success : c.warning }}>
            <Row gap={space.md} align="flex-start">
              <View style={{ width: 64, height: 64, borderRadius: radius.sm, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {img ? <Image source={img} style={{ width: 64, height: 64 }} contentFit="cover" /> : <Ionicons name="home-outline" size={22} color={c.primary} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Row between align="flex-start"><T weight="600" numberOfLines={1} style={{ flex: 1 }}>{p.title}</T><StatusBadge status={m.match_type} label={m.match_type === 'exact' ? t('match.exact') : t('match.partial')} /></Row>
                <T variant="xs" muted numberOfLines={2}>{label('property_categories', p.category)} · {location(p)} · {area(p.total_area, p.area_unit)}</T>
                <T weight="700" color={c.primary}>{inr(p.total_price)}</T>
              </View>
            </Row>
            {cmp ? (
              <View style={{ gap: 3, backgroundColor: c.surface2, borderRadius: radius.sm, padding: space.sm }}>
                {line(t('calc.property_price'), inr(cmp.property_price))}
                {cmp.buyer_max_budget ? line(t('calc.buyer_max_budget'), inr(cmp.buyer_max_budget)) : null}
                {cmp.budget_difference ? line(t('calc.budget_difference'), `${inr(cmp.budget_difference)} · ${t(`calc.budget_${cmp.budget_status}`)}`, cmp.budget_status === 'within' ? c.success : c.danger) : null}
                {cmp.property_area != null ? line(t('calc.property_area'), `${num2(cmp.property_area)} ${unitShort(cmp.area_unit)}`) : null}
                {cmp.required_min != null || cmp.required_max != null ? line(t('calc.buyer_required_area'), `${cmp.required_min != null ? num2(cmp.required_min) : t('common.any')} – ${cmp.required_max != null ? num2(cmp.required_max) : t('common.any')} ${unitShort(cmp.area_unit)}`) : null}
                {cmp.area_difference != null ? line(t('calc.area_difference'), `${num2(cmp.area_difference)} ${unitShort(cmp.area_unit)}`) : null}
                {cmp.facing_matched?.length ? line(t('calc.facing_matched'), directionsText(cmp.facing_matched)) : null}
                {cmp.facing_unmatched?.length ? line(t('calc.facing_unmatched'), directionsText(cmp.facing_unmatched)) : null}
              </View>
            ) : null}
            <Row wrap gap={6}>
              {m.matched.map((x: string) => <Badge key={x} tone="success" label={`✓ ${crit(x)}`} />)}
              {m.missed.map((x: string) => <Badge key={x} label={`✕ ${crit(x)}`} />)}
            </Row>
            <Button small kind="secondary" icon="logo-whatsapp" title={t('ads.button_short')} onPress={() => router.push(`/share/${p.id}`)} />
          </Card>
        )
      })}
    </View>
  )
}
