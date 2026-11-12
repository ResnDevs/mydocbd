import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClinicalNotesPanel } from '../../components/ClinicalNotesPanel';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { VitalsCaptureForm } from '../../components/VitalsCaptureForm';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import { usePortalT } from '../../context/PortalI18nContext';
import { usePatient, useQueueActions, useRecordVitals } from '../../hooks/clinical';
import { printQueueTicket } from '../../lib/queue-ticket';

export default function AssistantPatientDetailPage() {
  const { id = '' } = useParams();
  const t = usePortalT();
  const { showToast } = useToast();
  const { context, activeDoctorName, activeChamberName } = useAssistantSession();
  const { data: patient, isLoading, error, refetch } = usePatient(id);
  const { checkIn } = useQueueActions(context?.chamberId);
  const recordVitals = useRecordVitals(id);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [checkInVitals, setCheckInVitals] = useState(false);

  const handleCheckIn = (withVitals?: { bp?: string; pulse?: number; weight?: number; glucose?: number; temp?: number }) => {
    if (!patient) return;
    checkIn.mutate(
      { patientId: patient.id, vitals: withVitals },
      {
        onSuccess: (result) => {
          const token = (result as { token?: string })?.token ?? '—';
          showToast(`${patient.name} checked in — token ${token}`);
          printQueueTicket({
            token,
            patientName: patient.name,
            chamberName: activeChamberName,
            doctorName: activeDoctorName,
            meta: `${patient.age}y · ${patient.sex} · ${patient.blood}`,
          });
          setCheckInVitals(false);
        },
        onError: () => showToast(`Could not check in ${patient.name}`),
      },
    );
  };

  return (
    <AssistantPortal activePage="patients" title={patient?.name ?? 'Patient'}>
      <p style={{ margin: '0 0 12px', fontSize: 13 }}>
        <Link to="/desk/patients">{t('patients.title', 'Patients')}</Link>
        <span className="muted"> › {patient?.name ?? id}</span>
      </p>
      <PageHeader
        title={patient?.name ?? 'Patient'}
        subtitle={t('patients.assistantDetailSub', 'Check-in, vitals & desk actions')}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {patient && (
          <>
            <Card>
              <div className="qrow" style={{ padding: 20 }}>
                <div className="avatar-init" style={{ width: 56, height: 56, background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                  {patient.init}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="nm">{patient.name}</div>
                  <div className="meta">
                    {patient.phone} · {patient.age}y · {patient.blood} · {patient.sex}
                  </div>
                </div>
                <Badge variant="blue">{patient.id}</Badge>
              </div>
              <div style={{ padding: '0 20px 20px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={checkIn.isPending} onClick={() => handleCheckIn()}>
                  {t('common.checkIn', 'Check in')} + print ticket
                </button>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setCheckInVitals((v) => !v)}>
                  Check in with vitals
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVitalsOpen((v) => !v)}>
                  Record vitals only
                </button>
                <Link to="/desk/register" className="btn btn-soft btn-sm">
                  {t('common.register', 'Register visit')}
                </Link>
                <Link to={`/desk/billing`} className="btn btn-ghost btn-sm">
                  Billing
                </Link>
              </div>
            </Card>

            {checkInVitals && (
              <div style={{ marginTop: 16 }}>
                <Card>
                  <div className="card-h">
                    <h3>Check-in vitals</h3>
                  </div>
                  <div style={{ padding: '0 20px 8px' }}>
                    <p className="muted" style={{ fontSize: 13 }}>
                      Saves vitals and checks the patient into the live queue, then prints a token.
                    </p>
                    <VitalsCaptureForm
                      compact
                      saving={checkIn.isPending}
                      onCancel={() => setCheckInVitals(false)}
                      onSave={(body) => handleCheckIn(body)}
                    />
                  </div>
                </Card>
              </div>
            )}

            {vitalsOpen && (
              <div style={{ marginTop: 16 }}>
                <Card>
                  <div className="card-h">
                    <h3>Record vitals</h3>
                  </div>
                  <VitalsCaptureForm
                    saving={recordVitals.isPending}
                    onCancel={() => setVitalsOpen(false)}
                    onSave={async (body) => {
                      try {
                        await recordVitals.mutateAsync(body);
                        showToast('Vitals saved');
                        setVitalsOpen(false);
                      } catch (e) {
                        showToast(e instanceof Error ? e.message : 'Could not save vitals');
                      }
                    }}
                  />
                </Card>
              </div>
            )}
            <div style={{ marginTop: 16 }}>
              <ClinicalNotesPanel patientId={patient.id} />
            </div>
          </>
        )}
      </PageState>
    </AssistantPortal>
  );
}
