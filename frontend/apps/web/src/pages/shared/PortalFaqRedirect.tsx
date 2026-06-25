import { Navigate } from 'react-router-dom';
import { portalHelpHref } from '@connected-care/ui';
import { getApiToken } from '../../lib/api';
import { sessionRole } from '../../lib/session';
import type { PortalRole } from '@connected-care/types';

/** Legacy /faq — send signed-in user to their portal help page */
export function PortalFaqRedirect() {
  const token = getApiToken();
  const role = sessionRole() as PortalRole | null;
  if (!token || !role || !(role in portalHelpHref)) {
    return <Navigate to="/portals" replace />;
  }
  return <Navigate to={portalHelpHref[role]} replace />;
}
