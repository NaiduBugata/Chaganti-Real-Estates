import { ActivityIndicator, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../../context/ThemeContext'
import { useInvalidate } from '../../hooks/data'
import { api } from '../../services/api'
import { relative } from '../../utils/format'
import { radius, space } from '../../theme/tokens'
import { T } from '../../components/ui'
import { requestUpdateCheck } from '../update/UpdateChecker'
import { appRoute, notificationMessage, notificationTitle } from './text'

/** One icon per kind of notification (same mapping as the web bell). */
export function kindIcon(kind = ''): keyof typeof Ionicons.glyphMap {
  if (kind.startsWith('follow_up')) return 'calendar-outline'
  if (kind === 'deal_reminder') return 'briefcase-outline'
  if (kind.startsWith('plan')) return 'document-text-outline'
  if (kind === 'app_update') return 'download-outline'
  if (/^(account|identity|registration|agent|password)/.test(kind)) return 'person-outline'
  return 'notifications-outline'
}

/**
 * Compact notification popup under the bell. Opening it marks nothing as read; tapping one notification marks
 * that one read, closes the popup and opens its page. Tapping outside or the back button closes it.
 */
export default function NotificationPopup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const invalidate = useInvalidate()
  const q = useQuery({
    queryKey: ['notifications', 'popup'],
    queryFn: () => api.get<{ items: any[]; unread: number }>('/notifications', { page_size: 10 }),
    enabled: visible,
  })
  const items = q.data?.items || []

  const open = async (n: any) => {
    onClose()
    try { if (!n.read) await api.post(`/notifications/${n.id}/read`) } catch { /* opening still works */ }
    invalidate('notifications')
    if (n.kind === 'app_update') { requestUpdateCheck(); return }
    const to = appRoute(n.link)
    if (to) router.push(to as any)
  }
  const viewAll = () => { onClose(); router.push('/notifications') }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('common.close')}>
        <Pressable onPress={() => {}} style={{
          position: 'absolute', top: insets.top + 54, right: space.md, width: Math.min(360, width - space.md * 2), maxHeight: Math.min(480, height - insets.top - 120),
          borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface, overflow: 'hidden',
          shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
            <T weight="700">{t('nav.notifications')}</T>
            {q.data?.unread ? <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: c.primarySoft }}><T variant="xs" weight="700" style={{ color: c.primary }}>{q.data.unread}</T></View> : null}
          </View>
          {q.isLoading ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : items.length === 0 ? (
            <View style={{ alignItems: 'center', gap: 6, padding: space.lg }}>
              <Ionicons name="notifications-off-outline" size={22} color={c.text3} />
              <T variant="small" muted>{t('notifications.empty')}</T>
            </View>
          ) : (
            <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled>
              {items.map((n) => (
                <Pressable key={n.id} onPress={() => open(n)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: 'row', gap: 10, paddingHorizontal: space.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border,
                    backgroundColor: pressed ? c.surface2 : n.read ? 'transparent' : c.primarySoft })}>
                  <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft }}>
                    <Ionicons name={kindIcon(n.kind)} size={16} color={c.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T variant="small" weight={n.read ? '600' : '700'} numberOfLines={1}>{notificationTitle(n)}</T>
                    <T variant="xs" muted numberOfLines={2}>{notificationMessage(n)}</T>
                    <T variant="xs" style={{ color: c.text3, marginTop: 2 }}>{relative(n.created_at)}</T>
                  </View>
                  {!n.read ? <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: c.primary }} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          )}
          <Pressable onPress={viewAll} accessibilityRole="button" style={({ pressed }) => ({ alignItems: 'center', paddingVertical: 11, borderTopWidth: items.length ? 0 : 1, borderTopColor: c.border, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
            <T variant="small" weight="700" style={{ color: c.primary }}>{t('notifications.view_all')}</T>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
