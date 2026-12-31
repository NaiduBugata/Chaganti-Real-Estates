import { useState } from 'react'
import { Alert, Linking, View } from 'react-native'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Screen, ErrorState, Loading, Notice, useToast } from '../../../src/components/feedback'
import { Avatar, Badge, Button, Card, Field, Fields, IconButton, Row, StatusBadge, T } from '../../../src/components/ui'
import RecordFollowUps from '../../../src/components/RecordFollowUps'
import { useTheme } from '../../../src/context/ThemeContext'
import { useMeta } from '../../../src/context/MetaContext'
import { useRecord, useInvalidate } from '../../../src/hooks/data'
import { api, authedImage } from '../../../src/services/api'
import { CATEGORY_ICON, canSell, directionsText } from '../../../src/constants/property'
import { savedCalc } from '../../../src/shared/generated/calc'
import { area, date, inr, location, unitShort } from '../../../src/utils/format'
import { dial, displayPhone } from '../../../src/utils/phone'
import CalcValues from '../../../src/features/properties/CalcValues'
import MediaSection, { PhotoViewer } from '../../../src/features/properties/MediaSection'
import SellSheet from '../../../src/features/deals/SellSheet'
import { FloatingCalculator } from '../../../src/features/calculator/CalculatorContext'
import { radius, space } from '../../../src/theme/tokens'

/** Everything about one property. Seller contact is shown only here, on the agent's own private screen. */
export default function PropertyDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, field, option } = useMeta()
  const toast = useToast()
  const qc = useQueryClient()
  const invalidate = useInvalidate()
  const [sell, setSell] = useState(false)
  const [viewer, setViewer] = useState<number | null>(null)
  const q = useRecord<{ property: any; media: any[] }>(['property', id], `/properties/${id}`)
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>
  const p = q.data.property
  const photos = q.data.media.filter((m) => m.kind === 'photo')
  const primary = photos.find((m) => m.is_primary) || photos[0]
  const details = (p.details || {}) as Record<string, any>
  const detailValue = (k: string, v: any) => ['building_facing', 'entrance_facing'].includes(k) ? label('facings', v)
    : k === 'floor_areas' ? String(v).split(',').map((x, i) => `${t('calc.floor_n', { n: i + 1 })}: ${x}`).join(' · ') : typeof v === 'boolean' ? t(v ? 'common.yes' : 'common.no')
    : ['apartment_condition', 'bhk', 'rental_period'].includes(k) ? option(v) : k.startsWith('dim_') ? `${v} ${t('ads.ft')}` : String(v)
  const refresh = () => { q.refetch(); invalidate('properties') }
  const del = () => Alert.alert(t('properties.delete_title'), t('properties.delete_confirm', { name: p.title }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('properties.delete_title'), style: 'destructive', onPress: async () => {
      try {
        await api.del(`/properties/${id}`)
        toast.success(t('properties.deleted'))
        qc.removeQueries({ queryKey: ['property', id] })
        await invalidate('properties', 'sellers', 'dashboard')
        router.back()
      } catch (e) { toast.error(e) }
    } },
  ])

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: p.property_ref, headerRight: () => <IconButton icon="create-outline" label={t('actions.edit')} onPress={() => router.push(`/properties/${id}/edit`)} /> }} />
      <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {primary ? (
            <View>
              <Image source={authedImage(primary.url)} style={{ width: '100%', height: 210 }} contentFit="cover" transition={150} />
              <View style={{ position: 'absolute', inset: 0 }}>
                <IconButton icon="expand-outline" label={t('documents.preview')} color="#fff" onPress={() => setViewer(photos.indexOf(primary))} style={{ position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(0,0,0,0.4)' }} />
              </View>
            </View>
          ) : (
            <View style={{ height: 96, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
              <Ionicons name={(CATEGORY_ICON[p.category] || 'home-outline') as any} size={28} color={c.primary} />
              <T muted>{t('media.no_photos')}</T>
            </View>
          )}
          <View style={{ padding: space.lg, gap: space.sm }}>
            {p.is_draft ? (
              <Notice tone="warning">
                <T variant="small" color={c.warning}>{t('properties.draft_notice')}</T>
                <T variant="small" weight="700" color={c.primary} onPress={() => router.push(`/properties/${id}/edit`)}>{t('properties.complete_now')}</T>
              </Notice>
            ) : null}
            <Row wrap gap={6}>
              {p.is_draft ? <Badge label={t('status.draft')} tone="warning" /> : null}
              <StatusBadge status={p.status} label={label('property_statuses', p.status)} />
              <Badge label={label('property_categories', p.category)} tone="primary" />
              <Badge label={p.property_ref} />
            </Row>
            <T variant="h2">{p.title}</T>
            <T style={{ fontSize: 26, fontWeight: '700' }} color={c.primary}>{inr(p.total_price)}</T>
            {p.price_per_unit ? <T variant="small" muted>{t('properties.price_per', { price: inr(p.price_per_unit), unit: unitShort(p.price_unit) })} · {area(p.total_area, p.area_unit)}</T> : null}
            <T variant="xs" muted>{p.negotiable ? t('properties.negotiable') : t('properties.fixed_price')}</T>
            <Row align="flex-start" gap={6}>
              <Ionicons name="location-outline" size={17} color={c.text2} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <T>{location(p)}</T>
                {p.landmark ? <T variant="small" muted>{t('properties.near', { landmark: p.landmark })}</T> : null}
                {p.map_url ? <T variant="small" weight="600" color={c.primary} onPress={() => Linking.openURL(p.map_url).catch(() => {})}>{t('properties.open_map')}</T> : null}
              </View>
            </Row>
          </View>
        </Card>

        <Row wrap gap={space.sm}>
          {!p.is_draft ? <Button icon="logo-whatsapp" title={t('ads.button')} onPress={() => router.push(`/share/${id}`)} style={{ flexGrow: 1 }} /> : null}
          {p.deal_id ? <Button kind="secondary" icon="eye-outline" title={p.status === 'sold' ? t('deals.sold_out_view') : t('deals.view_deal')} onPress={() => router.push(`/deals/${p.deal_id}`)} style={{ flexGrow: 1 }} />
            : canSell(p) ? <Button kind="secondary" icon="hand-left-outline" title={t('deals.sell')} onPress={() => setSell(true)} style={{ flexGrow: 1 }} /> : null}
          <Button kind="secondary" icon="create-outline" title={t('actions.edit')} onPress={() => router.push(`/properties/${id}/edit`)} style={{ flexGrow: 1 }} />
          <Button kind="dangerOutline" icon="trash-outline" title={t('actions.delete')} onPress={del} style={{ flexGrow: 1 }} />
        </Row>

        <Card>
          {p.seller ? (
            <Row gap={space.md}>
              <Avatar name={p.seller.full_name} size={44} />
              <View style={{ flex: 1 }}>
                <T variant="xs" muted>{t('properties.seller_line', { name: '' }).replace(/[:：]\s*$/, '')}</T>
                <T weight="600" color={c.primary} onPress={() => router.push(`/sellers/${p.seller.id}`)}>{p.seller.full_name}</T>
                <T variant="small" muted>{displayPhone(p.seller.mobile)}</T>
              </View>
              <IconButton icon="call" color={c.onPrimary} label={t('call.call_name', { name: p.seller.full_name })} onPress={() => dial(p.seller.mobile)} style={{ backgroundColor: c.primary }} />
            </Row>
          ) : (
            <T variant="small" muted>{t('properties.no_seller')} <T variant="small" weight="600" color={c.primary} onPress={() => router.push(`/properties/${id}/edit`)}>{t('properties.link_seller')}</T></T>
          )}
          <T variant="xs" muted style={{ marginTop: space.sm }}>{t('common.private_contact_hint')}</T>
        </Card>

        <Card style={{ gap: space.md }}>
          <T variant="h3">{t('properties.details')}</T>
          <Fields>
            <Field label={t('ads.rows.property_id')} value={p.property_ref} mono />
            <Field label={t('fields.property_category')} value={label('property_categories', p.category)} />
            {p.total_area ? (
              <Field label={t(`properties.area_label.${p.category}`)} value={
                <Row gap={6} wrap><T weight="500">{area(p.total_area, p.area_unit)}</T>
                  {p.category === 'open_plot' ? <Badge label={t(p.area_basis === 'verified' ? 'properties.verified' : 'ads.estimated')} tone={p.area_basis === 'verified' ? 'success' : 'muted'} /> : null}</Row>
              } />
            ) : null}
            {p.category !== 'apartment' ? <Field label={t('fields.road_facing')} value={directionsText(p.road_facings) || '—'} /> : null}
            {Object.entries(details).filter(([k]) => k !== 'negotiation_notes').map(([k, v]) => <Field key={k} label={field(k)} value={detailValue(k, v)} />)}
            <Field label={t('fields.listed_on')} value={date(p.created_at)} />
            {p.address ? <Field wide label={t('fields.address')} value={p.address} /> : null}
            {details.negotiation_notes ? <Field wide label={field('negotiation_notes')} value={details.negotiation_notes} /> : null}
            {p.description ? <Field wide label={t(p.category === 'commercial_building' ? 'fields.comments' : 'fields.additional_notes')} value={p.description} /> : null}
            {p.notes ? <Field wide label={t('fields.private_notes')} value={p.notes} /> : null}
          </Fields>
          <CalcValues category={p.category} calc={savedCalc(p)} />
        </Card>

        <MediaSection propertyId={id} category={p.category} media={q.data.media} onChanged={refresh} />
        <RecordFollowUps type="property" id={id} name={p.title} />
      </Screen>
      <FloatingCalculator />
      <PhotoViewer items={photos} index={viewer} onClose={() => setViewer(null)} />
      {sell ? <SellSheet property={p} onClose={() => { setSell(false); refresh() }} /> : null}
    </View>
  )
}
