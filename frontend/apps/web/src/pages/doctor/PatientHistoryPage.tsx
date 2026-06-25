import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, Phone, Video } from 'lucide-react';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../../lib/api';

type IntakeRow = {
  id: string;
  chiefComplaint: string;
  symptoms: string | null;
  durationDays: number | null;
  severity: number | null;
  currentMeds: string | null;
  allergies: string | null;
  status: string;
  createdAt: string;
};
import { useAppointments, usePatient, usePatientFamily, usePatientHistory, usePatientMessages, useRecordVitals, useSendPatientMessage, useVitalsHistory } from '../../hooks/clinical';
import { PageState } from '../../components/PageState';
import { HistoryViewSwitcher } from '../../components/HistoryViews';
import { ReferralsConsentsPanel } from '../../components/ReferralsConsentsPanel';
import { RecordSharePanel } from '../../components/RecordSharePanel';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { usePortalT } from '../../context/PortalI18nContext';

function VitalsTrendChart({
  history,
}: {
  history: Array<{ at: string; pulse?: number; glucose?: number; weight?: number }>;
}) {
  const rows = [...history].reverse().slice(-8);
  const fields = [
    { key: 'pulse' as const, label: 'Pulse', color: '#2563A8' },
    { key: 'glucose' as const, label: 'Glucose', color: '#8a3556' },
    { key: 'weight' as const, label: 'Weight', color: '#3F7A68' },
  ];

  return (
    <div style={{ padding: 20 }}>
      {fields.map((f) => {
        const values = rows.map((r) => r[f.key]).filter((v): v is number => typeof v === 'number');
        if (!values.length) return null;
        const max = Math.max(...values, 1);
        return (
          <div key={f.key} style={{ marginBottom: 18 }}>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>{f.label}</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 80 }}>
              {rows.map((r, i) => {
                const v = r[f.key];
                if (typeof v !== 'number') return <div key={i} style={{ flex: 1 }} />;
                return (
                  <div key={i} style={{ flex: 1, textAlign: 'center' }}>
                    <div
                      style={{
                        height: `${Math.round((v / max) * 100)}%`,
                        minHeight: 4,
                        background: f.color,
                        borderRadius: 4,
                        margin: '0 auto 4px',
                        width: '70%',
                      }}
                    />
                    <div style={{ fontSize: 9, color: 'var(--color-muted)' }}>
                      {new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function PatientHistoryPage() {
  const t = usePortalT();
  const { id = 'P-1042' } = useParams();
  const { showToast } = useToast();
  const [callOpen, setCallOpen] = useState(false);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [bp, setBp] = useState('');
  const [pulse, setPulse] = useState('');
  const [weight, setWeight] = useState('');
  const [glucose, setGlucose] = useState('');
  const [temp, setTemp] = useState('');
  const [notes, setNotes] = useState('');
  const [reply, setReply] = useState('');

  const { data: patient, isLoading: patientLoading, error: patientError } = usePatient(id);
  const { data: familyMembers = [] } = usePatientFamily(id);
  const { data: events = [], isLoading: historyLoading, error: historyError } = usePatientHistory(id);
  const { data: vitalsData } = useVitalsHistory(id);
  const { data: intakeForms = [] } = useQuery<IntakeRow[]>({
    queryKey: ['patient-intake', id],
    queryFn: () => apiFetch<IntakeRow[]>(`/patients/${id}/intake`),
  });
  const latestIntake = intakeForms[0];
  const { data: appointments = [] } = useAppointments();
  const recordVitals = useRecordVitals(id);
  const { data: messages = [] } = usePatientMessages(id);
  const sendMessage = useSendPatientMessage(id);

  const name = patient?.name ?? 'Patient';
  const conditions = (patient?.conditions as string[] | undefined) ?? [];
  const allergies = (patient?.allergies as string[] | undefined) ?? [];
  const vitals = vitalsData?.current ?? (patient?.vitals as Record<string, unknown> | undefined) ?? {};
  const videoAppt = appointments.find((a) => a.patientId === id && a.type === 'video' && a.status === 'confirmed');

  const saveVitals = async () => {
    const body: Record<string, string | number> = {};
    if (bp.trim()) body.bp = bp.trim();
    if (pulse) body.pulse = Number(pulse);
    if (weight) body.weight = Number(weight);
    if (glucose) body.glucose = Number(glucose);
    if (temp) body.temp = Number(temp);
    if (notes.trim()) body.notes = notes.trim();
    if (Object.keys(body).length === 0) {
      showToast('Enter at least one vital');
      return;
    }
    try {
      await recordVitals.mutateAsync(body);
      showToast('Vitals recorded');
      setBp('');
      setPulse('');
      setWeight('');
      setGlucose('');
      setTemp('');
      setNotes('');
      setVitalsOpen(false);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save vitals');
    }
  };

  return (
    <DoctorPortal
      activePage="patients"
      title="Patient History"
      breadcrumb={`Patients > ${name}`}
    >
      <div style={{ maxWidth: 1240 }}>
        <div className="phead card">
          <div className="phead-main">
            <div className="phead-av avatar-init">{patient?.init ?? 'SI'}</div>
            <div className="phead-id">
              <div className="phead-name">
                {name} <Badge variant="blue">{id}</Badge>
              </div>
              <div className="phead-sub">
                {patient?.age ?? 52} years · {patient?.sex === 'F' ? 'Female' : 'Male'} · Blood group <b>{patient?.blood ?? 'B+'}</b> · {patient?.phone ?? '01711 042 309'} · Dhanmondi, Dhaka
              </div>
              <div className="phead-flags">
                {allergies.map((a) => (
                  <span key={a} className="flag flag-warn"><AlertTriangle size={13} /> {t('patientHistory.allergy', 'Allergy')}: {a}</span>
                ))}
                {conditions.map((c) => (
                  <span key={c} className="flag flag-chronic">{c}</span>
                ))}
                {familyMembers
                  .filter((m) => m.isEmergency || m.phone)
                  .map((m) => (
                    <span key={m.id} className="flag flag-chronic">
                      {m.isEmergency ? 'Emergency' : 'Family'}: {m.name}
                      {m.relation ? ` (${m.relation})` : ''}
                      {m.phone ? ` · ${m.phone}` : ''}
                    </span>
                  ))}
              </div>
            </div>
          </div>
          <div className="phead-actions">
            <div className="vitstrip">
              {['bp', 'pulse', 'weight', 'glucose']
                .filter((k) => vitals[k] != null)
                .map((k) => (
                  <div key={k} className="vit"><span className="vl">{k.toUpperCase()}</span><span className="vv">{String(vitals[k])}</span></div>
                ))}
            </div>
            <div className="phead-btns">
              <Link to="/app/patients" className="btn btn-ghost btn-sm"><ChevronLeft size={16} /> {t('patientHistory.back', 'Back')}</Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVitalsOpen(!vitalsOpen)}>{t('patientHistory.recordVitals', 'Record vitals')}</button>
              <div style={{ position: 'relative' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCallOpen(!callOpen)}>
                  <Phone size={16} /> {t('patientHistory.call', 'Call')}
                </button>
                {callOpen && (
                  <div className={`call-pop${callOpen ? ' show' : ''}`}>
                    <button type="button" onClick={() => setCallOpen(false)}>
                      <Phone size={18} />
                      <div><div className="cl-t">{t('patientHistory.phoneCall', 'Phone call')}</div><div className="cl-s">{patient?.phone}</div></div>
                    </button>
                    {videoAppt ? (
                      <Link to={`/app/teleconsult/${videoAppt.id}`} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => setCallOpen(false)}>
                        <Video size={18} />
                        <div><div className="cl-t">{t('patientHistory.videoVisit', 'Video visit')}</div><div className="cl-s">{t('patientHistory.startTeleconsult', 'Start teleconsultation')}</div></div>
                      </Link>
                    ) : (
                      <Link to="/app/appointments" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => setCallOpen(false)}>
                        <Video size={18} />
                        <div><div className="cl-t">{t('patientHistory.videoVisit', 'Video visit')}</div><div className="cl-s">{t('patientHistory.scheduleVideoFirst', 'Schedule a video appointment first')}</div></div>
                      </Link>
                    )}
                  </div>
                )}
              </div>
              <Link to={`/app/prescribe/${id}`} className="btn btn-primary btn-sm">{t('patientHistory.newPrescription', 'New Prescription')}</Link>
            </div>
          </div>
        </div>

        {vitalsOpen && (
          <div style={{ marginBottom: 18 }}>
          <Card>
            <div className="card-h"><h3>{t('patientHistory.recordVitalsTitle', 'Record vitals')}</h3></div>
            <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
              <div className="auth-field"><label>BP</label><input className="input" placeholder="120/80" value={bp} onChange={(e) => setBp(e.target.value)} /></div>
              <div className="auth-field"><label>Pulse</label><input className="input" type="number" placeholder="72" value={pulse} onChange={(e) => setPulse(e.target.value)} /></div>
              <div className="auth-field"><label>Weight (kg)</label><input className="input" type="number" placeholder="68" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
              <div className="auth-field"><label>Glucose</label><input className="input" type="number" placeholder="110" value={glucose} onChange={(e) => setGlucose(e.target.value)} /></div>
              <div className="auth-field"><label>Temp (°C)</label><input className="input" type="number" step="0.1" placeholder="36.6" value={temp} onChange={(e) => setTemp(e.target.value)} /></div>
              <div className="auth-field" style={{ gridColumn: '1 / -1' }}><label>{t('patientHistory.notes', 'Notes')}</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            </div>
            <div style={{ padding: '0 20px 20px', display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={recordVitals.isPending} onClick={() => void saveVitals()}>{t('patientHistory.saveVitals', 'Save vitals')}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVitalsOpen(false)}>{t('common.cancel', 'Cancel')}</button>
            </div>
          </Card>
          </div>
        )}

        {latestIntake && (
          <div style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h">
                <h3>{t('patientHistory.intake', 'Pre-visit intake')}</h3>
                <Badge variant={latestIntake.severity && latestIntake.severity >= 7 ? 'orange' : 'blue'}>
                  {new Date(latestIntake.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </Badge>
              </div>
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{latestIntake.chiefComplaint}</div>
                {latestIntake.symptoms && <div style={{ color: 'var(--color-text)' }}>{latestIntake.symptoms}</div>}
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'var(--color-muted)' }}>
                  {latestIntake.durationDays != null && <span>Duration: <b>{latestIntake.durationDays}d</b></span>}
                  {latestIntake.severity != null && <span>Severity: <b>{latestIntake.severity}/10</b></span>}
                  {latestIntake.currentMeds && <span>Meds: <b>{latestIntake.currentMeds}</b></span>}
                  {latestIntake.allergies && <span>Allergies: <b>{latestIntake.allergies}</b></span>}
                </div>
              </div>
            </Card>
          </div>
        )}

        {(vitalsData?.history?.length ?? 0) > 0 && (
          <div style={{ marginBottom: 18 }}>
          <Card>
            <div className="card-h"><h3>{t('patientHistory.vitalsTrends', 'Vitals trends')}</h3></div>
            <VitalsTrendChart history={vitalsData!.history} />
          </Card>
          <div style={{ marginTop: 12 }}>
          <Card>
            <div className="card-h"><h3>{t('patientHistory.recentVitals', 'Recent vitals')}</h3></div>
            {vitalsData!.history.slice(0, 5).map((v, i) => (
              <div key={i} style={{ padding: '10px 20px', borderBottom: '1px solid var(--color-border)', fontSize: 13 }}>
                <span className="muted">{new Date(v.at).toLocaleString()}</span>
                {v.recordedBy === 'patient' && (
                  <span className="badge b-mint" style={{ marginLeft: 6, fontSize: 10.5 }}>
                    {t('patientHistory.selfReported', 'self-reported')}
                  </span>
                )}
                {' · '}
                {[v.bp && `BP ${v.bp}`, v.pulse && `Pulse ${v.pulse}`, v.weight && `${v.weight} kg`, v.glucose && `Glucose ${v.glucose}`, v.temp && `${v.temp}°C`].filter(Boolean).join(' · ')}
                {v.notes && <span className="muted"> — {v.notes}</span>}
              </div>
            ))}
          </Card>
          </div>
          </div>
        )}

        <ReferralsConsentsPanel patientId={id} />

        <div style={{ marginBottom: 18 }}>
          <RecordSharePanel patientId={id} />
        </div>

        {messages.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h"><h3>{t('patientHistory.clinicMessages', 'Clinic messages')}</h3></div>
              <div style={{ padding: 16, maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.mine ? 'flex-end' : 'flex-start',
                      maxWidth: '80%',
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: m.mine ? 'var(--color-primary)' : 'var(--color-bg-soft)',
                      color: m.mine ? '#fff' : 'inherit',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ fontSize: 11, opacity: 0.75 }}>{m.senderName}</div>
                    {m.body}
                  </div>
                ))}
              </div>
              <div style={{ padding: '0 16px 16px', display: 'flex', gap: 8 }}>
                <input className="input" placeholder={t('patientHistory.replyPlaceholder', 'Reply to patient…')} value={reply} onChange={(e) => setReply(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!reply.trim() || sendMessage.isPending}
                  onClick={() => {
                    void sendMessage.mutateAsync(reply.trim()).then(() => {
                      setReply('');
                      showToast('Message sent');
                    }).catch(() => showToast('Could not send message'));
                  }}
                >
                  {t('patientHistory.send', 'Send')}
                </button>
              </div>
            </Card>
          </div>
        )}

        {messages.length === 0 && (
          <div style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h"><h3>{t('patientHistory.clinicMessages', 'Clinic messages')}</h3></div>
              <div style={{ padding: 16, display: 'flex', gap: 8 }}>
                <input className="input" placeholder={t('patientHistory.startMessage', 'Start a message thread…')} value={reply} onChange={(e) => setReply(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!reply.trim() || sendMessage.isPending}
                  onClick={() => {
                    void sendMessage.mutateAsync(reply.trim()).then(() => {
                      setReply('');
                      showToast('Message sent');
                    }).catch(() => showToast('Could not send message'));
                  }}
                >
                  {t('patientHistory.send', 'Send')}
                </button>
              </div>
            </Card>
          </div>
        )}

        <PageState loading={patientLoading || historyLoading} error={patientError ?? historyError}>
          <HistoryViewSwitcher events={events as never[]} />
        </PageState>
      </div>
    </DoctorPortal>
  );
}
