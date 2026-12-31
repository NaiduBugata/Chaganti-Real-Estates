import { Pressable, View, useWindowDimensions } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../context/ThemeContext'
import { T } from './ui'
import { font, radius, space } from '../theme/tokens'

/** Equal-sized action tile: icon centred above its label (Home quick actions and Locker). */
export default function QuickTile({ icon, label, onPress, cols = 3, rowWidth }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; cols?: number; rowWidth?: number }) {
  const { c } = useTheme()
  const { width } = useWindowDimensions()
  const gap = space.md
  // rowWidth = measured width of the grid row; without it, the screen width minus the page padding
  const w = Math.floor(((rowWidth ?? width - space.lg * 2) - gap * (cols - 1)) / cols)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={{ color: c.primarySoft, borderless: false }}
      style={({ pressed }) => ({
        width: w, minHeight: 116, borderRadius: radius.lg, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder,
        alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6, paddingVertical: space.md,
        transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: c.shadow, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 0,
      })}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={c.primary} />
      </View>
      <T variant="small" weight={font.semibold} center numberOfLines={2} style={{ lineHeight: 18 }} textBreakStrategy="simple">{label}</T>
    </Pressable>
  )
}
