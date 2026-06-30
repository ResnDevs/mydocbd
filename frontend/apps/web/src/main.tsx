import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, ModalProvider } from '@connected-care/ui';
import App from './App';
import { isAndroidApp } from './lib/android-app';
import { initFirebaseWeb, isFirebaseWebConfigured } from './lib/firebase-web';

import '../../../packages/ui/src/theme/tokens.css';
import '../../../packages/ui/src/theme/auth.css';
import '../../../packages/ui/src/theme/landing.css';
import '../../../packages/ui/src/theme/landing-mocks.css';
import '../../../packages/ui/src/theme/history.css';
import '../../../packages/ui/src/theme/portal-pages.css';
import '../../../packages/ui/src/theme/patient.css';
import '../../../packages/ui/src/theme/patient-desktop.css';
import '../../../packages/ui/src/theme/prescription.css';
import '../../../packages/ui/src/theme/prescription-print.css';
import '../../../packages/ui/src/theme/drug-search.css';
import '../../../packages/ui/src/theme/assistants.css';
import '../../../packages/ui/src/theme/modal.css';
import '../../../packages/ui/src/theme/portal-hub.css';
import '../../../packages/ui/src/theme/blood-support.css';
import '../../../packages/ui/src/theme/android-app.css';

if (localStorage.getItem('cc_dark_mode') === '1') {
  document.documentElement.dataset.theme = 'dark';
}

if (new URLSearchParams(window.location.search).get('app') === 'android') {
  document.documentElement.classList.add('android-app');
  (window as Window & { __CC_ANDROID__?: boolean }).__CC_ANDROID__ = true;
}

if (!isAndroidApp() && isFirebaseWebConfigured()) {
  try {
    initFirebaseWeb();
  } catch {
    // Firebase web client is optional (Analytics / future FCM).
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ModalProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ModalProvider>
      </ToastProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
