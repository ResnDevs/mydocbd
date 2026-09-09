import { PortalLayout, labNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { usePortalSession } from '../hooks/usePortalSession';

type Props = Omit<PortalLayoutProps, 'role' | 'onLogout'>;

/** Diagnostic bench shell — accessioning, worklist, result entry, verification. */
export function LabPortal(props: Props) {
  const { logout, portalUser, user } = usePortalSession();
  return (
    <PortalLayout
      role="lab"
      onLogout={logout}
      navItems={labNav}
      portalLabel="Diagnostic Lab"
      userRole={user?.organizationName ?? 'Diagnostic centre'}
      {...portalUser}
      {...props}
    />
  );
}
