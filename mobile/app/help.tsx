import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Card, Row, T } from '../src/components/ui'
import { FilterTabs, TextField } from '../src/components/forms'
import { EmptyState, Screen } from '../src/components/feedback'
import { useTheme } from '../src/context/ThemeContext'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { startAppTour } from '../src/features/tour/AppTour'
import { Button } from '../src/components/ui'
import { space } from '../src/theme/tokens'

/** Help & Support: the same topics and answers as the web help centre, searchable. */
const TOPICS: { key: string; icon: keyof typeof Ionicons.glyphMap; items: string[] }[] = [
  { key: 'start', icon: 'rocket-outline', items: ['workspace', 'first_steps'] },
  { key: 'sellers', icon: 'storefront-outline', items: ['add', 'calculations', 'media'] },
  { key: 'buyers', icon: 'people-outline', items: ['add', 'matching'] },
  { key: 'plans', icon: 'document-text-outline', items: ['submit', 'meaning'] },
  { key: 'sharing', icon: 'share-social-outline', items: ['whatsapp', 'privacy', 'calling'] },
  { key: 'followups', icon: 'notifications-outline', items: ['create', 'desktop', 'missing'] },
  { key: 'privacy', icon: 'lock-closed-outline', items: ['who_sees', 'admin'] },
  { key: 'account', icon: 'key-outline', items: ['password', 'identity'] },
]

export default function Help() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const term = q.trim().toLowerCase()
  const visible = useMemo(() => TOPICS.filter((x) => !cat || x.key === cat)
    .map((x) => ({ ...x, items: x.items.filter((i) => !term || `${t(`help.topics.${x.key}.items.${i}.q`)} ${t(`help.topics.${x.key}.items.${i}.a`)} ${t(`help.topics.${x.key}.title`)}`.toLowerCase().includes(term)) }))
    .filter((x) => x.items.length), [cat, term, t])
  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <T variant="h3">{t('help.center_title')}</T>
        <T variant="small" muted>{t('help.description')}</T>
        <Card style={{ gap: space.sm, backgroundColor: c.primarySoft, borderColor: c.primarySoft }}>
          <Row gap={8}><Ionicons name="rocket-outline" size={18} color={c.primary} /><T variant="h3" style={{ flex: 1 }}>{t('tour.start')}</T></Row>
          <T variant="small" muted>{t('tour.start_hint')}</T>
          <Button small icon="play-outline" title={t('tour.start')} onPress={startAppTour} style={{ alignSelf: 'flex-start' }} />
        </Card>
        <TextField value={q} onChangeText={setQ} placeholder={t('help.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
        <FilterTabs value={cat} onChange={setCat} options={[{ value: '', label: t('common.all') }, ...TOPICS.map((x) => ({ value: x.key, label: t(`help.topics.${x.key}.title`) }))]} />
        {!visible.length ? <EmptyState icon="help-circle-outline" title={t('help.no_results')} message={t('states.try_different')} /> : visible.map((x) => (
          <Card key={x.key} style={{ gap: space.xs }}>
            <Row gap={8}><Ionicons name={x.icon} size={18} color={c.primary} /><T variant="h3">{t(`help.topics.${x.key}.title`)}</T></Row>
            {x.items.map((i) => {
              const id = `${x.key}.${i}`
              const shown = !!term || open === id
              return (
                <View key={i} style={{ borderTopWidth: 1, borderTopColor: c.border }}>
                  <Pressable onPress={() => setOpen(open === id ? null : id)} accessibilityRole="button" accessibilityState={{ expanded: shown }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md }}>
                    <T weight="600" variant="small" style={{ flex: 1 }}>{t(`help.topics.${x.key}.items.${i}.q`)}</T>
                    <Ionicons name={shown ? 'chevron-up' : 'chevron-down'} size={18} color={c.text3} />
                  </Pressable>
                  {shown ? <T variant="small" muted style={{ paddingBottom: space.md }}>{t(`help.topics.${x.key}.items.${i}.a`)}</T> : null}
                </View>
              )
            })}
          </Card>
        ))}
      </Screen>
      <FloatingCalculator />
    </View>
  )
}
