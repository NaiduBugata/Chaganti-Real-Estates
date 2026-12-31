import { useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import TabHeader from '../../src/components/TabHeader'
import { Button, IconButton, Row, T } from '../../src/components/ui'
import { FilterTabs, SelectField, Sheet, TextField, Chips } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList, useRecord } from '../../src/hooks/data'
import PropertyCard from '../../src/features/properties/PropertyCard'
import SellSheet from '../../src/features/deals/SellSheet'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { CATEGORIES, DIRECTIONS, STATUS_TABS } from '../../src/constants/property'
import { space } from '../../src/theme/tokens'

const SORTS = [['newest', 'newest'], ['oldest', 'oldest'], ['price_high', 'price_desc'], ['price_low', 'price_asc']]

/** All of the agent's properties: search, category and availability, filters, and compact cards. */
export default function Properties() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [tab, setTab] = useState('all')
  const [sort, setSort] = useState('newest')
  const [facing, setFacing] = useState('')
  const [district, setDistrict] = useState('')
  const [filters, setFilters] = useState(false)
  const [sell, setSell] = useState<any>(null)
  const dq = useDebounce(q)
  const dd = useDebounce(district, 400)
  const query = {
    q: dq || undefined, category: category || undefined, sort,
    property_status: tab !== 'all' && tab !== 'draft' ? tab : undefined, draft: tab === 'draft' ? 'true' : undefined,
    facing: facing || undefined, district: dd || undefined,
  }
  const list = usePagedList(['properties'], '/properties', query)
  const counts = useRecord<{ counts: Record<string, number> }>(['properties', 'counts'], '/properties/status-counts', { category: category || undefined })
  const active = [facing, district].filter(Boolean).length
  const anyFilter = !!(dq || category || tab !== 'all' || active)

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <Row gap={space.sm}>
        <Button small kind="secondary" icon="storefront-outline" title={t('nav.sellers')} onPress={() => router.push('/sellers')} style={{ flex: 1 }} />
        <Button small icon="add" title={t('properties.add')} onPress={() => router.push('/properties/new')} style={{ flex: 1 }} />
      </Row>
      <Row gap={space.sm}>
        <TextField style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder={t('properties.search_placeholder')} returnKeyType="search"
          left={<Ionicons name="search" size={18} color={c.text2} />} right={q ? <IconButton icon="close-circle" size={18} label={t('common.clear_search')} onPress={() => setQ('')} style={{ width: 28, height: 28 }} /> : null} />
        <View>
          <IconButton icon="options-outline" label={t('filters.title')} onPress={() => setFilters(true)} style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, width: 50, height: 50, backgroundColor: c.inputBg }} />
          {active ? <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.primary, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}><T variant="xs" color={c.onPrimary} weight="700">{active}</T></View> : null}
        </View>
      </Row>
      <FilterTabs value={category} onChange={setCategory} options={[{ value: '', label: t('properties.all_categories') }, ...CATEGORIES.map((k) => ({ value: k, label: label('property_categories', k) }))]} />
      <FilterTabs value={tab} onChange={setTab} options={STATUS_TABS.map((k) => ({
        value: k, count: counts.data?.counts?.[k],
        label: k === 'all' ? t('properties.all_properties') : k === 'draft' ? t('properties.drafts') : label('property_statuses', k),
      }))} />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TabHeader title={t('nav.properties')} />
      <FlatList
        data={list.items}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PropertyCard p={item} onSell={setSell} />}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        ListHeaderComponent={header}
        contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, paddingBottom: 110 }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch(); counts.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="business-outline" title={anyFilter ? t('properties.no_match') : t('properties.empty_title')} message={anyFilter ? t('states.try_different') : t('properties.empty_list_text')}
            action={anyFilter ? <Button small kind="secondary" title={t('filters.clear')} onPress={() => { setQ(''); setCategory(''); setTab('all'); setFacing(''); setDistrict('') }} />
              : <Button small icon="add" title={t('properties.add')} onPress={() => router.push('/properties/new')} />} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
        initialNumToRender={8}
        windowSize={9}
        removeClippedSubviews
      />
      <FloatingCalculator aboveTabs />
      <Sheet visible={filters} onClose={() => setFilters(false)} title={t('filters.title')}
        footer={<Row gap={space.sm}><Button kind="ghost" title={t('filters.reset')} onPress={() => { setFacing(''); setDistrict(''); setSort('newest') }} /><Button style={{ flex: 1 }} title={t('mobile.apply')} onPress={() => setFilters(false)} /></Row>}>
        <View style={{ gap: space.md }}>
          <SelectField label={t('sort.label')} value={sort} onChange={setSort} options={SORTS.map(([v, k]) => ({ value: v, label: t(`sort.${k}`) }))} />
          <View style={{ gap: 6 }}>
            <T variant="label">{t('fields.facing')}</T>
            <Chips single values={facing ? [facing] : []} onToggle={(v) => setFacing(facing === v ? '' : v)} options={DIRECTIONS.map((k) => ({ value: k, label: t(`enums.facings.${k}`) }))} />
          </View>
          <TextField label={t('fields.district')} value={district} onChangeText={setDistrict} />
        </View>
      </Sheet>
      {sell ? <SellSheet property={sell} onClose={() => { setSell(null); list.refetch(); counts.refetch() }} /> : null}
    </View>
  )
}
