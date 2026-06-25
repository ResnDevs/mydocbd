import { PortalLayout, adminNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { PortalI18nProvider } from '../context/PortalI18nContext';
import { useAdminNotifications } from '../hooks/useAdminNotifications';
import { useNotificationActions } from '../hooks/useNotificationActions';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import { usePortalI18n } from '../hooks/usePortalI18n';
import { usePortalSession } from '../hooks/usePortalSession';
import { GlobalSearchPalette } from '../components/GlobalSearchPalette';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout'>;

export function AdminPortal(props: Props) {
  const { data: notifications = [] } = useAdminNotifications();
  const notif = useNotificationActions();
  const onSearch = useGlobalSearch('/admin/doctors');
  const { logout, portalUser } = usePortalSession();
  const i18n = usePortalI18n('admin');

  // Admin = platform STAFF. Owner-only pages (orgs, subscriptions, billing) live in /backend.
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
        userRole="PLATFORM STAFF"
        locale={i18n.locale}
        onLocaleChange={i18n.setLocale}
        showLangToggle={i18n.showLangToggle}
        {...portalUser}
        {...props}
      />
      <GlobalSearchPalette portal="admin" />
    </PortalI18nProvider>
  );
}
