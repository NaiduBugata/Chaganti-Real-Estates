import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Button, Card, IconButton, Row, T } from '../../src/components/ui'
import { FSelectPlain, Sheet, TextField } from '../../src/components/forms'
import { EmptyState, ErrorState, Loading } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import { useMeta } from '../../src/context/MetaContext'
import { useDebounce, useInvalidate, usePagedList } from '../../src/hooks/data'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { FollowUpBadges, ReminderLine, RescheduleSheet, relatedText, useFollowUpActions } from '../../src/features/followups/parts'
import { dial } from '../../src/utils/phone'
import { istDateTime } from '../../src/utils/format'
import { radius, space } from '../../src/theme/tokens'

const VIEWS = [
  { id: 'today', icon: 'today-outline', tone: 'primary' }, { id: 'upcoming', icon: 'time-outline', tone: 'info' },
  { id: 'next24', icon: 'alarm-outline', tone: 'warning' }, { id: 'overdue', icon: 'warning-outline', tone: 'danger' },
  { id: 'completed', icon: 'checkmark-done-outline', tone: 'success' }, { id: 'all', icon: 'list-outline', tone: 'muted' },
] as const
const EMPTY = { priority: '', followup_type: '', related_type: '' }

/** Follow-ups: today, upcoming, next 24 hours, overdue, completed and all, with counts from the backend. */
export default function FollowUps() {
  const params = useLocalSearchParams<{ view?: string }>()
  const { t } = useTranslation()
  const { c } = useTheme()
  const { options } = useMeta()
  const invalidate = useInvalidate()
  const [view, setView] = useState<string>(VIEWS.some((v) => v.id === params.view) ? params.view! : 'today')
  const [q, setQ] = useState('')
  const [f, setF] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const [resched, setResched] = useState<any>(null)
  const dq = useDebounce(q, 300)
  const list = usePagedList(['follow-ups', 'list'], '/follow-ups', { view, q: dq || undefined, ...Object.fromEntries(Object.entries(f).filter(([, x]) => x)) })
  const counts: Record<string, number> = (list.first as any)?.counts || {}
  const changed = () => { list.refetch(); invalidate('notifications', 'dashboard', 'follow-up') }
  const act = useFollowUpActions(changed)
  const active = Object.values(f).filter(Boolean).length
  const toneColor = (tone: string) => ({ primary: c.primary, info: c.info, warning: c.warning, danger: c.danger, success: c.success, muted: c.text2 } as any)[tone]
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList data={list.items} keyExtractor={(x) => x.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {VIEWS.map((v) => {
                const on = view === v.id
                return (
                  <Pressable key={v.id} onPress={() => setView(v.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                    style={{ width: 96, padding: space.sm, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? toneColor(v.tone) : c.border, backgroundColor: on ? c.surface : c.glass, gap: 2 }}>
                    <Ionicons name={v.icon as any} size={18} color={toneColor(v.tone)} />
                    <T variant="h3">{counts[v.id] ?? '–'}</T>
                    <T variant="xs" muted numberOfLines={1}>{t(`followups.views.${v.id}`)}</T>
                  </Pressable>
                )
              })}
            </ScrollView>
            <Row gap={space.sm}>
              <TextField style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder={t('followups.search')} left={<Ionicons name="search" size={18} color={c.text2} />} />
              <View>
                <IconButton icon="options-outline" label={t('filters.title')} onPress={() => setOpen(true)} style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, width: 50, height: 50, backgroundColor: c.inputBg }} />
                {active ? <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.primary, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}><T variant="xs" color={c.onPrimary} weight="700">{active}</T></View> : null}
              </View>
            </Row>
            <Button icon="add" title={t('followups.add')} onPress={() => router.push('/follow-ups/new')} />
          </View>
        }
        renderItem={({ item: x }) => {
          const pending = x.status === 'pending'
          const tel = x.contact ? x.contact.tel : x.related_mobile
          return (
            <Card onPress={() => router.push(`/follow-ups/${x.id}`)} style={{ gap: 6, borderLeftWidth: 4, borderLeftColor: x.overdue ? c.danger : pending ? c.primary : c.border, opacity: pending ? 1 : 0.85 }}>
              <T weight="600" numberOfLines={2}>{x.title}</T>
              <T variant="xs" muted numberOfLines={1}>{relatedText(x, t)}</T>
              <Row gap={4}><Ionicons name="calendar-outline" size={14} color={c.text2} /><T variant="small">{istDateTime(x.due_at)}</T></Row>
              <FollowUpBadges f={x} />
              <ReminderLine f={x} />
              <Row gap={space.sm} style={{ justifyContent: 'flex-end' }}>
                {tel ? <IconButton icon="call-outline" color={c.primary} label={t('call_now.call')} onPress={() => dial(tel)} /> : null}
                {pending ? <IconButton icon="alarm-outline" label={t('followups.snooze')} onPress={() => act.snooze(x)} /> : null}
                {pending ? <IconButton icon="calendar-outline" label={t('followups.reschedule')} onPress={() => setResched(x)} /> : null}
                {pending ? <IconButton icon="checkmark-circle-outline" color={c.success} label={t('followups.mark_complete')} onPress={() => act.complete(x)} /> : null}
              </Row>
            </Card>
          )
        }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="calendar-outline" title={t('followups.empty')} message={t('followups.empty_text')} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
      {resched ? <RescheduleSheet f={resched} onClose={() => setResched(null)} onSaved={changed} /> : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('filters.title')}
        footer={<Row gap={space.sm}><Button kind="ghost" title={t('filters.reset')} onPress={() => setF(EMPTY)} /><Button style={{ flex: 1 }} title={t('mobile.apply')} onPress={() => setOpen(false)} /></Row>}>
        <View style={{ gap: space.md }}>
          <FSelectPlain label={t('fields.priority')} value={f.priority} onChange={(x) => setF((o) => ({ ...o, priority: x }))} options={options('followup_priorities')} />
          <FSelectPlain label={t('followups.type')} value={f.followup_type} onChange={(x) => setF((o) => ({ ...o, followup_type: x }))} options={options('followup_types')} />
          <FSelectPlain label={t('followups.related_to')} value={f.related_type} onChange={(x) => setF((o) => ({ ...o, related_type: x }))}
            options={['buyer', 'seller', 'other', 'property', 'none'].map((k) => ({ value: k, label: t(`followups.related_types.${k}`) }))} />
        </View>
      </Sheet>
    </View>
  )
}
