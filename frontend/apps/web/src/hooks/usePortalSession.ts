import { isAndroidApp, loginUrl } from '../lib/android-app';
import { clearSession, getSession } from '../lib/session';

export function usePortalSession() {
  const session = getSession();
  const user = session?.user;

  const logout = () => {
    // Clear session immediately — fire-and-forget the server-side invalidation
    clearSession();
    try {
      const base = import.meta.env.VITE_API_URL ?? '/api/v1';
      void fetch(`${base.replace(/\/$/, '')}/auth/logout`, { method: 'POST' });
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
