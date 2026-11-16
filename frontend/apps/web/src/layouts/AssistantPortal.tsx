import { PortalLayout, assistantNav } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import { PortalI18nProvider } from '../context/PortalI18nContext';
import { useAssistantNotifications } from '../hooks/useAssistantNotifications';
import { useNotificationActions } from '../hooks/useNotificationActions';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import { usePortalI18n } from '../hooks/usePortalI18n';
import { GlobalSearchPalette } from '../components/GlobalSearchPalette';
import { SubscriptionGate } from '../components/SubscriptionGate';
import { usePortalSession } from '../hooks/usePortalSession';
import { BranchSwitcher } from '../components/BranchSwitcher';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout'>;

function AssistantPortalInner(props: Props) {
  const { data: notifications = [] } = useAssistantNotifications();
  const notif = useNotificationActions();
  const onSearch = useGlobalSearch('/desk/patients');
  const { logout, portalUser } = usePortalSession();
  const i18n = usePortalI18n('assistant');
  const { children, ...rest } = props;
  return (
    <PortalI18nProvider value={i18n}>
      <PortalLayout
        role="assistant"
        notifications={notifications}
        onNotificationClick={notif.markRead}
        onMarkAllRead={notif.markAllRead}
        onSearch={onSearch}
        onLogout={logout}
        navItems={i18n.localizedNav(assistantNav)}
        portalLabel={i18n.portalLabelOverride}
        locale={i18n.locale}
        onLocaleChange={i18n.setLocale}
        showLangToggle={i18n.showLangToggle}
        topActions={<BranchSwitcher />}
        {...portalUser}
        {...rest}
      >
        <SubscriptionGate>{children}</SubscriptionGate>
      </PortalLayout>
      <GlobalSearchPalette portal="assistant" />
    </PortalI18nProvider>
  );
}

export function AssistantPortal(props: Props) {
  return <AssistantPortalInner {...props} />;
}
