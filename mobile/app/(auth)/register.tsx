import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import AuthShell from '../../src/components/AuthShell'
import { Button, Row, T } from '../../src/components/ui'
import { CheckRow, FSelect, FText, Pair } from '../../src/components/forms'
import { Notice, useToast } from '../../src/components/feedback'
import { useAuth } from '../../src/context/AuthContext'
import { useTheme } from '../../src/context/ThemeContext'
import { DEFAULT_STATE, EMAIL_RE, MOBILE_RE, passwordProblem, stateOptions } from '../../src/constants/locations'
import { upload, type LocalFile } from '../../src/services/api'
import { choosePhotos } from '../../src/services/media'
import { t as tr } from '../../src/i18n'
import { space } from '../../src/theme/tokens'

const opt = z.string().optional()
const schema = () => z.object({
  full_name: z.string().trim().min(1, tr('validation.full_name_required')),
  mobile: z.string().trim().min(1, tr('validation.mobile_required')).regex(MOBILE_RE, tr('validation.invalid_mobile')),
  email: z.string().trim().min(1, tr('validation.email_required')).regex(EMAIL_RE, tr('validation.invalid_email')),
  state: z.string().min(1, tr('validation.state_required')),
  district: z.string().trim().min(1, tr('validation.district_required')),
  city: z.string().trim().min(1, tr('validation.city_required')),
  agency_name: opt,
  years_experience: z.string().optional().refine((v) => !v || (/^\d{1,2}$/.test(v) && Number(v) <= 70), tr('validation.invalid_number')),
  alt_mobile: z.string().optional().refine((v) => !v || MOBILE_RE.test(v.trim()), tr('validation.invalid_mobile')),
  office_address: opt,
  password: z.string().superRefine((v, ctx) => { const p = passwordProblem(v); if (p) ctx.addIssue({ code: 'custom', message: p }) }),
  confirm_password: z.string().min(1, tr('validation.confirm_password_required')),
  accept_terms: z.boolean().refine((v) => v, tr('validation.terms_required')),
}).refine((v) => v.password === v.confirm_password, { path: ['confirm_password'], message: tr('validation.passwords_mismatch') })
type Values = z.infer<ReturnType<typeof schema>>

/** Agent registration: one screen, same fields and rules as the web form (no RERA field). */
export default function Register() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const toast = useToast()
  const { register, refresh } = useAuth()
  const [photo, setPhoto] = useState<LocalFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { control, handleSubmit, setError: setFieldError, formState: { isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema()),
    defaultValues: { full_name: '', mobile: '', email: '', state: DEFAULT_STATE, district: '', city: '', agency_name: '', years_experience: '', alt_mobile: '', office_address: '', password: '', confirm_password: '', accept_terms: false },
  })
  const ph = (k: string) => t(`auth.register.ph.${k}`)
  const submit = handleSubmit(async (v) => {
    setError(null)
    const clean = (x?: string) => x?.trim() || null
    try {
      await register({
        full_name: v.full_name.trim(), state: v.state, district: v.district.trim(), city: v.city.trim(),
        agency_name: clean(v.agency_name), office_address: clean(v.office_address), alt_mobile: clean(v.alt_mobile), rera_number: null,
        years_experience: v.years_experience ? Number(v.years_experience) : null,
        mobile: v.mobile.trim(), email: v.email.trim(), password: v.password, confirm_password: v.confirm_password, accept_terms: true,
      })
      if (photo) { try { await upload('/agent/me/photo', { file: photo }); await refresh() } catch { /* photo is optional */ } }
      toast.success(t('auth.register.created'))
    } catch (e: any) {
      const fe = e?.fieldErrors?.() || {}
      Object.entries(fe).forEach(([k, m]) => setFieldError(k as keyof Values, { message: m as string }))
      setError(e?.message || t('errors.GENERIC'))
    }
  })
  const pick = async () => { const [f] = await choosePhotos({ square: true }); if (f) setPhoto(f) }
  return (
    <AuthShell title={t('auth.register.title')} subtitle={t('auth.register.subtitle')}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Row gap={space.md}>
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={t('common.profile_photo')}
          style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {photo ? <Image source={{ uri: photo.uri }} style={{ width: 76, height: 76 }} contentFit="cover" /> : <Ionicons name="person" size={34} color={c.primary} />}
          <View style={{ position: 'absolute', right: 2, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={13} color={c.onPrimary} />
          </View>
        </Pressable>
        <View style={{ flex: 1, gap: 6 }}>
          <T variant="label">{t('common.profile_photo')}</T>
          <Row gap={8}>
            <Button small kind="secondary" title={photo ? t('auth.register.change_photo') : t('auth.register.choose_photo')} onPress={pick} />
            {photo ? <Button small kind="ghost" title={t('auth.register.remove_photo')} onPress={() => setPhoto(null)} /> : null}
          </Row>
        </View>
      </Row>
      <FText control={control} name="full_name" label={t('fields.full_name')} required placeholder={ph('full_name')} autoComplete="name" />
      <Pair>
        <FText control={control} name="mobile" label={t('fields.mobile')} required placeholder={ph('mobile')} keyboardType="phone-pad" autoComplete="tel" />
        <FText control={control} name="email" label={t('fields.email')} required placeholder={ph('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      </Pair>
      <FSelect control={control} name="state" label={t('fields.state')} required options={stateOptions()} searchable />
      <Pair>
        <FText control={control} name="district" label={t('fields.district')} required placeholder={ph('district')} />
        <FText control={control} name="city" label={t('fields.city_mandal')} required placeholder={ph('city')} />
      </Pair>
      <Pair>
        <FText control={control} name="agency_name" label={t('fields.agency_name')} placeholder={ph('agency_name')} />
        <FText control={control} name="years_experience" label={t('fields.years_experience')} placeholder={ph('years_experience')} keyboardType="number-pad" />
      </Pair>
      <FText control={control} name="alt_mobile" label={t('fields.alt_mobile')} placeholder={ph('alt_mobile')} keyboardType="phone-pad" />
      <FText control={control} name="office_address" label={t('fields.office_address')} placeholder={ph('office_address')} multiline />
      <FText control={control} name="password" label={t('fields.password')} required secure placeholder={ph('password')} hint={t('auth.password_hint')} autoComplete="new-password" textContentType="newPassword" />
      <FText control={control} name="confirm_password" label={t('fields.confirm_password')} required secure placeholder={ph('confirm_password')} autoComplete="new-password" />
      <Controller control={control} name="accept_terms" render={({ field, fieldState }) => (
        <CheckRow label={t('auth.register.terms')} checked={!!field.value} onChange={field.onChange} error={fieldState.error?.message} />
      )} />
      <Button title={isSubmitting ? t('auth.register.creating') : t('auth.register.submit')} icon="person-add-outline" loading={isSubmitting} onPress={submit} block />
      <Row gap={6} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <T muted>{t('auth.register.have_account')}</T>
        <T weight="600" color={c.primary} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/login'))} suppressHighlighting>{t('auth.register.log_in')}</T>
      </Row>
    </AuthShell>
  )
}
