import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ResourcePage } from './components/ResourcePage';
import { ActivateAccount } from './pages/ActivateAccount';
import { AmenitiesPage } from './pages/AmenitiesPage';
import { AmenityReservationsAdmin } from './pages/AmenityReservationsAdmin';
import { AnnouncementDetail } from './pages/AnnouncementDetail';
import { BillingDashboard } from './pages/billing/BillingDashboard';
import { BillingSettingsPage } from './pages/billing/BillingSettingsPage';
import { MonthlyBillingPage } from './pages/billing/MonthlyBillingPage';
import { MyBillingPage } from './pages/billing/MyBillingPage';
import { PaymentsPage } from './pages/billing/PaymentsPage';
import { Dashboard } from './pages/Dashboard';
import { DocumentsPage } from './pages/DocumentsPage';
import { DownloadableFormsAdmin } from './pages/DownloadableFormsAdmin';
import { HomeownerDashboard } from './pages/HomeownerDashboard';
import { HomeownerRegistration } from './pages/HomeownerRegistration';
import { Login } from './pages/Login';
import { NotificationsPage } from './pages/NotificationsPage';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import { StatementOfAccount } from './pages/StatementOfAccount';
import { AiAssistant } from './pages/AiAssistant';
import { resourceConfigs } from './pages/resourceConfigs';

function HomeRoute() {
  const { user } = useAuth();
  return user?.role.name === 'Homeowner' ? <HomeownerDashboard /> : <Dashboard />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/activate/:token" element={<ActivateAccount />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<HomeRoute />} />
        <Route path="residents/register" element={<HomeownerRegistration />} />
        <Route path="announcements/:id" element={<AnnouncementDetail />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="billing/dashboard" element={<BillingDashboard />} />
        <Route path="billing/settings" element={<BillingSettingsPage />} />
        <Route path="billing/monthly" element={<MonthlyBillingPage />} />
        <Route path="billing/my-billing" element={<MyBillingPage />} />
        <Route path="billing/payments" element={<PaymentsPage />} />
        <Route path="billing" element={<Navigate to="/billing/dashboard" replace />} />
        <Route path="reports" element={<Reports />} />
        <Route path="soa" element={<StatementOfAccount />} />
        <Route path="ai" element={<AiAssistant />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="documents/forms" element={<DownloadableFormsAdmin />} />
        <Route path="amenities" element={<AmenitiesPage />} />
        <Route path="amenities/reservations" element={<AmenityReservationsAdmin />} />
        <Route path="reservations" element={<Navigate to="/amenities" replace />} />
        <Route path="settings" element={<Settings />} />
        {Object.entries(resourceConfigs)
          .filter(([path]) => !['documents', 'amenities'].includes(path))
          .map(([path, config]) => (
            <Route key={path} path={path} element={<ResourcePage config={config} />} />
          ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
