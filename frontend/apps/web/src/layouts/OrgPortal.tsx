import { PortalLayout, orgNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { usePortalSession } from '../hooks/usePortalSession';
import { BranchSwitcher } from '../components/BranchSwitcher';

type Props = Omit<PortalLayoutProps, 'role' | 'onLogout'>;

export function OrgPortal(props: Props) {
  const { logout, portalUser, user } = usePortalSession();
  return (
    <PortalLayout
      role="org"
      onLogout={logout}
      navItems={orgNav}
      portalLabel="Organization Portal"
      userRole={user?.organizationName ?? 'Organization'}
      topActions={<BranchSwitcher />}
      {...portalUser}
      {...props}
    />
  );
}
