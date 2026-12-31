import { useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { router, type Href } from 'expo-router'
import { useTranslation } from 'react-i18next'
import TabHeader from '../../src/components/TabHeader'
import { T } from '../../src/components/ui'
import { useTheme } from '../../src/context/ThemeContext'
import { FloatingCalculator } from '../../src/features/calculator/CalculatorContext'
import QuickTile from '../../src/components/QuickTile'
import { space } from '../../src/theme/tokens'

/** Locker: plans, plan requests, property sharing and advertisements in one place (same groups as the web). */
export default function Locker() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const cols = width < 330 || fontScale > 1.35 ? 2 : 3
  const groups: { title: string; items: { to: Href; icon: any; label: string }[] }[] = [
    { title: 'locker.plans', items: [
      { to: '/plans', icon: 'documents-outline', label: 'locker.my_plans' },
      { to: '/plans/new', icon: 'cloud-upload-outline', label: 'locker.upload_plan' },
      { to: '/plans/catalogue', icon: 'ribbon-outline', label: 'locker.approved_plans' },
      { to: '/plans/requests', icon: 'mail-unread-outline', label: 'locker.plan_requests' },
    ] },
    { title: 'locker.sharing', items: [
      { to: '/share', icon: 'share-social-outline', label: 'home.share_property' },
      { to: '/share', icon: 'megaphone-outline', label: 'locker.ads' },
      { to: '/share/buyers', icon: 'people-outline', label: 'locker.share_buyers' },
    ] },
  ]
  const [rowWidth, setRowWidth] = useState<number | undefined>(undefined)
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TabHeader title={t('nav.locker')} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 100 }}>
        {groups.map((g) => (
          <View key={g.title} style={{ gap: space.sm }}>
            <T variant="label">{t(g.title)}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
              {g.items.map((it) => <QuickTile key={it.label} cols={cols} rowWidth={rowWidth} icon={it.icon} label={t(it.label)} onPress={() => router.push(it.to)} />)}
            </View>
          </View>
        ))}
      </ScrollView>
      <FloatingCalculator aboveTabs />
    </View>
  )
}
