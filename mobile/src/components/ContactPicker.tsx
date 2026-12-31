import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { api } from '../services/api'
import { useDebounce } from '../hooks/data'
import { displayPhone } from '../utils/phone'
import { font, radius, space, TOUCH } from '../theme/tokens'
import { FieldFrame, Sheet, TextField } from './forms'
import { T } from './ui'

export type Contact = { id: string; name: string; mobile?: string | null; ref?: string | null }

/** Search the agent's own buyers or sellers (same endpoint the web app uses for follow-ups and Sell). */
export default function ContactPicker({ type, value, onChange, label, error, required }: { type: 'buyer' | 'seller' | 'property'; value: Contact | null; onChange: (c: Contact | null) => void; label?: string; error?: string | null; required?: boolean }) {
  const { t } = useTranslation()
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const res = useQuery({
    queryKey: ['related-search', type, dq],
    queryFn: () => api.get<{ items: any[] }>('/follow-ups/related-search', { type, q: dq || undefined, page: 1, page_size: 30 }),
    enabled: open,
  })
  return (
    <FieldFrame label={label} required={required} error={error}>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TOUCH + 4, borderRadius: radius.md, borderWidth: 1, borderColor: error ? c.danger : c.borderStrong, backgroundColor: c.inputBg, paddingHorizontal: space.md }}>
        <Ionicons name={type === 'property' ? 'business-outline' : 'person-outline'} size={18} color={c.text2} />
        <View style={{ flex: 1 }}>
          <T color={value ? c.text : c.text3} numberOfLines={1}>{value?.name || t('common.select')}</T>
          {value ? <T variant="xs" muted numberOfLines={1}>{[value.ref, value.mobile ? displayPhone(value.mobile) : null].filter(Boolean).join(' · ')}</T> : null}
        </View>
        {value ? <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityLabel={t('actions.clear')}><Ionicons name="close-circle" size={20} color={c.text3} /></Pressable> : <Ionicons name="search" size={18} color={c.text2} />}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label || t('common.select')}>
        <TextField value={q} onChangeText={setQ} placeholder={t('common.search_placeholder')} autoFocus left={<Ionicons name="search" size={18} color={c.text2} />} />
        {res.isLoading ? <ActivityIndicator color={c.primary} style={{ margin: space.lg }} /> : (
          <FlatList data={res.data?.items || []} keyExtractor={(i) => i.id} keyboardShouldPersistTaps="handled" style={{ maxHeight: 420, marginTop: space.sm }}
            ListEmptyComponent={<T muted center style={{ padding: space.lg }}>{t('mobile.no_options')}</T>}
            renderItem={({ item }) => (
              <Pressable onPress={() => { onChange({ id: item.id, name: item.name, mobile: item.mobile, ref: item.ref }); setOpen(false) }} android_ripple={{ color: c.primarySoft }}
                style={{ paddingVertical: space.md, paddingHorizontal: space.sm, borderBottomWidth: 1, borderBottomColor: c.border }}>
                <T weight={font.semibold}>{item.name}</T>
                <T variant="xs" muted>{[item.ref, item.mobile ? displayPhone(item.mobile) : null].filter(Boolean).join(' · ')}</T>
              </Pressable>
            )} />
        )}
      </Sheet>
    </FieldFrame>
  )
}
