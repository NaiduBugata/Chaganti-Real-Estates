import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import '../src/i18n'
import { ThemeProvider, useTheme } from '../src/context/ThemeContext'
import { AuthProvider, useAuth } from '../src/context/AuthContext'
import { MetaProvider } from '../src/context/MetaContext'
import { ToastProvider } from '../src/components/feedback'
import { CalculatorProvider } from '../src/features/calculator/CalculatorContext'
import UpdateChecker from '../src/features/update/UpdateChecker'
import NotificationsBridge from '../src/features/notifications/NotificationsBridge'
import AppTour from '../src/features/tour/AppTour'
import { OnboardingProvider, useOnboarding } from '../src/features/onboarding/state'
import '../src/features/notifications/native'  // defines the background task at start-up

SplashScreen.preventAutoHideAsync().catch(() => {})

// Reads are retried on network trouble; changes (create, sell, delete) never retry on their own, so a slow network
// can never create a record twice.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 10 * 60_000, retry: (n, e: any) => n < 2 && (!e?.status || e.status >= 500), refetchOnReconnect: true },
    mutations: { retry: false },
  },
})

// Refetch when the app comes back to the foreground.
focusManager.setEventListener((handle) => {
  const sub = AppState.addEventListener('change', (s) => { if (Platform.OS !== 'web') handle(s === 'active') })
  return () => sub.remove()
})
onlineManager.setOnline(true)

function RootNav() {
  const { user } = useAuth()
  return <OnboardingProvider signedIn={!!user}><RootStack /></OnboardingProvider>
}

function RootStack() {
  const { user, loading } = useAuth()
  const { done: onboarded } = useOnboarding()
  const { c, scheme } = useTheme()
  const { t } = useTranslation()
  const ready = !loading && onboarded !== null
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}) }, [ready])
  if (!ready) return null
  const signedIn = !!user
  const approved = signedIn && user?.status === 'approved'
  const needsLanguage = signedIn && !user?.preferences?.language_selected
  const header = { headerStyle: { backgroundColor: c.background }, headerTintColor: c.text, headerTitleStyle: { fontWeight: '700' as const }, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ ...header, animation: 'slide_from_right' }}>
        <Stack.Protected guard={!signedIn && !onboarded}>
          <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn && !!onboarded}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && (!approved || needsLanguage)}>
          <Stack.Screen name="pending" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={approved && !needsLanguage}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="properties/new" options={{ title: t('home.add_property') }} />
          <Stack.Screen name="properties/[id]/index" options={{ title: t('nav.properties') }} />
          <Stack.Screen name="properties/[id]/edit" options={{ title: t('actions.edit') }} />
          <Stack.Screen name="sellers/index" options={{ title: t('nav.sellers') }} />
          <Stack.Screen name="sellers/new" options={{ title: t('actions.add_seller') }} />
          <Stack.Screen name="sellers/[id]/index" options={{ title: t('nav.sellers') }} />
          <Stack.Screen name="sellers/[id]/edit" options={{ title: t('actions.edit') }} />
          <Stack.Screen name="buyers/new" options={{ title: t('actions.add_buyer') }} />
          <Stack.Screen name="buyers/[id]/index" options={{ title: t('nav.buyers') }} />
          <Stack.Screen name="buyers/[id]/edit" options={{ title: t('actions.edit') }} />
          <Stack.Screen name="buyers/[id]/matches" options={{ title: t('mobile.matches') }} />
          <Stack.Screen name="plans/index" options={{ title: t('locker.my_plans') }} />
          <Stack.Screen name="plans/new" options={{ title: t('locker.upload_plan') }} />
          <Stack.Screen name="plans/[id]" options={{ title: t('nav.plans') }} />
          <Stack.Screen name="plans/catalogue" options={{ title: t('locker.approved_plans') }} />
          <Stack.Screen name="plans/requests" options={{ title: t('locker.plan_requests') }} />
          <Stack.Screen name="share/index" options={{ title: t('home.share_property') }} />
          <Stack.Screen name="share/[id]" options={{ title: t('locker.ads') }} />
          <Stack.Screen name="share/buyers" options={{ title: t('locker.share_buyers') }} />
          <Stack.Screen name="follow-ups/index" options={{ title: t('nav.followups') }} />
          <Stack.Screen name="follow-ups/new" options={{ title: t('home.add_followup') }} />
          <Stack.Screen name="follow-ups/[id]" options={{ title: t('nav.followups') }} />
          <Stack.Screen name="deals/index" options={{ title: t('nav.deals') }} />
          <Stack.Screen name="deals/[id]" options={{ title: t('nav.deals') }} />
          <Stack.Screen name="notifications" options={{ title: t('nav.notifications') }} />
          <Stack.Screen name="dashboard" options={{ title: t('nav.dashboard') }} />
          <Stack.Screen name="profile" options={{ title: t('nav.my_profile') }} />
          <Stack.Screen name="settings" options={{ title: t('nav.settings') }} />
          <Stack.Screen name="help" options={{ title: t('nav.help') }} />
        </Stack.Protected>
      </Stack>
    </>
  )
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <ToastProvider>
                <AuthProvider>
                  <MetaProvider>
                    <CalculatorProvider>
                      <RootNav />
                      <UpdateChecker />
                      <NotificationsBridge />
                      <AppTour />
                    </CalculatorProvider>
                  </MetaProvider>
                </AuthProvider>
              </ToastProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
