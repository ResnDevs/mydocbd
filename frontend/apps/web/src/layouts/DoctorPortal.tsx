import { PortalLayout, doctorNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { ChamberSwitcher } from '../components/ChamberSwitcher';
import { DoctorTour } from '../components/DoctorTour';
import { GlobalSearchPalette } from '../components/GlobalSearchPalette';
import { SubscriptionGate } from '../components/SubscriptionGate';
import { PortalI18nProvider } from '../context/PortalI18nContext';
import { useDoctorNotifications } from '../hooks/useDoctorNotifications';
import { useNotificationActions } from '../hooks/useNotificationActions';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import { usePortalI18n } from '../hooks/usePortalI18n';
import { usePortalSession } from '../hooks/usePortalSession';
import { useDoctorSettings } from '../hooks/clinical';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout'>;

export function DoctorPortal(props: Props) {
  const { data: notifications = [] } = useDoctorNotifications();
  const notif = useNotificationActions();
  const onSearch = useGlobalSearch('/app/patients');
  const { logout, portalUser } = usePortalSession();
  const i18n = usePortalI18n('doctor');
  const { data: doctorSettings } = useDoctorSettings();
  const { children, ...rest } = props;
  // Solo Console is the front desk for a doctor who has no assistant. A staffed
  // clinic should not see it, so it is filtered out unless the flag is set.
  const nav = doctorSettings?.worksWithoutAssistant
    ? doctorNav
    : doctorNav.filter((item) => item.id !== 'solo');
  return (
    <PortalI18nProvider value={i18n}>
      <PortalLayout
        role="doctor"
        notifications={notifications}
        onNotificationClick={notif.markRead}
        onMarkAllRead={notif.markAllRead}
        onSearch={onSearch}
        onLogout={logout}
        navItems={i18n.localizedNav(nav)}
        portalLabel={i18n.portalLabelOverride ?? props.portalLabel}
        breadcrumbPrefix={i18n.breadcrumbPrefixOverride}
        locale={i18n.locale}
        onLocaleChange={i18n.setLocale}
        showLangToggle={i18n.showLangToggle}
        {...portalUser}
        {...rest}
      >
        <SubscriptionGate billingPath="/app/billing">
          <ChamberSwitcher />
          {children}
        </SubscriptionGate>
      </PortalLayout>
      <DoctorTour />
      <GlobalSearchPalette portal="doctor" />
    </PortalI18nProvider>
  );
}
