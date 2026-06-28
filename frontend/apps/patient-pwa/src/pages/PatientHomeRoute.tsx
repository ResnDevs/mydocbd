import { useLocation } from 'react-router-dom';
import { DesktopPage, type DesktopScreen } from './DesktopPage';

function usePatientScreen(): DesktopScreen {
  const { pathname } = useLocation();
  if (pathname.includes('/medicines')) return 'medicines';
  if (pathname.includes('/history')) return 'history';
  if (pathname.includes('/appointments')) return 'appointments';
  if (pathname.includes('/profile')) return 'profile';
  return 'home';
}

/** Same responsive portal as web /patient/desktop — bottom nav on phone. */
export function PatientHomeRoute() {
  const screen = usePatientScreen();
  return <DesktopPage screen={screen} />;
}
