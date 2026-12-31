import Onboarding from '../src/features/onboarding/Onboarding'
import { useOnboarding } from '../src/features/onboarding/state'

export default function OnboardingScreen() {
  const { finish } = useOnboarding()
  return <Onboarding onDone={finish} />
}
