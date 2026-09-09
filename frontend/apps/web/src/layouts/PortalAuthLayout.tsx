import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { apiMe, ApiError, getApiToken } from '../lib/api';
import { clearSession, getSession, sessionRole } from '../lib/session';
import { isAndroidApp, loginUrl } from '../lib/android-app';

type PortalRole = 'doctor' | 'assistant' | 'admin' | 'patient' | 'backend' | 'org' | 'lab';

interface Props {
  role: PortalRole;
  /** Login role query param if different from required role (e.g. backend uses admin login) */
  loginRole?: string;
}

export function PortalAuthLayout({ role, loginRole }: Props) {
  const location = useLocation();
  const token = getApiToken();
  const currentRole = sessionRole();

  // Backend console = owner only. Admin console = platform staff (owner may also enter).
  const allowed =
    role === 'backend'
      ? currentRole === 'backend_admin'
      : role === 'admin'
        ? currentRole === 'admin' || currentRole === 'backend_admin'
        : role === 'org'
          ? currentRole === 'org_owner'
          : // The bench is lab_tech; an admin may look in without being one.
            role === 'lab'
            ? currentRole === 'lab_tech' || currentRole === 'admin'
            : currentRole === role;

  useEffect(() => {
    if (!token || !allowed) return;
    void import('../lib/push').then(({ registerAllPortalPush }) => registerAllPortalPush().catch(() => undefined));
  }, [token, allowed]);

  // Validate the stored session against the server once on entry. A token can be
  // syntactically valid (correct signature) yet reference a user/org that no longer
  // exists or whose role/identity drifted — e.g. after a DB reseed or role change.
  // Those produce 403/404 on every page; detect it here and force a clean re-login
  // instead of stranding the user on "Something went wrong / Insufficient role".
  useEffect(() => {
    if (!token || !allowed) return;
    let cancelled = false;
    void apiMe()
      .then((me) => {
        if (cancelled) return;
        // Token role and stored session role disagree → stale session, re-login.
        if (me.user.role !== currentRole) {
          clearSession();
          window.location.assign(isAndroidApp() ? loginUrl({ session: 'expired' }) : '/login?session=expired');
        }
      })
      .catch((e) => {
        if (cancelled) return;
        // 401 already redirects inside apiFetch. Catch the identity failures (404 user
        // gone, 403 role rejected) that otherwise leave every query broken.
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) {
          clearSession();
          window.location.assign(isAndroidApp() ? loginUrl({ session: 'expired' }) : '/login?session=expired');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, allowed, currentRole]);

  if (!token || !allowed) {
    const nextPath = location.pathname + location.search;
    const roleHint = loginRole ?? (role === 'backend' ? 'backend_admin' : role === 'org' ? 'org_owner' : role);
    const params = new URLSearchParams({ next: nextPath, role: roleHint });
    if (isAndroidApp()) params.set('app', 'android');
    if (token && currentRole && !allowed) params.set('logout', '1');
    const orgSlug = getSession()?.user.orgSlug;
    if (role === 'assistant' && orgSlug) params.set('org', orgSlug);
    return <Navigate to={`/login?${params.toString()}`} replace />;
  }

  return <Outlet />;
}
