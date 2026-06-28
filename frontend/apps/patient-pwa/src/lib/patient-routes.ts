import type { DesktopScreen } from '@/pages/DesktopPage';

const BASE = '/patient/desktop';

export function patientScreenPath(screen: DesktopScreen): string {
  return screen === 'home' ? BASE : `${BASE}/${screen}`;
}

export function patientHelpPath(): string {
  return `${BASE}/help`;
}

export function screenFromPathname(pathname: string): DesktopScreen {
  if (pathname.includes('/medicines')) return 'medicines';
  if (pathname.includes('/history')) return 'history';
  if (pathname.includes('/appointments')) return 'appointments';
  if (pathname.includes('/profile')) return 'profile';
  return 'home';
}
