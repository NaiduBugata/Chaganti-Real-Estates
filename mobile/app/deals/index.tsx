import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Button, Card, IconButton, Row, StatusBadge, T } from '../../src/components/ui'
import { FilterTabs, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { DealStatus, OPEN } from '../../src/features/deals/parts'
import { dial, displayPhone } from '../../src/utils/phone'
import { inr, istDateTime, location } from '../../src/utils/format'
import { radius, space } from '../../src/theme/tokens'

const VIEWS = [
  ['all', 'grid-outline', 'primary'], ['scheduled', 'calendar-outline', 'info'], ['immediate', 'flash-outline', 'success'], ['closed', 'checkmark-done-outline', 'success'],
  ['pending', 'time-outline', 'warning'], ['cancelled', 'close-circle-outline', 'muted'], ['reminders', 'notifications-outline', 'info'],
] as const
const REM_STATES = ['upcoming', 'due', 'sent', 'cancelled']

function Reminders() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const [state, setState] = useState('upcoming')
  const list = usePagedList(['deals', 'reminders'], '/deals/reminders', { state })
  const counts: Record<string, number> = (list.first as any)?.counts || {}
  return (
    <View style={{ gap: space.md }}>
      <FilterTabs value={state} onChange={setState} options={REM_STATES.map((k) => ({ value: k, label: t(`deals.rem_states.${k}`), count: counts[k] }))} />
      {list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : !list.items.length
        ? <EmptyState icon="notifications-off-outline" title={t('deals.no_reminders_title')} message={t('deals.no_reminders_text')} />
        : list.items.map((r: any) => (
          <Card key={r.id} onPress={() => r.deal && router.push(`/deals/${r.deal.id}`)} style={{ gap: 4 }}>
            <Row between><Row gap={6}><Ionicons name="notifications-outline" size={15} color={c.primary} /><T weight="600">{t(`deals.stages.${r.stage}`)}</T></Row><StatusBadge status={r.state} label={t(`deals.rem_states.${r.state}`)} /></Row>
            <T variant="small">{istDateTime(r.remind_at)}</T>
            <T variant="xs" muted numberOfLines={1}>{r.deal?.deal_ref} · {r.deal?.property?.ref} · {location(r.deal?.property || {})}</T>
            <T variant="xs" muted>{r.deal?.buyer?.name || '—'}{r.deal?.buyer?.mobile ? ` · ${displayPhone(r.deal.buyer.mobile)}` : ''} · {t('deals.scheduled_for')}: {istDateTime(r.scheduled_at)}</T>
          </Card>
        ))}
      {list.hasNextPage ? <Button kind="ghost" title={t('common.more')} loading={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null}
    </View>
  )
}

/** Deals & Reminders: every sale of the agent's properties, its status and its reminders (backend-owned schedule). */
export default function Deals() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label } = useMeta()
  const [view, setView] = useState('all')
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const listView = view === 'reminders' ? 'all' : view
  const list = usePagedList(['deals', 'list'], '/deals', { view: listView, q: dq || undefined })
  const counts: Record<string, number> = (list.first as any)?.counts || {}
  const toneColor = (tone: string) => ({ primary: c.primary, info: c.info, warning: c.warning, success: c.success, muted: c.text2 } as any)[tone]
  const header = (
    <View style={{ gap: space.md }}>
      <T variant="small" muted>{t('deals.subtitle')}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {VIEWS.map(([id, icon, tone]) => {
          const on = view === id
          return (
            <Pressable key={id} onPress={() => setView(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ width: 96, padding: space.sm, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? toneColor(tone) : c.border, backgroundColor: on ? c.surface : c.glass, gap: 2 }}>
              <Ionicons name={icon as any} size={18} color={toneColor(tone)} />
              <T variant="h3">{counts[id] ?? '–'}</T>
              <T variant="xs" muted numberOfLines={1}>{t(`deals.views.${id}`)}</T>
            </Pressable>
          )
        })}
      </ScrollView>
      {view !== 'reminders' ? <TextField value={q} onChangeText={setQ} placeholder={t('deals.search')} left={<Ionicons name="search" size={18} color={c.text2} />} /> : null}
    </View>
  )
  if (view === 'reminders') {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}>{header}<Reminders /></ScrollView>
        <FloatingCalculator />
      </View>
    )
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList data={list.items} keyExtractor={(d) => d.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        ListHeaderComponent={header}
        renderItem={({ item: d }) => {
          const r = (d.reminders || [])[0]
          return (
            <Card onPress={() => router.push(`/deals/${d.id}`)} style={{ gap: 5, opacity: d.status === 'cancelled' ? 0.75 : 1 }}>
              <Row between align="flex-start"><T weight="600" style={{ flex: 1 }} numberOfLines={1}>{d.deal_ref} · {d.property.ref}</T><DealStatus d={d} /></Row>
              <T variant="xs" muted numberOfLines={1}>{label('property_categories', d.property.category)} · {location(d.property) || '—'}</T>
              <Row between>
                <View style={{ flex: 1 }}>
                  <T variant="small" numberOfLines={1}>{d.buyer.name || '—'}</T>
                  {d.buyer.mobile ? <T variant="xs" muted>{displayPhone(d.buyer.mobile)}</T> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}><T weight="700" color={c.primary}>{inr(d.price)}</T><T variant="xs" muted>{t(`deals.sale_types.${d.sale_type}`)}</T></View>
              </Row>
              <T variant="xs" muted>{d.sold_at ? `${t('deals.sold_on')}: ${istDateTime(d.sold_at)}` : d.scheduled_at ? `${t('deals.scheduled_for')}: ${istDateTime(d.scheduled_at)}` : ''}</T>
              {OPEN.includes(d.status) ? <T variant="xs" color={r ? c.primary : c.text3}>{r ? `🔔 ${t(`deals.stages.${r.stage}`)} · ${istDateTime(r.remind_at)}` : t('deals.no_reminders')}</T> : null}
              {d.buyer.mobile ? <IconButton icon="call-outline" color={c.primary} label={t('call.call_name', { name: d.buyer.name })} onPress={() => dial(d.buyer.mobile)} style={{ position: 'absolute', right: 8, bottom: 8 }} /> : null}
            </Card>
          )
        }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="briefcase-outline" title={q ? t('deals.no_match') : t('deals.empty_title')} message={q ? t('states.try_different') : t('deals.empty_text')}
            action={<Button small icon="business-outline" title={t('deals.go_properties')} onPress={() => router.push('/properties')} />} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
    </View>
  )
}
