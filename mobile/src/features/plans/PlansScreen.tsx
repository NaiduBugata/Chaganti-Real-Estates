import { useState } from 'react'
import { ActivityIndicator, Alert, FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Field, Fields, Row, StatusBadge, T } from '../../components/ui'
import { FSelectPlain, FilterTabs, Sheet, TextField } from '../../components/forms'
import { EmptyState, ErrorState, Loading, Notice, useToast } from '../../components/feedback'
import { useTheme } from '../../context/ThemeContext'
import { useMeta } from '../../context/MetaContext'
import { useDebounce, useInvalidate, usePagedList, useRecord } from '../../hooks/data'
import { FloatingCalculator } from '../calculator/CalculatorContext'
import { api } from '../../services/api'
import { openRemoteFile } from '../../services/media'
import { bytes, date, dateTime, relative } from '../../utils/format'
import { space } from '../../theme/tokens'

const STATUS_TABS = ['', 'draft', 'in_process', 'under_review', 'approved', 'rejected', 'resubmission']
export type PlanTab = 'mine' | 'approved' | 'requests'

function MyPlans() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const dq = useDebounce(q)
  const list = usePagedList(['plans'], '/plans', { q: dq || undefined, status: status || undefined, category: category || undefined })
  const counts: Record<string, number> = (list.first as any)?.status_counts || {}
  return (
    <FlatList data={list.items} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <Notice icon="shield-checkmark-outline"><T variant="small">{t('plans.internal_notice')}</T></Notice>
          <FilterTabs value={status} onChange={setStatus} options={STATUS_TABS.map((v) => ({ value: v, label: v ? t(`status.${v}`) : t('common.all'), count: v ? counts[v] : undefined }))} />
          <TextField value={q} onChangeText={setQ} placeholder={t('plans.search_placeholder')} left={<Ionicons name="search" size={18} color={c.text2} />} />
          <FSelectPlain label={t('fields.category')} value={category} onChange={setCategory} options={options('plan_categories')} />
        </View>
      }
      renderItem={({ item: p }) => (
        <Card onPress={() => router.push(`/plans/${p.id}`)} style={{ gap: 4 }}>
          <Row between align="flex-start"><T weight="600" style={{ flex: 1 }} numberOfLines={2}>{p.title}</T><StatusBadge status={p.status} label={t(`status.${p.status}`)} /></Row>
          <T variant="xs" muted>{p.plan_ref} · {label('plan_categories', p.category)} · {t('plans.version_short', { version: p.current_version })}{p.approved_version ? ` · ${t('plans.version_approved', { version: p.approved_version })}` : ''}</T>
          <T variant="xs" muted>{p.location || '—'} · {relative(p.updated_at)}</T>
        </Card>
      )}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
      ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
        <EmptyState icon="documents-outline" title={t('plans.empty')} message={t('plans.empty_text')} action={<Button small icon="add" title={t('actions.upload_plan')} onPress={() => router.push('/plans/new')} />} />
      )}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
    />
  )
}

/** Full details of an approved plan for its owner or an agent with access; the backend checks access on every request. */
export function PlanViewSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation()
  const { label } = useMeta()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const q = useRecord<any>(['plan-catalogue', id], `/plan-catalogue/${id}`)
  const p = q.data?.plan
  const download = async () => {
    setBusy(true)
    try { await openRemoteFile(`${p.file_url}?download=true`, p.filename, p.content_type) } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={p ? p.title : t('catalogue.plan')}
      footer={p ? <Button block icon="download-outline" title={t('actions.download')} loading={busy} onPress={download} /> : undefined}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorState error={q.error} /> : (
        <View style={{ gap: space.md }}>
          <Row wrap gap={6}><Badge label={p.plan_ref} /><Badge label={t('plans.version_short', { version: p.version })} />
            <Badge tone={p.access === 'owner' ? 'primary' : 'success'} label={p.access === 'owner' ? t('catalogue.your_plan') : t('catalogue.access_granted')} /></Row>
          <Fields>
            <Field label={t('fields.category')} value={label('plan_categories', p.category)} />
            <Field label={t('fields.location')} value={p.location || '—'} />
            <Field label={t('catalogue.approved_on')} value={date(p.approved_at)} />
            <Field label={t('plans.document')} value={`${p.filename} · ${bytes(p.size)}`} />
            {p.description ? <Field wide label={t('fields.description')} value={p.description} /> : null}
          </Fields>
        </View>
      )}
    </Sheet>
  )
}

function RequestSheet({ item, onClose, onDone }: { item: any; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (busy) return
    setBusy(true)
    try { await api.post(`/plan-catalogue/${item.id}/request-view`, { reason: reason.trim() || null }); toast.success(t('catalogue.request_sent')); onDone(); onClose() }
    catch (e: any) { toast.error(e.message); if (e.code === 'REQUEST_PENDING' || e.code === 'ALREADY_GRANTED') { onDone(); onClose() } } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={t('catalogue.request_title')}
      footer={<Row gap={space.sm}><Button kind="ghost" title={t('actions.cancel')} onPress={onClose} /><Button style={{ flex: 1 }} icon="send-outline" title={t('catalogue.send_request')} loading={busy} onPress={send} /></Row>}>
      <View style={{ gap: space.md }}>
        <T variant="small">{t('catalogue.request_text', { title: item.title, ref: item.plan_ref, version: item.version })}</T>
        <TextField label={t('catalogue.reason_optional')} value={reason} onChangeText={setReason} multiline maxLength={300} />
        <Notice icon="shield-checkmark-outline"><T variant="small">{t('catalogue.request_scope')}</T></Notice>
      </View>
    </Sheet>
  )
}

function Catalogue() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { label, options } = useMeta()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [view, setView] = useState<string | null>(null)
  const [req, setReq] = useState<any>(null)
  const dq = useDebounce(q)
  const list = usePagedList(['plan-catalogue'], '/plan-catalogue', { q: dq || undefined, category: category || undefined }, 12)
  return (
    <>
      <FlatList data={list.items} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            <TextField value={q} onChangeText={setQ} placeholder={t('catalogue.search')} left={<Ionicons name="search" size={18} color={c.text2} />} />
            <FSelectPlain label={t('fields.category')} value={category} onChange={setCategory} options={options('plan_categories')} />
          </View>
        }
        renderItem={({ item: p }) => (
          <Card style={{ gap: 4 }}>
            <Row between wrap gap={6}>
              <Badge label={`${p.plan_ref} · ${t('plans.version_short', { version: p.version })}`} />
              {p.is_mine ? <Badge tone="primary" label={t('catalogue.your_plan')} /> : p.request_status && p.request_status !== 'pending'
                ? <StatusBadge status={p.request_status} label={t(`catalogue.request_statuses.${p.request_status}`)} /> : <StatusBadge status="approved" label={t('status.approved')} />}
            </Row>
            <T weight="600">{p.title}</T>
            <T variant="xs" muted>{label('plan_categories', p.category)} · {p.location || t('catalogue.location_not_set')}</T>
            <T variant="xs" muted>{t('catalogue.approved_line', { date: date(p.approved_at) })}</T>
            {p.request_remarks && ['rejected', 'revoked'].includes(p.request_status) ? <T variant="xs" muted>{t('plans.remarks_line', { text: p.request_remarks })}</T> : null}
            <Row style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              {p.can_view ? <Button small icon="eye-outline" title={t('catalogue.view')} onPress={() => setView(p.id)} />
                : p.request_status === 'pending' ? <Badge tone="warning" label={t('catalogue.request_pending')} />
                : <Button small kind="secondary" icon="lock-closed-outline" title={t('catalogue.request_to_view')} onPress={() => setReq(p)} />}
            </Row>
          </Card>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : <EmptyState icon="ribbon-outline" title={dq || category ? t('catalogue.no_match') : t('catalogue.empty')} />}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : undefined}
      />
      {view ? <PlanViewSheet id={view} onClose={() => setView(null)} /> : null}
      {req ? <RequestSheet item={req} onClose={() => setReq(null)} onDone={() => list.refetch()} /> : null}
    </>
  )
}

function MyRequests() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const [view, setView] = useState<string | null>(null)
  const list = usePagedList(['plan-view-requests'], '/plan-view-requests', {})
  return (
    <>
      <FlatList data={list.items} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 110 }}
        renderItem={({ item: r }) => (
          <Card style={{ gap: 4 }}>
            <Row between align="flex-start"><T weight="600" style={{ flex: 1 }}>{r.title}</T><StatusBadge status={r.status} label={t(`catalogue.request_statuses.${r.status}`)} /></Row>
            <T variant="xs" muted>{r.request_ref} · {r.plan_ref} · {t('plans.version_short', { version: r.version })}</T>
            <T variant="xs" muted>{dateTime(r.created_at)}</T>
            {r.remarks ? <T variant="xs" muted>{r.remarks}</T> : null}
            {r.status === 'approved' ? <Button small kind="secondary" icon="eye-outline" title={t('catalogue.view')} onPress={() => setView(r.submission_id)} style={{ alignSelf: 'flex-end' }} /> : null}
          </Card>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => { list.refetch() }} colors={[c.primary]} tintColor={c.primary} />}
        ListEmptyComponent={list.isLoading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : <EmptyState icon="mail-unread-outline" title={t('catalogue.no_requests')} />}
      />
      {view ? <PlanViewSheet id={view} onClose={() => { setView(null); list.refetch() }} /> : null}
    </>
  )
}

/** Plans with three tabs: my plans, approved plans (catalogue) and my view requests. */
export default function PlansScreen({ initial = 'mine' }: { initial?: PlanTab }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const [tab, setTab] = useState<PlanTab>(initial)
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm }}>
        <FilterTabs value={tab} onChange={(v) => setTab(v as PlanTab)} options={[
          { value: 'mine', label: t('catalogue.tabs.mine') }, { value: 'approved', label: t('catalogue.tabs.approved') }, { value: 'requests', label: t('catalogue.tabs.requests') },
        ]} />
        {tab === 'mine' ? <Button small icon="add" title={t('actions.upload_plan')} onPress={() => router.push('/plans/new')} style={{ alignSelf: 'flex-end' }} /> : null}
      </View>
      {tab === 'mine' ? <MyPlans /> : tab === 'approved' ? <Catalogue /> : <MyRequests />}
      <FloatingCalculator />
    </View>
  )
}
