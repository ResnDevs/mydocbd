import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Plus, Printer, Star, Trash2 } from 'lucide-react';
import { Card, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PrescriptionPrintDoc, printPrescription } from '../../components/PrescriptionPrintDoc';
import { PrescriptionMedFields } from '../../components/PrescriptionMedFields';
import { PreviousRxCard, type PreviousRx } from '../../components/PreviousRxCard';
import { VoiceInput } from '../../components/VoiceInput';
import { VerifyQr, rxVerifyUrl } from '../../components/VerifyQr';
import { usePortalT } from '../../context/PortalI18nContext';
import { EMPTY_SECTIONS, fetchPatientPrescriptionDraft, issuePrescription, savePrescriptionDraft, sectionsEmpty, sectionsFrom, sectionsPayload, type PrescriptionDto, type RxSections } from '../../lib/prescriptions';
import { ComplaintsCard, ExaminationCard, FollowUpCard, HistoryCard, InvestigationsCard } from '../../components/RxSectionCards';
import { getDrugInteractionWarnings } from '../../lib/drug-interactions';
import { CLINICAL_NOTE_TEMPLATES, deleteRxTemplate, listRxTemplates, saveRxTemplate } from '../../lib/rx-templates';
import { getMedicineDefaults, saveMedicineDefaults } from '../../lib/medicine-defaults';
import { COMMON_ADVICE, DEFAULT_DOSE, DEFAULT_DURATION, DEFAULT_TIMING } from '../../lib/prescription-options';
import { useChamberId, useCreatePatient, useDoctorProfile, useDrugs, useFavoriteDrugs, usePatient } from '../../hooks/clinical';
import { useAuthedImage } from '../../hooks/useAuthedImage';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PageState } from '../../components/PageState';
import { getSession } from '../../lib/session';
import { apiFetch, getApiToken } from '../../lib/api';
import { BLOOD_GROUPS } from '../../lib/constants';
import type { Patient } from '@connected-care/types';

type PatientDetail = Patient & { conditions?: string[]; allergies?: string[] };

interface MedLine {
  id: string;
  name: string;
  generic: string;
  dose: string;
  timing: string;
  duration: string;
  custom?: boolean;
  drugClass?: string;
}

export default function PrescriptionPage() {
  const t = usePortalT();
  const navigate = useNavigate();
  const { patientId = '' } = useParams();
  const isWalkIn = patientId === 'new';
  const { showToast } = useToast();
  const [createdPatient, setCreatedPatient] = useState<Patient | null>(null);
  const activePatientId = isWalkIn ? (createdPatient?.id ?? '') : patientId;
  const { data: patient, isLoading, error } = usePatient(activePatientId);
  const activePatient = patient ?? createdPatient;
  const patientDetail = activePatient as PatientDetail | null | undefined;
  const createPatient = useCreatePatient();
  const [walkInForm, setWalkInForm] = useState({ name: '', phone: '', age: '', sex: 'M', blood: 'B+' });
  const [registering, setRegistering] = useState(false);
  const { data: favoriteDrugs = [] } = useFavoriteDrugs();
  const [dx, setDx] = useState('');
  const [lastIssued, setLastIssued] = useState<PreviousRx | null>(null);
  const [meds, setMeds] = useState<MedLine[]>([]);
  const [search, setSearch] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customGeneric, setCustomGeneric] = useState('');
  const [advice, setAdvice] = useState<string[]>([]);
  const [adviceDraft, setAdviceDraft] = useState('');
  const [clinicalNote, setClinicalNote] = useState('');
  // Complaints, examination, history, investigations, follow-up: the rest of the paper prescription.
  const [sections, setSections] = useState<RxSections>(EMPTY_SECTIONS);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [issued, setIssued] = useState(false);
  // Correcting an issued prescription: the form unlocks, but nothing is saved
  // until the correction is issued -- an issued prescription is never edited,
  // so the auto-save below stays off (it is keyed on `issued`).
  const [correcting, setCorrecting] = useState(false);
  const [amendReason, setAmendReason] = useState('');
  const locked = issued && !correcting;
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [intakeDiagnosis, setIntakeDiagnosis] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PrescriptionDto | null>(null);
  const doctorUserId = getSession()?.user?.id ?? '';
  const [templates, setTemplates] = useState(() => listRxTemplates(getSession()?.user?.id ?? ''));
  const [templateTitle, setTemplateTitle] = useState('');
  const [scribePrompt, setScribePrompt] = useState('');
  const [scribing, setScribing] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 200);
  const { data: drugResults = [], isFetching: drugsLoading } = useDrugs(debouncedSearch, 'All', 20);
  const showDrugDropdown = search.trim().length >= 2;

  const resumeSavedDraft = (draft: PrescriptionDto) => {
    setDraftId(draft.id);
    setDx(draft.dx?.trim() ?? '');
    setAdvice(Array.isArray(draft.advice) ? draft.advice : []);
    setClinicalNote(draft.clinicalNote ?? '');
    setSections(sectionsFrom(draft));
    setMeds(
      draft.lines.map((l, i) => ({
        id: `${draft.id}-${i}`,
        name: l.name,
        generic: l.generic ?? '—',
        dose: l.dose,
        timing: l.timing,
        duration: l.duration,
      })),
    );
    setPendingDraft(null);
    showToast('Loaded saved draft');
  };

  useEffect(() => {
    if (!activePatientId) return;
    let cancelled = false;

    (async () => {
      // A new prescription always starts blank. Any existing unissued draft or
      // intake diagnosis is offered explicitly rather than pre-filled.
      setDraftId(undefined);
      setDx('');
      setMeds([]);
      setAdvice([]);
      setAdviceDraft('');
      setClinicalNote('');
      setSections(EMPTY_SECTIONS);
      setIssued(false);
      setCorrecting(false);
      setAmendReason('');
      setShareUrl(null);
      setLastSaved(null);
      setIntakeDiagnosis(null);
      setLastIssued(null);
      setPendingDraft(null);

      try {
        const { draft, queueInitialDiagnosis, lastIssued: previous } = await fetchPatientPrescriptionDraft(activePatientId);
        if (cancelled) return;

        if (previous && previous.lines.length > 0) {
          setLastIssued({
            dx: previous.dx,
            advice: Array.isArray(previous.advice) ? previous.advice : [],
            clinicalNote: previous.clinicalNote ?? null,
            lines: previous.lines,
            issuedAt: previous.issuedAt ?? null,
          });
        }

        const intakeDx = queueInitialDiagnosis?.trim() || '';
        if (intakeDx) setIntakeDiagnosis(intakeDx);

        if (draft) {
          const draftSections = sectionsFrom(draft);
          const hasContent =
            Boolean(draft.dx?.trim()) ||
            draft.lines.length > 0 ||
            (Array.isArray(draft.advice) && draft.advice.length > 0) ||
            Boolean(draft.clinicalNote?.trim()) ||
            !sectionsEmpty(draftSections);
          if (hasContent) {
            setPendingDraft(draft);
          }
        }
      } catch (e) {
        if (!cancelled) {
          showToast(e instanceof Error ? e.message : 'Could not load prescription info');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  const doctor = getSession()?.user;
  const { data: doctorProfile } = useDoctorProfile();
  // Letterhead identity follows the active chamber: an org (clinic) chamber shows the
  // organization name+logo; the doctor's own chamber shows the chamber name+logo.
  const { letterheadName, letterheadLogoUrl, letterheadAddress } = useChamberId();
  // /avatars is auth-only; an <img> can't send the Bearer token — fetch as authed blobs.
  const signatureSrc = useAuthedImage(doctorProfile?.signatureUrl);
  const letterheadLogoSrc = useAuthedImage(letterheadLogoUrl);
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const allergies = patientDetail?.allergies ?? [];
  const interactionWarnings = useMemo(() => getDrugInteractionWarnings(meds), [meds]);

  /** Commit typed advice line into the list (used before save/issue and by Add button). */
  const prepareAdvice = useCallback((): string[] => {
    const pending = adviceDraft.trim();
    if (!pending) return advice;
    if (advice.includes(pending)) {
      setAdviceDraft('');
      return advice;
    }
    const next = [...advice, pending];
    setAdvice(next);
    setAdviceDraft('');
    return next;
  }, [advice, adviceDraft]);

  const addAdviceLine = (line?: string) => {
    const text = (line ?? adviceDraft).trim();
    if (!text) return;
    setAdvice((prev) => (prev.includes(text) ? prev : [...prev, text]));
    if (!line) setAdviceDraft('');
  };

  const removeAdvice = (index: number) => {
    setAdvice((prev) => prev.filter((_, i) => i !== index));
  };

  const hasDraftInput =
    Boolean(dx.trim()) ||
    meds.length > 0 ||
    advice.length > 0 ||
    Boolean(adviceDraft.trim()) ||
    Boolean(clinicalNote.trim()) ||
    !sectionsEmpty(sections);

  const persistDraft = useCallback(async () => {
    if (issued || !activePatientId) return;
    if (!draftId && !hasDraftInput) return;
    const adviceToSave = prepareAdvice();
    setSaving(true);
    try {
      const saved = await savePrescriptionDraft({
        draftId,
        patientId: activePatientId,
        dx,
        advice: adviceToSave,
        clinicalNote,
        lines: meds.map(({ name: n, generic, dose, timing, duration }) => ({ name: n, generic, dose, timing, duration })),
        sections,
      });
      setDraftId(saved.id);
      setLastSaved(new Date());
    } catch {
      /* silent auto-save */
    } finally {
      setSaving(false);
    }
  }, [issued, draftId, hasDraftInput, activePatientId, dx, meds, clinicalNote, sections, prepareAdvice]);

  useEffect(() => {
    if (issued) return;
    const t = setTimeout(() => { persistDraft(); }, 2500);
    return () => clearTimeout(t);
  }, [issued, dx, meds, advice, adviceDraft, clinicalNote, sections, persistDraft]);

  const allergyConflict = (brand: string, generic: string) => {
    const hay = `${brand} ${generic}`.toLowerCase();
    return allergies.find((a) => a && hay.includes(a.toLowerCase()));
  };

  /**
   * Copy one line off the previous prescription. Dose, timing and duration come
   * across as prescribed last time rather than from the doctor's defaults —
   * repeating a prescription means repeating what was actually given.
   * The allergy check still runs: allergies recorded since that visit must not
   * be bypassed just because the drug was safe before.
   */
  const addPreviousLine = (line: { name: string; generic?: string; dose: string; timing: string; duration: string }) => {
    const conflict = allergyConflict(line.name, line.generic ?? '');
    if (conflict && !window.confirm(`⚠ Patient is allergic to "${conflict}". Add ${line.name} anyway?`)) return false;
    setMeds((m) =>
      m.some((x) => x.name.trim().toLowerCase() === line.name.trim().toLowerCase())
        ? m
        : [
            ...m,
            {
              id: `prev-${line.name}-${Date.now()}`,
              name: line.name,
              generic: line.generic || '—',
              dose: line.dose,
              timing: line.timing,
              duration: line.duration,
            },
          ],
    );
    return true;
  };

  /** Repeat the whole prescription: medicines, and the diagnosis/advice if this one is still blank. */
  const repeatPrevious = (prev: PreviousRx) => {
    let added = 0;
    prev.lines.forEach((l) => {
      if (addPreviousLine(l)) added += 1;
    });
    if (!dx.trim() && prev.dx?.trim()) setDx(prev.dx.trim());
    if (advice.length === 0 && prev.advice.length) setAdvice(prev.advice);
    showToast(added ? `Copied ${added} medicine${added === 1 ? '' : 's'} — review before issuing` : 'Nothing new to copy');
  };

  const addMedicine = (brand: string, generic: string, custom = false, drugClass?: string) => {
    const conflict = allergyConflict(brand, generic);
    if (conflict && !window.confirm(`⚠ Patient is allergic to "${conflict}". Add ${brand} anyway?`)) return;
    const defaults = getMedicineDefaults(doctorUserId, brand, drugClass);
    setMeds((m) => [
      ...m,
      {
        id: String(Date.now()),
        name: brand,
        generic: generic || '—',
        dose: defaults.dose,
        timing: defaults.timing,
        duration: defaults.duration,
        custom,
        drugClass,
      },
    ]);
    setSearch('');
    setCustomOpen(false);
    setCustomName('');
    setCustomGeneric('');
  };

  const updateMedField = (id: string, field: 'dose' | 'timing' | 'duration', value: string) => {
    setMeds((ms) =>
      ms.map((x) => {
        if (x.id !== id) return x;
        const next = { ...x, [field]: value };
        saveMedicineDefaults(doctorUserId, x.name, {
          dose: next.dose,
          timing: next.timing,
          duration: next.duration,
        });
        return next;
      }),
    );
  };

  const handleSaveDraft = async () => {
    await persistDraft();
    showToast('Draft saved');
  };

  const handleIssueAndPrint = async () => {
    if (meds.length === 0) {
      showToast('Add at least one medicine before issuing');
      return;
    }
    setIssuing(true);
    try {
      const adviceToSave = prepareAdvice();
      let id = draftId;
      const lines = meds.map(({ name: n, generic, dose, timing, duration }) => ({ name: n, generic, dose, timing, duration }));
      if (!id) {
        const saved = await savePrescriptionDraft({ patientId: activePatientId, dx, advice: adviceToSave, clinicalNote, lines, sections });
        id = saved.id;
        setDraftId(id);
      } else {
        await savePrescriptionDraft({ draftId: id, patientId: activePatientId, dx, advice: adviceToSave, clinicalNote, lines, sections });
      }
      const result = await issuePrescription(id, {
        clinicalNote: clinicalNote.trim() || undefined,
        advice: adviceToSave,
        dx,
        sections,
      });
      setIssued(true);
      setShareUrl(result.shareUrl ?? result.sms?.shareUrl ?? null);
      const portalNote = result.portal.registered
        ? ' Available in patient portal.'
        : ' Patient will use the SMS link.';
      showToast(`Prescription issued · SMS sent to +88 ${result.sms.phone}.${portalNote}`);
      requestAnimationFrame(() => setTimeout(() => void printPrescription(), 200));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not issue prescription');
    } finally {
      setIssuing(false);
    }
  };

  const handleCorrect = async () => {
    if (!draftId) return;
    if (meds.length === 0) {
      showToast('A corrected prescription needs at least one medicine');
      return;
    }
    if (amendReason.trim().length < 3) {
      showToast('Say why this prescription is being corrected');
      return;
    }
    setIssuing(true);
    try {
      const corrected = await apiFetch<{ id: string; shareUrl: string | null; sms?: { phone: string } }>(`/prescriptions/${draftId}/amend`, {
        method: 'POST',
        body: JSON.stringify({
          reason: amendReason.trim(),
          dx,
          advice: prepareAdvice(),
          clinicalNote,
          ...sectionsPayload(sections),
          lines: meds.map(({ name: n, generic, dose, timing, duration }) => ({ name: n, generic, dose, timing, duration })),
        }),
      });
      // The correction is the prescription on this page from here on.
      setDraftId(corrected.id);
      setShareUrl(corrected.shareUrl);
      setCorrecting(false);
      setAmendReason('');
      showToast(`Corrected prescription issued${corrected.sms ? ` · SMS sent to +88 ${corrected.sms.phone}` : ''}. The earlier one is marked amended.`);
      requestAnimationFrame(() => setTimeout(() => void printPrescription(), 200));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not issue the correction');
    } finally {
      setIssuing(false);
    }
  };

  const handleVoid = async () => {
    if (!draftId || !window.confirm('Void this prescription? The patient verify link will stop working.')) return;
    try {
      await apiFetch(`/prescriptions/${draftId}/void`, { method: 'POST' });
      setIssued(false);
      setShareUrl(null);
      setDraftId(undefined);
      showToast('Prescription voided');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not void');
    }
  };

  const submitCustom = () => {
    const name = customName.trim() || search.trim();
    if (!name) {
      showToast('Enter a medicine name');
      return;
    }
    addMedicine(name, customGeneric.trim() || 'Custom / not in formulary', true);
    showToast(`Added custom medicine: ${name}`);
  };

  const registerWalkIn = async () => {
    if (!walkInForm.name.trim() || !walkInForm.phone.trim() || !walkInForm.age) {
      showToast('Enter patient name, phone, and age');
      return;
    }
    setRegistering(true);
    try {
      const created = await createPatient.mutateAsync({
        name: walkInForm.name.trim(),
        age: Number(walkInForm.age),
        sex: walkInForm.sex,
        blood: walkInForm.blood,
        phone: walkInForm.phone.trim(),
      });
      setCreatedPatient(created);
      navigate(`/app/prescribe/${created.id}`, { replace: true });
      showToast(`Registered ${created.name} — ready to prescribe`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not register patient');
    } finally {
      setRegistering(false);
    }
  };

  const showWalkInForm = isWalkIn && !createdPatient && !activePatient;

  return (
    <DoctorPortal
      activePage="prescription"
      title="Prescription"
      breadcrumb={activePatient ? `Patients > ${activePatient.name} > Prescription` : isWalkIn ? 'Walk-in prescription' : 'Prescription'}
    >
      {showWalkInForm ? (
        <Card>
          <div className="card-h">
            <h3>{t('prescription.walkInTitle', 'Walk-in patient')}</h3>
          </div>
          <div className="rx-newpatient">
            <p className="muted m0">
              {t('prescription.walkInHint', 'Register a new patient who is not in the queue or appointment list, then prescribe immediately.')}
            </p>
            <div className="auth-field">
              <label>{t('register.name', 'Full name')}</label>
              <input className="input" value={walkInForm.name} onChange={(e) => setWalkInForm({ ...walkInForm, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>{t('register.phone', 'Phone')}</label>
              <input className="input" value={walkInForm.phone} onChange={(e) => setWalkInForm({ ...walkInForm, phone: e.target.value })} placeholder="01XXXXXXXXX" />
            </div>
            <div className="cc-grid cols-3 g3">
              <div className="auth-field">
                <label>{t('register.age', 'Age')}</label>
                <input className="input" type="number" min={1} max={120} value={walkInForm.age} onChange={(e) => setWalkInForm({ ...walkInForm, age: e.target.value })} />
              </div>
              <div className="auth-field">
                <label>{t('register.sex', 'Sex')}</label>
                <select className="input" value={walkInForm.sex} onChange={(e) => setWalkInForm({ ...walkInForm, sex: e.target.value })}>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                </select>
              </div>
              <div className="auth-field">
                <label>{t('register.blood', 'Blood group')}</label>
                <select className="input" value={walkInForm.blood} onChange={(e) => setWalkInForm({ ...walkInForm, blood: e.target.value })}>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="cc-row g3">
              <button type="button" className="btn btn-primary" disabled={registering} onClick={() => void registerWalkIn()}>
                {registering ? t('common.saving', 'Saving…') : t('prescription.registerAndPrescribe', 'Register & prescribe')}
              </button>
              <Link to="/app/patients" className="btn btn-ghost">{t('prescription.pickExisting', 'Pick existing patient')}</Link>
            </div>
          </div>
        </Card>
      ) : (
      <PageState loading={isLoading && !isWalkIn} error={!isWalkIn ? error : null}>
        {activePatient && (
          <>
            <div className="rxhead card">
              <div className="av avatar-init">{activePatient.init}</div>
              <div>
                <div className="nm">{activePatient.name}</div>
                <div className="sub">{activePatient.age}y · {activePatient.blood} · {activePatientId} · {activePatient.phone}</div>
              </div>
              <div className="flags">
                {allergies.map((a) => (
                  <span key={a} className="mini-flag allergy">
                    <AlertTriangle size={12} /> {a}
                  </span>
                ))}
              </div>
              <div className="acts">
                <Link to={`/app/patients/${activePatientId}`} className="btn btn-ghost btn-sm">{t('prescription.backHistory', '← History')}</Link>
              </div>
            </div>

            {pendingDraft && !locked && (
              <div className="card" style={{ marginBottom: 14, padding: '12px 16px', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderLeft: '4px solid var(--color-primary)' }}>
                <div style={{ fontSize: 13 }}>
                  <strong>Saved unissued draft found</strong>
                  <span className="muted">
                    {' '}— {pendingDraft.lines.length} medicine{pendingDraft.lines.length === 1 ? '' : 's'}
                    {pendingDraft.dx ? ` · Dx: ${pendingDraft.dx}` : ''}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => resumeSavedDraft(pendingDraft)}>
                    Resume draft
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingDraft(null)}>
                    Keep blank
                  </button>
                </div>
              </div>
            )}

            <div className="rxgrid">
              <div>
                <ComplaintsCard num={1} value={sections} onChange={setSections} locked={locked} />
                <ExaminationCard num={2} value={sections} onChange={setSections} locked={locked} />
                <HistoryCard num={3} value={sections} onChange={setSections} locked={locked} />
                <Card className="sec">
                  <div className="sec-h"><span className="num">4</span><h3>{t('prescription.diagnosis', 'Diagnosis (Dx)')}</h3></div>
                  <div className="sec-b">
                    <textarea className="input" rows={3} value={dx} onChange={(e) => setDx(e.target.value)} disabled={locked} placeholder={t('prescription.enterDiagnosis', 'Enter diagnosis…')} />
                    {intakeDiagnosis && !locked && (
                      <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5 }}>
                        <span className="muted">Assistant intake Dx: <b>{intakeDiagnosis}</b></span>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDx(intakeDiagnosis)}>
                          Use intake Dx
                        </button>
                      </div>
                    )}
                  </div>
                </Card>
                <InvestigationsCard num={5} value={sections} onChange={setSections} locked={locked} />
                <Card className="sec">
                  <div className="sec-h"><span className="num">6</span><h3>{t('prescription.medicines', 'Medicines')}</h3><span className="cnt">{meds.length} {t('prescription.items', 'items')}</span></div>
                  <div className="sec-b">
                    {lastIssued && !locked && (
                      <PreviousRxCard
                        rx={lastIssued}
                        existingNames={meds.map((m) => m.name)}
                        onRepeatAll={repeatPrevious}
                        onAddLine={(l) => addPreviousLine(l)}
                        disabled={locked}
                      />
                    )}
                    {interactionWarnings.length > 0 && (
                      <div className="rx-warn">
                        <strong>
                          <AlertTriangle size={14} /> {t('prescription.interactionWarning', 'Interaction warnings')}
                        </strong>
                        <ul>
                          {interactionWarnings.map((w) => (
                            <li key={w}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {!locked && (
                      <>
                        {favoriteDrugs.length > 0 && !search.trim() && (
                          <div className="rx-favs">
                            <span className="rx-favs-label">
                              <Star size={12} aria-hidden /> {t('prescription.favorites', 'Your medicines')}
                            </span>
                            <div className="rx-favs-row">
                              {favoriteDrugs.map((d) => {
                                const added = meds.some(
                                  (m) => m.name.trim().toLowerCase() === d.name.trim().toLowerCase(),
                                );
                                // Two starred brands can share a name and strength and differ only
                                // by manufacturer — genuinely different products, so show the maker
                                // rather than hiding one behind an identical-looking chip.
                                const ambiguous =
                                  favoriteDrugs.filter(
                                    (o) => o.name === d.name && (o.strength ?? '') === (d.strength ?? ''),
                                  ).length > 1;
                                return (
                                  <button
                                    key={d.id}
                                    type="button"
                                    className="chip rx-fav"
                                    disabled={added}
                                    title={[d.generic, d.strength, d.manufacturer].filter(Boolean).join(' · ')}
                                    onClick={() =>
                                      addMedicine(
                                        d.name,
                                        `${d.generic} ${d.strength ?? ''}`.trim(),
                                        false,
                                        d.drugClass ?? undefined,
                                      )
                                    }
                                  >
                                    {d.name}
                                    {d.strength ? <span className="cnt">{d.strength}</span> : null}
                                    {ambiguous && d.manufacturer ? (
                                      <span className="rx-fav-mfr">{d.manufacturer}</span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="medsearch">
                          <input
                            className="input"
                            placeholder={t('prescription.searchDrug', 'Search drug by brand or generic…')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            autoComplete="off"
                            aria-autocomplete="list"
                            aria-expanded={showDrugDropdown}
                          />
                          {showDrugDropdown && (
                            <div className="med-dd show" role="listbox">
                              {drugsLoading && drugResults.length === 0 && (
                                <div className="med-opt rx-med-static">
                                  <span className="muted">{t('common.loading', 'Searching…')}</span>
                                </div>
                              )}
                              {drugResults.map((d) => (
                                <button
                                  key={d.id}
                                  type="button"
                                  className="med-opt"
                                  role="option"
                                  onClick={() => addMedicine(d.name, `${d.generic} ${d.strength ?? ''}`.trim(), false, d.drugClass ?? undefined)}
                                >
                                  <div>
                                    <div className="mn">{d.name} {d.strength}</div>
                                    <div className="mg">
                                      {d.generic}
                                      {d.manufacturer ? ` · ${d.manufacturer}` : ''}
                                      {d.priceBdt != null ? ` · ৳${d.priceBdt}` : ''}
                                    </div>
                                  </div>
                                </button>
                              ))}
                              {!drugsLoading && drugResults.length === 0 && (
                                <button
                                  type="button"
                                  className="med-opt"
                                  onClick={() => {
                                    setCustomName(search.trim());
                                    setCustomOpen(true);
                                  }}
                                >
                                  <div>
                                    <div className="mn">+ Add “{search.trim()}” as custom medicine</div>
                                    <div className="mg">{t('prescription.notInDatabase', 'Not in database — you can still prescribe it')}</div>
                                  </div>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="cc-row g2 rx-suggrow-gap">
                          <button type="button" className="btn btn-soft btn-sm" onClick={() => setCustomOpen((v) => !v)}>
                            <Plus size={14} /> {t('prescription.customMedicine', 'Custom medicine (not in database)')}
                          </button>
                        </div>
                        {customOpen && (
                          <div className="rx-custom-med">
                            <div className="cc-grid cols-2 g2">
                              <input className="input" placeholder="Brand / medicine name *" value={customName} onChange={(e) => setCustomName(e.target.value)} />
                              <input className="input" placeholder="Generic / notes (optional)" value={customGeneric} onChange={(e) => setCustomGeneric(e.target.value)} />
                            </div>
                            <button type="button" className="btn btn-primary btn-sm" onClick={submitCustom}>
                              {t('prescription.addToPrescription', 'Add to prescription')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                    {meds.map((m) => (
                      <div key={m.id} className="med-item">
                        <div>
                          <div className="mtitle">
                            {m.name}
                            {m.custom && (
                              <span className="muted rx-strength">
                                ({t('prescription.custom', 'custom')})
                              </span>
                            )}
                          </div>
                          <div className="mgen">{m.generic}</div>
                          <PrescriptionMedFields
                            dose={m.dose}
                            timing={m.timing}
                            duration={m.duration}
                            disabled={locked}
                            onDoseChange={(v) => updateMedField(m.id, 'dose', v)}
                            onTimingChange={(v) => updateMedField(m.id, 'timing', v)}
                            onDurationChange={(v) => updateMedField(m.id, 'duration', v)}
                          />
                        </div>
                        {!locked && (
                          <button type="button" className="med-del" onClick={() => setMeds((ms) => ms.filter((x) => x.id !== m.id))}><Trash2 size={15} /></button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
                <Card className="sec">
                  <div className="sec-h"><span className="num">7</span><h3>{t('prescription.advice', 'Advice')}</h3></div>
                  <div className="sec-b">
                    {advice.length > 0 && (
                      <div className="tagrow">
                        {advice.map((a, i) => (
                          <span key={`${i}-${a}`} className="tag">
                            {a}
                            {!locked && (
                              <button type="button" aria-label="Remove advice" onClick={() => removeAdvice(i)}>
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                    {!locked && (
                      <>
                        <div className={`suggrow${advice.length ? ' rx-suggrow-gap' : ''}`}>
                          {COMMON_ADVICE.map((text) => (
                            <button
                              key={text}
                              type="button"
                              className="sugg"
                              disabled={advice.includes(text)}
                              onClick={() => addAdviceLine(text)}
                            >
                              {text} <b>+</b>
                            </button>
                          ))}
                        </div>
                        <div className="addrow">
                          <input
                            className="input"
                            placeholder={t('prescription.addAdvice', 'Add advice line…')}
                            value={adviceDraft}
                            onChange={(e) => setAdviceDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addAdviceLine();
                              }
                            }}
                          />
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addAdviceLine()}>
                            {t('common.add', 'Add')}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </Card>
                <FollowUpCard num={8} value={sections} onChange={setSections} locked={locked} />
                <Card className="sec">
                  <div className="sec-h"><span className="num">9</span><h3>Rx templates & note shortcuts</h3></div>
                  <div className="sec-b cc-stack g3">
                    {!locked && (
                      <>
                        <div className="cc-row g1">
                          {CLINICAL_NOTE_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              className="chip"
                              onClick={() => setClinicalNote((prev) => (prev.trim() ? `${prev.trim()}\n\n${tpl.text}` : tpl.text))}
                            >
                              {tpl.label}
                            </button>
                          ))}
                        </div>
                        <div className="cc-row g2 center">
                          <input
                            className="input"
                            placeholder="Save current Rx as template name…"
                            value={templateTitle}
                            onChange={(e) => setTemplateTitle(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            disabled={!templateTitle.trim() || meds.length === 0}
                            onClick={() => {
                              saveRxTemplate(doctorUserId, {
                                title: templateTitle.trim(),
                                dx,
                                meds: meds.map(({ name, generic, dose, timing, duration }) => ({ name, generic, dose, timing, duration })),
                                advice,
                                clinicalNote,
                              });
                              setTemplates(listRxTemplates(doctorUserId));
                              setTemplateTitle('');
                              showToast('Template saved on this device');
                            }}
                          >
                            Save template
                          </button>
                        </div>
                      </>
                    )}
                    {templates.length > 0 && (
                      <div className="cc-stack flow g1">
                        {templates.map((tpl) => (
                          <div key={tpl.id} className="rx-tpl-row">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={locked}
                              onClick={() => {
                                setDx(tpl.dx);
                                setMeds(tpl.meds.map((m, i) => ({ id: `tpl-${tpl.id}-${i}`, ...m, generic: m.generic ?? '' })));
                                setAdvice(tpl.advice ?? []);
                                setClinicalNote(tpl.clinicalNote ?? '');
                                showToast(`Loaded “${tpl.title}”`);
                              }}
                            >
                              {tpl.title} · {tpl.meds.length} meds
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                deleteRxTemplate(doctorUserId, tpl.id);
                                setTemplates(listRxTemplates(doctorUserId));
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
                <Card className="sec">
                  <div className="sec-h"><span className="num">10</span><h3>{t('prescription.clinicalNote', 'Clinical note')}</h3></div>
                  <div className="sec-b cc-stack g3">
                    {!locked && (
                      <div className="rx-scribe">
                        <div className="rx-scribe-title">AI scribe</div>
                        <input
                          className="input"
                          placeholder="Chief complaint (e.g. fever 3 days, cough)…"
                          value={scribePrompt}
                          onChange={(e) => setScribePrompt(e.target.value)}
                        />
                        <VoiceInput
                          onTranscript={setScribePrompt}
                          currentValue={scribePrompt}
                          disabled={scribing}
                          label="Dictate complaint"
                        />
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          disabled={!scribePrompt.trim() || scribing || !activePatientId}
                          onClick={() => {
                            void (async () => {
                              setScribing(true);
                              try {
                                const res = await apiFetch<{
                                  dx?: string;
                                  meds?: Array<{ name: string; generic: string; dose: string; timing: string; duration: string }>;
                                  advice?: string[];
                                  clinicalNote?: string;
                                  disclaimer?: string;
                                }>('/ai/scribe', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    patientId: activePatientId,
                                    chiefComplaint: scribePrompt.trim(),
                                    notes: clinicalNote.trim() || undefined,
                                  }),
                                });
                                if (res.dx) setDx(res.dx);
                                setSections((s) => (s.chiefComplaints.length ? s : { ...s, chiefComplaints: [scribePrompt.trim()] }));
                                if (res.meds?.length) {
                                  setMeds(
                                    res.meds.map((m, i) => ({
                                      id: `ai-${Date.now()}-${i}`,
                                      name: m.name,
                                      generic: m.generic ?? '',
                                      dose: m.dose || DEFAULT_DOSE,
                                      timing: m.timing || DEFAULT_TIMING,
                                      duration: m.duration || DEFAULT_DURATION,
                                    })),
                                  );
                                }
                                if (res.advice?.length) setAdvice(res.advice);
                                if (res.clinicalNote) setClinicalNote(res.clinicalNote);
                                showToast(res.disclaimer ?? 'AI draft applied — review before issuing');
                              } catch (e) {
                                showToast(e instanceof Error ? e.message : 'AI scribe failed');
                              } finally {
                                setScribing(false);
                              }
                            })();
                          }}
                        >
                          {scribing ? 'Drafting…' : 'Draft Rx from complaint'}
                        </button>
                      </div>
                    )}
                    <textarea
                      className="input"
                      rows={3}
                      placeholder={t('prescription.clinicalNotePlaceholder', 'Assessment, plan, follow-up instructions (printed on prescription & saved to history)…')}
                      value={clinicalNote}
                      onChange={(e) => setClinicalNote(e.target.value)}
                      disabled={locked}
                    />
                  </div>
                </Card>
              </div>

              <div className="preview-wrap">
                <div className="rxsheet">
                  <div className="rxsheet-h">
                    <div className="logo">C</div>
                    <div><div className="dn">{doctor?.name ?? 'Doctor'}</div><div className="dd">Connected Care</div></div>
                  </div>
                  <div className="rxsheet-pt">
                    <div><span className="k">Patient: </span><span className="v">{activePatient.name}</span></div>
                    <div><span className="k">Date: </span><span className="v">{today}</span></div>
                  </div>
                  <div className="rxsheet-body">
                    <div className="rxsym">℞</div>
                    <div className="pv-sec"><h6>{t('prescription.diagnosis', 'Diagnosis')}</h6><div className="pv-dx">{dx || '—'}</div></div>
                    <div className="pv-sec">
                      <h6>{t('prescription.medicines', 'Medicines')}</h6>
                      {meds.map((m) => (
                        <div key={m.id} className="pv-med">
                          <div className="l"><b>{m.name}</b><small>{m.generic} · {m.timing}</small></div>
                          <div className="r">{m.dose} · {m.duration}</div>
                        </div>
                      ))}
                    </div>
                    <div className="pv-sec"><h6>{t('prescription.advice', 'Advice')}</h6><ul className="pv-list">{advice.length ? advice.map((a) => <li key={a}>{a}</li>) : <li className="pv-empty">—</li>}</ul></div>
                    {clinicalNote.trim() && (
                      <div className="pv-sec">
                        <h6>{t('prescription.clinicalNote', 'Clinical note')}</h6>
                        <p className="rx-note-body">{clinicalNote.trim()}</p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="preview-actions">
                  {!issued ? (
                    <>
                      <button type="button" className="btn btn-ghost" onClick={handleSaveDraft} disabled={saving}>{t('prescription.saveDraft', 'Save draft')}</button>
                      <button type="button" className="btn btn-primary" onClick={handleIssueAndPrint} disabled={issuing}>
                        <Printer size={16} /> {issuing ? t('prescription.issuing', 'Issuing…') : t('prescription.issuePrescription', 'Issue prescription')}
                      </button>
                    </>
                  ) : correcting ? (
                    <div className="rx-correct">
                      <label className="field" htmlFor="rx-amend-reason">
                        <span>Why is this prescription being corrected?</span>
                        <input
                          id="rx-amend-reason"
                          className="input"
                          value={amendReason}
                          maxLength={300}
                          onChange={(e) => setAmendReason(e.target.value)}
                          placeholder="e.g. wrong strength, allergy noted after issue"
                        />
                      </label>
                      <p className="muted">
                        Change the prescription above, then issue the correction. The one already issued is kept on the record,
                        marked amended; the patient’s link will open the correction.
                      </p>
                      <div className="cc-row g2">
                        <button type="button" className="btn btn-primary" onClick={() => void handleCorrect()} disabled={issuing || amendReason.trim().length < 3}>
                          <Printer size={16} /> {issuing ? 'Issuing…' : 'Issue correction'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={issuing}
                          onClick={() => {
                            setCorrecting(false);
                            setAmendReason('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="cc-row g2">
                      <button type="button" className="btn btn-primary" onClick={() => void printPrescription()}>
                        <Printer size={16} /> {t('prescription.printAgain', 'Print again')}
                      </button>
                      <button type="button" className="btn btn-soft" onClick={() => setCorrecting(true)}>
                        Correct Rx
                      </button>
                      <button type="button" className="btn btn-ghost" onClick={() => void handleVoid()}>
                        Void Rx
                      </button>
                      {shareUrl && (
                        <a className="btn btn-soft" href={shareUrl} target="_blank" rel="noreferrer">
                          Open verify link
                        </a>
                      )}
                    </div>
                  )}
                </div>
                {issued && !correcting && shareUrl && (
                  <div className="rx-consent">
                    <VerifyQr url={shareUrl} size={72} label="Patient verify QR" />
                    <p className="muted">
                      Pharmacies and patients can scan this QR to open the authentic digital prescription.
                    </p>
                  </div>
                )}
                <div className="autosave">
                  <span className="pulse" />
                  {correcting ? 'Correcting — nothing changes until the correction is issued' : issued ? t('prescription.issuedSent', 'Issued · sent to patient') : saving ? t('common.saving', 'Saving…') : lastSaved ? `Saved ${lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : t('prescription.autoSave', 'Changes auto-save')}
                </div>
                <p className="text-muted rx-foot-note">
                  {t('prescription.doseDefaultsHint', 'Dose defaults (1+0+0, After meal) are remembered per medicine for your account.')}
                </p>
              </div>
            </div>

            <PrescriptionPrintDoc
              doctorName={doctorProfile?.name ?? doctor?.name ?? 'Doctor'}
              doctorSpec={doctorProfile?.spec ?? 'Physician'}
              doctorBmdc={doctorProfile?.bmdc ?? undefined}
              signatureUrl={signatureSrc}
              clinicName={letterheadName ?? doctorProfile?.organizationName ?? undefined}
              clinicAddress={letterheadAddress}
              clinicLogoUrl={letterheadLogoSrc}
              patientName={activePatient.name}
              patientMeta={`${activePatient.age}y ${activePatient.sex} · ${activePatient.blood}`}
              patientId={activePatientId}
              date={today}
              dx={dx}
              meds={meds}
              advice={advice}
              clinicalNote={clinicalNote}
              sections={sections}
              allergies={allergies}
              verifyUrl={rxVerifyUrl(shareUrl)}
            />
          </>
        )}
      </PageState>
      )}
    </DoctorPortal>
  );
}
