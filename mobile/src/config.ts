/**
 * The only build-time setting: the address of the existing FastAPI backend (ends in /api/v1).
 * EXPO_PUBLIC_* values are compiled into the app and readable by anyone, so no secret ever goes here.
 */
const PRODUCTION_API = 'https://chaganti-real-estates-pgns.vercel.app/api/v1'

export const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL || PRODUCTION_API).replace(/\/+$/, '')

/** Origin of the backend, for absolute file URLs the API returns as paths. */
export const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '')
