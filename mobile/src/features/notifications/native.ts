/**
 * Native Android notifications.
 *
 * 1. Time-based reminders (follow-ups, scheduled sales) are scheduled on the phone with exact alarms, so they fire
 *    at the right minute even when the app is closed, the screen is locked or the phone was restarted (the alarms
 *    are restored at boot by expo-notifications). The list comes from GET /notifications/device-reminders and is
 *    reconciled on start-up, on return to the app, after any change to a follow-up or sale, and in the background.
 * 2. Server events (plan approvals, account updates, app updates, ...) are fetched by a background task that
 *    Android runs about every 15 minutes, even when the app is closed, and shown once each.
 * No server push (FCM) is used yet; see the release notes for what that would add.
 */
import { AppState, Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import * as SecureStore from 'expo-secure-store'
import i18n, { t } from '../../i18n'
import { api } from '../../services/api'
import { loadSession } from '../../services/session'
import { istDateTime } from '../../utils/format'
import { notificationMessage, notificationTitle } from './text'

export const CHANNEL_REMINDERS = 'reminders'
export const CHANNEL_UPDATES = 'updates'
const TASK = 'cre-notifications-sync'
const SEEN_KEY = 'cre.notif.seen.v1'
const LANG_KEY = 'cre.notif.lang.v1'
const LOCAL_KEY = 'cre.notif.local.v1'  // follow-ups and sales whose reminder this phone scheduled itself: { id: time }

async function readLocal(): Promise<Record<string, number>> {
  try { return JSON.parse((await SecureStore.getItemAsync(LOCAL_KEY)) || '{}') } catch { return {} }
}
/** Was this server notification already shown by the phone's own alarm? Then do not show it twice. */
function shownLocally(n: any, local: Record<string, number>): boolean {
  // the reminder itself, and the "past due" notice that follows an at-time reminder a moment later
  if (n.kind === 'follow_up_reminder' || n.kind === 'follow_up_overdue') return !!(n.follow_up_id && local[`fu:${n.follow_up_id}`])
  if (n.kind === 'deal_reminder') { const m = /open=([a-f0-9]{24})/.exec(n.link || ''); return !!(m && local[`deal:${m[1]}`]) }
  return false
}

type FuReminder = { id: string; seq: number; title: string; contact_name: string; due_at: string; remind_at: string }
type DealReminder = { id: string; deal_id: string; stage: string; deal_ref: string; scheduled_at: string; remind_at: string }

// Show notifications as banners with sound while the app is open as well.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
})

export async function setupChannels() {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL_REMINDERS, {
    name: t('mobile.channel_reminders'), importance: Notifications.AndroidImportance.MAX, sound: 'default',
    vibrationPattern: [0, 300, 200, 300], lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  })
  await Notifications.setNotificationChannelAsync(CHANNEL_UPDATES, {
    name: t('mobile.channel_updates'), importance: Notifications.AndroidImportance.HIGH, sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  })
}

/** Asks once for the Android 13+ notification permission. Returns whether notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync()
  if (cur.granted) return true
  if (!cur.canAskAgain) return false
  return (await Notifications.requestPermissionsAsync()).granted
}

/** Language for notification text: the app's language, remembered for the background task. */
async function useSavedLanguage() {
  try {
    const l = await SecureStore.getItemAsync(LANG_KEY)
    if ((l === 'en' || l === 'te') && i18n.language !== l) await i18n.changeLanguage(l)
  } catch { /* device language */ }
}
i18n.on('languageChanged', (l) => { SecureStore.setItemAsync(LANG_KEY, l).catch(() => {}) })

const fuIdent = (r: FuReminder) => `fu:${r.id}:${r.seq}:${r.remind_at}`
const dealIdent = (r: DealReminder) => `deal:${r.id}:${r.remind_at}`

function fuContent(r: FuReminder): Notifications.NotificationContentInput {
  const who = r.contact_name ? t('mobile.notif_fu_body', { name: r.contact_name }) : t('mobile.notif_fu_body_title', { title: r.title })
  return {
    title: t('mobile.notif_fu_title'),
    body: `${who}\n${t('mobile.notif_scheduled', { when: istDateTime(r.due_at) })}`,
    data: { url: `/follow-ups/${r.id}`, kind: 'follow_up_reminder' }, sound: 'default',
    priority: Notifications.AndroidNotificationPriority.MAX,
  }
}

function dealContent(r: DealReminder): Notifications.NotificationContentInput {
  return {
    title: t('mobile.notif_deal_title'),
    body: `${t(`mobile.notif_deal_${r.stage}`)}${r.deal_ref ? ` · ${r.deal_ref}` : ''}\n${t('mobile.notif_scheduled', { when: istDateTime(r.scheduled_at) })}`,
    data: { url: `/deals/${r.deal_id}`, kind: 'deal_reminder' }, sound: 'default',
    priority: Notifications.AndroidNotificationPriority.MAX,
  }
}

let syncing: Promise<void> | null = null

/** Makes the phone's scheduled alarms match the server: adds new ones, moves edited ones, removes completed or deleted ones. */
export function syncReminders(): Promise<void> {
  if (!syncing) syncing = doSync().finally(() => { syncing = null })
  return syncing
}

async function doSync() {
  if (!(await loadSession())) return
  if (!(await Notifications.getPermissionsAsync()).granted) return
  await useSavedLanguage()
  const res = await api.get<{ follow_ups: FuReminder[]; deals: DealReminder[] }>('/notifications/device-reminders')
  const want = new Map<string, Notifications.NotificationContentInput & { at: number }>()
  const now = Date.now()
  for (const r of res.follow_ups) want.set(fuIdent(r), { ...fuContent(r), at: Math.max(new Date(r.remind_at).getTime(), now + 2000) })
  for (const r of res.deals) want.set(dealIdent(r), { ...dealContent(r), at: Math.max(new Date(r.remind_at).getTime(), now + 2000) })
  const scheduled = await Notifications.getAllScheduledNotificationsAsync()
  const have = new Set<string>()
  for (const n of scheduled) {
    const id = n.identifier
    if (!/^(fu|deal):/.test(id)) continue
    if (want.has(id)) have.add(id)
    else await Notifications.cancelScheduledNotificationAsync(id)  // edited, completed, deleted or turned off
  }
  const local = await readLocal()
  const cutoff = now - 3 * 86400000
  for (const k of Object.keys(local)) if (local[k] < cutoff) delete local[k]
  for (const r of res.follow_ups) local[`fu:${r.id}`] = now
  for (const r of res.deals) local[`deal:${r.deal_id}`] = now
  await SecureStore.setItemAsync(LOCAL_KEY, JSON.stringify(local))
  for (const [id, c] of want) {
    if (have.has(id)) continue
    const { at, ...content } = c
    await Notifications.scheduleNotificationAsync({
      identifier: id, content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_REMINDERS },
    })
  }
}

/** Shows server notifications (plan, account, app update, ...) that the phone has not shown yet, once each. */
export async function announceNew(): Promise<void> {
  if (!(await loadSession())) return
  if (!(await Notifications.getPermissionsAsync()).granted) return
  await useSavedLanguage()
  const res = await api.get<{ items: any[] }>('/notifications', { unread_only: true, page_size: 20 })
  let seen: string[] = []
  try { seen = JSON.parse((await SecureStore.getItemAsync(SEEN_KEY)) || '[]') } catch { /* none yet */ }
  const first = seen.length === 0
  const fresh = res.items.filter((n) => !seen.includes(n.id))
  // On the very first run only remember what is there, so old notifications are not replayed.
  const local = await readLocal()
  if (!first) {
    for (const n of fresh.reverse()) {
      if (shownLocally(n, local)) continue
      if (Date.now() - new Date(n.created_at).getTime() > 2 * 86400000) continue
      await Notifications.scheduleNotificationAsync({
        identifier: `srv:${n.id}`,
        content: { title: notificationTitle(n), body: notificationMessage(n), sound: 'default', data: { url: n.link || '/notifications', kind: n.kind, id: n.id } },
        trigger: { channelId: n.kind?.startsWith('follow_up') ? CHANNEL_REMINDERS : CHANNEL_UPDATES },
      })
    }
  }
  const keep = Array.from(new Set([...res.items.map((n) => n.id), ...seen, '_init'])).slice(0, 300)
  await SecureStore.setItemAsync(SEEN_KEY, JSON.stringify(keep))
}

/** Remove everything on sign-out so the next person on this phone gets none of these alarms. */
export async function clearAll() {
  await Notifications.cancelAllScheduledNotificationsAsync()
  await Notifications.dismissAllNotificationsAsync()
  try { await SecureStore.deleteItemAsync(SEEN_KEY); await SecureStore.deleteItemAsync(LOCAL_KEY) } catch { /* none */ }
}

// Background work: runs when Android decides (about every 15 minutes, also with the app closed).
TaskManager.defineTask(TASK, async () => {
  try {
    await syncReminders()
    await announceNew()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function registerBackground() {
  try {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return
    if (!(await TaskManager.isTaskRegisteredAsync(TASK))) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 })
  } catch { /* background work unavailable on this device */ }
}

let lastForeground = 0
/** While the app is open: re-sync on return to the front and look for new server notifications every minute. */
export function startForegroundSync(): () => void {
  const run = () => { lastForeground = Date.now(); syncReminders().catch(() => {}); announceNew().catch(() => {}) }
  run()
  const timer = setInterval(run, 60_000)
  const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && Date.now() - lastForeground > 5000) run() })
  return () => { clearInterval(timer); sub.remove() }
}
