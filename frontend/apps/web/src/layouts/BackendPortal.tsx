import { useQuery } from '@tanstack/react-query';
import { PortalLayout, backendNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import type { Notification } from '@connected-care/types';
import { PortalI18nProvider } from '../context/PortalI18nContext';
import { apiFetch } from '../lib/api';
import { useNotificationActions } from '../hooks/useNotificationActions';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import { usePortalI18n } from '../hooks/usePortalI18n';
import { usePortalSession } from '../hooks/usePortalSession';
import { GlobalSearchPalette } from '../components/GlobalSearchPalette';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout' | 'navItems' | 'showExitAdmin'>;

const PLATFORM_SLUG = 'connected-care-platform';

export function BackendPortal(props: Props) {
  const { data: notifications = [] } = useQuery({
    queryKey: ['backend-notifications'],
    queryFn: () => apiFetch<Notification[]>('/notifications').catch(() => []),
    refetchInterval: 30_000,
  });
  const notif = useNotificationActions();
  const onSearch = useGlobalSearch('/backend/patients');
  const { logout, portalUser, user } = usePortalSession();
  const i18n = usePortalI18n('backend');
  const isPlatform = user?.orgSlug === PLATFORM_SLUG;

  return (
    <PortalI18nProvider value={i18n}>
      <PortalLayout
        role="backend"
        navItems={i18n.localizedNav(backendNav)}
        portalLabel={i18n.portalLabelOverride ?? (isPlatform ? 'Connected Care Admin' : 'Backend Console')}
        breadcrumbPrefix={i18n.breadcrumbPrefixOverride}
        locale={i18n.locale}
        onLocaleChange={i18n.setLocale}
        showLangToggle={i18n.showLangToggle}
        userRole={
          isPlatform
            ? 'PLATFORM OWNER'
            : user?.organizationName
              ? `${user.organizationName} · API`
              : portalUser?.userRole
        }
        showExitAdmin
        notifications={notifications}
        onNotificationClick={notif.markRead}
        onMarkAllRead={notif.markAllRead}
        onSearch={onSearch}
        onLogout={logout}
        {...portalUser}
        {...props}
      />
      <GlobalSearchPalette portal="backend" />
    </PortalI18nProvider>
  );
}
