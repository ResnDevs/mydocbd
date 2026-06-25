import { Card, KpiTile, PageHeader } from '@connected-care/ui';
import { BarChart3 } from 'lucide-react';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useChamberId, useDoctorAnalytics, useDoctorDashboard } from '../../hooks/clinical';

function MiniBarChart({ data, field, color }: { data: Array<{ label: string; patients: number; prescriptions: number }>; field: 'patients' | 'prescriptions'; color: string }) {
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
  const { chamberName } = useChamberId();
  const { data, isLoading, error, refetch } = useDoctorDashboard();
  const analytics = useDoctorAnalytics();

  return (
    <DoctorPortal activePage="analytics" title="Analytics">
      <PageHeader
        title={t('analytics.title', 'Clinic analytics')}
        subtitle={`${chamberName ?? 'Your chamber'} · ${new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`}
      />
      <PageState loading={isLoading || analytics.isLoading} error={error ?? analytics.error} onRetry={() => { refetch(); void analytics.refetch(); }}>
        {data && (
          <>
            <div className="grid-4">
              {data.kpis.map((k) => (
                <KpiTile
                  key={k.label}
                  value={k.value}
                  label={k.label}
                  icon={<BarChart3 size={20} />}
                  iconBg={k.iconBg}
                  iconColor={k.iconColor}
                />
              ))}
            </div>
            {analytics.data && (
              <div className="grid-2" style={{ marginTop: 18 }}>
                <Card>
                  <div className="card-h"><h3>Patient volume (6 weeks)</h3></div>
                  <div style={{ padding: 20 }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="patients" color="#8CB9F3" />
                  </div>
                </Card>
                <Card>
                  <div className="card-h"><h3>Prescriptions issued</h3></div>
                  <div style={{ padding: 20 }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="prescriptions" color="#A6CCC1" />
                  </div>
                </Card>
                <Card>
                  <div className="card-h"><h3>Top diagnoses</h3></div>
                  <div style={{ padding: 20 }}>
                    {analytics.data.topDiagnoses.length === 0 ? (
                      <p className="muted">No diagnosis data yet</p>
                    ) : (
                      analytics.data.topDiagnoses.map((d) => (
                        <div key={d.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
                          <span>{d.label}</span>
                          <span className="tnum" style={{ fontWeight: 600 }}>{d.count}</span>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            )}
            <div className="grid-2" style={{ marginTop: 18 }}>
              <Card>
                <div className="card-h"><h3>Queue snapshot</h3></div>
                <div style={{ padding: 20 }}>
                  {data.queuePreview.length === 0 ? (
                    <p className="muted">No patients waiting right now</p>
                  ) : (
                    data.queuePreview.map((q) => (
                      <div key={q.token} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
                        <span>{q.token} · {q.name}</span>
                        <span className="muted">{q.status}</span>
                      </div>
                    ))
                  )}
                </div>
              </Card>
              <Card>
                <div className="card-h"><h3>Current consultation</h3></div>
                <div style={{ padding: 20 }}>
                  {data.current ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: 18 }}>{data.current.name}</div>
                      <div className="muted">{data.current.meta}</div>
                    </>
                  ) : (
                    <p className="muted">No active consultation</p>
                  )}
                </div>
              </Card>
            </div>
          </>
        )}
      </PageState>
    </DoctorPortal>
  );
}
