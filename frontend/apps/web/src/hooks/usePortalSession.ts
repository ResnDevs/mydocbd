import { apiLogout } from '../lib/api';
import { isAndroidApp, loginUrl } from '../lib/android-app';
import { getSession } from '../lib/session';

export function usePortalSession() {
  const session = getSession();
  const user = session?.user;

  const logout = async () => {
    try {
      await apiLogout();
    } catch {
      /* session already cleared in apiLogout finally — proceed to login */
    }
    // Hard redirect so React Router state is fully reset after logout
    window.location.assign(isAndroidApp() ? loginUrl({ logout: '1' }) : '/login?logout=1');
  };

  const initials =
    user?.name
      ?.split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() ?? 'CC';

  return {
    user,
    logout,
    portalUser: user
      ? { userName: user.name, userRole: user.role, userInit: initials }
      : undefined,
  };
}
