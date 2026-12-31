import { Alert, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Avatar, Badge, Button, Card, Field, Fields, Row, SectionTitle, StatusBadge, T } from '../../../src/components/ui'
import { EmptyState, ErrorState, Loading, Screen, useToast } from '../../../src/components/feedback'
import RecordFollowUps from '../../../src/components/RecordFollowUps'
import { useTheme } from '../../../src/context/ThemeContext'
import { useMeta } from '../../../src/context/MetaContext'
import { useInvalidate, useRecord } from '../../../src/hooks/data'
import { FloatingCalculator } from '../../../src/features/calculator/CalculatorContext'
import { propertySummary } from '../../../src/constants/property'
import { api, authedImage } from '../../../src/services/api'
import { area, date, inr, location } from '../../../src/utils/format'
import { dial, displayPhone, openWhatsApp, whatsappNumber } from '../../../src/utils/phone'
import { radius, space } from '../../../src/theme/tokens'

function PropertyRow({ p }: { p: any }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const img = p.primary_image_url ? authedImage(p.primary_image_url) : null
  return (
    <Card onPress={() => router.push(`/properties/${p.id}`)} style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ width: 72, height: 72, borderRadius: radius.sm, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {img ? <Image source={img} style={{ width: 72, height: 72 }} contentFit="cover" /> : <Ionicons name="home-outline" size={24} color={c.primary} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Row between align="flex-start"><T weight="600" numberOfLines={1} style={{ flex: 1 }}>{p.title}</T><StatusBadge status={p.status} label={label('property_statuses', p.status)} /></Row>
        <T variant="xs" muted numberOfLines={1}>{label('property_categories', p.category)} · {p.property_ref}{p.is_draft ? ` · ${t('status.draft')}` : ''}</T>
        {propertySummary(p) ? <T variant="xs" muted numberOfLines={1}>{propertySummary(p)}</T> : null}
        <T variant="xs" muted numberOfLines={1}>{location(p)}</T>
        <Row between><T variant="small">{area(p.total_area, p.area_unit)}</T><T weight="700" color={c.primary}>{inr(p.total_price)}</T></Row>
      </View>
    </Card>
  )
}

/** Seller details. The seller's phone numbers appear only here and in other private agent screens, never in adverts. */
export default function SellerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const toast = useToast()
  const invalidate = useInvalidate()
  const q = useRecord<any>(['seller', id], `/sellers/${id}`)
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const { seller: s, properties = [] } = q.data
  const wa = whatsappNumber(s.mobile)
  const remove = () => Alert.alert(t('sellers.delete_title'),
    properties.length ? t('sellers.delete_with_props', { name: s.full_name, count: properties.length }) : t('confirm.delete_named', { name: s.full_name }), [
      { text: t('actions.cancel'), style: 'cancel' },
      { text: t('actions.delete'), style: 'destructive', onPress: async () => {
        try { await api.del(`/sellers/${id}`); toast.success(t('sellers.deleted')); await invalidate('sellers', 'properties', 'dashboard'); router.back() } catch (e: any) { toast.error(e.message) }
      } },
    ])
  const addProperty = () => router.push({ pathname: '/properties/new', params: { seller: id } })
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <Card style={{ gap: space.md }}>
          <Row gap={space.md}>
            <Avatar name={s.full_name} size={52} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="h3" numberOfLines={2}>{s.full_name}</T>
              <Row gap={6} wrap><Badge label={s.seller_ref} /><StatusBadge status={s.status} label={label('seller_statuses', s.status)} /><Badge tone="primary" label={t('sellers.property_count', { count: properties.length })} /></Row>
            </View>
          </Row>
          <Row gap={space.sm} wrap>
            <Button small icon="call-outline" title={displayPhone(s.mobile)} onPress={() => dial(s.mobile)} />
            {wa ? <Button small kind="secondary" icon="logo-whatsapp" title={t('share.whatsapp')} onPress={() => openWhatsApp(s.mobile, '')} /> : null}
            <Button small kind="secondary" icon="megaphone-outline" title={t('actions.share')} onPress={() => (properties[0] ? router.push(`/share/${properties[0].id}`) : toast.info(t('sellers.add_property_to_share')))} />
          </Row>
          <Fields>
            <Field label={t('fields.alt_mobile')} value={s.alt_mobile ? displayPhone(s.alt_mobile) : '—'} />
            <Field label={t('fields.preferred_contact_time')} value={s.preferred_contact_time || '—'} />
            <Field label={t('fields.reference_source')} value={s.reference_source || '—'} />
            <Field label={t('fields.added_on')} value={date(s.created_at)} />
            <Field wide label={t('fields.address')} value={s.address || '—'} />
            {s.notes ? <Field wide label={t('fields.private_notes')} value={s.notes} /> : null}
          </Fields>
          <Row gap={space.sm}>
            <Button style={{ flex: 1 }} kind="secondary" icon="create-outline" title={t('sellers.edit_seller')} onPress={() => router.push(`/sellers/${id}/edit`)} />
            <Button kind="dangerOutline" icon="trash-outline" title={t('actions.delete')} onPress={remove} />
          </Row>
        </Card>

        <SectionTitle icon="business-outline" title={`${t('nav.properties')} (${properties.length})`} action={<Button small icon="add" title={t('sellers.add_property')} onPress={addProperty} />} />
        {properties.length ? properties.map((p: any) => <PropertyRow key={p.id} p={p} />) : (
          <EmptyState icon="business-outline" title={t('properties.empty_title')} message={t('sellers.no_properties_text')} action={<Button small icon="add" title={t('sellers.add_property')} onPress={addProperty} />} />
        )}
        <RecordFollowUps type="seller" id={id} name={s.full_name} />
      </Screen>
      <FloatingCalculator />
    </View>
  )
}
