import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { WeekSchedule } from '../../components/WeekSchedule';
import { usePortalT } from '../../context/PortalI18nContext';
import { downloadCsv } from '../../lib/csv';
import {
  useAppointmentSlots,
  useChamberId,
  useAppointmentActions,
  useAppointmentManage,
  useAppointmentRequests,
  useAppointments,
  useDoctorProfile,
  useRefillRequests,
  useRefillActions,
} from '../../hooks/clinical';

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function AppointmentsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const [view, setView] = useState<'list' | 'week'>('week');
  const { chamberId, chamberName } = useChamberId();
  const { data: profile } = useDoctorProfile();
  const { data: appointments = [], isLoading, error, refetch } = useAppointments();
  const { data: pending = [] } = useAppointmentRequests();
  const { approve, decline } = useAppointmentActions();
  const { cancel, complete, noShow } = useAppointmentManage();
  const { data: refills = [] } = useRefillRequests();
  const { approve: approveRefill, decline: declineRefill } = useRefillActions();
  const { data: slots = [] } = useAppointmentSlots({
    doctorId: profile?.id,
    chamberId,
    enabled: !!profile?.id,
  });

  const waitlist = pending.filter((r) => r.source === 'waitlist');
  const otherPending = pending.filter((r) => r.source !== 'waitlist');

  const runManage = async (id: string, action: 'cancel' | 'complete' | 'no_show', name: string) => {
    try {
      if (action === 'cancel') {
        if (!window.confirm(`Cancel appointment for ${name}?`)) return;
        await cancel.mutateAsync(id);
        showToast('Appointment cancelled — waitlist notified if anyone is waiting');
      } else if (action === 'no_show') {
        if (!window.confirm(`Mark ${name} as no-show?`)) return;
        await noShow.mutateAsync(id);
        showToast('Marked no-show');
      } else {
        await complete.mutateAsync(id);
        showToast('Marked completed');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <DoctorPortal activePage="appointments" title="Appointments">
      <PageHeader
        title={t('appointments.title', 'Appointments')}
        subtitle={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${chamberName ? ` · ${chamberName}` : ''}`}
        actions={
          <>
            <button type="button" className={`btn btn-sm ${view === 'week' ? 'btn-primary' : 'btn-soft'}`} onClick={() => setView('week')}>
              Week
            </button>
            <button type="button" className={`btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-soft'}`} onClick={() => setView('list')}>
              List
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() =>
                downloadCsv(
                  `appointments-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['When', 'Patient', 'Status', 'Type', 'Chamber', 'Dx'],
                  appointments.map((a) => [a.time, a.name, a.status, a.type, a.meta, a.initialDiagnosis ?? '']),
                )
              }
            >
              Export CSV
            </button>
          </>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {waitlist.length > 0 && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-h">
              <h3>Waitlist</h3>
              <Badge variant="orange">{waitlist.length}</Badge>
            </div>
            {waitlist.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div className="avatar-init" style={{ background: r.avatarColors[0], color: r.avatarColors[1] }}>
                  {r.initials}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>
                    {r.name} · {r.ageMeta}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                    Waiting for an opening · {r.reason || 'No note'}
                    {r.slot ? ` · preferred ${formatTime(r.slot)}` : ''}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" disabled={decline.isPending} onClick={() => decline.mutate(r.id)}>
                  Remove
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={approve.isPending} onClick={() => approve.mutate(r.id)}>
                  Offer slot
                </button>
              </div>
            ))}
          </div>
        )}
        {otherPending.length > 0 && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-h">
              <h3>{t('appointments.pendingRequests', 'Pending requests')}</h3>
              <Badge variant="orange">{otherPending.length}</Badge>
            </div>
            {otherPending.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div className="avatar-init" style={{ background: r.avatarColors[0], color: r.avatarColors[1] }}>
                  {r.initials}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>
                    {r.name} · {r.ageMeta}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                    {r.source === 'reschedule' && <Badge variant="orange">{t('common.reschedule', 'Reschedule')} · </Badge>}
                    {r.initialDiagnosis && <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Dx: {r.initialDiagnosis} · </span>}
                    {r.reason}
                    {r.slot ? ` · ${formatTime(r.slot)}` : ''} · via {r.source}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" disabled={decline.isPending} onClick={() => decline.mutate(r.id)}>
                  {t('common.decline', 'Decline')}
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={approve.isPending} onClick={() => approve.mutate(r.id)}>
                  {t('common.approve', 'Approve')}
                </button>
              </div>
            ))}
          </div>
        )}
        {refills.length > 0 && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-h">
              <h3>{t('refills.title', 'Refill requests')}</h3>
              <Badge variant="orange">{refills.length}</Badge>
            </div>
            {refills.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div className="avatar-init" style={{ background: '#FBE8C0', color: '#8A7515' }}>{r.initials}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{r.patientName}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                    {r.note || t('refills.defaultNote', 'Requested a prescription refill')}
                    {r.prescriptionId ? ` · ${t('refills.fromRx', 'from Rx')} ${r.prescriptionId}` : ''}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" disabled={declineRefill.isPending} onClick={() => declineRefill.mutate(r.id)}>
                  {t('common.decline', 'Decline')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={approveRefill.isPending}
                  onClick={() =>
                    approveRefill.mutate(r.id, {
                      onSuccess: (res) =>
                        showToast(
                          res.draftPrescriptionId
                            ? t('refills.approvedDraft', 'Approved — draft prescription created')
                            : t('refills.approved', 'Refill approved'),
                        ),
                    })
                  }
                >
                  {t('common.approve', 'Approve')}
                </button>
              </div>
            ))}
          </div>
        )}
        <Card>
          <div className="card-h">
            <h3>{t('appointments.availability', 'Upcoming open slots')}</h3>
            <Badge>{slots.length}</Badge>
          </div>
          <div style={{ padding: '12px 20px 16px' }}>
            <p className="muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
              {t('appointments.manageInChambers', 'Set your weekly hours, leave days and slots in')}{' '}
              <Link to="/app/chambers" style={{ fontWeight: 600 }}>{t('nav.chambers', 'Chambers → Availability')}</Link>.
              {' '}{t('appointments.patientsSeeSlots', 'Patients book only from your published availability.')}
            </p>
            {slots.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>{t('appointments.noOpenSlots', 'No upcoming open slots — add availability in Chambers.')}</p>
            ) : (
              slots.slice(0, 12).map((s) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <div style={{ flex: 1, fontSize: 13 }}>
                    {new Date(s.startsAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    <span className="muted"> · {s.chamberName}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
        <Card>
          <div className="card-h">
            <h3>{view === 'week' ? 'Week calendar' : t('appointments.todaysSchedule', "Today's schedule")}</h3>
            <Badge>{appointments.length}</Badge>
          </div>
          {appointments.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('appointments.noAppointments', 'No appointments scheduled')}
            </p>
          ) : view === 'week' ? (
            <div style={{ padding: '8px 16px 16px' }}>
              <WeekSchedule items={appointments} onOpen={(id) => {
                const el = document.getElementById(`appt-${id}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setView('list');
              }} />
            </div>
          ) : (
            appointments.map((a) => (
              <div
                id={`appt-${a.id}`}
                key={a.id}
                className="appt"
                style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}
              >
                <div className="time" style={{ fontWeight: 700, width: 62 }}>
                  {formatTime(a.time)}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{a.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                    {a.initialDiagnosis && (
                      <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Dx: {a.initialDiagnosis} · </span>
                    )}
                    {a.meta}
                  </div>
                </div>
                <Badge variant={a.status === 'confirmed' ? 'success' : a.status === 'pending' ? 'yellow' : a.status === 'completed' ? 'mint' : a.status === 'no_show' ? 'orange' : 'danger'}>{a.status === 'no_show' ? 'no-show' : a.status}</Badge>
                {a.type === 'video' && (
                  <>
                    <Badge variant="blue">{t('common.video', 'Video')}</Badge>
                    {a.status === 'confirmed' && (
                      <Link to={`/app/teleconsult/${a.id}`} className="btn btn-primary btn-sm">{t('common.joinVideo', 'Join')}</Link>
                    )}
                  </>
                )}
                {(a.status === 'confirmed' || a.status === 'pending') && (
                  <>
                    <button type="button" className="btn btn-soft btn-sm" disabled={complete.isPending} onClick={() => void runManage(a.id, 'complete', a.name)}>
                      Done
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={noShow.isPending} onClick={() => void runManage(a.id, 'no_show', a.name)}>
                      No-show
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={cancel.isPending} onClick={() => void runManage(a.id, 'cancel', a.name)}>
                      Cancel
                    </button>
                  </>
                )}
                <Link to={`/app/patients/${a.patientId}`} className="btn btn-ghost btn-sm">Open</Link>
              </div>
            ))
          )}
        </Card>
      </PageState>
    </DoctorPortal>
  );
}
