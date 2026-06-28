import { screenFromPathname } from '@/lib/patient-routes';
import { useLocation } from 'react-router-dom';
import { DesktopPage } from './DesktopPage';

/** Same responsive portal as web /patient/desktop — bottom nav on phone. */
export function PatientHomeRoute() {
  const { pathname } = useLocation();
  const screen = screenFromPathname(pathname);
  return <DesktopPage screen={screen} />;
}
