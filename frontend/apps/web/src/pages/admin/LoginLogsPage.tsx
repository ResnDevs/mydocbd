import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useQuery } from '@tanstack/react-query';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { getSession } from '../../lib/session';

export default function LoginLogsPage() {
  const t = usePortalT();
  const isPlatform = getSession()?.user?.orgSlug === 'connected-care-platform';

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['login-logs'],
    queryFn: () =>
      apiFetch<Array<{ id: string; phone: string; role: string | null; success: boolean; ip: string | null; createdAt: string }>>(
        isPlatform ? '/platform/login-logs' : '/platform/login-logs',
      ),
    enabled: isPlatform,
  });

  if (!isPlatform) {
    return (
      <AdminPortal activePage="login-logs" title="Login Logs">
        <PageHeader title={t('loginLogs.title', 'Login logs')} subtitle={t('loginLogs.platformOnly', 'Platform owner only')} />
        <Card>
          <p style={{ padding: 24, color: 'var(--color-muted)' }}>{t('loginLogs.unavailable', 'Login logs are available in the platform admin console.')}</p>
        </Card>
      </AdminPortal>
    );
  }

  return (
    <AdminPortal activePage="login-logs" title="Login Logs">
      <PageHeader title={t('loginLogs.title', 'Login logs')} subtitle={t('loginLogs.subtitle', 'Authentication attempts across the platform')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          {data.map((l) => (
            <div key={l.id} style={{ display: 'flex', gap: 12, padding: '11px 20px', borderBottom: '1px solid var(--color-border)', fontSize: 13 }}>
              <span style={{ flex: 1 }}>{l.phone}</span>
              <span>{l.role ?? '—'}</span>
              <Badge variant={l.success ? 'success' : 'danger'}>{l.success ? t('common.ok', 'OK') : t('common.failed', 'Failed')}</Badge>
              <span className="muted">{l.ip ?? '—'}</span>
              <span className="muted">{new Date(l.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </Card>
      </PageState>
    </AdminPortal>
  );
}
