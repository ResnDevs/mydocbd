import { Link } from 'react-router-dom';
import { Calendar, ListOrdered, Clock, FileText, MessageSquare, Plus, Stethoscope, TriangleAlert } from 'lucide-react';
import { Badge, Card, Grid, KpiTile, LinkButton, PageHeader, Row, Spacer, Stack } from '@connected-care/ui';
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
  const bn = isBn ? 'bn' : undefined;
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
            <LinkButton to="/app/queue" className={bn}>
              {t('dashboard.openQueue', 'Open queue')}
            </LinkButton>
            <LinkButton to={prescribeHref} variant="primary" icon={Plus} className={bn}>
              {t('dashboard.newRx', 'New prescription')}
            </LinkButton>
          </>
        }
      />

      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <Stack>
            {!subActive && (
              <div className="auth-banner warn" role="status">
                Subscription {data.subscription?.status ?? 'inactive'} — prescribing may be blocked.
                {data.subscription?.planName ? ` Plan: ${data.subscription.planName}.` : ''} Contact platform admin to renew.
              </div>
            )}

            {data.current && (
              <Card className="cc-callout">
                <Row gap={3} className="card-pad">
                  <div className="token token-primary">{data.current.token}</div>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div className="cc-section-title">{t('common.inConsultation', 'In consultation')}</div>
                    <div className="cc-callout-name">{data.current.name}</div>
                    <div className="muted">{data.current.meta}</div>
                  </div>
                  <LinkButton
                    to={data.current.patientId ? `/app/prescribe/${data.current.patientId}` : prescribeHref}
                    variant="primary"
                    icon={Stethoscope}
                  >
                    Write Rx
                  </LinkButton>
                  <LinkButton to="/app/queue" variant="soft">
                    Queue
                  </LinkButton>
                </Row>
              </Card>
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

            <Grid min={160} gap={2}>
              <LinkButton to="/app/patients" variant="soft" block>
                Patients · {data.stats?.patients ?? '—'}
              </LinkButton>
              <LinkButton to="/app/messages" variant="soft" icon={MessageSquare} block>
                Alerts · {data.stats?.unreadMessages ?? 0}
              </LinkButton>
              <LinkButton to="/app/appointments" variant="soft" block>
                Refills · {data.stats?.refillCount ?? 0}
              </LinkButton>
              <LinkButton to="/app/drugs" variant="soft" block>
                Drug search
              </LinkButton>
            </Grid>

            <div className="dash-split">
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.liveQueue', 'Live queue')}</h3>
                  <Badge variant="orange">
                    {data.queuePreview?.length ?? 0} {t('common.waitingCount', 'waiting')}
                  </Badge>
                  <Spacer />
                  <LinkButton to="/app/queue" variant="soft" size="sm">
                    {t('common.manageQueue', 'Manage queue')}
                  </LinkButton>
                </div>
                <div>
                  {(data.queuePreview ?? []).slice(0, 6).map((row) => (
                    <div key={row.token} className="qrow">
                      <div className="token">{row.token}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="nm">{row.name}</div>
                        <div className="meta">{row.meta}</div>
                        {row.initialDiagnosis && <div className="qrow-dx">Dx: {row.initialDiagnosis}</div>}
                      </div>
                      {row.patientId && (
                        <LinkButton to={`/app/patients/${row.patientId}`} size="sm">
                          Open
                        </LinkButton>
                      )}
                    </div>
                  ))}
                  {!data.current && (data.queuePreview?.length ?? 0) === 0 && (
                    <p className="qrow-empty">
                      {t(
                        'dashboard.noPatientsInQueue',
                        'No patients in queue — assistants can check in patients from the desk.',
                      )}
                    </p>
                  )}
                </div>
              </Card>

              <Stack>
                <Card>
                  <div className="card-h">
                    <h3>Today’s schedule</h3>
                    <Badge>{todayAppts.length}</Badge>
                    <Spacer />
                    <LinkButton to="/app/appointments" variant="soft" size="sm">
                      All
                    </LinkButton>
                  </div>
                  {todayAppts.length === 0 ? (
                    <p className="qrow-empty">No confirmed appointments today.</p>
                  ) : (
                    todayAppts.map((a) => (
                      <Link key={a.id} to={`/app/patients/${a.patientId}`} className="qrow qrow-link">
                        <div className="token token-time">{fmtTime(a.time)}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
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
                      <Link key={a.patientId} to={`/app/patients/${a.patientId}`} className="qrow qrow-link">
                        <div className="avatar-init avatar-alert">{a.init}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="nm">{a.name}</div>
                          <div className="cc-alert-text">
                            <TriangleAlert size={13} aria-hidden /> {a.label}
                          </div>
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
                      <Spacer />
                      <LinkButton to="/app/appointments" variant="soft" size="sm">
                        {t('common.review', 'Review')}
                      </LinkButton>
                    </div>
                    {refills.slice(0, 4).map((r) => (
                      <div key={r.id} className="qrow">
                        <div className="avatar-init avatar-warn">{r.initials}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="nm">{r.patientName}</div>
                          <div className="meta truncate">
                            {r.note ?? t('dashboard.refillNoNote', 'Prescription refill requested')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </Card>
                )}
              </Stack>
            </div>
          </Stack>
        )}
      </PageState>
    </DoctorPortal>
  );
}
