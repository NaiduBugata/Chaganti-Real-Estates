import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Screen } from '../../../src/components/feedback'
import MatchList from '../../../src/features/buyers/MatchList'
import { FloatingCalculator } from '../../../src/features/calculator/CalculatorContext'

export default function BuyerMatches() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <View style={{ flex: 1 }}><Screen><MatchList buyerId={id} /></Screen><FloatingCalculator /></View>
}
