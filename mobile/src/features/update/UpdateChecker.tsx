import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking, Modal, Platform, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import Constants from 'expo-constants'
import { Ionicons } from '@expo/vector-icons'
import { Button, Row, T } from '../../components/ui'
import { useTheme } from '../../context/ThemeContext'
import { api } from '../../services/api'
import { radius, space } from '../../theme/tokens'

/**
 * Direct-APK update check (no app store). Asks the backend for the latest active Android release and
 * compares its version code with the one built into this APK. Runs when the app opens, when it comes
 * back to the foreground (at most every 30 minutes) and when an update notification is opened.
 * A failed check is silent: it never blocks or delays the app.
 */
type Release = { version: string; version_code: number; download_url: string; notes?: { en?: string; te?: string }; mandatory?: boolean }

export const INSTALLED_VERSION_CODE: number = Number(Constants.expoConfig?.android?.versionCode || 0)
const THROTTLE_MS = 30 * 60 * 1000
let dismissedCode = 0 // an optional update dismissed with "Later" is not shown again in this session
const listeners = new Set<() => void>()
/** Called when an app_update notification is opened. */
export const requestUpdateCheck = () => listeners.forEach((fn) => fn())

export default function UpdateChecker() {
  const { t, i18n } = useTranslation()
  const { c } = useTheme()
  const [release, setRelease] = useState<Release | null>(null)
  const [required, setRequired] = useState(false)
  const last = useRef(0)

  const check = useCallback(async (force = false) => {
    if (Platform.OS !== 'android' || !INSTALLED_VERSION_CODE) return
    if (!force && Date.now() - last.current < THROTTLE_MS) return
    last.current = Date.now()
    try {
      const d = await api.get<any>(`/app/version?platform=android&version_code=${INSTALLED_VERSION_CODE}`)
      const r: Release | null = d?.release || null
      if (!r || !d.update_available || !/^https:\/\//.test(r.download_url)) return
      if (!d.update_required && !force && dismissedCode === r.version_code) return
      setRequired(!!d.update_required); setRelease(r)
    } catch { /* offline or server busy: try again later */ }
  }, [])

  useEffect(() => {
    check(true)
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check() })
    const onRequest = () => check(true)
    listeners.add(onRequest)
    return () => { sub.remove(); listeners.delete(onRequest) }
  }, [check])

  if (!release) return null
  const notes = (i18n.language === 'te' ? release.notes?.te : release.notes?.en) || release.notes?.en || ''
  const later = () => { dismissedCode = release.version_code; setRelease(null) }
  const updateNow = () => { Linking.openURL(release.download_url).catch(() => {}); if (!required) setRelease(null) }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={required ? () => {} : later} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: c.surface, borderRadius: radius.xl, padding: space.lg, gap: space.md, borderWidth: 1, borderColor: c.border }}>
          <Row gap={space.md}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="cloud-download-outline" size={24} color={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="h3">{t('update.title')}</T>
              <T variant="small" muted>{t('update.version', { version: release.version })}</T>
            </View>
          </Row>
          <T>{t('update.text')}</T>
          {notes ? <T variant="small" muted>{notes}</T> : null}
          {required ? <T variant="small" color={c.warning}>{t('update.required')}</T> : null}
          <Row gap={space.sm}>
            {!required ? <Button kind="secondary" title={t('update.later')} onPress={later} style={{ flex: 1 }} /> : null}
            <Button icon="download-outline" title={t('update.now')} onPress={updateNow} style={{ flex: 1 }} />
          </Row>
        </View>
      </View>
    </Modal>
  )
}
