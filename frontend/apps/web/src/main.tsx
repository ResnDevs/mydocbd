import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, ModalProvider } from '@connected-care/ui';
import App from './App';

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

if (localStorage.getItem('cc_dark_mode') === '1') {
  document.documentElement.dataset.theme = 'dark';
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
