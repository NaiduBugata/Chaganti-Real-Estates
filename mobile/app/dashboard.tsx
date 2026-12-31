import { View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Card, Row, StatusBadge, T } from '../src/components/ui'
import { ErrorState, Loading, Screen } from '../src/components/feedback'
import { useTheme } from '../src/context/ThemeContext'
import { useAuth } from '../src/context/AuthContext'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { api } from '../src/services/api'
import { displayPhone } from '../src/utils/phone'
import { istDateTime, relative } from '../src/utils/format'
import { radius, space } from '../src/theme/tokens'

type Ico = keyof typeof Ionicons.glyphMap

function Stat({ icon, name, value, desc, to, extra }: { icon: Ico; name: string; value: number; desc: string; to: string; extra?: React.ReactNode }) {
  const { c } = useTheme()
  return (
    <Card onPress={() => router.push(to as any)} style={{ flexBasis: '47%', flexGrow: 1, gap: 4 }}>
      <Row between><View style={{ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={19} color={c.primary} /></View><T variant="h2">{value}</T></Row>
      <T weight="600">{name}</T>
      <T variant="xs" muted>{desc}</T>
      {extra}
    </Card>
  )
}

function Panel({ icon, title, to, empty, children }: { icon: Ico; title: string; to: string; empty: string; children: React.ReactNode[] }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  return (
    <Card style={{ gap: space.sm }}>
      <Row between><Row gap={6}><Ionicons name={icon} size={18} color={c.primary} /><T variant="h3">{title}</T></Row><T variant="small" color={c.primary} onPress={() => router.push(to as any)}>{t('common.view_all')}</T></Row>
      {children.length ? children : <T variant="small" muted>{empty}</T>}
    </Card>
  )
}

function Line({ to, name, detail, aside, badge }: { to: string; name: string; detail?: string | null; aside?: string; badge?: React.ReactNode }) {
  const { c } = useTheme()
  return (
    <Row gap={space.sm} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.border }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="600" numberOfLines={1} onPress={() => router.push(to as any)}>{name}</T>
        {detail ? <T variant="xs" muted numberOfLines={1}>{detail}</T> : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>{aside ? <T variant="xs" muted>{aside}</T> : null}{badge}</View>
    </Row>
  )
}

/** Dashboard: the agent's real counts and recent activity from /agent/dashboard. */
export default function Dashboard() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<any>('/agent/dashboard') })
  if (q.isLoading) return <Loading />
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const d = q.data
  const n = d.counts || {}
  const overdue = n.overdue_follow_ups || 0
  const hour = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }))
  const first = String(user?.full_name || '').split(' ')[0]
  const greet = t(hour < 12 ? 'dashboard.good_morning' : hour < 17 ? 'dashboard.good_afternoon' : 'dashboard.good_evening', { name: first })
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <T variant="h2">{greet}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          <Stat icon="storefront-outline" name={t('nav.sellers')} value={n.sellers ?? 0} desc={t('dashboard.desc.sellers')} to="/sellers" />
          <Stat icon="people-outline" name={t('nav.buyers')} value={n.buyers ?? 0} desc={t('dashboard.desc.buyers')} to="/buyers" />
          <Stat icon="document-text-outline" name={t('nav.plans')} value={n.plans ?? 0} desc={t('dashboard.desc.plans')} to="/plans" />
          <Stat icon="share-social-outline" name={t('nav.share')} value={n.properties ?? 0} desc={t('dashboard.desc.share')} to="/share" />
          <Stat icon="calendar-outline" name={t('nav.followups')} value={n.follow_ups ?? 0} desc={t('dashboard.desc.followups')} to={overdue ? '/follow-ups?view=overdue' : '/follow-ups?view=upcoming'}
            extra={overdue > 0 ? <StatusBadge status="overdue" label={t('dashboard.overdue_count', { count: overdue })} /> : undefined} />
        </View>
        <Panel icon="calendar-outline" title={t('dashboard.upcoming_followups')} to="/follow-ups" empty={t('dashboard.no_followups')}>
          {(d.upcoming_follow_ups || []).map((f: any) => <Line key={f.id} to={`/follow-ups/${f.id}`} name={f.title} detail={f.related_name} aside={istDateTime(f.due_at)} badge={f.overdue ? <StatusBadge status="overdue" label={t('followups.views.overdue')} /> : null} />)}
        </Panel>
        <Panel icon="storefront-outline" title={t('dashboard.recent_sellers')} to="/sellers" empty={t('sellers.empty_title')}>
          {(d.recent_sellers || []).map((s: any) => <Line key={s.id} to={`/sellers/${s.id}`} name={s.full_name} detail={displayPhone(s.mobile)} aside={relative(s.created_at)} />)}
        </Panel>
        <Panel icon="people-outline" title={t('dashboard.recent_buyers')} to="/buyers" empty={t('buyers.empty_title')}>
          {(d.recent_buyers || []).map((b: any) => <Line key={b.id} to={`/buyers/${b.id}`} name={b.full_name} detail={displayPhone(b.mobile)} aside={relative(b.created_at)} />)}
        </Panel>
        <Panel icon="document-text-outline" title={t('dashboard.plan_updates')} to="/plans" empty={t('dashboard.no_plans')}>
          {(d.plan_updates || []).map((p: any) => <Line key={p.id} to={`/plans/${p.id}`} name={p.title} detail={t('plans.version_short', { version: p.current_version })} aside={relative(p.updated_at)} badge={<StatusBadge status={p.status} label={t(`status.${p.status}`)} />} />)}
        </Panel>
      </Screen>
      <FloatingCalculator />
    </View>
  )
}
