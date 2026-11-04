import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useSearchParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/common/Toast';
import { Layout } from './components/Layout';
import { Login } from './pages/auth/Login';
import { Register } from './pages/auth/Register';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { DashboardRouter } from './pages/dashboard/DashboardRouter';
import { LiveMapPage } from './pages/tracking/LiveMapPage';
import { VehicleList } from './pages/fleet/VehicleList';
import { DriverList } from './pages/fleet/DriverList';
import { TripList } from './pages/trips/TripList';
import { ExpenseList } from './pages/financial/ExpenseList';
import { MaintenanceDashboard } from './pages/dashboard/MaintenanceDashboard';
import { DocumentsPage } from './pages/compliance/DocumentsPage';
import { SubscriptionPage } from './pages/billing/SubscriptionPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { TeamPage } from './pages/team/TeamPage';
import { BranchPage } from './pages/team/BranchPage';
import { ShipmentsPage } from './pages/shipments/ShipmentsPage';
import { PublicTrackingPage } from './pages/tracking/PublicTrackingPage';
import { AcceptInvite } from './pages/auth/AcceptInvite';
import { ProfilePage } from './pages/auth/ProfilePage';
import { AuditLogPage } from './pages/audit/AuditLogPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import type { RoleType } from './types';
import { ShieldAlert, ArrowLeft, MapPin, BarChart3, CreditCard } from 'lucide-react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: RoleType[];
  requiredFeature?: 'live_tracking' | 'advanced_analytics';
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles, requiredFeature }) => {
  const { isAuthenticated, isLoading, role, subscription } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 1. Check Role Authorization
  if (allowedRoles && role && !allowedRoles.includes(role) && role !== 'superadmin') {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center space-y-4">
            <div className="h-16 w-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Your account role <span className="font-semibold text-slate-700 capitalize">({role.replace('_', ' ')})</span> does not have authorization to access this management area.
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex items-center px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  // 2. Check Subscription Feature Entitlements
  if (requiredFeature === 'live_tracking' && subscription && !subscription.has_live_tracking && role !== 'superadmin') {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center space-y-4">
            <div className="h-16 w-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
              <MapPin className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Live GPS Telemetry Locked</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Real-time GPS tracking and live map telemetry are exclusive to the <span className="font-semibold text-slate-800">Professional</span> and <span className="font-semibold text-slate-800">Enterprise</span> plans.
            </p>
            {(role === 'company_admin' || role === 'accountant') ? (
              <div className="pt-2">
                <Link
                  to="/billing"
                  className="inline-flex items-center px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition"
                >
                  <CreditCard className="h-4 w-4 mr-1.5" />
                  Upgrade Subscription
                </Link>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Please contact your company administrator to upgrade your plan.</p>
            )}
          </div>
        </div>
      </Layout>
    );
  }

  if (requiredFeature === 'advanced_analytics' && subscription && !subscription.has_advanced_analytics && role !== 'superadmin') {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center space-y-4">
            <div className="h-16 w-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
              <BarChart3 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Advanced Analytics Locked</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Advanced Financial Reports, KPI analytics, and multidimensional exports are available on <span className="font-semibold text-slate-800">Starter</span>, <span className="font-semibold text-slate-800">Professional</span>, and <span className="font-semibold text-slate-800">Enterprise</span> plans.
            </p>
            {(role === 'company_admin' || role === 'accountant') ? (
              <div className="pt-2">
                <Link
                  to="/billing"
                  className="inline-flex items-center px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-xl shadow-sm transition"
                >
                  <CreditCard className="h-4 w-4 mr-1.5" />
                  Upgrade Subscription
                </Link>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Please contact your company administrator to upgrade your plan.</p>
            )}
          </div>
        </div>
      </Layout>
    );
  }

  return <Layout>{children}</Layout>;
};

/**
 * Handles root fallback and recovers query parameters if a static hosting
 * server (such as Render) redirects `/*` to `/index.html?token=...`.
 */
const IndexFallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  if (token) {
    return <Navigate to={`/accept-invite?${searchParams.toString()}`} replace />;
  }
  return <Navigate to="/" replace />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <ErrorBoundary>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/accept-invite" element={<AcceptInvite />} />
                <Route path="/accept-invite/*" element={<AcceptInvite />} />
                <Route path="/index.html" element={<IndexFallback />} />
                <Route path="/track/:token" element={<PublicTrackingPage />} />
                <Route path="/track" element={<PublicTrackingPage />} />

            {/* Authenticated Routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardRouter />
                </ProtectedRoute>
              }
            />
            <Route
              path="/map"
              element={
                <ProtectedRoute requiredFeature="live_tracking" allowedRoles={['company_admin', 'dispatcher', 'accountant', 'driver']}>
                  <LiveMapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/vehicles"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'maintenance', 'viewer']}>
                  <VehicleList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/drivers"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'viewer']}>
                  <DriverList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/trips"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'viewer']}>
                  <TripList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/shipments"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'accountant']}>
                  <ShipmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/expenses"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'accountant', 'driver', 'dispatcher', 'maintenance']}>
                  <ExpenseList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fuel"
              element={<Navigate to="/expenses" replace />}
            />
            <Route
              path="/maintenance"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'maintenance']}>
                  <MaintenanceDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/documents"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'viewer']}>
                  <DocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/compliance"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher', 'viewer']}>
                  <DocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/team"
              element={
                <ProtectedRoute allowedRoles={['company_admin']}>
                  <TeamPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/branches"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'dispatcher']}>
                  <BranchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'accountant']}>
                  <SubscriptionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute requiredFeature="advanced_analytics" allowedRoles={['company_admin', 'accountant', 'dispatcher']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['company_admin', 'viewer']}>
                  <AuditLogPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  </QueryClientProvider>
);
};

export default App;
