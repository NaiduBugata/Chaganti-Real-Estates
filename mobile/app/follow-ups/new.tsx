import { useLocalSearchParams } from 'expo-router'
import FollowUpForm from '../../src/features/followups/FollowUpForm'

/** New follow-up; opened from a buyer, seller or property it comes already linked to that record. */
export default function NewFollowUp() {
  const p = useLocalSearchParams<{ related_type?: string; related_id?: string; related_name?: string; related_mobile?: string; related_ref?: string }>()
  return <FollowUpForm preset={p.related_type ? { type: p.related_type, id: p.related_id, name: p.related_name, mobile: p.related_mobile, ref: p.related_ref } : undefined} />
}
