import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { Badge, Button, IconButton, Row, StatusBadge, T } from '../../components/ui'
import { OptionSheet } from '../../components/forms'
import { CATEGORY_ICON, canSell, propertySummary } from '../../constants/property'
import { authedImage } from '../../services/api'
import { area, inr, location } from '../../utils/format'
import { font, radius, space } from '../../theme/tokens'

/**
 * Compact property card: small photo (or category icon), status, ID, title, place and area, then price with
 * Ad, Sell and a menu on one line (wrapping under the price on very narrow phones).
 */
export default function PropertyCard({ p, onSell }: { p: any; onSell: (p: any) => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const [menu, setMenu] = useState(false)
  const summary = propertySummary(p)
  const named = p.title && p.title !== p.property_ref
  const open = () => router.push(`/properties/${p.id}`)
  return (
    <View style={{ backgroundColor: c.glass, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, overflow: 'hidden' }}>
      <Pressable onPress={open} android_ripple={{ color: c.primarySoft }} style={{ flexDirection: 'row', gap: space.md, padding: space.md }}>
        <View style={{ width: 84, height: 84, borderRadius: radius.md, backgroundColor: c.primarySoft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {p.primary_image_url
            ? <Image source={authedImage(p.primary_image_url)} style={{ width: 84, height: 84 }} contentFit="cover" transition={120} recyclingKey={p.id} cachePolicy="memory-disk" />
            : <Ionicons name={(CATEGORY_ICON[p.category] || 'home-outline') as any} size={32} color={c.primary} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Row between gap={6}>
            <T variant="xs" muted numberOfLines={1} style={{ flexShrink: 1 }}>{label('property_categories', p.category)}{named ? ` · ${p.property_ref}` : ''}</T>
            {p.is_draft ? <Badge label={t('status.draft')} tone="warning" /> : <StatusBadge status={p.status} label={label('property_statuses', p.status)} />}
          </Row>
          <T weight={font.semibold} numberOfLines={1} variant={named ? 'body' : 'mono'}>{p.title || p.property_ref}</T>
          {summary ? <T variant="xs" muted numberOfLines={1}>{summary}</T> : null}
          <Row gap={4}><Ionicons name="location-outline" size={13} color={c.text2} /><T variant="xs" muted numberOfLines={1} style={{ flex: 1 }}>{location(p)}</T></Row>
          {p.total_area || p.road_facings?.length ? (
            <Row gap={10} wrap>
              {p.total_area ? <Row gap={3}><Ionicons name="resize-outline" size={13} color={c.text2} /><T variant="xs" muted>{area(p.total_area, p.area_unit)}</T></Row> : null}
              {p.road_facings?.length ? <Row gap={3}><Ionicons name="compass-outline" size={13} color={c.text2} /><T variant="xs" muted numberOfLines={1}>{p.road_facings.map((f: string) => label('facings', f)).join(', ')}</T></Row> : null}
            </Row>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: space.md, paddingBottom: space.md }}>
        <T variant="h3" color={c.primary} style={{ flexGrow: 1, minWidth: 110 }} numberOfLines={1}>{inr(p.total_price)}</T>
        <Row gap={6}>
          {!p.is_draft ? <Button small kind="secondary" icon="megaphone-outline" title={t('ads.button_short', { defaultValue: 'Ad' })} onPress={() => router.push(`/share/${p.id}`)} /> : null}
          {p.deal_id ? (
            <Button small kind={p.status === 'sold' ? 'ghost' : 'secondary'} icon={p.status === 'sold' ? 'checkmark-circle-outline' : 'eye-outline'}
              title={p.status === 'sold' ? t('deals.sold_out') : t('deals.view_deal')} onPress={() => router.push(`/deals/${p.deal_id}`)} />
          ) : canSell(p) ? <Button small icon="hand-left-outline" title={t('deals.sell')} onPress={() => onSell(p)} /> : null}
          <IconButton icon="ellipsis-vertical" label={t('common.more')} size={20} onPress={() => setMenu(true)} style={{ width: 38, height: 38 }} />
        </Row>
      </View>
      <OptionSheet visible={menu} title={p.title || p.property_ref} onClose={() => setMenu(false)}
        options={[{ value: 'view', label: t('actions.view') }, { value: 'edit', label: t('actions.edit') }, ...(!p.is_draft ? [{ value: 'ad', label: t('ads.button') }] : [])]}
        onPick={(v) => { setMenu(false); router.push(v === 'edit' ? `/properties/${p.id}/edit` : v === 'ad' ? `/share/${p.id}` : `/properties/${p.id}`) }} />
    </View>
  )
}
