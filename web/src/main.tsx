import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { BrandingProvider } from './branding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { onUnauthenticate } from './api/client';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <BrandingProvider>
        <AuthProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </AuthProvider>
      </BrandingProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// Set up global unhandled error handler
window.addEventListener('error', (event) => {
  console.error('Global error handler:', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
});

// Handle 401/unauthenticated - redirect to login
onUnauthenticate(() => {
  localStorage.removeItem('hoa_token');
  window.location.href = '/login';
});
