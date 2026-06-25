import { PortalLayout } from '@connected-care/ui';
import type { PortalLayoutProps } from '@connected-care/ui';
import type { Notification } from '@connected-care/types';
import { useOptionalPatient } from '../../../patient-pwa/src/context/PatientContext';
import { usePortalSession } from '../hooks/usePortalSession';

type Props = Omit<PortalLayoutProps, 'role' | 'notifications' | 'onSearch' | 'onLogout'>;

function mapPatientAlerts(alerts: { id: string; title: string; detail: string; time: string; href?: string | null }[]): Notification[] {
  return alerts.map((a) => ({
    id: a.id,
    cat: 'system',
    text: a.title,
    meta: a.detail || a.time,
    unread: true,
    href: a.href || '/patient/desktop',
  }));
}

export function PatientPortal(props: Props) {
  const { logout, portalUser } = usePortalSession();
  const patient = useOptionalPatient();
  const notifications = mapPatientAlerts(patient?.alerts ?? []);
  return <PortalLayout role="patient" notifications={notifications} onLogout={logout} {...portalUser} {...props} />;
}
