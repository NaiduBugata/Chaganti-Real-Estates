import { useState } from 'react'
import { View } from 'react-native'
import { Link, router } from 'expo-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import AuthShell from '../../src/components/AuthShell'
import { Button, Row, T } from '../../src/components/ui'
import { FText } from '../../src/components/forms'
import { Notice } from '../../src/components/feedback'
import { useAuth } from '../../src/context/AuthContext'
import { useTheme } from '../../src/context/ThemeContext'
import { t as tr } from '../../src/i18n'

const schema = () => z.object({
  identifier: z.string().trim().min(1, tr('auth.login.identifier_required')),
  password: z.string().min(1, tr('auth.login.password_required')),
})
type Values = z.infer<ReturnType<typeof schema>>

/** Sign in with the same mobile/email and password as the web app. */
export default function Login() {
  const { t } = useTranslation()
  const { c } = useTheme()
  const { login, suspended } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema()), defaultValues: { identifier: '', password: '' } })
  const submit = handleSubmit(async (v) => {
    setError(null)
    try {
      await login(v.identifier.trim(), v.password)
    } catch (e: any) {
      setError(e?.code === 'INVALID_CREDENTIALS' ? t('auth.login.invalid') : e?.code === 'ACCOUNT_SUSPENDED' ? t('auth.login.suspended') : e?.message)
    }
  })
  return (
    <AuthShell title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
      {suspended ? <Notice tone="danger">{t('auth.login.suspended')}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <FText control={control} name="identifier" label={t('auth.login.identifier')} autoCapitalize="none" autoComplete="username" textContentType="username" keyboardType="email-address" returnKeyType="next" />
      <FText control={control} name="password" label={t('fields.password')} secure autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={() => { submit() }} />
      <View style={{ alignItems: 'flex-end', marginTop: -6 }}>
        <Link href="/(auth)/forgot" asChild><T variant="small" weight="600" color={c.primary} suppressHighlighting>{t('auth.login.forgot')}</T></Link>
      </View>
      <Button title={t('auth.login.submit')} icon="log-in-outline" loading={isSubmitting} onPress={submit} block />
      <Row gap={6} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <T muted>{t('auth.login.new_agent')}</T>
        <T weight="600" color={c.primary} onPress={() => router.push('/(auth)/register')} suppressHighlighting>{t('auth.login.create_account')}</T>
      </Row>
    </AuthShell>
  )
}
