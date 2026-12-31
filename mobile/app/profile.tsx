import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Avatar, Button, Card, Field, Fields, Row, SectionTitle, StatusBadge, T } from '../src/components/ui'
import { FSelect, FText, FormSection } from '../src/components/forms'
import { ErrorState, Loading, Notice, Screen, useToast } from '../src/components/feedback'
import { useAuth } from '../src/context/AuthContext'
import { useTheme } from '../src/context/ThemeContext'
import { useUnsavedGuard } from '../src/hooks/data'
import { FloatingCalculator } from '../src/features/calculator/CalculatorContext'
import { api, authHeaders, fileUrl, upload } from '../src/services/api'
import { choosePhotos } from '../src/services/media'
import { EMAIL_RE, MOBILE_RE, stateLabel, stateOptions } from '../src/constants/locations'
import { displayPhone } from '../src/utils/phone'
import { date, dateTime } from '../src/utils/format'
import { enumLabel } from '../src/i18n'
import { space } from '../src/theme/tokens'

const PROFILE_FIELDS = ['agency_name', 'office_address', 'state', 'district', 'city', 'alt_mobile', 'years_experience', 'rera_number'] as const

/** My Profile (same /agent/me record as the web). ?edit=1 shows the business and identity forms. */
export default function Profile() {
  const { edit } = useLocalSearchParams<{ edit?: string }>()
  const editing = edit === '1'
  const { t } = useTranslation()
  const { c } = useTheme()
  const { setUser } = useAuth()
  const toast = useToast()
  const q = useQuery({ queryKey: ['agent-me'], queryFn: () => api.get<any>('/agent/me') })
  const [busyPhoto, setBusyPhoto] = useState(false)
  const pf = useForm<any>()
  const idf = useForm<any>()
  const data = q.data
  useEffect(() => {
    if (!data) return
    pf.reset({ ...Object.fromEntries(PROFILE_FIELDS.map((k) => [k, data.profile[k] == null ? '' : String(data.profile[k])])), display_name_te: data.user.display_name_te || '' })
    idf.reset({ full_name: data.user.full_name, mobile: data.user.mobile, email: data.user.email, current_password: '' })
    setUser(data.user)
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  useUnsavedGuard(editing && (pf.formState.isDirty || idf.formState.isDirty) && !pf.formState.isSubmitting && !idf.formState.isSubmitting)
  if (q.isLoading) return <Loading />
  if (q.error || !data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const { user, profile, identity_change: ic } = data
  const apply = (d: any) => { q.refetch(); if (d?.user) setUser(d.user) }

  const changePhoto = async () => {
    const files = await choosePhotos({ square: true })
    if (!files.length) return
    setBusyPhoto(true)
    try { apply(await upload('/agent/me/photo', { file: files[0] })); toast.success(t('profile.photo_updated')) } catch (e: any) { toast.error(e.message) } finally { setBusyPhoto(false) }
  }
  const removePhoto = () => Alert.alert(t('profile.remove_photo'), undefined, [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('profile.remove_photo'), style: 'destructive', onPress: async () => { try { apply(await api.del('/agent/me/photo')); toast.success(t('profile.photo_removed')) } catch (e: any) { toast.error(e.message) } } },
  ])
  const serverErrors = (e: any, form: any, keys: string[]) => {
    let general = ''
    for (const [k, m] of Object.entries(e?.fieldErrors?.() || {})) { if (keys.includes(k)) form.setError(k, { message: m as string }); else general ||= m as string }
    return general || (Object.keys(e?.fieldErrors?.() || {}).length ? '' : e?.message)
  }
  const saveProfile = pf.handleSubmit(async (v) => {
    const body: any = Object.fromEntries(PROFILE_FIELDS.map((k) => [k, typeof v[k] === 'string' ? v[k].trim() || null : v[k] ?? null]))
    body.years_experience = v.years_experience === '' || v.years_experience == null ? null : Number(v.years_experience)
    body.display_name_te = (v.display_name_te || '').trim() || null
    try { apply(await api.patch('/agent/me', body)); pf.reset(v); toast.success(t('profile.saved')) } catch (e: any) { toast.error(serverErrors(e, pf, [...PROFILE_FIELDS, 'display_name_te']) || t('validation.check_fields')) }
  })
  const requestIdentity = idf.handleSubmit(async (v) => {
    try {
      apply(await api.post('/agent/me/identity-change', { full_name: v.full_name.trim(), mobile: v.mobile.trim(), email: v.email.trim(), current_password: v.current_password }))
      idf.reset({ ...v, current_password: '' })
      toast.success(t('profile.identity_submitted'))
    } catch (e: any) { toast.error(serverErrors(e, idf, ['full_name', 'mobile', 'email', 'current_password']) || t('errors.ACTION_FAILED')) }
  })
  const cancelIdentity = async () => { try { apply(await api.del('/agent/me/identity-change')); toast.info(t('profile.request_cancelled')) } catch (e: any) { toast.error(e.message) } }

  const hero = (
    <Card style={{ gap: space.md }}>
      <Row gap={space.md}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel={t('profile.change_photo')}>
          <Avatar name={user.full_name} uri={user.photo_url ? fileUrl(user.photo_url) : null} headers={authHeaders(false)} size={76} />
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.surface }}>
            {busyPhoto ? <ActivityIndicator size="small" color={c.onPrimary} /> : <Ionicons name="camera" size={14} color={c.onPrimary} />}
          </View>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T variant="h3">{user.full_name}</T>
          {user.display_name_te ? <T variant="small">{user.display_name_te}</T> : null}
          <T variant="small" muted>{displayPhone(user.mobile)}</T>
          {user.email ? <T variant="small" muted numberOfLines={1}>{user.email}</T> : null}
          {user.photo_url ? <T variant="xs" color={c.danger} onPress={removePhoto}>{t('profile.remove_photo')}</T> : null}
        </View>
      </Row>
      <Fields>
        <Field label={t('profile.facts.status')} value={<StatusBadge status={user.status} label={t(`admin.account_status.${user.status}`)} />} />
        <Field label={t('profile.facts.agent_id')} value={user.agent_ref} mono />
        <Field wide label={t('profile.facts.verification')} value={user.email_verified ? t('profile.verified') : t('profile.facts.admin_verified')} />
      </Fields>
    </Card>
  )

  if (!editing) {
    return (
      <View style={{ flex: 1 }}>
        <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
          {hero}
          <Card style={{ gap: space.md }}>
            <SectionTitle icon="business-outline" title={t('profile.business')} action={<Button small kind="secondary" icon="create-outline" title={t('nav.edit_profile')} onPress={() => router.setParams({ edit: '1' })} />} />
            <Fields>
              <Field label={t('fields.agency_name')} value={profile.agency_name || '—'} />
              <Field label={t('fields.alt_contact')} value={profile.alt_mobile ? displayPhone(profile.alt_mobile) : '—'} />
              <Field label={t('fields.years_experience')} value={profile.years_experience ?? '—'} />
              <Field label={t('fields.state')} value={stateLabel(profile.state) || '—'} />
              <Field label={t('fields.district')} value={profile.district || '—'} />
              <Field label={t('fields.city_mandal')} value={profile.city || '—'} />
              {profile.rera_number ? <Field label={t('fields.rera')} value={profile.rera_number} /> : null}
              <Field label={t('profile.member_since')} value={user.created_at ? date(user.created_at) : '—'} />
              <Field wide label={t('fields.office_address')} value={profile.office_address || '—'} />
            </Fields>
          </Card>
        </Screen>
        <FloatingCalculator />
      </View>
    )
  }

  const MOBILE_OPT = { validate: (x: string) => !x || MOBILE_RE.test(x.trim()) || t('validation.invalid_mobile') }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView bottomOffset={40} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 120 }}>
        {hero}
        <FormSection title={t('profile.business')}>
          <T variant="xs" muted>{t('profile.business_hint')}</T>
          <FText control={pf.control} name="agency_name" label={t('fields.agency_name')} />
          <FText control={pf.control} name="alt_mobile" label={t('fields.alt_contact')} keyboardType="phone-pad" rules={MOBILE_OPT} />
          <FText control={pf.control} name="years_experience" label={t('fields.years_experience')} keyboardType="number-pad" />
          <FSelect control={pf.control} name="state" label={t('fields.state')} options={stateOptions()} searchable />
          <FText control={pf.control} name="district" label={t('fields.district')} />
          <FText control={pf.control} name="city" label={t('fields.city_mandal')} />
          <FText control={pf.control} name="office_address" label={t('fields.office_address')} multiline />
          <FText control={pf.control} name="display_name_te" label={t('profile.telugu_name_label')} hint={t('profile.telugu_name_hint')} maxLength={120} />
          <Button icon="save-outline" title={t('profile.save')} loading={pf.formState.isSubmitting} onPress={saveProfile} />
        </FormSection>
        <FormSection title={t('profile.identity')}>
          <T variant="xs" muted>{t('profile.identity_hint')}</T>
          {ic ? (
            <Notice tone={ic.status === 'pending' ? 'info' : ic.status === 'approved' ? 'success' : 'danger'}>
              <T variant="small" weight="600">{t('profile.identity_change_status', { status: enumLabel('status', ic.status) })} · {t('profile.requested_at', { date: dateTime(ic.requested_at) })}</T>
              <T variant="xs">{Object.entries(ic.requested || {}).map(([k, v]) => `${t(`fields.${k}`)}: ${v}`).join(' · ')}</T>
              {ic.remarks ? <T variant="xs">{t('plans.remarks_line', { text: ic.remarks })}</T> : null}
              {ic.status === 'pending' ? <Button small kind="secondary" title={t('profile.cancel_request')} onPress={cancelIdentity} style={{ alignSelf: 'flex-start', marginTop: 6 }} /> : null}
            </Notice>
          ) : null}
          <FText control={idf.control} name="full_name" label={t('fields.full_name')} required rules={{ required: t('validation.required'), minLength: { value: 2, message: t('validation.string_too_short', { min_length: 2 }) } }} />
          <FText control={idf.control} name="mobile" label={t('fields.mobile')} required keyboardType="phone-pad" rules={{ required: t('validation.required'), validate: (x: string) => MOBILE_RE.test(String(x || '').trim()) || t('validation.invalid_mobile') }} />
          <FText control={idf.control} name="email" label={t('fields.email')} required keyboardType="email-address" autoCapitalize="none" rules={{ required: t('validation.required'), validate: (x: string) => EMAIL_RE.test(String(x || '').trim()) || t('validation.invalid_email') }} />
          <FText control={idf.control} name="current_password" label={t('fields.current_password')} required secure rules={{ required: t('validation.password_confirm_required') }} />
          <Button kind="secondary" title={t('profile.request_identity')} disabled={ic?.status === 'pending'} loading={idf.formState.isSubmitting} onPress={requestIdentity} />
        </FormSection>
      </KeyboardAwareScrollView>
      <FloatingCalculator />
    </View>
  )
}
