import { Badge, Card, KpiTile, PageHeader } from '@connected-care/ui';
import { Users, FileText, Stethoscope, Building2 } from 'lucide-react';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useAdminDashboard } from '../../hooks/clinical';

const icons = [Users, FileText, Stethoscope, Building2];

export default function DashboardPage() {
  const t = usePortalT();
  const { data, isLoading, error, refetch } = useAdminDashboard();

  return (
    <AdminPortal activePage="dashboard" title="Dashboard">
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <PageHeader title={data.title} subtitle={data.subtitle} />
            <div className="grid-4">
              {data.kpis.map((k, i) => {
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
            <div className="grid-2-wide" style={{ marginBottom: 18 }}>
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.patientVolume', 'Patient volume')}</h3>
                  <span className="sub" style={{ marginLeft: 'auto' }}>
                    {t('common.liveData', 'Live data')}
                  </span>
                </div>
                <div
                  style={{
                    padding: 20,
                    height: 200,
                    background: 'linear-gradient(180deg, var(--tint-blue) 0%, transparent 100%)',
                    borderRadius: 8,
                    margin: '0 20px 20px',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'var(--color-muted)',
                  }}
                >
                  {t('dashboard.chartsHint', 'Charts available in analytics export')}
                </div>
              </Card>
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.prescriptionsByBranch', 'Prescriptions by branch')}</h3>
                </div>
                <div style={{ padding: '10px 20px 16px' }}>
                  {data.revenueByBranch.map((b) => (
                    <div key={b.branch} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 0', borderBottom: '1px solid var(--color-border)' }}>
                      <span>{b.branch}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ height: 8, width: 150, background: 'var(--color-surface)', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${b.widthPercent}%`, background: b.color, borderRadius: 999 }} />
                        </div>
                        <b>{b.amount}</b>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
            <div className="grid-2">
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.topDoctors', 'Top doctors')}</h3>
                </div>
                {data.topDoctors.length === 0 ? (
                  <p className="muted" style={{ padding: 20 }}>
                    {t('dashboard.noPrescriptionData', 'No prescription data yet')}
                  </p>
                ) : (
                  data.topDoctors.map((d) => (
                    <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '13px 20px', borderBottom: '1px solid var(--color-border)' }}>
                      <div className="avatar-init" style={{ background: d.avatarGradient }}>
                        {d.initials}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600 }}>{d.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                          {d.specialty} · {d.branch}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700 }}>{d.patientCount}</div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>{t('common.prescriptions', 'prescriptions')}</div>
                      </div>
                    </div>
                  ))
                )}
              </Card>
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.recentActivity', 'Recent activity')}</h3>
                  <Badge variant="blue">{data.recentActivity.length}</Badge>
                </div>
                {data.recentActivity.map((a, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 20px', borderBottom: '1px solid var(--color-border)' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 9, background: a.iconBg, color: a.iconColor, display: 'grid', placeItems: 'center', fontSize: 12 }}>
                      •
                    </div>
                    <div style={{ flex: 1, fontSize: 13 }}>
                      <b>{a.actor}</b> {a.action}
                    </div>
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      {a.timeAgo}
                    </span>
                  </div>
                ))}
              </Card>
            </div>
          </>
        )}
      </PageState>
    </AdminPortal>
  );
}
