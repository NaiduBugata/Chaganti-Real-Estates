import { Stack } from 'expo-router'
import { useTheme } from '../../src/context/ThemeContext'

export default function AuthLayout() {
  const { c } = useTheme()
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background }, animation: 'slide_from_right' }} />
}
