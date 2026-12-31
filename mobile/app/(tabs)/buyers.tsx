import { useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Avatar, Button, Card, IconButton, Row, StatusBadge, T } from '../../src/components/ui'
import { FSelectPlain, SelectField, Sheet, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import TabHeader from '../../src/components/TabHeader'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { budgetText, reqCategory, reqLocation } from '../../src/features/buyers/format'
import { stateOptions } from '../../src/constants/locations'
import { dial, displayPhone } from '../../src/utils/phone'
import { space } from '../../src/theme/tokens'

const EMPTY = { status: '', category: '', state: '', district: '', min_budget: '', max_budget: '' }
const SORTS = ['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'updated']
const SORT_KEYS: Record<string, string> = { price_asc: 'budget_asc', price_desc: 'budget_desc' }

/** Buyers tab: the agent's buyers with their main requirement. */
export default function Buyers() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('newest')
  const [f, setF] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const dq = useDebounce(q)
  const df = useDebounce(f, 400)
  const list = usePagedList(['buyers'], '/buyers', { q: dq || undefined, sort: SORT_KEYS[sort] || sort, ...Object.fromEntries(Object.entries(df).filter(([, x]) => x)) })
  const active = Object.values(f).filter(Boolean).length
  const set = (k: keyof typeof EMPTY) => (x: string) => setF((o) => ({ ...o, [k]: x }))
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TabHeader title={t('nav.buyers')} />
      <FlatList
        data={list.items}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ padding: space.lg, paddingBottom: 100, gap: space.md }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <Row between>
              <T muted>{t('buyers.total', { count: list.total })}</T>
              <Button small icon="add" title={t('actions.add_buyer')} onPress={() => router.push('/buyers/new')} />
            </Row>
            <Row gap={space.sm}>
              <TextField style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder={t('buyers.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
              <View>
                <IconButton icon="options-outline" label={t('filters.title')} onPress={() => setOpen(true)} style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, width: 50, height: 50, backgroundColor: c.inputBg }} />
                {active ? <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.primary, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}><T variant="xs" color={c.onPrimary} weight="700">{active}</T></View> : null}
              </View>
            </Row>
          </View>
        }
        renderItem={({ item: b }) => (
          <Card onPress={() => router.push(`/buyers/${b.id}`)} style={{ gap: space.sm }}>
            <Row gap={space.md}>
              <Avatar name={b.full_name} size={42} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T weight="600" numberOfLines={1}>{b.full_name}</T>
                <T variant="xs" muted numberOfLines={1}>{b.buyer_ref} · {displayPhone(b.mobile)}</T>
              </View>
              <StatusBadge status={b.status} label={label('buyer_statuses', b.status)} />
              <IconButton icon="call-outline" color={c.primary} label={t('call.call_name', { name: b.full_name })} onPress={() => dial(b.mobile)} />
            </Row>
            <Row between wrap gap={6}>
              <T variant="small" muted numberOfLines={1} style={{ flex: 1 }}>{reqCategory(b.requirement)} · {reqLocation(b.requirement)}</T>
              <T variant="small" weight="600" color={c.primary}>{budgetText(b.requirement)}</T>
            </Row>
          </Card>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="people-outline" title={dq || active ? t('buyers.no_match') : t('buyers.empty_title')} message={dq || active ? t('states.try_different') : t('buyers.empty_text')}
            action={<Button small icon="add" title={t('actions.add_buyer')} onPress={() => router.push('/buyers/new')} />} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator aboveTabs />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('filters.title')}
        footer={<Row gap={space.sm}><Button kind="ghost" title={t('filters.reset')} onPress={() => { setF(EMPTY); setSort('newest') }} /><Button style={{ flex: 1 }} title={t('mobile.apply')} onPress={() => setOpen(false)} /></Row>}>
        <View style={{ gap: space.md }}>
          <SelectField label={t('sort.label')} value={sort} onChange={setSort} options={SORTS.map((k) => ({ value: k, label: t(`sort.${k}`) }))} />
          <FSelectPlain label={t('fields.status')} value={f.status} onChange={set('status')} options={options('buyer_statuses')} />
          <FSelectPlain label={t('fields.property_category')} value={f.category} onChange={set('category')} options={options('property_categories')} />
          <FSelectPlain label={t('fields.state')} value={f.state} onChange={set('state')} options={stateOptions()} />
          <TextField label={t('fields.district')} value={f.district} onChangeText={set('district')} />
          <Row gap={space.sm}>
            <TextField style={{ flex: 1 }} label={t('filters.budget_from')} value={f.min_budget} onChangeText={set('min_budget')} keyboardType="number-pad" />
            <TextField style={{ flex: 1 }} label={t('filters.budget_to')} value={f.max_budget} onChangeText={set('max_budget')} keyboardType="number-pad" />
          </Row>
        </View>
      </Sheet>
    </View>
  )
}
