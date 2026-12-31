import { useState } from 'react'
import { Alert, FlatList, Modal, Pressable, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../context/ThemeContext'
import { Badge, Button, Card, IconButton, ListRow, Row, SectionTitle, T } from '../../components/ui'
import { useToast } from '../../components/feedback'
import { api, authedImage, downloadToCache, upload, type LocalFile } from '../../services/api'
import { choosePhotos, pickDocument, shareFile } from '../../services/media'
import { bytes, date } from '../../utils/format'
import { radius, space } from '../../theme/tokens'

const MAX_PHOTOS = 20
const MB = 1024 * 1024

/** Full-screen swipeable photo viewer. */
export function PhotoViewer({ items, index, onClose }: { items: any[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions()
  if (index == null) return null
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <FlatList data={items} horizontal pagingEnabled initialScrollIndex={index} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(m) => m.id} showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => <Image source={authedImage(item.url)} style={{ width, height }} contentFit="contain" />} />
        <Pressable onPress={onClose} hitSlop={12} style={{ position: 'absolute', top: 48, right: 18, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 22, padding: 8 }}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  )
}

/** Photos, the house location photo and documents of a property, using the same media endpoints as the web app. */
export default function MediaSection({ propertyId, category, media, onChanged }: { propertyId: string; category: string; media: any[]; onChanged: () => void }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [viewer, setViewer] = useState<number | null>(null)
  const photos = media.filter((m) => m.kind === 'photo')
  const docs = media.filter((m) => m.kind === 'document')
  const loc = media.find((m) => m.kind === 'location_photo')

  const send = async (kind: string, files: LocalFile[], limitMb: number) => {
    const ok = files.filter((f) => !f.size || f.size <= limitMb * MB)
    if (ok.length < files.length) toast.error(t('mobile.file_too_large'))
    if (!ok.length) return
    setBusy(kind)
    try {
      for (const f of ok) await upload(`/properties/${propertyId}/media`, { files: f }, { kind })
      onChanged()
    } catch (e) { toast.error(e) } finally { setBusy(null) }
  }
  const addPhotos = async () => send('photo', await choosePhotos({ multiple: true, limit: MAX_PHOTOS - photos.length }), 10)
  const addLoc = async () => send('location_photo', await choosePhotos({}), 10)
  const addDocs = async () => send('document', await pickDocument(['application/pdf', 'image/jpeg', 'image/png'], true), 25)
  const setCover = async (m: any) => {
    try { await api.patch(`/properties/${propertyId}/media/${m.id}`, { is_primary: true }); toast.success(t('media.primary_updated')); onChanged() } catch (e) { toast.error(e) }
  }
  const remove = (m: any) => Alert.alert(t('media.remove_file'), t('media.remove_confirm', { name: m.filename }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('media.remove'), style: 'destructive', onPress: async () => { try { await api.del(`/properties/${propertyId}/media/${m.id}`); toast.success(t('media.removed')); onChanged() } catch (e) { toast.error(e) } } },
  ])
  const openDoc = async (d: any) => {
    setBusy(`doc-${d.id}`)
    try {
      const f = await downloadToCache(`${d.url}?download=true`, d.filename)
      await shareFile(f.uri, d.content_type, d.filename)
    } catch (e) { toast.error(e) } finally { setBusy(null) }
  }
  const photoMenu = (m: any) => Alert.alert(m.filename || t('media.photos'), undefined, [
    ...(!m.is_primary ? [{ text: t('media.set_cover'), onPress: () => setCover(m) }] : []),
    { text: t('media.remove'), style: 'destructive' as const, onPress: () => remove(m) },
    { text: t('actions.cancel'), style: 'cancel' as const },
  ])

  return (
    <>
      <Card style={{ gap: space.md }}>
        <SectionTitle icon="images-outline" title={`${t('media.photos')} (${photos.length}/${MAX_PHOTOS})`}
          action={<Button small kind="secondary" icon="add" title={t('media.add_photos')} onPress={addPhotos} loading={busy === 'photo'} disabled={photos.length >= MAX_PHOTOS} />} />
        {photos.length ? (
          <FlatList horizontal data={photos} keyExtractor={(m) => m.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}
            renderItem={({ item, index }) => (
              <Pressable onPress={() => setViewer(index)} onLongPress={() => photoMenu(item)} accessibilityLabel={item.filename}>
                <Image source={authedImage(item.url)} style={{ width: 120, height: 96, borderRadius: radius.md, backgroundColor: c.surface2 }} contentFit="cover" transition={120} />
                <View style={{ position: 'absolute', top: 6, left: 6 }}>{item.is_primary ? <Badge label={t('media.cover')} tone="success" /> : null}</View>
                <Pressable onPress={() => photoMenu(item)} hitSlop={8} style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 14, padding: 4 }}>
                  <Ionicons name="ellipsis-horizontal" size={16} color="#fff" />
                </Pressable>
              </Pressable>
            )} />
        ) : <T variant="small" muted>{t('media.no_photos')}</T>}
        <T variant="xs" muted>{t('media.photos_hint')}</T>
      </Card>

      {category === 'house_villa' ? (
        <Card style={{ gap: space.md }}>
          <SectionTitle icon="location-outline" title={t('media.location_photo')}
            action={<Button small kind="secondary" icon="camera-outline" title={loc ? t('media.replace') : t('actions.add')} onPress={addLoc} loading={busy === 'location_photo'} />} />
          {loc ? (
            <Row gap={space.md}>
              <Image source={authedImage(loc.url)} style={{ width: 120, height: 96, borderRadius: radius.md }} contentFit="cover" />
              <IconButton icon="trash-outline" color={c.danger} label={t('media.remove')} onPress={() => remove(loc)} />
            </Row>
          ) : <T variant="xs" muted>{t('media.location_photo_hint')}</T>}
        </Card>
      ) : null}

      <Card style={{ gap: space.xs }}>
        <SectionTitle icon="document-text-outline" title={`${t('media.documents')} (${docs.length})`}
          action={<Button small kind="secondary" icon="cloud-upload-outline" title={t('media.add_documents')} onPress={addDocs} loading={busy === 'document'} />} />
        {docs.map((d) => (
          <ListRow key={d.id} icon="document-outline" title={d.filename} subtitle={`${bytes(d.size)} · ${date(d.created_at)}`} onPress={() => openDoc(d)}
            right={<IconButton icon="trash-outline" color={c.danger} label={t('actions.delete')} onPress={() => remove(d)} />} />
        ))}
        {!docs.length ? <T variant="xs" muted>{t('media.document_hint')}</T> : null}
      </Card>
      <PhotoViewer items={photos} index={viewer} onClose={() => setViewer(null)} />
    </>
  )
}
