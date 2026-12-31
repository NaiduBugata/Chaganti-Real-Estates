import { useRef, useState } from 'react'
import { FlatList, Pressable, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { Logo, LanguageSwitch } from '../../components/AuthShell'
import { Button, T } from '../../components/ui'
import { radius, space } from '../../theme/tokens'

type Icon = keyof typeof Ionicons.glyphMap
const PAGES: { key: 's1' | 's2'; hero: Icon; features: Icon[] }[] = [
  { key: 's1', hero: 'business', features: ['people-outline', 'folder-open-outline', 'git-compare-outline', 'lock-closed-outline'] },
  { key: 's2', hero: 'trending-up', features: ['megaphone-outline', 'alarm-outline', 'briefcase-outline', 'calculator-outline'] },
]

/** Two intro screens shown the first time the app is opened (before sign-in). Swipe, Next, Skip or Get Started. */
export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { width } = useWindowDimensions()
  const [page, setPage] = useState(0)
  const list = useRef<FlatList>(null)
  const go = (i: number) => { list.current?.scrollToIndex({ index: i, animated: true }); setPage(i) }
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))
  const last = page === PAGES.length - 1
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.sm }}>
        <LanguageSwitch />
        {!last ? <Pressable onPress={onDone} hitSlop={10} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 }}>
          <T weight="600" color={c.primary}>{t('onboarding.skip')}</T>
        </Pressable> : <View />}
      </View>
      <FlatList ref={list} data={PAGES} keyExtractor={(p) => p.key} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
        onMomentumScrollEnd={onScroll} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }: { item: (typeof PAGES)[number] }) => (
          <View style={{ width, paddingHorizontal: space.xl, justifyContent: 'center', gap: space.xl }}>
            <Hero hero={item.hero} features={item.features} />
            <View style={{ gap: space.sm, alignItems: 'center' }}>
              <T variant="h1" style={{ textAlign: 'center' }}>{t(`onboarding.${item.key}_title`)}</T>
              <T muted style={{ textAlign: 'center' }}>{t(`onboarding.${item.key}_text`)}</T>
            </View>
            <View style={{ gap: space.sm }}>
              {item.features.map((ic: Icon, i: number) => (
                <View key={ic} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={ic} size={18} color={c.primary} />
                  </View>
                  <T weight="600" style={{ flex: 1 }}>{t(`onboarding.${item.key}_f${i + 1}`)}</T>
                </View>
              ))}
            </View>
          </View>
        )} />
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.lg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityLabel={t('onboarding.page', { n: page + 1 })}>
          {PAGES.map((p, i) => <View key={p.key} style={{ height: 8, width: i === page ? 24 : 8, borderRadius: 4, backgroundColor: i === page ? c.primary : c.border }} />)}
        </View>
        <Button block icon={last ? 'arrow-forward' : undefined} title={last ? t('onboarding.get_started') : t('onboarding.next')} onPress={() => (last ? onDone() : go(page + 1))} />
      </View>
    </SafeAreaView>
  )
}

/** Illustration: the brand mark in a soft tile, ringed by the page's feature icons. */
function Hero({ hero, features }: { hero: Icon; features: Icon[] }) {
  const { c } = useTheme()
  const size = 230
  const spots = [{ left: 6, top: 18 }, { right: 6, top: 30 }, { left: 18, bottom: 22 }, { right: 14, bottom: 12 }]
  return (
    <View style={{ alignSelf: 'center', width: size, height: size }}>
      <View style={{ position: 'absolute', left: 25, top: 25, width: size - 50, height: size - 50, borderRadius: (size - 50) / 2, backgroundColor: c.mint, opacity: 0.9 }} />
      <View style={{ position: 'absolute', left: 55, top: 55, width: size - 110, height: size - 110, borderRadius: (size - 110) / 2, backgroundColor: c.primarySoft }} />
      <View style={{ position: 'absolute', left: size / 2 - 44, top: size / 2 - 44, width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
        <Logo size={88} />
        <View style={{ position: 'absolute', right: -8, bottom: -8, width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={hero} size={18} color={c.primary} />
        </View>
      </View>
      {features.map((ic, i) => (
        <View key={ic} style={{ position: 'absolute', ...spots[i], width: 48, height: 48, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
          alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: '#0b2f24', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
          <Ionicons name={ic} size={22} color={c.primary} />
        </View>
      ))}
    </View>
  )
}
