import { useMemo } from 'react';
import { Card, KpiTile, PageHeader } from '@connected-care/ui';
import { BarChart3 } from 'lucide-react';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { downloadCsv } from '../../lib/csv';
import { useAppointments, useChamberId, useDoctorAnalytics, useDoctorDashboard } from '../../hooks/clinical';

function MiniBarChart({
  data,
  field,
  color,
}: {
  data: Array<{ label: string; patients: number; prescriptions: number; revenueBdt?: number }>;
  field: 'patients' | 'prescriptions' | 'revenueBdt';
  color: string;
}) {
  const max = Math.max(...data.map((d) => (d[field] as number) ?? 0), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, padding: '8px 0' }}>
      {data.map((d) => {
        const val = (d[field] as number) ?? 0;
        return (
          <div key={d.label} style={{ flex: 1, textAlign: 'center' }}>
            <div
              style={{
                height: `${Math.round((val / max) * 100)}%`,
                minHeight: val ? 4 : 0,
                background: color,
                borderRadius: 4,
                margin: '0 auto 6px',
                width: '80%',
                maxWidth: 40,
              }}
            />
            <div className="muted" style={{ fontSize: 10 }}>{d.label}</div>
            <div style={{ fontSize: 11, fontWeight: 600 }}>{field === 'revenueBdt' ? `৳${val}` : val}</div>
          </div>
        );
      })}
    </div>
  );
}

export default function AnalyticsPage() {
  const t = usePortalT();
  const { chamberName } = useChamberId();
  const { data, isLoading, error, refetch } = useDoctorDashboard();
  const analytics = useDoctorAnalytics();
  const { data: appointments = [] } = useAppointments();

  const outcomes = useMemo(() => {
    const total = appointments.length || 1;
    const completed = appointments.filter((a) => a.status === 'completed').length;
    const cancelled = appointments.filter((a) => a.status === 'cancelled').length;
    const noShows = appointments.filter((a) => a.status === 'no_show').length;
    const confirmed = appointments.filter((a) => a.status === 'confirmed' || a.status === 'pending').length;
    return {
      completed,
      cancelled,
      noShows,
      confirmed,
      completionRate: Math.round((completed / total) * 100),
      cancelRate: Math.round((cancelled / total) * 100),
      noShowRate: Math.round((noShows / total) * 100),
    };
  }, [appointments]);

  return (
    <DoctorPortal activePage="analytics" title="Analytics">
      <PageHeader
        title={t('analytics.title', 'Clinic analytics')}
        subtitle={`${chamberName ?? 'Your chamber'} · ${new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`}
        actions={
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() =>
              downloadCsv(
                `analytics-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Metric', 'Value'],
                [
                  ['Completion rate %', outcomes.completionRate],
                  ['Cancel rate %', outcomes.cancelRate],
                  ['Completed', outcomes.completed],
                  ['Cancelled', outcomes.cancelled],
                  ['Upcoming', outcomes.confirmed],
                  ...(analytics.data?.topDiagnoses.map((d) => [d.label, d.count] as [string, number]) ?? []),
                ],
              )
            }
          >
            Export CSV
          </button>
        }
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginTop: 18 }}>
              <Card>
                <div className="card-h"><h3>Completion rate</h3></div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 32, fontWeight: 700 }}>{outcomes.completionRate}%</div>
                  <div className="muted" style={{ fontSize: 13 }}>{outcomes.completed} completed visits</div>
                </div>
              </Card>
              <Card>
                <div className="card-h"><h3>No-show rate</h3></div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 32, fontWeight: 700 }}>{analytics.data?.outcomes?.noShowRate ?? outcomes.noShowRate}%</div>
                  <div className="muted" style={{ fontSize: 13 }}>{analytics.data?.outcomes?.noShows ?? outcomes.noShows} no-shows (6w)</div>
                </div>
              </Card>
              <Card>
                <div className="card-h"><h3>Revenue (6 weeks)</h3></div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>৳ {(analytics.data?.outcomes?.revenue6wBdt ?? 0).toLocaleString('en-BD')}</div>
                  <div className="muted" style={{ fontSize: 13 }}>Paid desk invoices</div>
                </div>
              </Card>
              <Card>
                <div className="card-h"><h3>New vs returning</h3></div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {analytics.data?.outcomes?.newVisits ?? 0} / {analytics.data?.outcomes?.returningVisits ?? 0}
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>New · returning visits</div>
                </div>
              </Card>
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
                  <div className="card-h"><h3>Collected revenue</h3></div>
                  <div style={{ padding: 20 }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="revenueBdt" color="#C9A227" />
                  </div>
                </Card>
                <Card>
                  <div className="card-h"><h3>Prescriptions issued</h3></div>
                  <div style={{ padding: 20 }}>
                    <MiniBarChart data={analytics.data.weeklyVolume} field="prescriptions" color="#A6CCC1" />
                  </div>
                </Card>
                <Card>
                  <div className="card-h"><h3>Peak hours (6 weeks)</h3></div>
                  <div style={{ padding: 20, display: 'flex', alignItems: 'flex-end', gap: 4, height: 140 }}>
                    {(analytics.data.peakHours ?? []).map((h) => {
                      const max = Math.max(...(analytics.data?.peakHours ?? []).map((x) => x.count), 1);
                      return (
                        <div key={h.hour} style={{ flex: 1, textAlign: 'center' }}>
                          <div
                            style={{
                              height: `${Math.round((h.count / max) * 100)}%`,
                              minHeight: h.count ? 3 : 0,
                              background: '#7C9CBF',
                              borderRadius: 3,
                              margin: '0 auto 4px',
                            }}
                          />
                          <div className="muted" style={{ fontSize: 9 }}>{h.hour}</div>
                        </div>
                      );
                    })}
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
