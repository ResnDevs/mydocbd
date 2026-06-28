import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../packages/ui/src/theme/tokens.css';
import '../../../packages/ui/src/theme/auth.css';
import '../../../packages/ui/src/theme/patient.css';
import '../../../packages/ui/src/theme/patient-desktop.css';
import './i18n';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
