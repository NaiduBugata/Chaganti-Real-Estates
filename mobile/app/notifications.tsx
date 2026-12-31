import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, T } from '../src/components/ui'
import { FilterTabs } from '../src/components/forms'
import { EmptyState, ErrorState, Loading, useToast } from '../src/components/feedback'
import { useTheme } from '../src/context/ThemeContext'
import { useInvalidate, usePagedList } from '../src/hooks/data'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { appRoute, notificationMessage, notificationTitle } from '../src/features/notifications/text'
import { requestUpdateCheck } from '../src/features/update/UpdateChecker'
import { api } from '../src/services/api'
import { dial, displayPhone, telHref } from '../src/utils/phone'
import { dateTime } from '../src/utils/format'
import { radius, space } from '../src/theme/tokens'

/** In-app notifications from the backend: open (marks read), mark all read, delete, call the linked contact. */
export default function Notifications() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const invalidate = useInvalidate()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const list = usePagedList(['notifications', 'list'], '/notifications', { unread_only: unreadOnly })
  const unread = (list.first as any)?.unread || 0
  const refresh = () => { list.refetch(); invalidate('notifications') }
  const open = async (n: any) => {
    try { if (!n.read) { await api.post(`/notifications/${n.id}/read`); refresh() } } catch { /* opening still works */ }
    if (n.kind === 'app_update') { requestUpdateCheck(); return }
    const to = appRoute(n.link)
    if (to) router.push(to as any)
  }
  const readAll = async () => { try { await api.post('/notifications/read-all'); refresh() } catch (e: any) { toast.error(e.message) } }
  const remove = async (n: any) => { try { await api.del(`/notifications/${n.id}`); refresh() } catch (e: any) { toast.error(e.message) } }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList data={list.items} keyExtractor={(n) => n.id} contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <FilterTabs value={unreadOnly ? 'unread' : 'all'} onChange={(v) => setUnreadOnly(v === 'unread')}
              options={[{ value: 'all', label: t('common.all') }, { value: 'unread', label: t('notifications.unread'), count: unread }]} />
            <Button small kind="secondary" icon="checkmark-done-outline" title={t('notifications.mark_all_read')} disabled={!unread} onPress={readAll} style={{ alignSelf: 'flex-start' }} />
          </View>
        }
        renderItem={({ item: n }) => {
          const tel = n.contact ? telHref(n.contact.tel || n.contact.mobile) : null
          return (
            <Pressable onPress={() => open(n)} accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: n.read ? c.border : c.primary, backgroundColor: n.read ? c.glass : c.surface, opacity: pressed ? 0.8 : 1 })}>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: n.read ? 'transparent' : c.primary }} />
              <View style={{ flex: 1, gap: 3 }}>
                <T weight="600">{notificationTitle(n)}</T>
                <T variant="small" muted>{notificationMessage(n)}</T>
                {n.contact ? <T variant="xs">{[n.contact.name, n.contact.mobile ? displayPhone(n.contact.mobile) : null].filter(Boolean).join(' · ')}</T> : null}
                <T variant="xs" muted>{dateTime(n.created_at)}</T>
                {tel ? <Button small icon="call" title={t('call_now.call')} onPress={() => dial(tel.slice(4))} style={{ alignSelf: 'flex-start', marginTop: 4 }} /> : null}
              </View>
              <IconButton icon="trash-outline" color={c.danger} label={t('notifications.delete')} onPress={() => remove(n)} />
            </Pressable>
          )
        }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <EmptyState icon="notifications-outline" title={t('notifications.empty')} message={t('notifications.all_caught_up')} />
        )}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      <FloatingCalculator />
    </View>
  )
}
