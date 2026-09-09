import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, PauseCircle, PlayCircle, Printer, QrCode, RefreshCw, Search, Stethoscope, UserPlus } from 'lucide-react';
import { Badge, Card, PageHeader, Row, Stack, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { InitialDiagnosisField, resolveInitialDiagnosis } from '../../components/InitialDiagnosisField';
import { usePortalT } from '../../context/PortalI18nContext';
import { BLOOD_GROUPS } from '../../lib/constants';
import { useChamberId, useCreatePatient, usePatient, usePatients, useQueueActions, useQueueState } from '../../hooks/clinical';
import { LocalQr } from '../../components/LocalQr';
import { apiFetch } from '../../lib/api';
import { printQueueTicket } from '../../lib/queue-ticket';
import { getSession } from '../../lib/session';
import type { Patient } from '@connected-care/types';

type PatientWithFlags = Patient & { allergies?: string[]; conditions?: string[] };

const EMPTY_FORM = { name: '', phone: '', age: '', sex: 'M', blood: 'B+' };

/**
 * Solo Console — the whole chamber on one screen, for a doctor working without
 * an assistant.
 *
 * The problem it solves: DoctorProfile.worksWithoutAssistant has existed for a
 * while but nothing acted on it, so a solo doctor got the same five-section
 * navigation designed for a staffed clinic and had to be their own receptionist
 * between patients — Queue, then Patients, then Prescribe, then back. At one to
 * four minutes per consultation that loop is the whole problem.
 *
 * Everything here runs on endpoints that already accept a doctor: /queue/check-in,
 * /queue/call-next, /queue/complete, /queue/skip and /queue/entries/:id/diagnosis
 * are all role-gated to `doctor` as well as `assistant`. No new backend.
 */
export default function SoloConsolePage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { chamberName } = useChamberId();
  const doctorName = getSession()?.user?.name;

  const { data, isLoading, error, refetch } = useQueueState();
  const { callNext, complete, skip, checkIn } = useQueueActions();
  const createPatient = useCreatePatient();

  const [mode, setMode] = useState<'search' | 'new'>('search');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [diagnosis, setDiagnosis] = useState('');
  const [diagnosisOther, setDiagnosisOther] = useState('');

  const { data: matchData, isLoading: searching } = usePatients(query, { enabled: query.trim().length > 2 });
  const matches = matchData?.items ?? [];

  const current = data?.current ?? null;
  const waiting = data?.waiting ?? [];
  const currentPatientId = current?.patientId;
  // /queue/state returns only id/token/name/meta, so pull the chart for whoever
  // is actually in the chair — allergies are the one thing that must be on
  // screen before the doctor writes anything.
  const { data: currentDetail } = usePatient(currentPatientId ?? '');
  const currentAllergies = ((currentDetail as PatientWithFlags | undefined)?.allergies ?? []).filter(Boolean);

  const resetIntake = () => {
    setDiagnosis('');
    setDiagnosisOther('');
    setQuery('');
    setForm(EMPTY_FORM);
  };

  const addToQueue = (patientId: string, name: string) => {
    checkIn.mutate(
      { patientId, initialDiagnosis: resolveInitialDiagnosis(diagnosis, diagnosisOther) || undefined },
      {
        onSuccess: (result) => {
          showToast(`${name} added — token ${(result as { token?: string })?.token ?? 'assigned'}`);
          resetIntake();
        },
        onError: (e) => showToast(e instanceof Error ? e.message : `Could not add ${name}`),
      },
    );
  };

  const registerAndQueue = async () => {
    if (!form.name.trim() || !form.phone.trim() || !form.age) {
      showToast('Name, mobile and age are required');
      return;
    }
    try {
      const patient = await createPatient.mutateAsync({
        name: form.name.trim(),
        age: Number(form.age),
        sex: form.sex,
        blood: form.blood,
        phone: form.phone.trim(),
      });
      addToQueue(patient.id, patient.name);
      setMode('search');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not register patient');
    }
  };

  const paused = data?.paused ?? false;

  // ── Self check-in code for this chamber ──
  const qc = useQueryClient();
  const { chamberId } = useQueueActions();
  const { data: checkInCode } = useQuery({
    queryKey: ['checkin-code', chamberId],
    queryFn: () => apiFetch<{ enabled: boolean; token: string | null }>(`/chambers/${chamberId}/checkin-code`),
    enabled: !!chamberId,
  });
  const setCheckIn = useMutation({
    mutationFn: (payload: { enabled: boolean; rotate?: boolean }) =>
      apiFetch<{ enabled: boolean; token: string | null }>(`/chambers/${chamberId}/checkin-code`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      qc.setQueryData(['checkin-code', chamberId], res);
      showToast(res.enabled ? 'Self check-in is on' : 'Self check-in is off');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update self check-in'),
  });
  const checkInUrl =
    checkInCode?.enabled && checkInCode.token ? `${window.location.origin}/checkin/${checkInCode.token}` : null;

  return (
    <DoctorPortal activePage="solo" title="Solo Console" breadcrumb="Solo Console">
      <PageHeader
        title={t('solo.title', 'Solo console')}
        subtitle={`${waiting.length} ${t('common.waitingCount', 'waiting')}${chamberName ? ` · ${chamberName}` : ''}${paused ? ' · paused' : ''}`}
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => skip.mutate()}
              disabled={!current || skip.isPending}
            >
              {t('queue.skip', 'Skip')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => callNext.mutate()}
              disabled={waiting.length === 0 || callNext.isPending}
            >
              {paused ? <PlayCircle size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
              {t('queue.callNext', 'Call next patient')}
            </button>
          </>
        }
      />

      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="solo-grid">
          {/* ── Left: be your own front desk ── */}
          <Stack className="solo-desk">
          <Card>
            <div className="card-h">
              <h3>{t('solo.addToQueue', 'Add to queue')}</h3>
            </div>
            <div className="solo-desk-body">
              <Row gap={2} className="solo-modes">
                <button
                  type="button"
                  className={`chip${mode === 'search' ? ' active' : ''}`}
                  onClick={() => setMode('search')}
                >
                  <Search size={14} aria-hidden /> {t('solo.existing', 'Existing patient')}
                </button>
                <button
                  type="button"
                  className={`chip${mode === 'new' ? ' active' : ''}`}
                  onClick={() => setMode('new')}
                >
                  <UserPlus size={14} aria-hidden /> {t('solo.new', 'New patient')}
                </button>
              </Row>

              {mode === 'search' ? (
                <Stack gap={2}>
                  <div className="auth-field">
                    <label htmlFor="solo-search">{t('solo.findPatient', 'Find patient')}</label>
                    <input
                      id="solo-search"
                      className="input"
                      placeholder={t('solo.searchPlaceholder', 'Name, mobile or patient ID…')}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                  {query.trim().length > 2 && (
                    <div className="solo-matches">
                      {searching && <p className="qrow-empty">{t('common.loading', 'Searching…')}</p>}
                      {!searching && matches.length === 0 && (
                        <p className="qrow-empty">
                          {t('solo.noMatch', 'No match. Register them as a new patient instead.')}
                        </p>
                      )}
                      {matches.slice(0, 6).map((p) => (
                        <div key={p.id} className="solo-match">
                          <div className="grow">
                            <div className="desk-name">{p.name}</div>
                            <div className="desk-meta">
                              {p.age}y · {p.sex} · {p.blood} · {p.phone}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            disabled={checkIn.isPending}
                            onClick={() => addToQueue(p.id, p.name)}
                          >
                            {t('solo.addBtn', 'Add')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Stack>
              ) : (
                <Stack gap={2}>
                  <div className="grid-2 tight">
                    <div className="auth-field">
                      <label htmlFor="solo-name">{t('solo.name', 'Full name')} *</label>
                      <input
                        id="solo-name"
                        className="input"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                      />
                    </div>
                    <div className="auth-field">
                      <label htmlFor="solo-phone">{t('solo.mobile', 'Mobile')} *</label>
                      <input
                        id="solo-phone"
                        className="input"
                        inputMode="numeric"
                        placeholder="01XXXXXXXXX"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                    </div>
                    <div className="auth-field">
                      <label htmlFor="solo-age">{t('solo.age', 'Age')} *</label>
                      <input
                        id="solo-age"
                        className="input"
                        type="number"
                        min={0}
                        max={130}
                        value={form.age}
                        onChange={(e) => setForm({ ...form, age: e.target.value })}
                      />
                    </div>
                    <div className="auth-field">
                      <label htmlFor="solo-sex">{t('solo.sex', 'Sex')}</label>
                      <select
                        id="solo-sex"
                        className="input"
                        value={form.sex}
                        onChange={(e) => setForm({ ...form, sex: e.target.value })}
                      >
                        <option value="M">Male</option>
                        <option value="F">Female</option>
                      </select>
                    </div>
                    <div className="auth-field">
                      <label htmlFor="solo-blood">{t('solo.blood', 'Blood group')}</label>
                      <select
                        id="solo-blood"
                        className="input"
                        value={form.blood}
                        onChange={(e) => setForm({ ...form, blood: e.target.value })}
                      >
                        {BLOOD_GROUPS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </Stack>
              )}

              <div className="solo-dx">
                <InitialDiagnosisField
                  value={diagnosis}
                  onChange={setDiagnosis}
                  otherValue={diagnosisOther}
                  onOtherChange={setDiagnosisOther}
                  label={t('solo.complaint', 'Complaint (optional)')}
                />
              </div>

              {mode === 'new' && (
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={createPatient.isPending || checkIn.isPending}
                  onClick={() => void registerAndQueue()}
                >
                  <UserPlus size={16} aria-hidden />
                  {t('solo.registerAdd', 'Register & add to queue')}
                </button>
              )}
            </div>
          </Card>

          {/* ── Self check-in: let the patient do the desk work ── */}
          <Card className="solo-qr-card">
            <div className="card-h">
              <h3>
                <QrCode size={15} aria-hidden /> {t('solo.selfCheckIn', 'Self check-in')}
              </h3>
              <Badge variant={checkInCode?.enabled ? 'success' : 'muted'}>
                {checkInCode?.enabled ? t('solo.on', 'On') : t('solo.off', 'Off')}
              </Badge>
            </div>
            <div className="solo-qr">
              {checkInUrl ? (
                <>
                  <LocalQr
                    url={checkInUrl}
                    size={180}
                    label={t('solo.qrLabel', 'Print this and put it on the chamber door. Patients scan it to take their own serial.')}
                  />
                  <div className="solo-qr-link">{checkInUrl}</div>
                  <div className="solo-qr-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
                      <Printer size={14} aria-hidden /> {t('solo.print', 'Print')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={setCheckIn.isPending}
                      onClick={() => {
                        if (window.confirm('Rotate the code? Every printed copy stops working immediately.')) {
                          setCheckIn.mutate({ enabled: true, rotate: true });
                        }
                      }}
                    >
                      <RefreshCw size={14} aria-hidden /> {t('solo.rotate', 'New code')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={setCheckIn.isPending}
                      onClick={() => setCheckIn.mutate({ enabled: false })}
                    >
                      {t('solo.turnOff', 'Turn off')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="qrow-empty">
                    {t(
                      'solo.checkInOffHint',
                      'Turn this on to print a QR code for the chamber door. Patients scan it, enter their details and take a serial themselves — no desk needed.',
                    )}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    disabled={setCheckIn.isPending || !chamberId}
                    onClick={() => setCheckIn.mutate({ enabled: true })}
                  >
                    <QrCode size={16} aria-hidden /> {t('solo.enable', 'Turn on self check-in')}
                  </button>
                </>
              )}
            </div>
          </Card>

          </Stack>

          {/* ── Right: who is in front of you, and who is next ── */}
          <Stack>
            <Card className={current ? 'cc-callout' : undefined}>
              <div className="card-h">
                <h3>{t('solo.nowConsulting', 'Now consulting')}</h3>
                {current ? (
                  <Badge variant="blue">{t('common.inProgress', 'In progress')}</Badge>
                ) : (
                  <Badge variant="muted">{t('solo.nobody', 'Nobody')}</Badge>
                )}
              </div>

              {current ? (
                <div className="solo-current">
                  <div className="token token-primary solo-token">{current.token}</div>
                  <div className="grow">
                    <div className="cc-callout-name">{current.name}</div>
                    <div className="muted">{current.meta}</div>
                    {current.initialDiagnosis && (
                      <div className="qrow-dx">
                        {t('common.initialDx', 'Initial diagnosis')}: {current.initialDiagnosis}
                      </div>
                    )}
                    {currentAllergies.length > 0 && (
                      <div className="solo-allergies">
                        {currentAllergies.map((a) => (
                          <span key={a} className="mini-flag allergy">
                            <AlertTriangle size={12} aria-hidden /> {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <Row gap={2}>
                    {currentPatientId && (
                      <>
                        <Link to={`/app/patients/${currentPatientId}`} className="btn btn-ghost btn-sm">
                          {t('common.history', 'History')}
                        </Link>
                        <Link to={`/app/prescribe/${currentPatientId}`} className="btn btn-primary btn-sm">
                          <Stethoscope size={15} aria-hidden /> {t('common.prescribe', 'Prescribe')}
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => complete.mutate()}
                      disabled={complete.isPending}
                    >
                      {t('queue.completeVisit', 'Complete')}
                    </button>
                  </Row>
                </div>
              ) : (
                <p className="qrow-empty">
                  {waiting.length > 0
                    ? t('solo.callNextHint', 'Nobody in the chair — call the next patient to begin.')
                    : t('solo.emptyHint', 'Queue is empty. Add a patient on the left to get started.')}
                </p>
              )}
            </Card>

            <Card>
              <div className="card-h">
                <h3>{t('queue.waiting', 'Waiting')}</h3>
                <Badge variant="yellow">{waiting.length}</Badge>
                {paused && <Badge variant="muted"><PauseCircle size={12} aria-hidden /> paused</Badge>}
              </div>
              {waiting.length === 0 ? (
                <p className="qrow-empty">{t('queue.queueEmpty', 'Queue is empty.')}</p>
              ) : (
                waiting.map((e) => (
                  <div key={e.id} className="qrow">
                    <div className="token">{e.token}</div>
                    <div className="grow">
                      <div className="nm">{e.name}</div>
                      <div className="meta">{e.meta}</div>
                      {e.initialDiagnosis && <div className="qrow-dx">Dx: {e.initialDiagnosis}</div>}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        printQueueTicket({
                          token: e.token,
                          patientName: e.name,
                          chamberName,
                          doctorName,
                          meta: e.meta,
                        })
                      }
                    >
                      {t('solo.ticket', 'Ticket')}
                    </button>
                  </div>
                ))
              )}
            </Card>
          </Stack>
        </div>
      </PageState>
    </DoctorPortal>
  );
}
