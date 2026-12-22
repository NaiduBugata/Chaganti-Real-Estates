/** Module colour for a route, so headings, icon wells and empty states pick up the section's colour. */
const MAP = [
  ['/admin/plan-view-requests', 'share'], ['/admin/plan-approvals', 'plans'], ['/admin/approval-history', 'followups'],
  ['/admin/agents', 'buyers'], ['/admin/settings', 'profile'],
  ['/properties', 'properties'], ['/sellers', 'sellers'], ['/buyers', 'buyers'], ['/plans', 'plans'], ['/share', 'share'],
  ['/follow-ups', 'followups'], ['/deals', 'properties'], ['/notifications', 'followups'], ['/profile', 'profile'], ['/settings', 'profile'], ['/help', 'profile'],
]
export default function moduleFor(pathname) {
  const hit = MAP.find(([p]) => pathname.startsWith(p))
  return `mod-${hit ? hit[1] : 'dashboard'}`
}
