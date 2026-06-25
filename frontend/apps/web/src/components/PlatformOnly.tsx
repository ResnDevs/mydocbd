import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getSession } from '../lib/session';

const PLATFORM_SLUG = 'connected-care-platform';

/** Guards platform-owner-only pages that live under `/admin/*`. A clinic admin
 *  reaching these URLs directly would otherwise render a page whose data calls
 *  403 (the backend is platform-scoped). Redirect them back to their dashboard. */
export function PlatformOnly({ children }: { children: ReactNode }) {
  const slug = getSession()?.user.orgSlug;
  if (slug !== PLATFORM_SLUG) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}
