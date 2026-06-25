import { Card, KpiTile, PageHeader } from '@connected-care/ui';
import { Users, FileText, Stethoscope, Building2 } from 'lucide-react';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useAdminAnalytics, useAdminDashboard } from '../../hooks/clinical';

const icons = [Users, FileText, Stethoscope, Building2];

function MiniBarChart({
  data,
  field,
  color,
}: {
  data: Array<{ label: string; patients: number; prescriptions: number }>;
  field: 'patients' | 'prescriptions';
  color: string;
}) {
  const max = Math.max(...data.map((d) => d[field]), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, padding: '8px 0' }}>
      {data.map((d) => (
        <div key={d.label} style={{ flex: 1, textAlign: 'center' }}>
          <div
            style={{
              height: `${Math.round((d[field] / max) * 100)}%`,
              minHeight: d[field] ? 4 : 0,
              background: color,
              borderRadius: 4,
              margin: '0 auto 6px',
              width: '80%',
              maxWidth: 40,
            }}
          />
          <div className="muted" style={{ fontSize: 10 }}>{d.label}</div>
          <div style={{ fontSize: 11, fontWeight: 600 }}>{d[field]}</div>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const t = usePortalT();
  const { data, isLoading, error, refetch } = useAdminDashboard();
  const analytics = useAdminAnalytics();

  return (
    <AdminPortal activePage="analytics" title="Analytics">
      <PageState loading={isLoading || analytics.isLoading} error={error ?? analytics.error} onRetry={() => { refetch(); void analytics.refetch(); }}>
        {data && (
          <>
            <PageHeader title={t('analytics.title', 'Organization analytics')} subtitle={data.subtitle} />
            <div className="grid-4">
              {data.kpis.map((k, i) => {
                const Icon = icons[i] ?? Users;
                return (
                  <KpiTile
                    key={k.label}
                    value={k.value}
                    label={k.label}
                    icon={<Icon size={20} />}
                    iconBg={k.iconBg}
                    iconColor={k.iconColor}
                  />
                );
              })}
            </div>
            {analytics.data?.weeklyVolume && (
              <div className="grid-2" style={{ marginTop: 18 }}>
                <Card>
                  <div className="card-h"><h3>{t('analytics.weeklyPatients', 'Weekly patient visits')}</h3></div>
                  <div style={{ padding: '0 20px 16px' }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="patients" color="var(--color-blue)" />
                  </div>
                </Card>
                <Card>
                  <div className="card-h"><h3>{t('analytics.weeklyRx', 'Prescriptions issued')}</h3></div>
                  <div style={{ padding: '0 20px 16px' }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="prescriptions" color="var(--color-mint)" />
                  </div>
                </Card>
              </div>
            )}
            <div style={{ marginTop: 18 }}>
            <Card>
              <div className="card-h">
                <h3>{t('analytics.prescriptionsByBranch', 'Prescriptions by branch')}</h3>
              </div>
              <div style={{ padding: '10px 20px 16px' }}>
                {data.revenueByBranch.map((b) => (
                  <div key={b.branch} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
                    <span>{b.branch}</span>
                    <b>{b.amount}</b>
                  </div>
                ))}
              </div>
            </Card>
            </div>
          </>
        )}
      </PageState>
    </AdminPortal>
  );
}
