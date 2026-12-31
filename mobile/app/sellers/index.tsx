import { useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Avatar, Button, Card, IconButton, Row, StatusBadge, T } from '../../src/components/ui'
import { FSelectPlain, SelectField, Sheet, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { area, inr, location } from '../../src/utils/format'
import { dial, displayPhone } from '../../src/utils/phone'
import { stateOptions } from '../../src/constants/locations'
import { space } from '../../src/theme/tokens'

const SORTS = ['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'updated']
const EMPTY = { category: '', property_status: '', seller_status: '', state: '', district: '' }

/** The agent's sellers (reached from Properties and from Home > Add Seller). */
export default function Sellers() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('newest')
  const [f, setF] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const dq = useDebounce(q)
  const df = useDebounce(f, 400)
  const list = usePagedList(['sellers'], '/sellers', { q: dq || undefined, sort, ...Object.fromEntries(Object.entries(df).filter(([, x]) => x)) })
  const active = Object.values(f).filter(Boolean).length
  const set = (k: keyof typeof EMPTY) => (x: string) => setF((o) => ({ ...o, [k]: x }))
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList
        data={list.items}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: space.lg, paddingBottom: 110, gap: space.md }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <Row between>
              <T muted>{t('sellers.total', { count: list.total })}</T>
              <Button small icon="add" title={t('actions.add_seller')} onPress={() => router.push('/sellers/new')} />
            </Row>
            <Row gap={space.sm}>
              <TextField style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder={t('sellers.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
              <View>
                <IconButton icon="options-outline" label={t('filters.title')} onPress={() => setOpen(true)} style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, width: 50, height: 50, backgroundColor: c.inputBg }} />
                {active ? <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.primary, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}><T variant="xs" color={c.onPrimary} weight="700">{active}</T></View> : null}
              </View>
            </Row>
          </View>
        }
        renderItem={({ item: s }) => (
          <Card onPress={() => router.push(`/sellers/${s.id}`)} style={{ gap: space.sm }}>
            <Row gap={space.md}>
              <Avatar name={s.full_name} size={42} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T weight="600" numberOfLines={1}>{s.full_name}</T>
                <T variant="xs" muted numberOfLines={1}>{s.seller_ref} · {displayPhone(s.mobile)}{s.property_count ? ` · ${t('sellers.property_count', { count: s.property_count })}` : ''}</T>
              </View>
              <IconButton icon="call-outline" color={c.primary} label={t('call.call_name', { name: s.full_name })} onPress={() => dial(s.mobile)} />
            </Row>
            {s.property ? (
              <Row between wrap gap={6}>
                <T variant="small" muted numberOfLines={1} style={{ flex: 1 }}>{label('property_categories', s.property.category)} · {location(s.property)} · {area(s.property.total_area, s.property.area_unit)}</T>
                <Row gap={6}><T weight="600" color={c.primary}>{inr(s.property.total_price)}</T><StatusBadge status={s.property.status} label={label('property_statuses', s.property.status)} /></Row>
              </Row>
            ) : <T variant="small" muted>{t('sellers.no_property')}</T>}
          </Card>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="storefront-outline" title={dq || active ? t('sellers.no_match') : t('sellers.empty_title')} message={dq || active ? t('states.try_different') : t('sellers.empty_text')}
            action={<Button small icon="add" title={t('actions.add_seller')} onPress={() => router.push('/sellers/new')} />} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('filters.title')}
        footer={<Row gap={space.sm}><Button kind="ghost" title={t('filters.reset')} onPress={() => { setF(EMPTY); setSort('newest') }} /><Button style={{ flex: 1 }} title={t('mobile.apply')} onPress={() => setOpen(false)} /></Row>}>
        <View style={{ gap: space.md }}>
          <SelectField label={t('sort.label')} value={sort} onChange={setSort} options={SORTS.map((k) => ({ value: k, label: t(`sort.${k}`) }))} />
          <FSelectPlain label={t('fields.property_category')} value={f.category} onChange={set('category')} options={options('property_categories')} />
          <FSelectPlain label={t('fields.property_status')} value={f.property_status} onChange={set('property_status')} options={options('property_statuses')} />
          <FSelectPlain label={t('fields.seller_status')} value={f.seller_status} onChange={set('seller_status')} options={options('seller_statuses')} />
          <FSelectPlain label={t('fields.state')} value={f.state} onChange={set('state')} options={stateOptions()} />
          <TextField label={t('fields.district')} value={f.district} onChangeText={set('district')} />
        </View>
      </Sheet>
    </View>
  )
}
