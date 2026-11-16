import { PortalLayout, adminNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { PortalI18nProvider } from '../context/PortalI18nContext';
import { useAdminNotifications } from '../hooks/useAdminNotifications';
import { useNotificationActions } from '../hooks/useNotificationActions';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import { usePortalI18n } from '../hooks/usePortalI18n';
import { usePortalSession } from '../hooks/usePortalSession';
import { GlobalSearchPalette } from '../components/GlobalSearchPalette';
import { BranchSwitcher } from '../components/BranchSwitcher';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout'>;

export function AdminPortal(props: Props) {
  const { data: notifications = [] } = useAdminNotifications();
  const notif = useNotificationActions();
  const onSearch = useGlobalSearch('/admin/doctors');
  const { logout, portalUser } = usePortalSession();
  const i18n = usePortalI18n('admin');

  // `admin` is the *clinic* administrator: every API route scopes it to its own
  // organisation, and its dashboard is the organisation overview. This layout
  // used to label it "PLATFORM STAFF" -- the same mistaken premise that once
  // let a clinic administrator read other clinics' patients. Platform staff use
  // /backend.
  return (
    <PortalI18nProvider value={i18n}>
      <PortalLayout
        role="admin"
        notifications={notifications}
        onNotificationClick={notif.markRead}
        onMarkAllRead={notif.markAllRead}
        onSearch={onSearch}
        onLogout={logout}
        navItems={i18n.localizedNav(adminNav)}
        portalLabel={i18n.portalLabelOverride}
        breadcrumbPrefix={i18n.breadcrumbPrefixOverride}
        userRole="CLINIC ADMIN"
        locale={i18n.locale}
        onLocaleChange={i18n.setLocale}
        showLangToggle={i18n.showLangToggle}
        topActions={<BranchSwitcher />}
        {...portalUser}
        {...props}
      />
      <GlobalSearchPalette portal="admin" />
    </PortalI18nProvider>
  );
}
