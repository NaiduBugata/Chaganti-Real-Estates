import { useLocalSearchParams } from 'expo-router'
import PropertyForm from '../../../src/features/properties/PropertyForm'

export default function EditProperty() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <PropertyForm id={id} />
}
