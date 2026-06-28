import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import '../../../packages/ui/src/theme/tokens.css';
import '../../../packages/ui/src/theme/patient.css';
import '../../../packages/ui/src/theme/patient-desktop.css';
import './native-app.css';
import './i18n';
import App from './App';

document.documentElement.classList.add('patient-app');
if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('native-app');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
