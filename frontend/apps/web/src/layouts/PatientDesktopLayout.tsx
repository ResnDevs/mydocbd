import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import { MedicineProvider } from '../../../patient-pwa/src/context/MedicineContext';
import { PatientProvider } from '../../../patient-pwa/src/context/PatientContext';
import { ToastProvider as PatientToastProvider } from '../../../patient-pwa/src/context/ToastContext';
import { getApiToken } from '../lib/api';
import { sessionRole } from '../lib/session';
import patientI18n from '../../../patient-pwa/src/i18n';

/** Bind patient pages to the patient i18n instance explicitly. Other modules
 *  (e.g. blood) call `.use(initReactI18next)` on their own instances, which
 *  hijacks react-i18next's global default — without this provider patient
 *  components would read that instance and render raw translation keys. */
function PatientProviders({ children }: { children: ReactNode }) {
  return (
    <I18nextProvider i18n={patientI18n}>
      <PatientToastProvider>
        <PatientProvider>
          <MedicineProvider>{children}</MedicineProvider>
        </PatientProvider>
      </PatientToastProvider>
    </I18nextProvider>
  );
}

/** Shared patient session + i18n for all /patient/desktop routes. */
export function PatientDesktopLayout() {
  const token = getApiToken();
  const role = sessionRole();
  const liveMode = !!token && role === 'patient';

  return (
    <PatientProviders>
      {!liveMode && (
        <div className="patient-demo-banner" role="status">
          <span>
            {token && role !== 'patient'
              ? 'Demo data shown — your doctor/admin session cannot load patient records. Sign in as patient for live data.'
              : 'Demo patient portal — sign in as patient for your real medicines, history, and appointments.'}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/patient/desktop" className="btn btn-ghost btn-sm">
              Continue demo
            </Link>
            <Link
              to={`/login?logout=1&role=patient&next=${encodeURIComponent('/patient/desktop')}`}
              className="btn btn-soft btn-sm"
            >
              Patient login
            </Link>
          </div>
        </div>
      )}
      <Outlet />
    </PatientProviders>
  );
}
