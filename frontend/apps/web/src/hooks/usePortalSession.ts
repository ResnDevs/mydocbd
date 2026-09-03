import { isAndroidApp, loginUrl } from '../lib/android-app';
import { clearSession, getSession } from '../lib/session';

export function usePortalSession() {
  const session = getSession();
  const user = session?.user;

  const logout = () => {
    // Clear session immediately — fire-and-forget the server-side invalidation
    clearSession();
    try {
      void fetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      /* non-critical */
    }
    // Hard full-page redirect so all React state & query cache are wiped
    const dest = isAndroidApp() ? loginUrl({ logout: '1' }) : '/login?logout=1';
    window.location.href = dest;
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
