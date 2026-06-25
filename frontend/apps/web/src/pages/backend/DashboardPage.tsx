import { Users, FileText, CreditCard, Smartphone, Building2, LogIn } from 'lucide-react';
import { Badge, Card, KpiTile, PageHeader } from '@connected-care/ui';
import { useQuery } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { useAdminDashboard } from './hooks';

const icons = [Users, FileText, CreditCard, Smartphone];
const platformIcons = [Building2, Users, CreditCard, LogIn];

export default function BackendDashboardPage() {
  const t = usePortalT();
  const { data, isLoading, error, refetch } = useAdminDashboard();
  const { data: platform } = useQuery({
    queryKey: ['platform-overview'],
    queryFn: () =>
      apiFetch<{ organizations: number; users: number; successfulPayments: number; logins: number }>(
        '/platform/overview',
      ),
    retry: false,
  });

  return (
    <BackendPortal activePage="dashboard" title="Dashboard">
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <PageHeader title={t('dashboard.title', 'Backend dashboard')} subtitle={t('dashboard.subtitle', 'Live data from PostgreSQL · multi-tenant API')} />
            {platform && (
              <>
                <h3 style={{ fontSize: 14, fontWeight: 600, margin: '0 0 10px', color: 'var(--color-muted)' }}>{t('dashboard.platformKpis', 'Platform KPIs')}</h3>
                <div className="grid-4" style={{ marginBottom: 20 }}>
                  {(
                    [
                      { value: platform.organizations, label: t('dashboard.organizations', 'Organizations') },
                      { value: platform.users, label: t('dashboard.users', 'Users') },
                      { value: platform.successfulPayments, label: t('dashboard.paidSubscriptions', 'Paid subscriptions') },
                      { value: platform.logins, label: t('dashboard.successfulLogins', 'Successful logins') },
                    ] as const
                  ).map((k, i) => {
                    const Icon = platformIcons[i] ?? Building2;
                    return (
                      <KpiTile
                        key={k.label}
                        value={k.value}
                        label={k.label}
                        icon={<Icon size={20} />}
                        iconBg="rgba(140,185,243,.16)"
                        iconColor="#8CB9F3"
                      />
                    );
                  })}
                </div>
              </>
            )}
            <div className="grid-4">
            {(data.kpis as Array<{ value: string | number; label: string; trend?: string; trendUp?: boolean; iconBg: string; iconColor: string }>).map((k, i) => {
              const Icon = icons[i] ?? Users;
              return (
                <KpiTile
                  key={k.label}
                  value={k.value}
                  label={k.label}
                  trend={k.trend}
                  trendUp={k.trendUp}
                  icon={<Icon size={20} />}
                  iconBg={k.iconBg}
                  iconColor={k.iconColor}
                />
              );
            })}
          </div>
          {data.recentActivity && (
            <Card>
              <div className="card-h">
                <h3>{t('dashboard.recentApiActivity', 'Recent API activity')}</h3>
                <Badge>{t('common.live', 'Live')}</Badge>
              </div>
              <div style={{ padding: '8px 20px 16px' }}>
                {(data.recentActivity as Array<{ action?: string; actor?: string; timeAgo?: string }>).map((a, i) => (
                  <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid var(--color-border)', fontSize: 13 }}>
                    <strong>{a.actor ?? 'System'}</strong> — {a.action ?? 'event'}
                    {a.timeAgo && <span style={{ color: 'var(--color-muted)', marginLeft: 8 }}>{a.timeAgo}</span>}
                  </div>
                ))}
              </div>
            </Card>
          )}
          </>
        )}
      </PageState>
    </BackendPortal>
  );
}
