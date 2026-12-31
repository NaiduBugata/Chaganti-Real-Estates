import { useMemo, useState, type ReactNode } from 'react'
import { FlatList, Modal, Platform, Pressable, TextInput, View, type KeyboardTypeOptions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext'
import { font, radius, space, TOUCH } from '../theme/tokens'
import { Button, Row, T } from './ui'
import { date as fmtDate, fromIst, istParts } from '../utils/format'

export type Opt = { value: string; label: string; icon?: keyof typeof Ionicons.glyphMap }

/* ---------------- field frame ---------------- */
export function FieldFrame({ label, required, error, hint, children, style }: { label?: string; required?: boolean; error?: string | null; hint?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme()
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <T variant="label">{label}{required ? <T variant="label" color={c.danger}> *</T> : null}</T> : null}
      {children}
      {error ? <T variant="xs" color={c.danger}>{error}</T> : hint ? <T variant="xs" muted>{hint}</T> : null}
    </View>
  )
}

/* ---------------- text input ---------------- */
type TextFieldProps = Omit<TextInputProps, 'style'> & { label?: string; required?: boolean; error?: string | null; hint?: string; secure?: boolean; suffix?: string; left?: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }
export function TextField({ label, required, error, hint, secure, suffix, left, right, multiline, style, keyboardType, ...rest }: TextFieldProps) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const [hidden, setHidden] = useState(true)
  const [focus, setFocus] = useState(false)
  return (
    <FieldFrame label={label} required={required} error={error} hint={hint} style={style}>
      <View style={{
        flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', minHeight: multiline ? 96 : TOUCH + 4, borderRadius: radius.md, borderWidth: 1,
        borderColor: error ? c.danger : focus ? c.primary : c.borderStrong, backgroundColor: c.inputBg, paddingHorizontal: space.md, gap: 8,
      }}>
        {left}
        <TextInput
          placeholderTextColor={c.text3} {...rest} multiline={multiline} keyboardType={keyboardType as KeyboardTypeOptions}
          secureTextEntry={secure && hidden} onFocus={(e) => { setFocus(true); rest.onFocus?.(e) }} onBlur={(e) => { setFocus(false); rest.onBlur?.(e) }}
          style={{ flex: 1, color: c.text, fontSize: font.md, paddingVertical: multiline ? space.md : 10, textAlignVertical: multiline ? 'top' : 'center', minHeight: multiline ? 96 : undefined }}
          accessibilityLabel={label}
        />
        {suffix ? <T muted variant="small">{suffix}</T> : null}
        {secure ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10} accessibilityLabel={hidden ? t('auth.show_password') : t('auth.hide_password')}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={c.text2} />
          </Pressable>
        ) : null}
        {right}
      </View>
    </FieldFrame>
  )
}

/* ---------------- select (bottom sheet) ---------------- */
export function SelectField({ label, required, error, hint, value, options, onChange, placeholder, searchable, allowClear, style, disabled }:
  { label?: string; required?: boolean; error?: string | null; hint?: string; value?: string | null; options: Opt[]; onChange: (v: string) => void; placeholder?: string; searchable?: boolean; allowClear?: boolean; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <FieldFrame label={label} required={required} error={error} hint={hint} style={style}>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: TOUCH + 4, borderRadius: radius.md, borderWidth: 1, borderColor: error ? c.danger : c.borderStrong, backgroundColor: c.inputBg, paddingHorizontal: space.md, gap: 8, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 })}>
        <T style={{ flex: 1 }} color={current ? c.text : c.text3} numberOfLines={1}>{current?.label || placeholder || t('common.select')}</T>
        <Ionicons name="chevron-down" size={18} color={c.text2} />
      </Pressable>
      <OptionSheet visible={open} title={label || t('mobile.select_option')} options={allowClear ? [{ value: '', label: t('common.none') }, ...options] : options} value={value}
        searchable={searchable ?? options.length > 8} onClose={() => setOpen(false)} onPick={(v) => { onChange(v); setOpen(false) }} />
    </FieldFrame>
  )
}

export function OptionSheet({ visible, title, options, value, onPick, onClose, searchable }: { visible: boolean; title: string; options: Opt[]; value?: string | null; onPick: (v: string) => void; onClose: () => void; searchable?: boolean }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const [q, setQ] = useState('')
  const list = useMemo(() => (q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : options), [q, options])
  return (
    <Sheet visible={visible} onClose={() => { setQ(''); onClose() }} title={title}>
      {searchable ? <TextField value={q} onChangeText={setQ} placeholder={t('mobile.search_options')} left={<Ionicons name="search" size={18} color={c.text2} />} style={{ marginBottom: space.sm }} /> : null}
      <FlatList data={list} keyExtractor={(o) => o.value || '_none'} keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.md }}
        ListEmptyComponent={<T muted center style={{ padding: space.lg }}>{t('mobile.no_options')}</T>}
        renderItem={({ item }) => {
          const on = item.value === (value ?? '')
          return (
            <Pressable onPress={() => { setQ(''); onPick(item.value) }} android_ripple={{ color: c.primarySoft }}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: TOUCH + 4, paddingHorizontal: space.sm, borderRadius: radius.sm, backgroundColor: on ? c.primarySoft : 'transparent' }}>
              <T style={{ flex: 1 }} weight={on ? font.semibold : font.regular} color={on ? c.primary : c.text}>{item.label}</T>
              {on ? <Ionicons name="checkmark" size={20} color={c.primary} /> : null}
            </Pressable>
          )
        }} />
    </Sheet>
  )
}

/** Bottom sheet modal used by pickers, menus and small forms. */
export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={onClose} accessibilityLabel={t('actions.close')} />
      <View style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: (footer ? space.md : 0) + insets.bottom, maxHeight: '88%' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: space.md }} />
        {title ? (
          <Row between style={{ marginBottom: space.md }}>
            <T variant="h3" style={{ flex: 1 }}>{title}</T>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('actions.close')}><Ionicons name="close" size={24} color={c.text2} /></Pressable>
          </Row>
        ) : null}
        {children}
        {footer ? <View style={{ marginTop: space.md }}>{footer}</View> : null}
      </View>
    </Modal>
  )
}

/* ---------------- segmented / chips / checkbox ---------------- */
export function Segmented({ options, value, onChange, style }: { options: Opt[]; value: string; onChange: (v: string) => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme()
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: radius.md, padding: 3, gap: 3 }, style]}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 40, borderRadius: radius.sm, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? c.surface : 'transparent', elevation: on ? 1 : 0 }}>
            {o.icon ? <Ionicons name={o.icon} size={17} color={on ? c.primary : c.text2} /> : null}
            <T variant="small" weight={on ? font.semibold : font.medium} color={on ? c.primary : c.text2} center numberOfLines={2}>{o.label}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Chips({ options, values, onToggle, single }: { options: Opt[]; values: string[]; onToggle: (v: string) => void; single?: boolean }) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = values.includes(o.value)
        return (
          <Pressable key={o.value} onPress={() => onToggle(o.value)} accessibilityRole={single ? 'radio' : 'checkbox'} accessibilityState={{ checked: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 38, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? c.primary : c.borderStrong, backgroundColor: on ? c.primarySoft : c.inputBg }}>
            {on ? <Ionicons name="checkmark" size={15} color={c.primary} /> : null}
            <T variant="small" weight={on ? font.semibold : font.regular} color={on ? c.primary : c.text}>{o.label}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Horizontal scrolling filter tabs with optional counts. */
export function FilterTabs({ options, value, onChange }: { options: (Opt & { count?: number })[]; value: string; onChange: (v: string) => void }) {
  const { c } = useTheme()
  return (
    <FlatList horizontal data={options} keyExtractor={(o) => o.value || '_all'} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      renderItem={({ item: o }) => {
        const on = o.value === value
        return (
          <Pressable onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? c.primary : c.border }}>
            <T variant="small" weight={font.semibold} color={on ? c.onPrimary : c.text}>{o.label}</T>
            {o.count != null ? <T variant="xs" weight={font.bold} color={on ? c.onPrimary : c.text2}>{o.count}</T> : null}
          </Pressable>
        )
      }} />
  )
}

export function CheckRow({ label, checked, onChange, error }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; error?: string | null }) {
  const { c } = useTheme()
  return (
    <View style={{ gap: 4 }}>
      <Pressable onPress={() => onChange(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: checked ? c.primary : error ? c.danger : c.borderStrong, backgroundColor: checked ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <Ionicons name="checkmark" size={16} color={c.onPrimary} /> : null}
        </View>
        <View style={{ flex: 1 }}>{typeof label === 'string' ? <T>{label}</T> : label}</View>
      </Pressable>
      {error ? <T variant="xs" color={c.danger}>{error}</T> : null}
    </View>
  )
}

/* ---------------- date & time (IST) ---------------- */
/** IST date-time picker; value and onChange use ISO strings (UTC), same as the API. */
export function DateTimeField({ label, required, error, value, onChange, mode = 'datetime', minimumNow }: { label?: string; required?: boolean; error?: string | null; value?: string | null; onChange: (iso: string) => void; mode?: 'date' | 'datetime'; minimumNow?: boolean }) {
  const { c } = useTheme()
  const { t } = useTranslation()
  const [iosOpen, setIosOpen] = useState<null | 'date' | 'time'>(null)
  const parts = value ? istParts(value) : null
  // Pickers work in the phone's own zone; convert through IST wall-clock values so the stored time is always IST.
  const asLocal = (iso?: string | null) => {
    const p = istParts(iso || new Date().toISOString())
    const [y, m, d] = p.date.split('-').map(Number); const [hh, mm] = p.time.split(':').map(Number)
    return new Date(y, m - 1, d, hh, mm)
  }
  const fromLocal = (d: Date, keep: 'date' | 'time') => {
    const cur = parts || istParts(new Date().toISOString())
    const pad = (n: number) => String(n).padStart(2, '0')
    const dateStr = keep === 'date' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : cur.date
    const timeStr = keep === 'time' ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : (mode === 'date' ? '09:00' : cur.time)
    return fromIst(dateStr, timeStr)
  }
  const open = (which: 'date' | 'time') => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: asLocal(value), mode: which, is24Hour: false, minimumDate: minimumNow && which === 'date' ? new Date() : undefined,
        onChange: (e, d) => { if (e.type === 'set' && d) onChange(fromLocal(d, which)) } })
    } else setIosOpen(which)
  }
  const box = (txt: string, icon: 'calendar-outline' | 'time-outline', which: 'date' | 'time') => (
    <Pressable onPress={() => open(which)} accessibilityRole="button" accessibilityLabel={which === 'date' ? t('mobile.pick_date') : t('mobile.pick_time')}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TOUCH + 4, borderRadius: radius.md, borderWidth: 1, borderColor: error ? c.danger : c.borderStrong, backgroundColor: c.inputBg, paddingHorizontal: space.md }}>
      <Ionicons name={icon} size={18} color={c.text2} />
      <T color={txt ? c.text : c.text3} numberOfLines={1}>{txt || (which === 'date' ? t('mobile.pick_date') : t('mobile.pick_time'))}</T>
    </Pressable>
  )
  const timeText = parts ? (() => { const [h, m] = parts.time.split(':').map(Number); return `${String(((h + 11) % 12) + 1).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` })() : ''
  return (
    <FieldFrame label={label} required={required} error={error}>
      <Row gap={space.sm}>
        {box(value ? fmtDate(value) : '', 'calendar-outline', 'date')}
        {mode === 'datetime' ? box(timeText, 'time-outline', 'time') : null}
      </Row>
      {Platform.OS === 'ios' && iosOpen ? (
        <Sheet visible onClose={() => setIosOpen(null)} footer={<Button title={t('actions.done')} onPress={() => setIosOpen(null)} />}>
          <DateTimePicker value={asLocal(value)} mode={iosOpen} display="spinner" minimumDate={minimumNow && iosOpen === 'date' ? new Date() : undefined}
            onChange={(_, d) => { if (d) onChange(fromLocal(d, iosOpen)) }} />
        </Sheet>
      ) : null}
    </FieldFrame>
  )
}

/* ---------------- react-hook-form bindings ---------------- */
type Bind<F extends FieldValues> = { control: Control<F>; name: Path<F>; rules?: any }
export function FText<F extends FieldValues>({ control, name, rules, ...rest }: Bind<F> & Omit<TextFieldProps, 'value' | 'onChangeText' | 'error'>) {
  return <Controller control={control} name={name} rules={rules} render={({ field, fieldState }) => (
    <TextField {...rest} value={field.value == null ? '' : String(field.value)} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
  )} />
}
export function FSelect<F extends FieldValues>({ control, name, rules, ...rest }: Bind<F> & Omit<Parameters<typeof SelectField>[0], 'value' | 'onChange' | 'error'>) {
  return <Controller control={control} name={name} rules={rules} render={({ field, fieldState }) => (
    <SelectField {...rest} value={field.value ?? ''} onChange={field.onChange} error={fieldState.error?.message} />
  )} />
}

/** Section heading inside a long form. */
export function FormSection({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const { c } = useTheme()
  return (
    <View style={{ backgroundColor: c.glass, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: space.lg, gap: space.md }}>
      <Row between><T variant="h3" style={{ flex: 1 }}>{title}</T>{right}</Row>
      {children}
    </View>
  )
}

/** Two fields side by side on wider phones, stacked on narrow ones. */
export function Pair({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>{Array.isArray(children) ? children.map((ch, i) => <View key={i} style={{ flexGrow: 1, flexBasis: 140 }}>{ch}</View>) : children}</View>
}

/** Optional filter select ("Any" clears it). */
export function FSelectPlain({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Opt[] }) {
  const { t } = useTranslation()
  return <SelectField label={label} value={value} onChange={onChange} placeholder={t('common.any')} options={[{ value: '', label: t('common.any') }, ...options]} />
}
