import { useLocalSearchParams } from 'expo-router'
import PlansScreen, { type PlanTab } from '../../src/features/plans/PlansScreen'

export default function Plans() {
  const { tab } = useLocalSearchParams<{ tab?: PlanTab }>()
  return <PlansScreen initial={tab === 'approved' || tab === 'requests' ? tab : 'mine'} />
}
