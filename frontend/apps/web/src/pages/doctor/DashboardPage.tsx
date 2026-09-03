import { Link } from 'react-router-dom';
import { Calendar, ListOrdered, Clock, Users, Plus } from 'lucide-react';
import { Badge, Card, KpiTile, PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT, usePortalLocale } from '../../context/PortalI18nContext';
import { useDoctorDashboard, useChamberId, useRefillRequests, useVitalAlerts } from '../../hooks/clinical';
import { getSession } from '../../lib/session';

export default function DashboardPage() {
  const user = getSession()?.user;
  const t = usePortalT();
  const isBn = usePortalLocale() === 'bn';
  const { chamberName } = useChamberId();
  const { data, isLoading, error, refetch } = useDoctorDashboard();
  const { data: refills = [] } = useRefillRequests();
  const { data: vitalAlerts = [] } = useVitalAlerts();
  const currentPatientId = (data?.current as { patientId?: string } | null | undefined)?.patientId;
  const prescribeHref = currentPatientId ? `/app/prescribe/${currentPatientId}` : '/app/prescribe/new';

  return (
    <DoctorPortal
      activePage="dashboard"
      title="Dashboard"
      primaryAction={{ label: 'New Prescription', href: prescribeHref }}
    >
      <PageHeader
        title={user ? `Good day, ${user.name}` : t('dashboard.title', 'Dashboard')}
        subtitle={chamberName ? `${chamberName} · ${t('dashboard.subtitle', 'live clinic data')}` : t('dashboard.subtitle', 'Your clinic at a glance')}
        actions={
          <>
            <Link to="/app/queue" className={`btn btn-ghost${isBn ? ' bn' : ''}`}>{t('dashboard.openQueue', 'Open queue')}</Link>
            <Link to={prescribeHref} className={`btn btn-primary${isBn ? ' bn' : ''}`}>
              <Plus size={16} /> {t('dashboard.newRx', 'New prescription')}
            </Link>
          </>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <div className="kpis">
              {data.kpis.map((kpi, i) => {
                const Icon = [Calendar, ListOrdered, Clock, Users][i] ?? Users;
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
            {vitalAlerts.length > 0 && (
              <Card>
                <div className="card-h">
                  <h3>{t('dashboard.criticalReadings', 'Critical readings')}</h3>
                  <Badge variant="orange">{vitalAlerts.length}</Badge>
                </div>
                {vitalAlerts.slice(0, 5).map((a) => (
                  <Link
                    key={a.patientId}
                    to={`/app/patients/${a.patientId}`}
                    className="qrow"
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px', borderBottom: '1px solid var(--color-border)', textDecoration: 'none', color: 'inherit' }}
                  >
                    <div className="avatar-init" style={{ background: 'var(--tint-pink, #FAEEF1)', color: '#c0392b' }}>{a.init}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{a.name}</div>
                      <div style={{ fontSize: 12.5, color: '#c0392b', fontWeight: 600 }}>⚠ {a.label}</div>
                    </div>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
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
                  <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px', borderBottom: '1px solid var(--color-border)' }}>
                    <div className="avatar-init" style={{ background: 'var(--tint-yellow)', color: '#8A7515' }}>{r.initials}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{r.patientName}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.note ?? t('dashboard.refillNoNote', 'Prescription refill requested')}
                      </div>
                    </div>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                ))}
              </Card>
            )}
            <Card>
              <div className="card-h">
                <h3>{t('dashboard.quickActions', 'Quick actions')}</h3>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10, padding: '0 16px 16px' }}>
                <Link to="/app/queue" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('dashboard.openQueue', 'Open queue')}</Link>
                <Link to={prescribeHref} className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('dashboard.newRx', 'New prescription')}</Link>
                <Link to="/app/appointments" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.appointments', 'Appointments')}</Link>
                <Link to="/app/patients" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.patients', 'Patients')}</Link>
                <Link to="/app/messages" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.messages', 'Messages')}</Link>
                <Link to="/app/assistants" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.assistants', 'Assistants')}</Link>
                <Link to="/app/drugs" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.drugs', 'Drug search')}</Link>
                <Link to="/app/profile" className="btn btn-soft" style={{ justifyContent: 'center' }}>{t('nav.profile', 'Profile')}</Link>
              </div>
            </Card>
            <Card>
              <div className="card-h">
                <h3>{t('dashboard.liveQueue', 'Live queue')}</h3>
                <Badge variant="orange">{data.queuePreview?.length ?? 0} {t('common.waitingCount', 'waiting')}</Badge>
                <Link to="/app/queue" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }}>{t('common.manageQueue', 'Manage queue')}</Link>
              </div>
              <div>
                {data.current && (
                  <div className="qrow" style={{ background: 'var(--tint-primary)', borderRadius: 10, margin: '8px 12px' }}>
                    <div className="token" style={{ background: 'var(--color-primary)', color: '#fff' }}>{data.current.token}</div>
                    <div style={{ flex: 1 }}>
                      <div className="nm">{data.current.name}</div>
                      <div className="meta">{data.current.meta}</div>
                      {data.current.initialDiagnosis && (
                        <div style={{ fontSize: 12, color: 'var(--color-primary)', marginTop: 4, fontWeight: 600 }}>
                          Dx: {data.current.initialDiagnosis}
                        </div>
                      )}
                    </div>
                    <Badge variant="blue">{t('common.inConsultation', 'In consultation')}</Badge>
                  </div>
                )}
                {(data.queuePreview ?? []).slice(0, 5).map((row) => (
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
                  </div>
                ))}
                {!data.current && (data.queuePreview?.length ?? 0) === 0 && (
                  <p className="text-muted" style={{ padding: 20 }}>{t('dashboard.noPatientsInQueue', 'No patients in queue — assistants can check in patients from the desk.')}</p>
                )}
              </div>
            </Card>
          </>
        )}
      </PageState>
    </DoctorPortal>
  );
}
