import { useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Row, StatusBadge, T } from '../../src/components/ui'
import { FilterTabs, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { CATEGORIES, CATEGORY_ICON, propertySummary } from '../../src/constants/property'
import { authedImage } from '../../src/services/api'
import { inr, location } from '../../src/utils/format'
import { radius, space } from '../../src/theme/tokens'

/** Share Property: the agent's completed properties; each opens the advertisement studio. */
export default function ShareProperties() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const dq = useDebounce(q)
  const list = usePagedList(['properties', 'share'], '/properties', { q: dq || undefined, category: category || undefined, draft: 'false' }, 12)
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList data={list.items} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <Button small kind="secondary" icon="people-outline" title={t('share_page.buyers')} onPress={() => router.push('/share/buyers')} style={{ alignSelf: 'flex-end' }} />
            <TextField value={q} onChangeText={setQ} placeholder={t('properties.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
            <FilterTabs value={category} onChange={setCategory} options={[{ value: '', label: t('common.all') }, ...CATEGORIES.map((k) => ({ value: k, label: t(`enums.property_categories.${k}`) }))]} />
          </View>
        }
        renderItem={({ item: p }) => {
          const img = p.primary_image_url ? authedImage(p.primary_image_url) : null
          return (
            <Card onPress={() => router.push(`/share/${p.id}`)} style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ width: 76, height: 76, borderRadius: radius.sm, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {img ? <Image source={img} style={{ width: 76, height: 76 }} contentFit="cover" /> : <Ionicons name={(CATEGORY_ICON[p.category] || 'home-outline') as any} size={26} color={c.primary} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Row gap={6} wrap><Badge label={p.property_ref} /><StatusBadge status={p.status} label={label('property_statuses', p.status)} /></Row>
                <T weight="600" numberOfLines={1}>{p.title}</T>
                <T variant="xs" muted numberOfLines={1}>{label('property_categories', p.category)}{propertySummary(p) ? ` · ${propertySummary(p)}` : ''} · {location(p)}</T>
                <Row between><T weight="700" color={c.primary}>{inr(p.total_price)}</T><Button small icon="megaphone-outline" title={t('ads.button')} onPress={() => router.push(`/share/${p.id}`)} /></Row>
              </View>
            </Card>
          )
        }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="business-outline" title={dq || category ? t('properties.no_match') : t('share_page.no_properties')}
            action={!dq && !category ? <Button small icon="add" title={t('properties.add')} onPress={() => router.push('/properties/new')} /> : undefined} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
    </View>
  )
}
