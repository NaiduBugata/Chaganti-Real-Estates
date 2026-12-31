import { useLocalSearchParams } from 'expo-router'
import BuyerForm from '../../../src/features/buyers/BuyerForm'

export default function EditBuyer() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <BuyerForm id={id} />
}
