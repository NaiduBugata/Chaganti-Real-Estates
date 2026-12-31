import { useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { api, authHeaders, fileUrl } from '../services/api'
import { space } from '../theme/tokens'
import { Avatar, IconButton, Row, T } from './ui'
import { TourTarget } from '../features/tour/AppTour'
import NotificationPopup from '../features/notifications/NotificationPopup'

/** Unread notifications for the bell (refreshed every minute and whenever the app returns to the front). */
export function useUnread() {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.get<{ unread: number }>('/notifications', { page_size: 1 }).then((r) => r.unread || 0),
    refetchInterval: 60_000,
  })
}

/** Top bar of the five main tabs: title, notification bell with count, and the agent's photo. */
export default function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const { user } = useAuth()
  const { data: unread } = useUnread()
  const [bellOpen, setBellOpen] = useState(false)
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: space.lg, paddingBottom: space.sm, backgroundColor: c.background }}>
      <Row between>
        <T variant="h1" numberOfLines={1} style={{ flex: 1 }}>{title}</T>
        <Row gap={2}>
          {right}
          <TourTarget name="bell"><IconButton icon="notifications-outline" label={t('nav.notifications')} badge={unread || 0} onPress={() => setBellOpen(true)} /></TourTarget>
          <Pressable onPress={() => router.push('/(tabs)/account')} accessibilityRole="button" accessibilityLabel={t('nav.account')} hitSlop={6} style={{ marginLeft: 4 }}>
            <Avatar name={user?.full_name} uri={user?.photo_url ? fileUrl(user.photo_url) : null} headers={authHeaders()} size={36} />
          </Pressable>
        </Row>
      </Row>
      <NotificationPopup visible={bellOpen} onClose={() => setBellOpen(false)} />
    </View>
  )
}
