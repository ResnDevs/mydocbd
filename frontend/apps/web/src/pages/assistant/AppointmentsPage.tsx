import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { WeekSchedule } from '../../components/WeekSchedule';
import { usePortalT } from '../../context/PortalI18nContext';
import { InitialDiagnosisField, resolveInitialDiagnosis } from '../../components/InitialDiagnosisField';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import {
  useAppointmentActions,
  useAppointmentRequests,
  useAppointments,
  usePatients,
  useStaffAppointmentRequest,
} from '../../hooks/clinical';

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function AppointmentsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { context } = useAssistantSession();
  const { data: appointments = [], isLoading, error, refetch } = useAppointments();
  const { data: pending = [] } = useAppointmentRequests();
  const { approve, decline } = useAppointmentActions();
  const book = useStaffAppointmentRequest();
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [diagnosisOther, setDiagnosisOther] = useState('');
  const [reason, setReason] = useState('');
  const { data: patientMatchData } = usePatients(patientQuery, { enabled: patientQuery.length > 2 });
  const patientMatches = patientMatchData?.items ?? [];

  const submitBooking = async () => {
    const initialDiagnosis = resolveInitialDiagnosis(diagnosis, diagnosisOther);
    if (!selectedPatientId || !context?.doctorId || !initialDiagnosis) {
      showToast('Select patient and initial diagnosis');
      return;
    }
    try {
      const slot = new Date();
      slot.setDate(slot.getDate() + 1);
      slot.setHours(10, 0, 0, 0);
      await book.mutateAsync({
        patientId: selectedPatientId,
        doctorId: context.doctorId,
        chamberId: context.chamberId,
        reason: reason || undefined,
        initialDiagnosis,
        preferredSlot: slot.toISOString(),
      });
      showToast('Appointment request created');
      setPatientQuery('');
      setSelectedPatientId('');
      setDiagnosis('');
      setDiagnosisOther('');
      setReason('');
    } catch {
      showToast('Could not book appointment');
    }
  };

  return (
    <AssistantPortal activePage="appointments" title="Appointments">
      <PageHeader
        title={t('appointments.title', 'Appointments')}
        subtitle={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      />
      <div style={{ marginBottom: 18 }}>
      <Card>
        <div className="card-h">
          <h3>{t('appointments.bookDesk', 'Book appointment (desk)')}</h3>
        </div>
        <div style={{ padding: 20, display: 'grid', gap: 12, maxWidth: 520 }}>
          <input
            className="input"
            placeholder={t('common.searchPatients', 'Search patient by name or phone…')}
            value={patientQuery}
            onChange={(e) => setPatientQuery(e.target.value)}
          />
          {patientMatches.length > 0 && (
            <select className="input" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
              <option value="">{t('common.selectPatient', 'Select patient…')}</option>
              {patientMatches.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.phone}
                </option>
              ))}
            </select>
          )}
          <InitialDiagnosisField
            value={diagnosis}
            onChange={setDiagnosis}
            otherValue={diagnosisOther}
            onOtherChange={setDiagnosisOther}
            required
          />
          <input className="input" placeholder="Notes (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" className="btn btn-primary" disabled={book.isPending} onClick={() => void submitBooking()}>
            {t('common.createApptRequest', 'Create appointment request')}
          </button>
        </div>
      </Card>
      </div>
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {pending.length > 0 && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-h">
              <h3>{t('common.pendingRequests', 'Pending requests')}</h3>
              <Badge variant="orange">{pending.length}</Badge>
            </div>
            {pending.map((r) => (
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
        <Card>
          <div className="card-h">
            <h3>{t('appointments.schedule', 'Schedule')}</h3>
            <Badge>{appointments.length}</Badge>
          </div>
          {appointments.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('appointments.noAppointments', 'No appointments scheduled')}
            </p>
          ) : (
            <>
              <div style={{ padding: '8px 16px 12px' }}>
                <WeekSchedule items={appointments} />
              </div>
              {appointments.map((a) => (
              <div key={a.id} className="appt" style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div className="time" style={{ fontWeight: 700, width: 62 }}>
                  {formatTime(a.time)}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{a.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{a.meta}</div>
                </div>
                <Badge variant={a.status === 'confirmed' ? 'success' : a.status === 'pending' ? 'yellow' : 'danger'}>{a.status}</Badge>
                {a.type === 'video' && <Badge variant="blue">{t('common.video', 'Video')}</Badge>}
              </div>
            ))}
            </>
          )}
        </Card>
      </PageState>
    </AssistantPortal>
  );
}
