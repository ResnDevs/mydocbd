import { Navigate, useLocation } from 'react-router-dom';
import { DesktopPage } from '../../../../patient-pwa/src/pages/DesktopPage';
import type { DesktopScreen } from '../../../../patient-pwa/src/pages/DesktopPage';
import { PatientPortal } from '../../layouts/PatientPortal';

const screenTitles: Record<DesktopScreen, string> = {
  home: 'Home',
  medicines: 'Medicines',
  history: 'History',
  appointments: 'Appointments',
  profile: 'Profile',
};

function usePatientScreen(): DesktopScreen {
  const { pathname } = useLocation();
  if (pathname.includes('/medicines')) return 'medicines';
  if (pathname.includes('/history')) return 'history';
  if (pathname.includes('/appointments')) return 'appointments';
  if (pathname.includes('/profile')) return 'profile';
  return 'home';
}

function usePatientActivePage(): string {
  const { pathname } = useLocation();
  if (pathname.includes('/medicines')) return 'medicines';
  if (pathname.includes('/history')) return 'history';
  if (pathname.includes('/appointments')) return 'appointments';
  if (pathname.includes('/profile')) return 'profile';
  if (pathname.includes('/help')) return 'help';
  return 'home';
}

/** Responsive patient portal — desktop layout optimized for phone & tablet */
export function PatientDesktopRoute() {
  const screen = usePatientScreen();
  const activePage = usePatientActivePage();

  return (
    <PatientPortal activePage={activePage} title={screenTitles[screen]}>
      <div className="patient-portal-embed patient-portal-desktop-embed">
        <DesktopPage inPortal screen={screen} />
      </div>
    </PatientPortal>
  );
}

/** Legacy /patient URL → unified responsive portal */
export function PatientPortalRedirect() {
  return <Navigate to="/patient/desktop" replace />;
}

export default function PatientPortalPage() {
  return <PatientPortalRedirect />;
}
