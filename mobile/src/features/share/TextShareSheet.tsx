import { useEffect, useMemo, useState } from 'react'
import { Linking, Share, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Row, T } from '../../components/ui'
import { CheckRow, Sheet, TextField } from '../../components/forms'
import { useToast } from '../../components/feedback'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { postToFile } from '../../services/api'
import { shareFile } from '../../services/media'
import { brochureBody, buildShareText, defaultSelection, shareFields, shareSubject } from './shareText'
import { withTeluguLocation } from './telugu'
import { space } from '../../theme/tokens'

/** Text share for a buyer requirement or a plan (same fields and text as the web). Private fields start off. */
export default function TextShareSheet({ kind, data, title, refCode, onClose }: { kind: 'buyer' | 'plan'; data: any; title: string; refCode?: string; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { c } = useTheme()
  const { user } = useAuth()
  const toast = useToast()
  const lang = i18n.language
  const [sel, setSel] = useState(() => defaultSelection(kind))
  const [text, setText] = useState('')
  const [edited, setEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [te, setTe] = useState<{ data: any; guessed: string[]; failed: boolean }>({ data: null, guessed: [], failed: false })
  useEffect(() => {
    if (lang !== 'te' || !data || kind === 'plan') return undefined
    let cancelled = false
    withTeluguLocation(data.requirement).then(({ value, guessed }) => { if (!cancelled) setTe({ data: { ...data, requirement: value }, guessed, failed: false }) })
      .catch(() => { if (!cancelled) setTe({ data: null, guessed: [], failed: true }) })
    return () => { cancelled = true }
  }, [lang, data, kind])
  const shareData = lang === 'te' && te.data ? te.data : data
  const generated = useMemo(() => buildShareText(kind, shareData, sel, user), [kind, shareData, sel, user, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!edited) setText(generated) }, [generated, edited])
  const fields = shareFields(kind)
  const copy = async () => { try { await Clipboard.setStringAsync(text); toast.success(t('share.copied')) } catch { toast.error(t('studio.copy_failed')) } }
  const whatsapp = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => toast.error(t('mobile.share_failed')))
  const native = () => Share.share({ message: text, title: shareSubject(kind) }).catch(() => {})
  const pdf = async () => {
    if (busy) return
    setBusy(true)
    try {
      const body = brochureBody(kind, shareData, sel, refCode)
      const f = await postToFile('/share/brochure', body, `${body.filename}.pdf`)
      await shareFile(f.uri, 'application/pdf', body.filename)
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <Sheet visible onClose={onClose} title={title}
      footer={<View style={{ gap: space.sm }}>
        <Row gap={space.sm}><Button style={{ flex: 1 }} icon="logo-whatsapp" title={t('share.whatsapp')} onPress={whatsapp} /><Button style={{ flex: 1 }} kind="secondary" icon="share-social-outline" title={t('share.native')} onPress={native} /></Row>
        <Row gap={space.sm}><Button style={{ flex: 1 }} kind="ghost" icon="copy-outline" title={t('share.copy')} onPress={copy} /><Button style={{ flex: 1 }} kind="ghost" icon="document-outline" title={t('share.pdf')} loading={busy} onPress={pdf} /></Row>
      </View>}>
      <View style={{ gap: space.sm }}>
        <T variant="label">{t('share.include')}</T>
        {fields.map((f) => (
          <CheckRow key={f.key} checked={!!sel[f.key]} onChange={() => { setSel((s) => ({ ...s, [f.key]: !s[f.key] })); setEdited(false) }}
            label={<Row gap={6}><T variant="small">{f.label}</T>{f.sensitive ? <Badge tone="warning" label={t('share.private')} /> : null}</Row>} />
        ))}
        <Row between><T variant="label">{t('share.preview')}</T>{edited ? <Button small kind="ghost" title={t('share.reset_text')} onPress={() => setEdited(false)} /> : null}</Row>
        {lang === 'te' && te.failed ? <T variant="xs" color={c.warning}>{t('studio.te_address_failed')}</T> : null}
        <TextField value={text} onChangeText={(x) => { setText(x); setEdited(true) }} multiline style={{ minHeight: 200 }} />
      </View>
    </Sheet>
  )
}
