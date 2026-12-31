import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useFocusEffect, usePreventRemove } from 'expo-router'
import { t } from '../i18n'
import { useInfiniteQuery, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { api } from '../services/api'

export function useDebounce<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id) }, [value, ms])
  return v
}

type Page<T> = { items: T[]; total: number; page: number; pages: number; [k: string]: any }

/**
 * Paged list from an existing endpoint ({ items, total, page, pages }), loading the next page as the agent scrolls.
 * Refetches when the screen comes back into view, so changes made elsewhere (or on the web) show up.
 */
export function usePagedList<T = any>(key: QueryKey, path: string, query: Record<string, any> = {}, pageSize = 20) {
  const q = useInfiniteQuery({
    queryKey: [...key, query],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => api.get<Page<T>>(path, { ...query, page: pageParam, page_size: pageSize }, { signal }),
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  })
  useRefetchOnFocus(q.refetch)
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const first = q.data?.pages[0]
  return { ...q, items, total: first?.total ?? 0, first }
}

/** One record or summary; refetches on focus. */
export function useRecord<T = any>(key: QueryKey, path: string | null, query?: Record<string, any>) {
  const q = useQuery({ queryKey: [...key, query], queryFn: ({ signal }) => api.get<T>(path!, query, { signal }), enabled: !!path })
  useRefetchOnFocus(q.refetch, !!path)
  return q
}

/** Refetch whenever the screen regains focus (skipping the very first focus, which already loads). */
export function useRefetchOnFocus(refetch: () => unknown, enabled = true) {
  const [first, setFirst] = useState(true)
  useFocusEffect(useCallback(() => {
    if (first) { setFirst(false); return }
    if (enabled) refetch()
  }, [enabled])) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Invalidate cached data after a change, so every screen shows the new state. */
export function useInvalidate() {
  const qc = useQueryClient()
  return useCallback((...groups: string[]) => Promise.all(groups.map((g) => qc.invalidateQueries({ queryKey: [g] }))), [qc])
}

/**
 * Ask before leaving a form with unsaved changes (Android back, swipe back or the header back button).
 * Asks once per attempt. "Discard" uses `repeat()`, which turns the guard off before re-running the blocked
 * navigation; dispatching the action directly while the guard is still on would be blocked again and show the
 * same dialog in a loop. Call the returned `allowLeave()` right before navigating after a successful save.
 */
export function useUnsavedGuard(dirty: boolean) {
  const asking = useRef(false)
  const allowLeave = usePreventRemove(dirty, ({ repeat }) => {
    if (asking.current) return
    asking.current = true
    Alert.alert(t('mobile.unsaved_title'), t('mobile.unsaved_text'), [
      { text: t('mobile.keep_editing'), style: 'cancel', onPress: () => { asking.current = false } },
      { text: t('mobile.discard'), style: 'destructive', onPress: () => { asking.current = false; repeat() } },
    ], { cancelable: true, onDismiss: () => { asking.current = false } })
  })
  return allowLeave as () => void
}
