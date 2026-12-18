import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { CustomerLayout } from '@/layouts/CustomerLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { LandingPage } from '@/pages/LandingPage';
import {
  AdminLoginPage,
  CustomerLoginPage,
  ForgotPasswordPage,
  RegisterPage,
  ResetPasswordPage,
} from '@/pages/AuthPages';
import { CustomerDashboardPage } from '@/pages/customer/CustomerDashboardPage';
import { ChatPage } from '@/pages/customer/ChatPage';
import { ConversationsPage } from '@/pages/customer/ConversationsPage';
import { ComplaintsPage } from '@/pages/customer/ComplaintsPage';
import { ProfilePage } from '@/pages/customer/ProfilePage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminCustomersPage } from '@/pages/admin/AdminCustomersPage';
import { AdminConversationsPage } from '@/pages/admin/AdminConversationsPage';
import { AdminComplaintsPage } from '@/pages/admin/AdminComplaintsPage';
import { AdminMemoriesPage } from '@/pages/admin/AdminMemoriesPage';
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<CustomerLoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Customer Protected Routes */}
            <Route element={<ProtectedRoute role="CUSTOMER" />}>
              <Route element={<CustomerLayout />}>
                <Route path="/dashboard" element={<CustomerDashboardPage />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/chat/:id" element={<ChatPage />} />
                <Route path="/conversations" element={<ConversationsPage />} />
                <Route path="/complaints" element={<ComplaintsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            {/* Admin Protected Routes */}
            <Route element={<ProtectedRoute role="ADMIN" />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                <Route path="/admin/customers" element={<AdminCustomersPage />} />
                <Route path="/admin/conversations" element={<AdminConversationsPage />} />
                <Route path="/admin/complaints" element={<AdminComplaintsPage />} />
                <Route path="/admin/memories" element={<AdminMemoriesPage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
