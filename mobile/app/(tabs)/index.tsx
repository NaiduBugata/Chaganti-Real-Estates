import { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { router, type Href } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import QuickTile from '../../src/components/QuickTile'
import TabHeader from '../../src/components/TabHeader'
import { Screen } from '../../src/components/feedback'
import { Button, Card, T } from '../../src/components/ui'
import { useAuth } from '../../src/context/AuthContext'
import { useTheme } from '../../src/context/ThemeContext'
import { useCalculator } from '../../src/features/calculator/CalculatorContext'
import { space } from '../../src/theme/tokens'

type Icon = keyof typeof Ionicons.glyphMap
type Tile = { label: string; icon: Icon; href?: Href; calc?: boolean }

const TILES: Tile[] = [
  { label: 'home.add_property', icon: 'add-circle-outline', href: '/properties/new' },
  { label: 'home.add_buyer', icon: 'person-add-outline', href: '/buyers/new' },
  { label: 'home.add_seller', icon: 'storefront-outline', href: '/sellers/new' },
  { label: 'home.add_followup', icon: 'calendar-outline', href: '/follow-ups/new' },
  { label: 'nav.plans', icon: 'document-text-outline', href: '/plans' },
  { label: 'home.share_property', icon: 'share-social-outline', href: '/share' },
  { label: 'nav.deals', icon: 'notifications-outline', href: '/deals' },
  { label: 'areaCalc.open', icon: 'calculator-outline', calc: true },
  { label: 'nav.dashboard', icon: 'grid-outline', href: '/dashboard' },
]

/** Home: greeting, follow-up shortcut and the nine quick actions (3 × 3). No floating calculator here. */
export default function Home() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { user } = useAuth()
  const { open } = useCalculator()
  const { width, fontScale } = useWindowDimensions()
  // Three columns on normal phones; two on very narrow screens or with very large text.
  const cols = width < 330 || fontScale > 1.35 ? 2 : 3
  // Only on very narrow screens or very large text does the button drop below the greeting.
  const stackGreeting = width < 340 || fontScale > 1.3
  const gap = space.md
  const [rowWidth, setRowWidth] = useState<number | undefined>(undefined)
  const name = user?.full_name?.split(' ')[0] || user?.full_name || ''
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TabHeader title={t('nav.home')} />
      <Screen bottomPad={space.xl}>
        <Card tone="mint" style={{ borderColor: 'transparent', flexDirection: stackGreeting ? 'column' : 'row', justifyContent: 'space-between', alignItems: stackGreeting ? 'flex-start' : 'center', gap: space.md }}>
          {/* Greeting on the left; it takes the free space and wraps long names or Telugu text instead of pushing the button out. */}
          <View style={{ flex: stackGreeting ? 0 : 1, minWidth: 0, gap: space.xs }}>
            <T variant="h1" numberOfLines={2} color={c.secondary === '#12483C' ? '#12483C' : c.text}>{t('home.hi', { name })}</T>
            <T muted numberOfLines={3}>{t('home.tagline')}</T>
          </View>
          {/* Follow-ups button on the right, compact and never wider than about half the card. */}
          <Button small title={t('home.check_followups')} icon="calendar-number-outline" onPress={() => router.push('/follow-ups')} style={{ flexShrink: 0, maxWidth: stackGreeting ? '100%' : '50%' }} />
        </Card>
        <T variant="h3" style={{ marginTop: space.xs }}>{t('home.quick_actions')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {TILES.map((tile) => <QuickTile key={tile.label} cols={cols} rowWidth={rowWidth} icon={tile.icon} label={t(tile.label)} onPress={() => (tile.calc ? open() : router.push(tile.href!))} />)}
        </View>
      </Screen>
    </View>
  )
}
