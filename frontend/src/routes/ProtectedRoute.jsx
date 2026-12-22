import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PageLoader } from '../components/ui/LoadingSkeleton'
import { useAdminAuth } from '../context/AdminAuthContext'
import { useAuth } from '../context/AuthContext'

/** Agent routes: any signed-in agent (suspended accounts are refused by the backend and signed out). */
export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // First login: a language must be chosen before anything else.
  const needsLanguage = !user.preferences?.language_selected
  if (needsLanguage && location.pathname !== '/select-language') return <Navigate to="/select-language" replace />
  if (!needsLanguage && location.pathname === '/select-language') return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function AdminRoute() {
  const { admin, loading } = useAdminAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  // An admin still on the initial password must set a new one first.
  if (admin.must_change_password) return location.pathname === '/admin/setup-password' ? <Outlet /> : <Navigate to="/admin/setup-password" replace />
  if (location.pathname === '/admin/setup-password') return <Navigate to="/admin/dashboard" replace />
  const needsLanguage = !admin.preferences?.language_selected
  if (needsLanguage && location.pathname !== '/admin/select-language') return <Navigate to="/admin/select-language" replace />
  if (!needsLanguage && location.pathname === '/admin/select-language') return <Navigate to="/admin/dashboard" replace />
  return <Outlet />
}

export function GuestRoute({ admin = false }) {
  const agent = useAuth()
  const adm = useAdminAuth()
  if (admin) {
    if (adm.loading) return <PageLoader />
    return adm.admin ? <Navigate to="/admin/dashboard" replace /> : <Outlet />
  }
  if (agent.loading) return <PageLoader />
  if (agent.user) return <Navigate to={!agent.user.preferences?.language_selected ? '/select-language' : '/dashboard'} replace />
  return <Outlet />
}
