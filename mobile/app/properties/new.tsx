import { useLocalSearchParams } from 'expo-router'
import PropertyForm from '../../src/features/properties/PropertyForm'

/** Add a property; with ?seller=<id> it is added to that seller (same as the web's /sellers/:id/properties/new). */
export default function NewProperty() {
  const { seller, category } = useLocalSearchParams<{ seller?: string; category?: string }>()
  return <PropertyForm fixedSeller={seller || undefined} presetCategory={category || undefined} />
}
