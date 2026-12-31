import * as SecureStore from 'expo-secure-store'

/**
 * The login session issued by the backend for this device: an opaque token (the server keeps only its hash)
 * and the CSRF value it pairs with. Kept in the OS keychain / keystore, never in plain storage.
 * Passwords are never stored.
 */
export type Session = { token: string; csrf_token: string }

const KEY = 'cre.session.v1'
let cached: Session | null | undefined

export async function loadSession(): Promise<Session | null> {
  if (cached !== undefined) return cached
  try {
    const raw = await SecureStore.getItemAsync(KEY)
    const s = raw ? (JSON.parse(raw) as Session) : null
    cached = s?.token && s?.csrf_token ? s : null
  } catch {
    cached = null
  }
  return cached
}

export async function saveSession(s: Session): Promise<void> {
  cached = s
  await SecureStore.setItemAsync(KEY, JSON.stringify(s), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY })
}

export async function clearSession(): Promise<void> {
  cached = null
  try { await SecureStore.deleteItemAsync(KEY) } catch { /* nothing stored */ }
}

/** Synchronous read of the session loaded at start-up (null before loadSession resolves). */
export const currentSession = (): Session | null => cached ?? null
