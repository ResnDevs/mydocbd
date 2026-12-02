import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, Phone, Printer, Video } from 'lucide-react';
import { Badge, Card, Grid, Row, Stack, useToast } from '@connected-care/ui';
import { apiFetch } from '../../lib/api';
import { PrescriptionPrintDoc, printPrescription } from '../../components/PrescriptionPrintDoc';
import { rxVerifyUrl } from '../../components/VerifyQr';
import { sectionsFrom, type PrescriptionDto } from '../../lib/prescriptions';
import { useAuthedImage } from '../../hooks/useAuthedImage';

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

type IssuedPrescription = PrescriptionDto & {
  issuedAt?: string | null;
  createdAt?: string;
  doctorName?: string | null;
  doctorSpec?: string | null;
  doctorBmdc?: string | null;
  doctorSignatureUrl?: string | null;
};

import { useAppointments, useChamberId, useDoctorProfile, usePatient, usePatientFamily, usePatientHistory, usePatientMessages, useRecordVitals, useSendPatientMessage, useVitalsHistory } from '../../hooks/clinical';
import { PageState } from '../../components/PageState';
import { HistoryViewSwitcher } from '../../components/HistoryViews';
import { ReferralsConsentsPanel } from '../../components/ReferralsConsentsPanel';
import { ClinicalNotesPanel } from '../../components/ClinicalNotesPanel';
import { RecordSharePanel } from '../../components/RecordSharePanel';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { VitalsTrend } from '../../components/VitalsTrend';
import { ReportReviewPanel } from '../../components/ReportReviewPanel';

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
  const [openReport, setOpenReport] = useState<string | null>(null);
  const [printingRx, setPrintingRx] = useState<IssuedPrescription | null>(null);

  const { data: patient, isLoading: patientLoading, error: patientError } = usePatient(id);
  const { data: familyMembers = [] } = usePatientFamily(id);
  const { data: events = [], isLoading: historyLoading, error: historyError } = usePatientHistory(id);
  const { data: vitalsData } = useVitalsHistory(id);
  const { data: doctorProfile } = useDoctorProfile();
  const { letterheadName, letterheadLogoUrl, letterheadAddress } = useChamberId();
  const letterheadLogoSrc = useAuthedImage(letterheadLogoUrl);
  const printSigSrc = useAuthedImage(printingRx?.doctorSignatureUrl);
  const { data: pastPrescriptions = [] } = useQuery<IssuedPrescription[]>({
    queryKey: ['patient-prescriptions', id],
    queryFn: async () => {
      const res = await apiFetch<{ items?: IssuedPrescription[] } | IssuedPrescription[]>(`/patients/${id}/prescriptions?limit=50`);
      return Array.isArray(res) ? res : (res.items ?? []);
    },
  });
  const { data: reports = [] } = useQuery<
    Array<{ id: string; type: string; labSource: string | null; createdAt: string }>
  >({
    queryKey: ['patient-reports', id],
    queryFn: () => apiFetch(`/patients/${id}/reports`),
  });

  const handlePrintOldRx = async (rxOrId: IssuedPrescription | string) => {
    try {
      const rx =
        typeof rxOrId === 'string'
          ? (pastPrescriptions.find((p) => p.id === rxOrId) ?? (await apiFetch<IssuedPrescription>(`/prescriptions/${rxOrId}`)))
          : rxOrId;
      setPrintingRx(rx);
      requestAnimationFrame(() => setTimeout(() => void printPrescription(), 250));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not load prescription to print');
    }
  };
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
      <div className="page-narrow">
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
              <div className="pos-rel">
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
                      <Link to={`/app/teleconsult/${videoAppt.id}`} className="btn btn-ghost call-pop-item" onClick={() => setCallOpen(false)}>
                        <Video size={18} />
                        <div><div className="cl-t">{t('patientHistory.videoVisit', 'Video visit')}</div><div className="cl-s">{t('patientHistory.startTeleconsult', 'Start teleconsultation')}</div></div>
                      </Link>
                    ) : (
                      <Link to="/app/appointments" className="btn btn-ghost call-pop-item" onClick={() => setCallOpen(false)}>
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
          <Card>
            <div className="card-h"><h3>{t('patientHistory.recordVitalsTitle', 'Record vitals')}</h3></div>
            <Grid min={140} gap={3} className="card-pad">
              <div className="auth-field"><label>BP</label><input className="input" placeholder="120/80" value={bp} onChange={(e) => setBp(e.target.value)} /></div>
              <div className="auth-field"><label>Pulse</label><input className="input" type="number" placeholder="72" value={pulse} onChange={(e) => setPulse(e.target.value)} /></div>
              <div className="auth-field"><label>Weight (kg)</label><input className="input" type="number" placeholder="68" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
              <div className="auth-field"><label>Glucose</label><input className="input" type="number" placeholder="110" value={glucose} onChange={(e) => setGlucose(e.target.value)} /></div>
              <div className="auth-field"><label>Temp (°C)</label><input className="input" type="number" step="0.1" placeholder="36.6" value={temp} onChange={(e) => setTemp(e.target.value)} /></div>
              <div className="auth-field span-full"><label>{t('patientHistory.notes', 'Notes')}</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            </Grid>
            <Row gap={2} className="card-foot">
              <button type="button" className="btn btn-primary btn-sm" disabled={recordVitals.isPending} onClick={() => void saveVitals()}>{t('patientHistory.saveVitals', 'Save vitals')}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVitalsOpen(false)}>{t('common.cancel', 'Cancel')}</button>
            </Row>
          </Card>
        )}

        {latestIntake && (
          <Card>
              <div className="card-h">
                <h3>{t('patientHistory.intake', 'Pre-visit intake')}</h3>
                <Badge variant={latestIntake.severity && latestIntake.severity >= 7 ? 'orange' : 'blue'}>
                  {new Date(latestIntake.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </Badge>
              </div>
              <Stack gap={2} className="card-pad">
                <div className="intake-complaint">{latestIntake.chiefComplaint}</div>
                {latestIntake.symptoms && <div>{latestIntake.symptoms}</div>}
                <Row gap={4} className="intake-meta">
                  {latestIntake.durationDays != null && <span>Duration: <b>{latestIntake.durationDays}d</b></span>}
                  {latestIntake.severity != null && <span>Severity: <b>{latestIntake.severity}/10</b></span>}
                  {latestIntake.currentMeds && <span>Meds: <b>{latestIntake.currentMeds}</b></span>}
                  {latestIntake.allergies && <span>Allergies: <b>{latestIntake.allergies}</b></span>}
                </Row>
              </Stack>
          </Card>
        )}

        {(vitalsData?.history?.length ?? 0) > 0 && (
          <Stack>
            <Card>
              <div className="card-h"><h3>{t('patientHistory.vitalsTrends', 'Vitals trends')}</h3></div>
              <VitalsTrend history={vitalsData!.history} />
            </Card>
            <Card>
            <div className="card-h"><h3>{t('patientHistory.recentVitals', 'Recent vitals')}</h3></div>
            {vitalsData!.history.slice(0, 5).map((v, i) => (
              <div key={i} className="vit-row">
                <span className="muted">{new Date(v.at).toLocaleString()}</span>
                {v.recordedBy === 'patient' && (
                  <span className="badge b-mint badge-inline">
                    {t('patientHistory.selfReported', 'self-reported')}
                  </span>
                )}
                {' · '}
                {[v.bp && `BP ${v.bp}`, v.pulse && `Pulse ${v.pulse}`, v.weight && `${v.weight} kg`, v.glucose && `Glucose ${v.glucose}`, v.temp && `${v.temp}°C`].filter(Boolean).join(' · ')}
                {v.notes && <span className="muted"> — {v.notes}</span>}
              </div>
            ))}
            </Card>
          </Stack>
        )}

        <Card>
          <div className="card-h">
            <h3>{t('patientHistory.reports', 'Lab reports')}</h3>
            <Badge variant="blue">{reports.length}</Badge>
          </div>
          {reports.length === 0 ? (
            <p className="qrow-empty">
              {t('patientHistory.noReports', 'No reports uploaded yet. The desk or the patient can add them.')}
            </p>
          ) : (
            <Stack gap={2} className="card-pad">
              {reports.map((r) => (
                <div key={r.id}>
                  <div className="qrow">
                    <div className="grow">
                      <div className="nm">{r.type}</div>
                      <div className="meta">
                        {r.labSource ? `${r.labSource} · ` : ''}
                        {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => setOpenReport(openReport === r.id ? null : r.id)}
                    >
                      {openReport === r.id ? t('common.close', 'Close') : t('patientHistory.readReport', 'Read & review')}
                    </button>
                  </div>
                  {openReport === r.id && (
                    <ReportReviewPanel
                      reportId={r.id}
                      reportType={r.type}
                      labSource={r.labSource}
                      createdAt={r.createdAt}
                      onClose={() => setOpenReport(null)}
                    />
                  )}
                </div>
              ))}
            </Stack>
          )}
        </Card>

        <ClinicalNotesPanel patientId={id} />

        <ReferralsConsentsPanel patientId={id} />

        <RecordSharePanel patientId={id} />

        {/* One thread component for both states — the empty case differs only in
            its placeholder, which is not worth a second copy of the composer. */}
        <Card>
          <div className="card-h"><h3>{t('patientHistory.clinicMessages', 'Clinic messages')}</h3></div>
          {messages.length > 0 && (
            <div className="msg-thread">
              {messages.map((m) => (
                <div key={m.id} className={`msg-bubble${m.mine ? ' mine' : ''}`}>
                  <div className="who">{m.senderName}</div>
                  {m.body}
                </div>
              ))}
            </div>
          )}
          <div className={`msg-compose${messages.length === 0 ? ' msg-compose-only' : ''}`}>
            <label className="cc-sr-only" htmlFor="patient-reply">
              {t('patientHistory.replyPlaceholder', 'Reply to patient…')}
            </label>
            <input
              id="patient-reply"
              className="input"
              placeholder={
                messages.length > 0
                  ? t('patientHistory.replyPlaceholder', 'Reply to patient…')
                  : t('patientHistory.startMessage', 'Start a message thread…')
              }
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!reply.trim() || sendMessage.isPending}
              onClick={() => {
                void sendMessage
                  .mutateAsync(reply.trim())
                  .then(() => {
                    setReply('');
                    showToast('Message sent');
                  })
                  .catch(() => showToast('Could not send message'));
              }}
            >
              {t('patientHistory.send', 'Send')}
            </button>
          </div>
        </Card>

        <Card>
          <div className="card-h">
            <h3>{t('patientHistory.pastPrescriptions', 'Past prescriptions')}</h3>
            <Badge variant="primary">{pastPrescriptions.length}</Badge>
          </div>
          {pastPrescriptions.length === 0 ? (
            <p className="qrow-empty">
              {t('patientHistory.noPastRx', 'No issued prescriptions yet.')}
            </p>
          ) : (
            <Stack gap={2} className="card-pad">
              {pastPrescriptions.map((rx) => {
                const rxDate = rx.issuedAt || rx.createdAt;
                return (
                  <div key={rx.id} className="qrow">
                    <div className="grow">
                      <div className="nm">
                        {rx.dx?.trim() || 'Prescription'}
                        {rx.doctorName ? <span className="muted" style={{ fontWeight: 400 }}> · {rx.doctorName}</span> : null}
                      </div>
                      <div className="meta">
                        {rxDate ? new Date(rxDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                        {rx.lines?.length ? ` · ${rx.lines.map((l) => l.name).join(', ')}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => void handlePrintOldRx(rx)}>
                        <Printer size={14} /> {t('common.print', 'Print')}
                      </button>
                      {rx.shareUrl ? (
                        <a className="btn btn-ghost btn-sm" href={rx.shareUrl} target="_blank" rel="noreferrer">
                          Verify link
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </Stack>
          )}
        </Card>

        <PageState loading={patientLoading || historyLoading} error={patientError ?? historyError}>
          <HistoryViewSwitcher events={events as never[]} onPrintRx={(rxId) => void handlePrintOldRx(rxId)} />
        </PageState>
      </div>
      {printingRx && patient && (
        <PrescriptionPrintDoc
          doctorName={printingRx.doctorName ?? 'Doctor'}
          doctorSpec={printingRx.doctorSpec ?? 'Physician'}
          doctorBmdc={printingRx.doctorBmdc ?? undefined}
          signatureUrl={printSigSrc}
          clinicName={letterheadName ?? doctorProfile?.organizationName ?? undefined}
          clinicAddress={letterheadAddress}
          clinicLogoUrl={letterheadLogoSrc}
          patientName={patient.name}
          patientMeta={`${patient.age}y ${patient.sex} · ${patient.blood}`}
          patientId={id}
          date={new Date(printingRx.issuedAt || printingRx.createdAt || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          issuedAt={printingRx.issuedAt ?? null}
          dx={printingRx.dx ?? ''}
          meds={(printingRx.lines ?? []).map((l) => ({
            name: l.name,
            generic: l.generic ?? undefined,
            dose: l.dose,
            timing: l.timing,
            duration: l.duration,
          }))}
          advice={Array.isArray(printingRx.advice) ? printingRx.advice : []}
          clinicalNote={printingRx.clinicalNote ?? undefined}
          sections={sectionsFrom(printingRx)}
          allergies={allergies}
          verifyUrl={rxVerifyUrl(printingRx.shareUrl)}
        />
      )}
    </DoctorPortal>
  );
}
