import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { PageLoader } from './components/ui/LoadingSkeleton'
import { AdminAuthProvider } from './context/AdminAuthContext'
import { AuthProvider } from './context/AuthContext'
import { LanguageProvider } from './context/LanguageContext'
import { MetaProvider } from './context/MetaContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import AdminLayout from './layouts/AdminLayout'
import AgentLayout from './layouts/AgentLayout'
import ProtectedRoute, { AdminRoute, GuestRoute } from './routes/ProtectedRoute'
import { NotFound, Unauthorized } from './pages/ErrorPages'
import { NavTracker } from './components/common/BackButton'

const Login = lazy(() => import('./pages/auth/Login'))
const Register = lazy(() => import('./pages/auth/Register'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const Home = lazy(() => import('./pages/public/Home'))
const About = lazy(() => import('./pages/public/About'))
const Contact = lazy(() => import('./pages/public/Contact'))
const AdminLogin = lazy(() => import('./pages/auth/AdminLogin'))
const LanguageSelection = lazy(() => import('./pages/auth/LanguageSelection'))
const Dashboard = lazy(() => import('./pages/agent/Dashboard'))
const AgentHome = lazy(() => import('./pages/agent/Home'))
const Locker = lazy(() => import('./pages/agent/Locker'))
const Account = lazy(() => import('./pages/agent/Account'))
const FollowUps = lazy(() => import('./pages/agent/FollowUps'))
const Deals = lazy(() => import('./pages/agent/Deals'))
const Notifications = lazy(() => import('./pages/agent/Notifications'))
const Help = lazy(() => import('./pages/agent/Help'))
const SellerList = lazy(() => import('./pages/sellers/SellerList'))
const SellerForm = lazy(() => import('./pages/sellers/SellerForm'))
const SellerDetail = lazy(() => import('./pages/sellers/SellerDetail'))
const PropertyForm = lazy(() => import('./pages/properties/PropertyForm'))
const PropertyList = lazy(() => import('./pages/properties/PropertyList'))
const PropertyDetail = lazy(() => import('./pages/properties/PropertyDetail'))
const BuyerList = lazy(() => import('./pages/buyers/BuyerList'))
const BuyerForm = lazy(() => import('./pages/buyers/BuyerForm'))
const BuyerDetail = lazy(() => import('./pages/buyers/BuyerDetail'))
const PlanList = lazy(() => import('./pages/plans/PlanList'))
const PlanForm = lazy(() => import('./pages/plans/PlanForm'))
const PlanDetail = lazy(() => import('./pages/plans/PlanDetail'))
const Profile = lazy(() => import('./pages/profile/Profile'))
const Settings = lazy(() => import('./pages/settings/Settings'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const RegisteredAgents = lazy(() => import('./pages/admin/RegisteredAgents'))
const AgentDetail = lazy(() => import('./pages/admin/AgentDetail'))
const PlanViewRequests = lazy(() => import('./pages/admin/PlanViewRequests'))
const PlanViewRequestDetail = lazy(() => import('./pages/admin/PlanViewRequestDetail'))
const AdminPasswordSetup = lazy(() => import('./pages/admin/AdminPasswordSetup'))
const Share = lazy(() => import('./pages/share/Share'))
const PlanApprovals = lazy(() => import('./pages/admin/PlanApprovals'))
const PlanApprovalDetail = lazy(() => import('./pages/admin/PlanApprovalDetail'))
const ApprovalHistory = lazy(() => import('./pages/admin/ApprovalHistory'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))

export default function App() {
  return (
    <ThemeProvider>
        <ToastProvider>
          <MetaProvider>
            <AuthProvider>
              <AdminAuthProvider>
                <LanguageProvider>
                <NavTracker />
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route element={<GuestRoute />}>
                      <Route path="/login" element={<Login />} />
                      <Route path="/register" element={<Register />} />
                      <Route path="/forgot-password" element={<ForgotPassword />} />
                    </Route>
                    <Route path="/account-status" element={<Navigate to="/home" replace />} />
                    <Route element={<ProtectedRoute />}>
                      <Route path="/select-language" element={<LanguageSelection />} />
                      <Route element={<AgentLayout />}>
                        <Route path="/home" element={<AgentHome />} />
                        <Route path="/locker" element={<Locker />} />
                        <Route path="/account" element={<Account />} />
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/sellers" element={<SellerList />} />
                        <Route path="/sellers/new" element={<PropertyForm withSeller />} />
                        <Route path="/sellers/:sellerId/properties/new" element={<PropertyForm />} />
                        <Route path="/sellers/:id" element={<SellerDetail />} />
                        <Route path="/sellers/:id/edit" element={<SellerForm />} />
                        <Route path="/properties" element={<PropertyList />} />
                        <Route path="/properties/new" element={<PropertyForm />} />
                        <Route path="/properties/:id" element={<PropertyDetail />} />
                        <Route path="/properties/:id/edit" element={<PropertyForm />} />
                        <Route path="/buyers" element={<BuyerList />} />
                        <Route path="/buyers/new" element={<BuyerForm />} />
                        <Route path="/buyers/:id" element={<BuyerDetail />} />
                        <Route path="/buyers/:id/edit" element={<BuyerForm />} />
                        <Route path="/plans" element={<PlanList />} />
                        <Route path="/plans/new" element={<PlanForm />} />
                        <Route path="/plans/:id" element={<PlanDetail />} />
                        <Route path="/share" element={<Share />} />
                        <Route path="/follow-ups" element={<FollowUps />} />
                        <Route path="/deals" element={<Deals />} />
                        <Route path="/notifications" element={<Notifications />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/help" element={<Help />} />
                      </Route>
                    </Route>
                    <Route element={<GuestRoute admin />}>
                      <Route path="/admin/login" element={<AdminLogin />} />
                    </Route>
                    <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                    <Route element={<AdminRoute />}>
                      <Route path="/admin/setup-password" element={<AdminPasswordSetup />} />
                      <Route path="/admin/select-language" element={<LanguageSelection admin />} />
                      <Route element={<AdminLayout />}>
                        <Route path="/admin/dashboard" element={<AdminDashboard />} />
                        <Route path="/admin/agents" element={<RegisteredAgents />} />
                        <Route path="/admin/agents/:id" element={<AgentDetail />} />
                        <Route path="/admin/agent-approvals/*" element={<Navigate to="/admin/agents" replace />} />
                        <Route path="/admin/plan-view-requests" element={<PlanViewRequests />} />
                        <Route path="/admin/plan-view-requests/:id" element={<PlanViewRequestDetail />} />
                        <Route path="/admin/plan-approvals" element={<PlanApprovals />} />
                        <Route path="/admin/plan-approvals/:id" element={<PlanApprovalDetail />} />
                        <Route path="/admin/approval-history" element={<ApprovalHistory />} />
                        <Route path="/admin/settings" element={<AdminSettings />} />
                      </Route>
                    </Route>
                    <Route path="/unauthorized" element={<Unauthorized />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
                </LanguageProvider>
              </AdminAuthProvider>
            </AuthProvider>
          </MetaProvider>
        </ToastProvider>
    </ThemeProvider>
  )
}

