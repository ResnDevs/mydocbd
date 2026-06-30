import { PageHeader } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { AccountSecurityCard } from '../../components/AccountSecurityCard';
import { TwoFactorCard } from '../../components/TwoFactorCard';

export default function AccountPage() {
  return (
    <BackendPortal activePage="account" title="My account">
      <PageHeader title="My account" subtitle="Phone, email, password, and sign-in security" />
      <div className="grid-2" style={{ maxWidth: 960 }}>
        <AccountSecurityCard />
        <TwoFactorCard />
      </div>
    </BackendPortal>
  );
}
