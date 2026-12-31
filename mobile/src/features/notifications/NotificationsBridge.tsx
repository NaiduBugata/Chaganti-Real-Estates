import { useEffect, useRef } from 'react'
import { router } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext'
import { api, onSuccessfulWrite } from '../../services/api'
import { requestUpdateCheck } from '../update/UpdateChecker'
import { appRoute } from './text'
import { clearAll, ensurePermission, registerBackground, setupChannels, startForegroundSync, syncReminders } from './native'

/** Starts native notifications for a signed-in approved agent and opens the right screen when one is tapped. */
export default function NotificationsBridge() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const approved = user?.status === 'approved'
  const wasSignedIn = useRef(false)
  const last = Notifications.useLastNotificationResponse()
  const handled = useRef<string | null>(null)

  useEffect(() => {
    if (!approved) {
      if (wasSignedIn.current) clearAll().catch(() => {})
      wasSignedIn.current = false
      return
    }
    wasSignedIn.current = true
    let stop = () => {}
    let alive = true
    ;(async () => {
      await setupChannels()
      await ensurePermission()
      await registerBackground()
      if (alive) stop = startForegroundSync()
    })().catch(() => {})
    let timer: ReturnType<typeof setTimeout> | null = null
    const off = onSuccessfulWrite((path) => {
      if (!/^\/(follow-ups|deals|agent\/me\/preferences)/.test(path)) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { syncReminders().catch(() => {}) }, 800)
    })
    return () => { alive = false; stop(); off(); if (timer) clearTimeout(timer) }
  }, [approved])

  // Tapped notification (also the one that opened the app from closed): go to its screen.
  useEffect(() => {
    if (!approved || !last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return
    const req = last.notification.request
    if (handled.current === req.identifier) return
    handled.current = req.identifier
    const data: any = req.content.data || {}
    if (data.id) api.post(`/notifications/${data.id}/read`).then(() => qc.invalidateQueries({ queryKey: ['notifications'] })).catch(() => {})
    else qc.invalidateQueries({ queryKey: ['notifications'] })
    if (data.kind === 'app_update') { requestUpdateCheck(); return }
    const to = typeof data.url === 'string' ? (data.url.startsWith('/follow-ups/') || data.url.startsWith('/deals/') ? data.url : appRoute(data.url)) : null
    if (to) setTimeout(() => router.push(to as any), 300)
  }, [last, approved, qc])

  return null
}
