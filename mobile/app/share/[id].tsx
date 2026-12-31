import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import * as Clipboard from 'expo-clipboard'
import { Ionicons } from '@expo/vector-icons'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, IconButton, Row, T } from '../../src/components/ui'
import { CheckRow, Chips, SelectField, Segmented, TextField } from '../../src/components/forms'
import { ErrorState, Loading, Notice, useToast } from '../../src/components/feedback'
import { useTheme } from '../../src/context/ThemeContext'
import AdEngine, { type AdEngineHandle } from '../../src/features/share/AdEngine'
import { withTeluguLocation } from '../../src/features/share/telugu'
import { API_BASE } from '../../src/config'
import { api, downloadToCache } from '../../src/services/api'
import { dataUrlToFile, saveToGallery, shareFile } from '../../src/services/media'
import { displayPhone } from '../../src/utils/phone'
import { radius, space } from '../../src/theme/tokens'

/**
 * Advertisement Studio on the phone. Uses the web app's own templates (rendered offline in a hidden engine) with this
 * property's own photos and the agent's own profile. Seller details are never part of the poster data or the caption.
 * Edits stay on this screen and never change the property record.
 */
type Tpl = { id: string; name: string; photoFree?: boolean; diagram?: boolean; variants: string[]; image?: { secondary?: number } }
type Opts = {
  lang: 'en' | 'te'; size: string; variant: string | null; main: number; secondary: number[]; crop: { zoom: number; ox: number; oy: number }
  title?: string; subtitle?: string; quotation?: string; location?: string; showPrice: boolean; specs: Record<string, boolean>
  phone?: string; whatsapp?: string; cta: string; format: 'png' | 'jpeg' | 'pdf'
}
const CTAS = ['call_now', 'site_visit', 'contact_us']
const SIZES = ['portrait', 'tall', 'square', 'story']
const RATIO: Record<string, number> = { portrait: 1350 / 1080, tall: 1440 / 1080, square: 1, story: 1920 / 1080 }
const freshOpts = (lang: 'en' | 'te'): Opts => ({
  lang, size: 'portrait', variant: null, main: 0, secondary: [], crop: { zoom: 1, ox: 0, oy: 0 },
  showPrice: true, specs: {}, cta: 'call_now', format: 'png',
})

export default function AdStudio() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t, i18n } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const engine = useRef<AdEngineHandle>(null)
  const [engineReady, setEngineReady] = useState(false)
  const [state, setState] = useState<{ property: any; agent: any; photos: string[] } | null>(null)
  const [loadError, setLoadError] = useState<any>(null)
  const [te, setTe] = useState<{ property: any; guessed: string[]; failed: boolean }>({ property: null, guessed: [], failed: false })
  const [templates, setTemplates] = useState<Tpl[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'all' | 'no_photos'>('all')
  const [tplId, setTplId] = useState<string | null>(null)
  const [o, setO] = useState<Opts>(freshOpts(i18n.language === 'te' ? 'te' : 'en'))
  const [preview, setPreview] = useState<any>(null)
  const [rendering, setRendering] = useState(false)
  const [busy, setBusy] = useState('')
  const set = (patch: Partial<Opts>) => setO((s) => ({ ...s, ...patch }))

  // Property, its own photos (through the agent- and property-checked endpoint) and the agent's profile.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [pr, me] = await Promise.all([api.get(`/properties/${id}`), api.get('/agent/me')])
        const media = (pr.media || []).filter((m: any) => m.kind === 'photo' || m.kind === 'location_photo')
          .sort((a: any, b: any) => Number(!!b.is_primary) - Number(!!a.is_primary)).slice(0, 12)
        const photos: string[] = []
        for (const m of media) {
          try {
            const f = await downloadToCache(`${API_BASE}/properties/${id}/media/${m.id}/file`, m.filename || 'photo.jpg')
            photos.push(`data:${m.content_type || 'image/jpeg'};base64,${await f.base64()}`)
            f.delete()
          } catch { /* unreadable file: skipped */ }
        }
        if (!cancelled) { setState({ property: pr.property, agent: me, photos }); setFilter(photos.length ? 'all' : 'no_photos') }
      } catch (e) { if (!cancelled) setLoadError(e) }
    })()
    return () => { cancelled = true }
  }, [id])

  useEffect(() => {
    if (!state?.property) return undefined
    let cancelled = false
    withTeluguLocation(state.property)
      .then(({ value, guessed }) => { if (!cancelled) setTe({ property: value, guessed, failed: false }) })
      .catch(() => { if (!cancelled) setTe({ property: null, guessed: [], failed: true }) })
    return () => { cancelled = true }
  }, [state?.property])

  const base = useCallback((opts: Opts) => ({
    category: state!.property.category, property: state!.property, agent: state!.agent, lang: opts.lang,
    teProperty: opts.lang === 'te' ? te.property : null, photos: state!.photos,
    opts: { size: opts.size, variant: opts.variant, crop: opts.crop, main: opts.main, secondary: opts.secondary, title: opts.title, subtitle: opts.subtitle,
      quotation: opts.quotation, location: opts.location, showPrice: opts.showPrice, specs: opts.specs, phone: opts.phone, whatsapp: opts.whatsapp, cta: opts.cta },
  }), [state, te.property])

  // Template list and populated thumbnails.
  useEffect(() => {
    if (!state || !engineReady) return
    let cancelled = false
    engine.current!.call<{ templates: Tpl[] }>({ type: 'templates', category: state.property.category }).then((r) => { if (!cancelled) setTemplates(r.templates) }).catch(() => {})
    if (!tplId) {
      setThumbs({})
      engine.current!.call<Record<string, string>>({ type: 'thumbs', ...base(o) }, 120000).then((r) => { if (!cancelled) setThumbs(r) }).catch(() => {})
    }
    return () => { cancelled = true }
  }, [state, engineReady, o.lang, te.property]) // eslint-disable-line react-hooks/exhaustive-deps

  const tpl = templates.find((x) => x.id === tplId)
  // Live preview, re-rendered shortly after each change.
  useEffect(() => {
    if (!tpl || !state || !engineReady) return undefined
    let cancelled = false
    setRendering(true)
    const timer = setTimeout(() => {
      engine.current!.call({ type: 'render', tplId: tpl.id, format: 'preview', ...base(o) })
        .then((r) => { if (!cancelled) setPreview(r) })
        .catch(() => { if (!cancelled) toast.error(t('errors.HTTP_ERROR')) })
        .finally(() => { if (!cancelled) setRendering(false) })
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [tpl, o, base, engineReady]) // eslint-disable-line react-hooks/exhaustive-deps

  const noPhotos = !!state && !state.photos.length
  const gallery = useMemo(() => {
    const list = filter === 'no_photos' ? templates.filter((x) => x.photoFree) : templates
    return noPhotos ? [...list.filter((x) => x.photoFree), ...list.filter((x) => !x.photoFree)] : list
  }, [templates, filter, noPhotos])

  if (loadError) return <ErrorState error={loadError} />
  const engineEl = <AdEngine ref={engine} onReady={() => setEngineReady(true)} />
  if (!state) return <View style={{ flex: 1 }}>{engineEl}<Loading label={t('studio.preparing')} /></View>

  const ref = state.property.property_ref || 'property'
  const pick = (x: Tpl) => { setTplId(x.id); setPreview(null); set({ variant: x.variants?.[0] ?? null, quotation: undefined, subtitle: undefined, ...(x.diagram ? { size: 'tall' } : {}) }) }
  const fileFor = async (format: 'png' | 'jpeg' | 'pdf') => {
    const r = await engine.current!.call<any>({ type: 'render', tplId: tpl!.id, format, ...base(o) }, 120000)
    const name = `${ref}-${tpl!.id}-${o.size}.${format === 'jpeg' ? 'jpg' : format}`
    return { uri: dataUrlToFile(r.image, name), caption: r.caption as string, mime: format === 'pdf' ? 'application/pdf' : format === 'jpeg' ? 'image/jpeg' : 'image/png' }
  }
  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return
    setBusy(key)
    try { await fn() } catch (e: any) { toast.error(e?.message === 'ENGINE_TIMEOUT' ? t('mobile.share_failed') : e?.message || t('mobile.share_failed')) } finally { setBusy('') }
  }
  const save = () => run('save', async () => {
    const f = await fileFor(o.format)
    if (o.format === 'pdf') { await shareFile(f.uri, f.mime, t('studio.share')); return }
    if (await saveToGallery(f.uri)) toast.success(t('mobile.saved_to_gallery'))
  })
  const share = (whatsapp: boolean) => run(whatsapp ? 'wa' : 'share', async () => {
    const f = await fileFor(o.format === 'pdf' && whatsapp ? 'png' : o.format)
    // The share menu carries only the image; the caption is put on the clipboard to paste in the chat.
    await Clipboard.setStringAsync(f.caption).catch(() => {})
    toast.info(t('mobile.caption_copied'))
    await shareFile(f.uri, f.mime, whatsapp ? t('studio.share_whatsapp') : t('studio.share'))
  })
  const copyCaption = async () => {
    const text = preview?.caption
    if (!text) return
    try { await Clipboard.setStringAsync(text); toast.success(t('studio.copied')) } catch { toast.error(t('studio.copy_failed')) }
  }

  const langSwitch = (
    <Segmented value={o.lang} onChange={(l) => set({ lang: l as 'en' | 'te', quotation: undefined, subtitle: undefined, location: undefined })}
      options={[{ value: 'en', label: 'English' }, { value: 'te', label: 'తెలుగు' }]} />
  )

  // Template gallery
  if (!tpl) {
    const thumbW = (width - space.lg * 2 - space.md) / 2
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        {engineEl}
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + 40 }}>
          <T variant="small" muted>{t('studio.choose_template', { category: t(`enums.property_categories.${state.property.category}`) })}</T>
          {langSwitch}
          {noPhotos ? <Notice icon="image-outline"><T variant="small">{t('studio.no_photos_recommend')}</T></Notice> : null}
          <Segmented value={filter} onChange={(f) => setFilter(f as 'all' | 'no_photos')} options={['all', 'no_photos'].map((f) => ({ value: f, label: t(`studio.filter.${f}`) }))} />
          {!templates.length ? <Loading /> : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {gallery.map((x) => (
                <Pressable key={x.id} onPress={() => pick(x)} accessibilityRole="button" accessibilityLabel={x.name} style={{ width: thumbW, gap: 6 }}>
                  <View style={{ width: thumbW, height: thumbW * 1.25, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                    {thumbs[x.id] ? <Image source={{ uri: thumbs[x.id] }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <ActivityIndicator color={c.primary} />}
                  </View>
                  <Row between gap={4}>
                    <T variant="small" weight="600" numberOfLines={1} style={{ flex: 1 }}>{x.name}</T>
                    {x.photoFree && noPhotos ? <Badge tone="success" label={t('studio.recommended')} /> : <T variant="xs" muted>{x.id}</T>}
                  </Row>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    )
  }

  // Editor
  const previewW = width - space.lg * 2
  const previewH = Math.min(previewW * (RATIO[o.size] || 1.25), 560)
  const fields = preview?.fields || {}
  const numbers: string[] = preview?.numbers || []
  const secCount = tpl.image?.secondary || 0
  const stepCrop = (k: 'zoom' | 'ox' | 'oy', d: number) => {
    const lim = k === 'zoom' ? [1, 3] : [-1, 1]
    set({ crop: { ...o.crop, [k]: Math.min(lim[1], Math.max(lim[0], Math.round((o.crop[k] + d) * 100) / 100)) } })
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {engineEl}
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 170 }}>
        <Row between>
          <Button small kind="ghost" icon="arrow-back" title={t('studio.all_templates')} onPress={() => { setTplId(null); setPreview(null) }} />
          <Badge label={tpl.id} />
        </Row>
        <View style={{ height: previewH, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          {preview?.image ? <Image source={{ uri: preview.image }} style={{ width: '100%', height: '100%' }} contentFit="contain" accessibilityLabel={t('studio.preview')} /> : null}
          {rendering ? <View style={{ position: 'absolute', top: 10, right: 10 }}><ActivityIndicator color={c.primary} /></View> : null}
        </View>

        <Card style={{ gap: space.sm }}>
          <T variant="label">{t('studio.template')}</T>
          <SelectField value={tpl.id} onChange={(v) => { const nx = templates.find((x) => x.id === v); if (nx) pick(nx) }} options={templates.map((x) => ({ value: x.id, label: `${x.id} · ${x.name}` }))} />
          {tpl.variants?.length > 1 ? <Chips single values={[o.variant || tpl.variants[0]]} onToggle={(v) => set({ variant: v })} options={tpl.variants.map((v) => ({ value: v, label: t(`studio.colours.${v}`) }))} /> : null}
        </Card>

        <Card style={{ gap: space.sm }}>
          <T variant="label">{t('studio.size_language')}</T>
          <Chips single values={[o.size]} onToggle={(s) => set({ size: s })} options={SIZES.map((s) => ({ value: s, label: t(`studio.sizes.${s}`) }))} />
          {langSwitch}
        </Card>

        <Card style={{ gap: space.sm }}>
          <T variant="label">{t('studio.photo')}</T>
          {tpl.photoFree ? <T variant="xs" muted>{t('studio.photo_free_note')}</T> : state.photos.length ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {state.photos.map((p, i) => (
                  <Pressable key={i} onPress={() => set({ main: i, crop: { zoom: 1, ox: 0, oy: 0 }, secondary: o.secondary.filter((x) => x !== i) })} accessibilityState={{ selected: o.main === i }}>
                    <Image source={{ uri: p }} style={{ width: 70, height: 70, borderRadius: radius.sm, borderWidth: o.main === i ? 3 : 0, borderColor: c.primary }} contentFit="cover" />
                  </Pressable>
                ))}
              </ScrollView>
              {secCount > 0 && state.photos.length > 1 ? (
                <>
                  <T variant="xs" muted>{t('studio.secondary', { count: secCount })}</T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                    {state.photos.map((p, i) => i === o.main ? null : (
                      <Pressable key={i} onPress={() => set({ secondary: o.secondary.includes(i) ? o.secondary.filter((x) => x !== i) : [...o.secondary, i].slice(-secCount) })}>
                        <Image source={{ uri: p }} style={{ width: 54, height: 54, borderRadius: radius.sm, borderWidth: o.secondary.includes(i) ? 3 : 0, borderColor: c.primary, opacity: o.secondary.includes(i) ? 1 : 0.7 }} contentFit="cover" />
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              {([['zoom', t('studio.zoom'), 0.1], ['ox', t('studio.move_x'), 0.1], ['oy', t('studio.move_y'), 0.1]] as const).map(([k, lbl, d]) => (
                <Row key={k} between>
                  <T variant="small" style={{ flex: 1 }}>{lbl}</T>
                  <IconButton icon="remove-circle-outline" label={`${lbl} −`} onPress={() => stepCrop(k, -d)} />
                  <T variant="small" style={{ width: 44, textAlign: 'center' }}>{o.crop[k].toFixed(1)}</T>
                  <IconButton icon="add-circle-outline" label={`${lbl} +`} onPress={() => stepCrop(k, d)} />
                </Row>
              ))}
              <Button small kind="ghost" icon="refresh" title={t('studio.reset_crop')} onPress={() => set({ crop: { zoom: 1, ox: 0, oy: 0 } })} />
            </>
          ) : <T variant="xs" muted>{t('studio.no_photos')}</T>}
        </Card>

        <Card style={{ gap: space.sm }}>
          <T variant="label">{t('studio.text')}</T>
          <TextField label={t('studio.title_label')} maxLength={90} value={o.title ?? fields.title ?? ''} onChangeText={(x) => set({ title: x })} />
          {!tpl.photoFree ? <TextField label={t('studio.subtitle_label')} maxLength={90} value={o.subtitle ?? fields.subtitle ?? ''} onChangeText={(x) => set({ subtitle: x })} /> : null}
          {!tpl.photoFree ? <TextField label={t('studio.quote_label')} maxLength={120} multiline value={o.quotation ?? fields.quotation ?? ''} onChangeText={(x) => set({ quotation: x })} /> : null}
          {fields.location !== undefined ? <TextField label={t('studio.location_label')} maxLength={160} value={o.location ?? fields.location ?? ''} onChangeText={(x) => set({ location: x })} /> : null}
          {o.lang === 'te' && te.failed ? <T variant="xs" color={c.warning}>{t('studio.te_address_failed')}</T> : null}
          {o.lang === 'te' && !te.failed && te.guessed.length > 0 && o.location === undefined ? <T variant="xs" muted>{t('studio.te_address_check', { words: te.guessed.join(', ') })}</T> : null}
          <Button small kind="ghost" icon="refresh" title={t('studio.reset_text')} onPress={() => set({ title: undefined, subtitle: undefined, quotation: undefined, location: undefined })} />
        </Card>

        <Card style={{ gap: 2 }}>
          <T variant="label">{t('studio.details')}</T>
          {state.property.total_price ? <CheckRow label={t('studio.show_price')} checked={o.showPrice} onChange={(x) => set({ showPrice: x })} /> : null}
          {(preview?.specs || []).map((s: any) => (
            <CheckRow key={s.key} label={`${s.label}: ${s.value}`} checked={o.specs[s.key] !== false} onChange={(x) => set({ specs: { ...o.specs, [s.key]: x } })} />
          ))}
        </Card>

        <Card style={{ gap: space.sm }}>
          <T variant="label">{t('studio.contact')}</T>
          <SelectField label={t('studio.phone')} value={o.phone ?? numbers[0] ?? ''} onChange={(v) => set({ phone: v })} options={numbers.map((n) => ({ value: n, label: displayPhone(n) }))} />
          <SelectField label={t('studio.whatsapp')} value={o.whatsapp === undefined ? numbers[0] ?? '' : o.whatsapp} onChange={(v) => set({ whatsapp: v })}
            options={[{ value: '', label: t('studio.whatsapp_none') }, ...numbers.map((n) => ({ value: n, label: displayPhone(n) }))]} />
          <SelectField label={t('studio.cta_label')} value={o.cta} onChange={(v) => set({ cta: v })} options={CTAS.map((k) => ({ value: k, label: t(`studio.cta.${k}`) }))} />
          <T variant="xs" muted>{t('studio.contact_note')}</T>
        </Card>
        <Button kind="ghost" icon="copy-outline" title={t('studio.copy_text')} onPress={copyCaption} disabled={!preview} />
      </KeyboardAwareScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md), backgroundColor: c.tabBar, borderTopWidth: 1, borderTopColor: c.border }}>
        <Segmented value={o.format} onChange={(f) => set({ format: f as Opts['format'] })} options={(['png', 'jpeg', 'pdf'] as const).map((f) => ({ value: f, label: f.toUpperCase() }))} />
        <Row gap={space.sm}>
          <IconButton icon={o.format === 'pdf' ? 'document-outline' : 'download-outline'} label={t('studio.download', { format: o.format.toUpperCase() })} onPress={save} disabled={!!busy || !preview}
            style={{ width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: c.borderStrong }} />
          <Button style={{ flex: 1 }} kind="secondary" icon="share-social-outline" title={t('studio.share')} loading={busy === 'share'} disabled={!!busy || !preview} onPress={() => share(false)} />
          <Button style={{ flex: 1.3 }} icon="logo-whatsapp" title={t('studio.share_whatsapp')} loading={busy === 'wa'} disabled={!!busy || !preview} onPress={() => share(true)} />
        </Row>
        {busy === 'save' ? <ActivityIndicator color={c.primary} /> : null}
      </View>
    </View>
  )
}

