import { Text } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../src/context/ThemeContext'
import { TourTarget } from '../../src/features/tour/AppTour'

type Icon = keyof typeof Ionicons.glyphMap
const TABS: { name: string; label: string; icon: Icon; active: Icon }[] = [
  { name: 'index', label: 'nav.home', icon: 'home-outline', active: 'home' },
  { name: 'properties', label: 'nav.properties', icon: 'business-outline', active: 'business' },
  { name: 'buyers', label: 'nav.buyers', icon: 'people-outline', active: 'people' },
  { name: 'locker', label: 'nav.locker', icon: 'file-tray-full-outline', active: 'file-tray-full' },
  { name: 'account', label: 'nav.account', icon: 'person-circle-outline', active: 'person-circle' },
]

/** Exactly five tabs, icon above label, Sea Green when active; sits above the Android navigation bar / iOS home indicator. */
export default function TabsLayout() {
  const { c } = useTheme()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: c.primary,
      tabBarInactiveTintColor: c.text2,
      tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600' },
      tabBarItemStyle: { paddingTop: 4 },
      tabBarStyle: { backgroundColor: c.tabBar, borderTopColor: c.border, height: 60 + insets.bottom, paddingBottom: Math.max(insets.bottom, 6) },
      sceneStyle: { backgroundColor: c.background },
      tabBarHideOnKeyboard: true,
    }}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{
          title: t(tab.label),
          tabBarAccessibilityLabel: t(tab.label),
          // Long Telugu labels (e.g. Buyers) shrink to fit instead of being cut off with an ellipsis.
          tabBarLabel: ({ color }) => <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: color as string, fontSize: 11.5, fontWeight: '600', paddingHorizontal: 2 }}>{t(tab.label)}</Text>,
          tabBarIcon: ({ color, focused }) => <TourTarget name={`tab:${tab.name}`}><Ionicons name={focused ? tab.active : tab.icon} size={24} color={color as string} /></TourTarget>,
        }} />
      ))}
    </Tabs>
  )
}
