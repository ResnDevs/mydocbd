import { Link } from 'react-router-dom';
import { Calendar, ListOrdered, Clock, FileText, MessageSquare, Plus, Stethoscope } from 'lucide-react';
import { Badge, Card, KpiTile, PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT, usePortalLocale } from '../../context/PortalI18nContext';
import { useDoctorDashboard, useChamberId } from '../../hooks/clinical';
import { getSession } from '../../lib/session';

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function DashboardPage() {
  const user = getSession()?.user;
  const t = usePortalT();
  const isBn = usePortalLocale() === 'bn';
  const { chamberName } = useChamberId();
  const { data, isLoading, error, refetch } = useDoctorDashboard();
  const currentPatientId = data?.current?.patientId;
  const prescribeHref = currentPatientId ? `/app/prescribe/${currentPatientId}` : '/app/prescribe/new';
  const subActive = data?.subscription?.active !== false;
  const refills = data?.refills ?? [];
  const vitalAlerts = data?.vitalAlerts ?? [];
  const todayAppts = data?.todayAppointments ?? [];

  return (
    <DoctorPortal
      activePage="dashboard"
      title="Dashboard"
      primaryAction={{ label: 'New Prescription', href: prescribeHref }}
    >
      <PageHeader
        title={user ? `Good day, ${user.name}` : t('dashboard.title', 'Dashboard')}
        subtitle={
          chamberName
            ? `${chamberName} · ${t('dashboard.subtitle', 'live clinic data')}`
            : t('dashboard.subtitle', 'Your clinic at a glance')
        }
        actions={
          <>
            <Link to="/app/queue" className={`btn btn-ghost${isBn ? ' bn' : ''}`}>
              {t('dashboard.openQueue', 'Open queue')}
            </Link>
            <Link to={prescribeHref} className={`btn btn-primary${isBn ? ' bn' : ''}`}>
              <Plus size={16} /> {t('dashboard.newRx', 'New prescription')}
            </Link>
          </>
        }
      />

      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            {!subActive && (
              <div className="auth-banner warn" style={{ marginBottom: 16 }}>
                Subscription {data.subscription?.status ?? 'inactive'} — prescribing may be blocked.
                {data.subscription?.planName ? ` Plan: ${data.subscription.planName}.` : ''} Contact platform admin to renew.
              </div>
            )}

            {data.current && (
              <div style={{ marginBottom: 16, border: '1px solid color-mix(in srgb, var(--color-primary) 35%, transparent)', borderRadius: 12 }}>
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', flexWrap: 'wrap' }}>
                  <div className="token" style={{ background: 'var(--color-primary)', color: '#fff' }}>
                    {data.current.token}
                  </div>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>
                      {t('common.inConsultation', 'In consultation')}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>{data.current.name}</div>
                    <div className="muted" style={{ fontSize: 13 }}>{data.current.meta}</div>
                  </div>
                  <Link
                    to={data.current.patientId ? `/app/prescribe/${data.current.patientId}` : prescribeHref}
                    className="btn btn-primary"
                  >
                    <Stethoscope size={16} /> Write Rx
                  </Link>
                  <Link to="/app/queue" className="btn btn-soft">
                    Queue
                  </Link>
                </div>
              </Card>
              </div>
            )}

            <div className="kpis">
              {data.kpis.map((kpi, i) => {
                const Icon = [ListOrdered, Calendar, Clock, FileText][i] ?? FileText;
                return (
                  <KpiTile
                    key={kpi.label}
                    value={kpi.value}
                    label={kpi.label}
                    icon={<Icon size={20} />}
                    iconBg={kpi.iconBg}
                    iconColor={kpi.iconColor}
                  />
                );
              })}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 10,
                margin: '0 0 16px',
              }}
            >
              <Link to="/app/patients" className="btn btn-soft" style={{ justifyContent: 'center' }}>
                Patients · {data.stats?.patients ?? '—'}
              </Link>
              <Link to="/app/messages" className="btn btn-soft" style={{ justifyContent: 'center' }}>
                <MessageSquare size={15} /> Alerts · {data.stats?.unreadMessages ?? 0}
              </Link>
              <Link to="/app/appointments" className="btn btn-soft" style={{ justifyContent: 'center' }}>
                Refills · {data.stats?.refillCount ?? 0}
              </Link>
              <Link to="/app/drugs" className="btn btn-soft" style={{ justifyContent: 'center' }}>
                Drug search
              </Link>
            </div>

            <div
              className="dash-grid"
              style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16 }}
            >
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.liveQueue', 'Live queue')}</h3>
                  <Badge variant="orange">
                    {data.queuePreview?.length ?? 0} {t('common.waitingCount', 'waiting')}
                  </Badge>
                  <Link to="/app/queue" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }}>
                    {t('common.manageQueue', 'Manage queue')}
                  </Link>
                </div>
                <div>
                  {(data.queuePreview ?? []).slice(0, 6).map((row) => (
                    <div key={row.token} className="qrow">
                      <div className="token">{row.token}</div>
                      <div style={{ flex: 1 }}>
                        <div className="nm">{row.name}</div>
                        <div className="meta">{row.meta}</div>
                        {row.initialDiagnosis && (
                          <div style={{ fontSize: 12, color: 'var(--color-primary)', marginTop: 4, fontWeight: 600 }}>
                            Dx: {row.initialDiagnosis}
                          </div>
                        )}
                      </div>
                      {row.patientId && (
                        <Link to={`/app/patients/${row.patientId}`} className="btn btn-ghost btn-sm">
                          Open
                        </Link>
                      )}
                    </div>
                  ))}
                  {!data.current && (data.queuePreview?.length ?? 0) === 0 && (
                    <p className="text-muted" style={{ padding: 20 }}>
                      {t(
                        'dashboard.noPatientsInQueue',
                        'No patients in queue — assistants can check in patients from the desk.',
                      )}
                    </p>
                  )}
                </div>
              </Card>

              <div style={{ display: 'grid', gap: 16 }}>
                <Card>
                  <div className="card-h">
                    <h3>Today’s schedule</h3>
                    <Badge>{todayAppts.length}</Badge>
                    <Link to="/app/appointments" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }}>
                      All
                    </Link>
                  </div>
                  {todayAppts.length === 0 ? (
                    <p className="muted" style={{ padding: '14px 20px', margin: 0, fontSize: 13 }}>
                      No confirmed appointments today.
                    </p>
                  ) : (
                    todayAppts.map((a) => (
                      <Link
                        key={a.id}
                        to={`/app/patients/${a.patientId}`}
                        className="qrow"
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        <div className="token" style={{ minWidth: 54, fontSize: 12 }}>
                          {fmtTime(a.time)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div className="nm">{a.name}</div>
                          <div className="meta">
                            {a.type} · {a.status}
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </Card>

                {vitalAlerts.length > 0 && (
                  <Card>
                    <div className="card-h">
                      <h3>{t('dashboard.criticalReadings', 'Critical readings')}</h3>
                      <Badge variant="orange">{vitalAlerts.length}</Badge>
                    </div>
                    {vitalAlerts.slice(0, 4).map((a) => (
                      <Link
                        key={a.patientId}
                        to={`/app/patients/${a.patientId}`}
                        className="qrow"
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        <div className="avatar-init" style={{ background: 'var(--tint-pink, #FAEEF1)', color: '#c0392b' }}>
                          {a.init}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{a.name}</div>
                          <div style={{ fontSize: 12.5, color: '#c0392b', fontWeight: 600 }}>⚠ {a.label}</div>
                        </div>
                      </Link>
                    ))}
                  </Card>
                )}

                {refills.length > 0 && (
                  <Card>
                    <div className="card-h">
                      <h3>{t('dashboard.refillRequests', 'Refill requests')}</h3>
                      <Badge variant="orange">{refills.length}</Badge>
                      <Link to="/app/appointments" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }}>
                        {t('common.review', 'Review')}
                      </Link>
                    </div>
                    {refills.slice(0, 4).map((r) => (
                      <div key={r.id} className="qrow">
                        <div className="avatar-init" style={{ background: 'var(--tint-yellow)', color: '#8A7515' }}>
                          {r.initials}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{r.patientName}</div>
                          <div className="meta" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {r.note ?? t('dashboard.refillNoNote', 'Prescription refill requested')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </Card>
                )}
              </div>
            </div>

            <style>{`
              @media (max-width: 900px) {
                .dash-grid { grid-template-columns: 1fr !important; }
              }
            `}</style>
          </>
        )}
      </PageState>
    </DoctorPortal>
  );
}
