import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { Loader2 } from 'lucide-react';
import { Role } from './types/api.types';

// Route-based code splitting to eliminate monolithic bundle
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const EnquiryListPage = lazy(() => import('./pages/EnquiryListPage').then((m) => ({ default: m.EnquiryListPage })));
const EnquiryDetailPage = lazy(() => import('./pages/EnquiryDetailPage').then((m) => ({ default: m.EnquiryDetailPage })));
const TeamDashboardPage = lazy(() => import('./pages/TeamDashboardPage').then((m) => ({ default: m.TeamDashboardPage })));
const PerformanceReportsPage = lazy(() => import('./pages/PerformanceReportsPage').then((m) => ({ default: m.PerformanceReportsPage })));
const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage').then((m) => ({ default: m.SearchResultsPage })));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })));
const EmployeeProfilePage = lazy(() => import('./pages/EmployeeProfilePage').then((m) => ({ default: m.EmployeeProfilePage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const ImportEnquiriesPage = lazy(() => import('./pages/ImportEnquiriesPage').then((m) => ({ default: m.ImportEnquiriesPage })));
const QuotationListPage = lazy(() => import('./pages/QuotationListPage').then((m) => ({ default: m.QuotationListPage })));
const SalesOrderListPage = lazy(() => import('./pages/SalesOrderListPage').then((m) => ({ default: m.SalesOrderListPage })));
const ProductListPage = lazy(() => import('./pages/ProductListPage').then((m) => ({ default: m.ProductListPage })));
const PublicQuotationPage = lazy(() => import('./pages/PublicQuotationPage').then((m) => ({ default: m.PublicQuotationPage })));
const UnauthorizedPage = lazy(() => import('./pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })));

const PageLoader: React.FC = () => (
  <div className="flex h-[50vh] w-full items-center justify-center">
    <div className="flex flex-col items-center gap-2">
      <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      <span className="text-xs font-medium text-slate-500">Loading view...</span>
    </div>
  </div>
);

const MANAGER_ROLES: Role[] = ['ADMIN', 'MANAGER'];

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
          {/* Public auth routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Public quotation document viewer for customers (no login required) */}
          <Route path="/quote/:id" element={<PublicQuotationPage />} />
          <Route path="/quotation/view/:id" element={<PublicQuotationPage />} />

          {/* Unauthorized state route */}
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Protected routes wrapped in CRM Layout shell */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="enquiries" element={<EnquiryListPage />} />
            <Route path="enquiries/:id" element={<EnquiryDetailPage />} />
            <Route path="quotations" element={<QuotationListPage />} />
            <Route path="sales-orders" element={<SalesOrderListPage />} />
            <Route path="products" element={<ProductListPage />} />
            <Route path="search" element={<SearchResultsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />

            {/* Manager+ Only Routes */}
            <Route
              path="team"
              element={
                <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                  <TeamDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="team/:userId"
              element={
                <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                  <EmployeeProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="reports"
              element={
                <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                  <PerformanceReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="import"
              element={
                <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                  <ImportEnquiriesPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Only Routes */}
            <Route
              path="admin/users"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
