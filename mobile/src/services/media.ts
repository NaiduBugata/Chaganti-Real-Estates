import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as DocumentPicker from 'expo-document-picker'
import * as Sharing from 'expo-sharing'
import * as MediaLibrary from 'expo-media-library'
import { File, Paths } from 'expo-file-system'
import { t } from '../i18n'
import type { LocalFile } from './api'

/**
 * Camera, gallery and document access. Each permission is asked only when the agent taps the action, and a refusal
 * just shows a short message (the rest of the app keeps working).
 */
const denied = () => Alert.alert(t('mobile.permission_denied'), undefined, [
  { text: t('actions.cancel'), style: 'cancel' },
  { text: t('nav.settings'), onPress: () => Linking.openSettings().catch(() => {}) },
])

const toLocal = (a: ImagePicker.ImagePickerAsset, i: number): LocalFile => ({
  uri: a.uri,
  name: a.fileName || `photo-${Date.now()}-${i}.jpg`,
  type: a.mimeType || 'image/jpeg',
  size: a.fileSize ?? null,
})

// Photos are resized by quality to keep uploads small on mobile data (same goal as the web app's compression).
const PICK_OPTS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.72, exif: false }

export async function takePhoto(opts: { square?: boolean } = {}): Promise<LocalFile[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync()
  if (!perm.granted) { denied(); return [] }
  const res = await ImagePicker.launchCameraAsync({ ...PICK_OPTS, allowsEditing: !!opts.square, aspect: opts.square ? [1, 1] : undefined })
  return res.canceled ? [] : res.assets.map(toLocal)
}

export async function pickPhotos(opts: { multiple?: boolean; square?: boolean; limit?: number } = {}): Promise<LocalFile[]> {
  // The system photo picker on Android 13+ and iOS needs no storage permission.
  const res = await ImagePicker.launchImageLibraryAsync({
    ...PICK_OPTS, allowsMultipleSelection: !!opts.multiple, selectionLimit: opts.limit ?? (opts.multiple ? 20 : 1),
    allowsEditing: !opts.multiple && !!opts.square, aspect: opts.square ? [1, 1] : undefined,
  })
  return res.canceled ? [] : res.assets.map(toLocal)
}

/** Ask camera or gallery, then return the chosen photos. */
export function choosePhotos(opts: { multiple?: boolean; square?: boolean; limit?: number } = {}): Promise<LocalFile[]> {
  return new Promise((resolve) => {
    const camera = () => takePhoto(opts).then(resolve)
    const gallery = () => pickPhotos(opts).then(resolve)
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [t('mobile.take_photo'), t('mobile.choose_gallery'), t('actions.cancel')], cancelButtonIndex: 2 },
        (i) => (i === 0 ? camera() : i === 1 ? gallery() : resolve([])))
    } else {
      Alert.alert(t('mobile.add_photos'), undefined, [
        { text: t('mobile.take_photo'), onPress: camera },
        { text: t('mobile.choose_gallery'), onPress: gallery },
        { text: t('actions.cancel'), style: 'cancel', onPress: () => resolve([]) },
      ], { cancelable: true, onDismiss: () => resolve([]) })
    }
  })
}

export async function pickDocument(types: string[] = ['application/pdf', 'image/jpeg', 'image/png'], multiple = false): Promise<LocalFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: types, multiple, copyToCacheDirectory: true })
  if (res.canceled) return []
  return res.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType || 'application/octet-stream', size: a.size ?? null }))
}

/** Open the native share sheet for a file already on the device. */
export async function shareFile(uri: string, mimeType?: string, title?: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error(t('mobile.share_failed'))
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: title, UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : undefined })
}

/** Save an image to the phone's gallery (asks for "add photos" permission only). */
export async function saveToGallery(uri: string): Promise<boolean> {
  const perm = await MediaLibrary.requestPermissionsAsync(true)
  if (!perm.granted) { denied(); return false }
  await MediaLibrary.saveToLibraryAsync(uri)
  return true
}

/** Write a data: URL (from the advert engine) to a cache file and return its uri. */
export function dataUrlToFile(dataUrl: string, name: string): string {
  const [head, body] = dataUrl.split(',')
  const isB64 = /;base64$/.test(head)
  const f = new File(Paths.cache, `${Date.now()}-${name.replace(/[^\w.\-]+/g, '_')}`)
  f.create({ overwrite: true })
  if (isB64) {
    const bin = globalThis.atob(body)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
    f.write(bytes)
  } else f.write(decodeURIComponent(body))
  return f.uri
}

/** Download a private file with the agent's login and open the share sheet (open in a viewer, save, or send). */
export async function openRemoteFile(pathOrUrl: string, filename: string, mimeType?: string) {
  const { downloadToCache } = await import('./api')
  const f = await downloadToCache(pathOrUrl, filename)
  await shareFile(f.uri, mimeType, filename)
}
