import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ResourcePage } from './components/ResourcePage';
import { ActivateAccount } from './pages/ActivateAccount';
import { Dashboard } from './pages/Dashboard';
import { HomeownerDashboard } from './pages/HomeownerDashboard';
import { HomeownerRegistration } from './pages/HomeownerRegistration';
import { Login } from './pages/Login';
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
        <Route path="reports" element={<Reports />} />
        <Route path="soa" element={<StatementOfAccount />} />
        <Route path="ai" element={<AiAssistant />} />
        <Route path="settings" element={<Settings />} />
        {Object.entries(resourceConfigs).map(([path, config]) => (
          <Route key={path} path={path} element={<ResourcePage config={config} />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
