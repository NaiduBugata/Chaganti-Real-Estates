import { Image } from 'expo-image'
import { Directory, Paths } from 'expo-file-system'

/**
 * Removes everything this agent left on the device: cached images, downloaded documents and generated adverts.
 * Called on sign-out, on an expired session and before another account signs in.
 */
export function clearDiskCache() {
  Image.clearMemoryCache().catch(() => {})
  Image.clearDiskCache().catch(() => {})
  try {
    const dir = new Directory(Paths.cache)
    for (const item of dir.list()) {
      try { item.delete() } catch { /* in use */ }
    }
  } catch { /* nothing cached */ }
}
