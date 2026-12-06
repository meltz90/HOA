import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { BrandingProvider } from './branding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorPopup } from './components/ErrorPopup';
import { ApiError, onUnauthenticate } from './api/client';
import { reportError } from './lib/errorPopup';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <BrandingProvider>
        <AuthProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
          <ErrorPopup />
        </AuthProvider>
      </BrandingProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// Set up global unhandled error handler
window.addEventListener('error', (event) => {
  console.error('Global error handler:', event.error);
  // Failed resource loads (images, scripts) carry no Error object.
  if (!event.error) return;
  reportError(event.error, { source: 'runtime' });
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
  // A 401 already triggers a redirect to the login screen.
  if (event.reason instanceof ApiError && event.reason.status === 401) return;
  reportError(event.reason, { source: 'runtime' });
});

// Handle 401/unauthenticated - redirect to login
onUnauthenticate(() => {
  localStorage.removeItem('hoa_token');
  window.location.href = '/login';
});
