import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Row, StatusBadge, T } from '../../src/components/ui'
import { FSelectPlain, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading, useToast } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { budgetText, reqCategory, reqLocation } from '../../src/features/buyers/format'
import TextShareSheet from '../../src/features/share/TextShareSheet'
import { api } from '../../src/services/api'
import { space } from '../../src/theme/tokens'

/** Share buyer requirements: the buyer's own contact is never included unless the agent ticks it. */
export default function ShareBuyers() {
  const { buyer: presetBuyer, requirement: presetReq } = useLocalSearchParams<{ buyer?: string; requirement?: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, options } = useMeta()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [share, setShare] = useState<any>(null)
  const dq = useDebounce(q)
  const list = usePagedList(['buyers', 'share'], '/buyers', { q: dq || undefined, category: category || undefined }, 12)
  const open = async (buyerId: string, reqId?: string) => {
    try {
      const d = await api.get(`/buyers/${buyerId}`)
      setShare({ buyer: d.buyer, requirement: d.requirements.find((r: any) => r.id === reqId) || d.requirements.find((r: any) => r.is_primary) || d.requirements[0] })
    } catch (e: any) { toast.error(e.message) }
  }
  useEffect(() => { if (presetBuyer) open(presetBuyer, presetReq || undefined) }, [presetBuyer, presetReq]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList data={list.items} keyExtractor={(b) => b.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <TextField value={q} onChangeText={setQ} placeholder={t('buyers.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
            <FSelectPlain label={t('fields.property_category')} value={category} onChange={setCategory} options={options('property_categories')} />
          </View>
        }
        renderItem={({ item: b }) => (
          <Card style={{ gap: 4 }}>
            <Row between><Badge label={b.buyer_ref} /><StatusBadge status={b.status} label={label('buyer_statuses', b.status)} /></Row>
            <T weight="600" numberOfLines={1}>{reqCategory(b.requirement)}</T>
            <T variant="xs" muted numberOfLines={1}>{reqLocation(b.requirement)}</T>
            <Row between><T weight="600">{budgetText(b.requirement)}</T><Button small icon="share-social-outline" title={t('actions.share')} onPress={() => open(b.id)} /></Row>
          </Card>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="people-outline" title={dq || category ? t('buyers.no_match') : t('share_page.no_buyers')}
            action={!dq && !category ? <Button small icon="add" title={t('actions.add_buyer')} onPress={() => router.push('/buyers/new')} /> : undefined} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
      {share ? <TextShareSheet kind="buyer" data={share} title={t('buyers.share_title')} refCode={share.buyer?.buyer_ref} onClose={() => setShare(null)} /> : null}
    </View>
  )
}
