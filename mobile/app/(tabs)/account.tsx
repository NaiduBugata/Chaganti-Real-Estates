import { Alert, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Avatar, Card, Divider, ListRow, Row, T } from '../../src/components/ui'
import { Screen } from '../../src/components/feedback'
import TabHeader from '../../src/components/TabHeader'
import { useAuth } from '../../src/context/AuthContext'
import { useTheme } from '../../src/context/ThemeContext'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import { authHeaders, fileUrl } from '../../src/services/api'
import { displayPhone } from '../../src/utils/phone'
import { space } from '../../src/theme/tokens'

/** Account: photo, name, Agent ID, mobile and email; My Profile, Edit Profile, Settings, Help & Support, Logout. */
export default function Account() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { user, logout } = useAuth()
  if (!user) return null
  const doLogout = () => Alert.alert(t('nav.logout'), t('mobile.logout_confirm'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('nav.logout'), style: 'destructive', onPress: () => { logout() } },
  ])
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TabHeader title={t('nav.account')} />
      <Screen>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={user.full_name} uri={user.photo_url ? fileUrl(user.photo_url) : null} headers={authHeaders(false)} size={64} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T variant="h3" numberOfLines={1}>{user.full_name}</T>
            {user.agent_ref || user.agent_id ? <T variant="small" muted>{user.agent_ref || user.agent_id}</T> : null}
            {user.mobile ? <Row gap={4}><Ionicons name="call-outline" size={14} color={c.text2} /><T variant="small">{displayPhone(user.mobile)}</T></Row> : null}
            {user.email ? <Row gap={4}><Ionicons name="mail-outline" size={14} color={c.text2} /><T variant="small" numberOfLines={1} style={{ flex: 1 }}>{user.email}</T></Row> : null}
          </View>
        </Card>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="person-outline" title={t('nav.my_profile')} onPress={() => router.push('/profile')} />
          <Divider />
          <ListRow icon="create-outline" title={t('nav.edit_profile')} onPress={() => router.push({ pathname: '/profile', params: { edit: '1' } })} />
          <Divider />
          <ListRow icon="settings-outline" title={t('nav.settings')} subtitle={`${t('settings.language')} · ${t('settings.appearance')}`} onPress={() => router.push('/settings')} />
          <Divider />
          <ListRow icon="help-circle-outline" title={t('nav.help')} onPress={() => router.push('/help')} />
          <Divider />
          <ListRow icon="log-out-outline" tone="danger" title={t('nav.logout')} onPress={doLogout} />
        </Card>
      </Screen>
      <FloatingCalculator aboveTabs />
    </View>
  )
}
