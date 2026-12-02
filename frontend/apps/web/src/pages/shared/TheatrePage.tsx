import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type Theatre = { id: string; name: string; active: boolean };
type Case = {
  id: string;
  theatre: { id: string; name: string };
  patient: { id: string; name: string; age: number; sex: string; blood: string };
  procedure: string;
  surgeonName: string;
  anaesthetistName: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  signInAt: string | null;
  signInByName: string | null;
  timeOutAt: string | null;
  timeOutByName: string | null;
  signOutAt: string | null;
  signOutByName: string | null;
  cancelReason: string | null;
  preOp: {
    asaGrade: number;
    mallampati: number;
    fastingSince: string;
    fastingHours: number;
    allergies: string;
    anticoagulants: boolean;
    consentConfirmed: boolean;
    notes: string | null;
    assessedByName: string;
    assessedAt: string;
  } | null;
  anaesthesia: {
    technique: string;
    asaGrade: number;
    emergency: boolean;
    airway: string | null;
    agents: string | null;
    fluidsMl: number | null;
    bloodLossMl: number | null;
    urineMl: number | null;
    notes: string | null;
    recordedByName: string;
    readings: Array<{ takenAt: string; heartRate: number; systolicBp: number; diastolicBp: number; spo2: number; etco2: number | null }>;
  } | null;
  consumables: Array<{ id: string; itemName: string; quantity: number; recordedByName: string }>;
  implants: Array<{ id: string; name: string; manufacturer: string; lotNumber: string; serialNumber: string | null; expiresAt: string | null; site: string | null; recordedByName: string }>;
  recovery: {
    arrivedAt: string;
    handedOverByName: string;
    receivedByName: string;
    handoverNote: string;
    dischargedAt: string | null;
    dischargedByName: string | null;
    destination: 'ward' | 'home' | 'icu' | null;
    dischargeNote: string | null;
    latestTotal: number | null;
    scores: Array<{ takenAt: string; activity: number; respiration: number; circulation: number; consciousness: number; saturation: number; total: number; painScore: number | null; takenByName: string }>;
  } | null;
};
const ALDRETE: Array<[keyof Omit<NonNullable<Case['recovery']>['scores'][number], 'takenAt' | 'total' | 'painScore' | 'takenByName'>, string, [string, string, string]]> = [
  ['activity', 'Activity', ['No limbs', 'Two limbs', 'All four limbs']],
  ['respiration', 'Respiration', ['Apnoeic', 'Dyspnoea / shallow', 'Breathes deeply, coughs']],
  ['circulation', 'Circulation (BP vs pre-op)', ['±50% or more', '±20–49%', 'Within ±20%']],
  ['consciousness', 'Consciousness', ['Not responding', 'Rousable on calling', 'Fully awake']],
  ['saturation', 'SpO₂', ['<90% even with O₂', 'Needs O₂ for >90%', '>92% on air']],
];
type RecallRow = { id: string; name: string; manufacturer: string; lotNumber: string; serialNumber: string | null; implantedAt: string; case: { id: string; procedure: string }; patient: { id: string; name: string; phone: string } };

/** WHO surgical safety checklist. `true` where "not applicable" is a valid answer. */
const PHASES: Array<{ path: 'sign-in' | 'time-out' | 'sign-out'; title: string; items: Array<[string, string, boolean]> }> = [
  {
    path: 'sign-in',
    title: 'Sign in — before anaesthesia',
    items: [
      ['identityConfirmed', 'Patient has confirmed identity, site, procedure and consent', false],
      ['siteMarked', 'Site marked', true],
      ['consentSigned', 'Consent signed', false],
      ['anaesthesiaCheckComplete', 'Anaesthesia machine and medication check complete', false],
      ['pulseOximeterOn', 'Pulse oximeter on the patient and working', false],
      ['allergiesChecked', 'Known allergies checked', false],
      ['airwayRiskAssessed', 'Difficult airway or aspiration risk assessed', false],
      ['bloodLossRiskAssessed', 'Risk of >500 ml blood loss assessed', false],
    ],
  },
  {
    path: 'time-out',
    title: 'Time out — before skin incision',
    items: [
      ['teamIntroduced', 'All team members introduced by name and role', false],
      ['patientSiteProcedureConfirmed', 'Patient, site and procedure confirmed', false],
      ['antibioticProphylaxisGiven', 'Antibiotic prophylaxis given in the last 60 minutes', true],
      ['criticalEventsReviewed', 'Anticipated critical events reviewed', false],
      ['imagingDisplayed', 'Essential imaging displayed', true],
    ],
  },
  {
    path: 'sign-out',
    title: 'Sign out — before the patient leaves the theatre',
    items: [
      ['procedureRecorded', 'Name of the procedure recorded', false],
      ['countsCorrect', 'Instrument, sponge and needle counts correct', false],
      ['specimensLabelled', 'Specimens labelled', true],
      ['equipmentProblemsAddressed', 'Equipment problems addressed', false],
      ['recoveryConcernsReviewed', 'Key concerns for recovery reviewed', false],
    ],
  },
];
const STATUS_BADGE = { scheduled: 'yellow', in_progress: 'blue', completed: 'success', cancelled: 'muted' } as const;
const time = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

type Portal = 'admin' | 'desk' | 'doctor' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const props = { activePage: 'theatre', title: 'Operation theatre' };
  if (portal === 'admin') return <AdminPortal {...props}>{children}</AdminPortal>;
  if (portal === 'doctor') return <DoctorPortal {...props}>{children}</DoctorPortal>;
  if (portal === 'org') return <OrgPortal {...props}>{children}</OrgPortal>;
  return <AssistantPortal {...props}>{children}</AssistantPortal>;
}

/** The next checklist phase, item by item. The server refuses the phase while any item is answered "no". */
function Checklist({ c, onDone }: { c: Case; onDone: () => void }) {
  const { showToast } = useToast();
  const phase = !c.signInAt ? PHASES[0]! : !c.timeOutAt ? PHASES[1]! : c.status === 'in_progress' && !c.signOutAt ? PHASES[2]! : null;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const record = useMutation({
    mutationFn: () => apiFetch(`/theatre/cases/${c.id}/checklist/${phase!.path}`, { method: 'POST', body: JSON.stringify(answers) }),
    onSuccess: () => {
      showToast(`${phase!.title.split(' —')[0]} recorded`);
      setAnswers({});
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'The checklist could not be recorded')),
  });
  if (!phase) return null;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <strong style={{ fontSize: 13 }}>{phase.title}</strong>
      {phase.items.map(([key, label, naAllowed]) => (
        <div key={key} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span>{label}</span>
          <span style={{ display: 'flex', gap: 4 }}>
            {(['yes', ...(naAllowed ? ['na'] : []), 'no'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`btn btn-sm ${answers[key] === v ? (v === 'no' ? 'btn-danger' : 'btn-primary') : 'btn-soft'}`}
                onClick={() => setAnswers((a) => ({ ...a, [key]: v }))}
              >
                {v === 'na' ? 'N/A' : v === 'yes' ? 'Yes' : 'No'}
              </button>
            ))}
          </span>
        </div>
      ))}
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={phase.items.some(([k]) => !answers[k]) || record.isPending} onClick={() => record.mutate()}>
          Record {phase.title.split(' —')[0].toLowerCase()}
        </button>
      </div>
    </div>
  );
}

/** The local datetime-input value for an ISO time, in this browser's zone. */
const localInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/**
 * The anaesthetist's pre-operative assessment. Sign in is refused until it is
 * recorded with consent confirmed, and it is fixed once sign in is recorded.
 */
function PreOp({ c, editable, onDone }: { c: Case; editable: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const p = c.preOp;
  const [f, setF] = useState({
    asaGrade: String(p?.asaGrade ?? 1),
    mallampati: String(p?.mallampati ?? 1),
    fastingSince: localInput(p?.fastingSince ?? new Date(Date.now() - 6 * 3_600_000).toISOString()),
    allergies: p?.allergies ?? '',
    anticoagulants: p?.anticoagulants ?? false,
    consentConfirmed: p?.consentConfirmed ?? false,
    notes: p?.notes ?? '',
  });
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/theatre/cases/${c.id}/pre-op`, {
        method: 'PUT',
        body: JSON.stringify({
          asaGrade: Number(f.asaGrade),
          mallampati: Number(f.mallampati),
          fastingSince: new Date(f.fastingSince).toISOString(),
          allergies: f.allergies.trim(),
          anticoagulants: f.anticoagulants,
          consentConfirmed: f.consentConfirmed,
          notes: f.notes.trim() || null,
        }),
      }),
    onSuccess: () => {
      showToast('Pre-operative assessment saved');
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'Could not save the assessment')),
  });
  const canEdit = editable && c.status === 'scheduled' && !c.signInAt;
  if (!canEdit) {
    if (!p) return <span className="muted">No pre-operative assessment recorded</span>;
    return (
      <div className="muted">
        <strong style={{ fontSize: 13, color: 'var(--color-text)' }}>Pre-op</strong> · ASA {p.asaGrade} · Mallampati {p.mallampati} · fasting {p.fastingHours} h · allergies: {p.allergies}
        {p.anticoagulants ? ' · on anticoagulants' : ''} · consent {p.consentConfirmed ? 'confirmed' : 'NOT confirmed'} · {p.assessedByName}
      </div>
    );
  }
  const pick = (k: 'asaGrade' | 'mallampati', label: string, max: number) => (
    <div className="auth-field" style={{ width: 100 }}>
      <label>{label}</label>
      <select className="input" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))}>
        {Array.from({ length: max }, (_, i) => i + 1).map((g) => (
          <option key={g}>{g}</option>
        ))}
      </select>
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <strong style={{ fontSize: 13 }}>
        Pre-operative assessment{p ? ` · ${p.assessedByName}, fasting ${p.fastingHours} h` : ' — required before sign in'}
      </strong>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {pick('asaGrade', 'ASA', 6)}
        {pick('mallampati', 'Mallampati', 4)}
        <div className="auth-field" style={{ width: 200 }}>
          <label>Nil by mouth since</label>
          <input className="input" type="datetime-local" value={f.fastingSince} onChange={(e) => setF((x) => ({ ...x, fastingSince: e.target.value }))} />
        </div>
        <div className="auth-field" style={{ flex: '1 1 180px' }}>
          <label>Allergies</label>
          <input className="input" placeholder="None known" value={f.allergies} onChange={(e) => setF((x) => ({ ...x, allergies: e.target.value }))} />
        </div>
        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={f.anticoagulants} onChange={(e) => setF((x) => ({ ...x, anticoagulants: e.target.checked }))} />
          On anticoagulants
        </label>
        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={f.consentConfirmed} onChange={(e) => setF((x) => ({ ...x, consentConfirmed: e.target.checked }))} />
          Consent confirmed
        </label>
      </div>
      <div className="auth-field">
        <label>Notes</label>
        <input className="input" value={f.notes} onChange={(e) => setF((x) => ({ ...x, notes: e.target.value }))} />
      </div>
      <div>
        <button type="button" className="btn btn-soft btn-sm" disabled={!f.allergies.trim() || !f.fastingSince || save.isPending} onClick={() => save.mutate()}>
          Save assessment
        </button>
      </div>
    </div>
  );
}

/** The anaesthetic record and its readings: editable from sign in until the case is completed. */
function Anaesthesia({ c, editable, onDone }: { c: Case; editable: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const a = c.anaesthesia;
  const [f, setF] = useState({
    technique: a?.technique ?? 'general',
    asaGrade: String(a?.asaGrade ?? 1),
    emergency: a?.emergency ?? false,
    airway: a?.airway ?? '',
    agents: a?.agents ?? '',
    fluidsMl: a?.fluidsMl?.toString() ?? '',
    bloodLossMl: a?.bloodLossMl?.toString() ?? '',
    urineMl: a?.urineMl?.toString() ?? '',
  });
  const [r, setR] = useState({ heartRate: '', systolicBp: '', diastolicBp: '', spo2: '', etco2: '' });
  const n = (v: string) => (v === '' ? null : Number(v));
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/theatre/cases/${c.id}/anaesthesia`, {
        method: 'PUT',
        body: JSON.stringify({ technique: f.technique, asaGrade: Number(f.asaGrade), emergency: f.emergency, airway: f.airway || null, agents: f.agents || null, fluidsMl: n(f.fluidsMl), bloodLossMl: n(f.bloodLossMl), urineMl: n(f.urineMl) }),
      }),
    onSuccess: () => {
      showToast('Anaesthetic record saved');
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'Could not save the anaesthetic record')),
  });
  const reading = useMutation({
    mutationFn: () =>
      apiFetch(`/theatre/cases/${c.id}/anaesthesia/readings`, {
        method: 'POST',
        body: JSON.stringify({ heartRate: Number(r.heartRate), systolicBp: Number(r.systolicBp), diastolicBp: Number(r.diastolicBp), spo2: Number(r.spo2), etco2: n(r.etco2) }),
      }),
    onSuccess: () => {
      setR({ heartRate: '', systolicBp: '', diastolicBp: '', spo2: '', etco2: '' });
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'Could not record the reading')),
  });
  const field = (k: 'airway' | 'agents' | 'fluidsMl' | 'bloodLossMl' | 'urineMl', label: string, width: number | string, type = 'text') => (
    <div className="auth-field" style={typeof width === 'number' ? { width } : { flex: width }}>
      <label>{label}</label>
      <input className="input" type={type} disabled={!editable} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} />
    </div>
  );
  if (!editable && !a) return <span className="muted">No anaesthetic recorded</span>;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <strong style={{ fontSize: 13 }}>Anaesthetic{a ? ` · recorded by ${a.recordedByName}` : ''}</strong>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="auth-field" style={{ width: 130 }}>
          <label>Technique</label>
          <select className="input" disabled={!editable} value={f.technique} onChange={(e) => setF((x) => ({ ...x, technique: e.target.value }))}>
            {['general', 'spinal', 'epidural', 'regional', 'local', 'sedation'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="auth-field" style={{ width: 80 }}>
          <label>ASA</label>
          <select className="input" disabled={!editable} value={f.asaGrade} onChange={(e) => setF((x) => ({ ...x, asaGrade: e.target.value }))}>
            {[1, 2, 3, 4, 5, 6].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" disabled={!editable} checked={f.emergency} onChange={(e) => setF((x) => ({ ...x, emergency: e.target.checked }))} />E
        </label>
        {field('airway', 'Airway', '1 1 160px')}
        {field('agents', 'Agents', '1 1 200px')}
        {field('fluidsMl', 'Fluids ml', 90, 'number')}
        {field('bloodLossMl', 'Blood loss ml', 100, 'number')}
        {field('urineMl', 'Urine ml', 90, 'number')}
        {editable ? (
          <button type="button" className="btn btn-soft btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>
            Save anaesthetic
          </button>
        ) : null}
      </div>
      {a && a.readings.length ? (
        <div className="muted" style={{ display: 'grid', gap: 2 }}>
          {a.readings.map((x, i) => (
            <div key={i}>
              {new Date(x.takenAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · HR {x.heartRate} · BP {x.systolicBp}/{x.diastolicBp} · SpO₂ {x.spo2}%{x.etco2 !== null ? ` · EtCO₂ ${x.etco2}` : ''}
            </div>
          ))}
        </div>
      ) : null}
      {editable && a && c.status === 'in_progress' ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {(['heartRate', 'systolicBp', 'diastolicBp', 'spo2', 'etco2'] as const).map((k) => (
            <input key={k} className="input" style={{ width: 90 }} type="number" placeholder={{ heartRate: 'HR', systolicBp: 'Sys', diastolicBp: 'Dia', spo2: 'SpO₂', etco2: 'EtCO₂' }[k]} value={r[k]} onChange={(e) => setR((x) => ({ ...x, [k]: e.target.value }))} />
          ))}
          <button type="button" className="btn btn-soft btn-sm" disabled={!r.heartRate || !r.systolicBp || !r.diastolicBp || !r.spo2 || reading.isPending} onClick={() => reading.mutate()}>
            Add reading
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Stock used in the operation, taken off the shelf as it is recorded. */
function Consumables({ c, editable, onDone }: { c: Case; editable: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const items = useQuery({ queryKey: ['theatre', 'stock'], queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string; quantity: number }> }>('/inventory')).items, enabled: editable });
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('1');
  const use = useMutation({
    mutationFn: () => apiFetch(`/theatre/cases/${c.id}/consumables`, { method: 'POST', body: JSON.stringify({ itemId, quantity: Number(qty) }) }),
    onSuccess: () => {
      setItemId('');
      setQty('1');
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'Could not record the stock')),
  });
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <strong style={{ fontSize: 13 }}>Stock used</strong>
      {c.consumables.length ? (
        <div className="muted">{c.consumables.map((x) => `${x.itemName} × ${x.quantity}`).join(', ')}</div>
      ) : (
        <span className="muted">None recorded</span>
      )}
      {editable ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ flex: '1 1 200px' }} value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Item…</option>
            {(items.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.quantity} in stock)
              </option>
            ))}
          </select>
          <input className="input" style={{ width: 80 }} type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
          <button type="button" className="btn btn-soft btn-sm" disabled={!itemId || !(Number(qty) > 0) || use.isPending} onClick={() => use.mutate()}>
            Record use
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Implants are registered by manufacturer and lot, so a recall can find the patient. */
function Implants({ c, editable, onDone }: { c: Case; editable: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const blank = { name: '', manufacturer: '', lotNumber: '', serialNumber: '', expiresAt: '', site: '' };
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const add = useMutation({
    mutationFn: () =>
      apiFetch(`/theatre/cases/${c.id}/implants`, {
        method: 'POST',
        body: JSON.stringify({
          name: f.name.trim(),
          manufacturer: f.manufacturer.trim(),
          lotNumber: f.lotNumber.trim(),
          serialNumber: f.serialNumber.trim() || null,
          expiresAt: f.expiresAt ? new Date(`${f.expiresAt}T23:59:59`).toISOString() : null,
          site: f.site.trim() || null,
        }),
      }),
    onSuccess: () => {
      setF(blank);
      onDone();
    },
    onError: (e) => showToast(errorText(e, 'Could not record the implant')),
  });
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <strong style={{ fontSize: 13 }}>Implants</strong>
      {c.implants.length ? (
        c.implants.map((x) => (
          <div key={x.id} className="muted">
            {x.name} · {x.manufacturer} · lot {x.lotNumber}
            {x.serialNumber ? ` · serial ${x.serialNumber}` : ''}
            {x.site ? ` · ${x.site}` : ''} · by {x.recordedByName}
          </div>
        ))
      ) : (
        <span className="muted">None recorded</span>
      )}
      {editable ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" style={{ flex: '1 1 160px' }} placeholder="Implant" value={f.name} onChange={set('name')} />
          <input className="input" style={{ flex: '1 1 130px' }} placeholder="Manufacturer" value={f.manufacturer} onChange={set('manufacturer')} />
          <input className="input" style={{ width: 120 }} placeholder="Lot" value={f.lotNumber} onChange={set('lotNumber')} />
          <input className="input" style={{ width: 120 }} placeholder="Serial" value={f.serialNumber} onChange={set('serialNumber')} />
          <input className="input" style={{ width: 150 }} type="date" title="Expires" value={f.expiresAt} onChange={set('expiresAt')} />
          <input className="input" style={{ width: 120 }} placeholder="Site" value={f.site} onChange={set('site')} />
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={f.name.trim().length < 2 || f.manufacturer.trim().length < 2 || !f.lotNumber.trim() || add.isPending}
            onClick={() => add.mutate()}
          >
            Record implant
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The recovery room: handover from theatre, Modified Aldrete scores, and discharge at 9 or more (or to critical care). */
function Recovery({ c, editable, onDone }: { c: Case; editable: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const [handover, setHandover] = useState({ by: c.anaesthetistName ?? '', note: '' });
  const [score, setScore] = useState<Record<string, number>>({ activity: 2, respiration: 2, circulation: 2, consciousness: 2, saturation: 2 });
  const [pain, setPain] = useState('');
  const [destination, setDestination] = useState<'ward' | 'home' | 'icu'>('ward');
  const post = useMutation({
    mutationFn: ({ path, body }: { path: string; body: unknown }) => apiFetch(`/theatre/cases/${c.id}/recovery${path}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => onDone(),
    onError: (e) => showToast(errorText(e, 'Could not update the recovery record')),
  });
  const r = c.recovery;
  const total = Object.values(score).reduce((t, v) => t + v, 0);
  if (!r) {
    return editable ? (
      <div style={{ display: 'grid', gap: 6 }}>
        <strong style={{ fontSize: 13 }}>Recovery room</strong>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 180 }} placeholder="Handed over by" value={handover.by} onChange={(e) => setHandover((h) => ({ ...h, by: e.target.value }))} />
          <input className="input" style={{ flex: '1 1 260px' }} placeholder="Handover: anaesthetic, events, drains, analgesia, plan" value={handover.note} onChange={(e) => setHandover((h) => ({ ...h, note: e.target.value }))} />
          <button type="button" className="btn btn-primary btn-sm" disabled={handover.by.trim().length < 2 || handover.note.trim().length < 3 || post.isPending} onClick={() => post.mutate({ path: '', body: { handedOverByName: handover.by.trim(), handoverNote: handover.note.trim() } })}>
            Receive in recovery
          </button>
        </div>
      </div>
    ) : null;
  }
  const ready = r.latestTotal !== null && r.latestTotal >= 9;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <strong style={{ fontSize: 13 }}>Recovery room</strong>
      <div className="muted">
        Arrived {time(r.arrivedAt)} · handed over by {r.handedOverByName} to {r.receivedByName}: {r.handoverNote}
      </div>
      {r.scores.length ? (
        <div className="muted" style={{ display: 'grid', gap: 2 }}>
          {r.scores.map((x, i) => (
            <div key={i}>
              {time(x.takenAt)} · Aldrete <strong>{x.total}</strong> ({x.activity}/{x.respiration}/{x.circulation}/{x.consciousness}/{x.saturation}){x.painScore !== null ? ` · pain ${x.painScore}/10` : ''} · {x.takenByName}
            </div>
          ))}
        </div>
      ) : (
        <span className="muted">Not yet scored</span>
      )}
      {r.dischargedAt ? (
        <Badge variant="success">
          Left recovery {time(r.dischargedAt)} for {r.destination} · {r.dischargedByName}
          {r.dischargeNote ? ` · ${r.dischargeNote}` : ''}
        </Badge>
      ) : editable ? (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {ALDRETE.map(([key, label, levels]) => (
              <select key={key} className="input" style={{ width: 190 }} title={label} value={score[key]} onChange={(e) => setScore((sc) => ({ ...sc, [key]: Number(e.target.value) }))}>
                {levels.map((l, v) => (
                  <option key={v} value={v}>
                    {label}: {v} · {l}
                  </option>
                ))}
              </select>
            ))}
            <input className="input" style={{ width: 90 }} type="number" min={0} max={10} placeholder="Pain /10" value={pain} onChange={(e) => setPain(e.target.value)} />
            <button type="button" className="btn btn-soft btn-sm" disabled={post.isPending} onClick={() => post.mutate({ path: '/scores', body: { ...score, painScore: pain === '' ? null : Number(pain) } })}>
              Record score ({total})
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input" style={{ width: 150 }} value={destination} onChange={(e) => setDestination(e.target.value as typeof destination)}>
              <option value="ward">To a ward</option>
              <option value="home">Home</option>
              <option value="icu">To critical care</option>
            </select>
            <button type="button" className="btn btn-primary btn-sm" disabled={(destination !== 'icu' && !ready) || post.isPending} onClick={() => post.mutate({ path: '/discharge', body: { destination } })}>
              Discharge from recovery
            </button>
            {destination !== 'icu' && !ready ? <span className="muted">Needs a latest Aldrete of 9 or more{r.latestTotal !== null ? ` (now ${r.latestTotal})` : ''}</span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Every patient given an implant of a lot, for a manufacturer's recall notice. */
type Util = { theatreId: string; name: string; bookedMinutes: number; usedMinutes: number; usedOfBookedPct: number | null; completed: number; cancelled: number; averageLateStartMinutes: number | null; overran: number };
const hours = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

/** The last 30 days per theatre: booked against used time, cases done and cancelled, late starts and overruns. */
function Utilisation() {
  const q = useQuery({ queryKey: ['theatre', 'utilisation'], queryFn: () => apiFetch<{ theatres: Util[] }>('/theatre/utilisation') });
  if (!q.data?.theatres.length) return null;
  return (
    <Card style={{ marginTop: 16 }}>
      <div className="card-h">
        <h3>Utilisation · last 30 days</h3>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 6, fontSize: 13 }}>
        {q.data.theatres.map((t) => (
          <div key={t.theatreId} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
            <strong>{t.name}</strong>
            <span>
              booked {hours(t.bookedMinutes)} · used {hours(t.usedMinutes)}
              {t.usedOfBookedPct !== null ? ` (${t.usedOfBookedPct}%)` : ''}
            </span>
            <span className="muted">
              {t.completed} done · {t.cancelled} cancelled
              {t.averageLateStartMinutes !== null ? ` · starts ${t.averageLateStartMinutes} min late on average` : ''} · {t.overran} overran
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Recall() {
  const [lot, setLot] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const rows = useQuery({
    queryKey: ['theatre', 'recall', query],
    queryFn: async () => (await apiFetch<{ implants: RecallRow[] }>(`/theatre/implants?${query}`)).implants,
    enabled: query !== null,
  });
  const search = () => {
    const q = new URLSearchParams();
    if (lot.trim()) q.set('lot', lot.trim());
    if (manufacturer.trim()) q.set('manufacturer', manufacturer.trim());
    setQuery(q.toString());
  };
  return (
    <Card style={{ marginTop: 16 }}>
      <div className="card-h">
        <h3>Implant recall</h3>
      </div>
      <div style={{ padding: 16, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 160 }} placeholder="Lot number" value={lot} onChange={(e) => setLot(e.target.value)} />
          <input className="input" style={{ width: 200 }} placeholder="Manufacturer" value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} />
          <button type="button" className="btn btn-soft btn-sm" disabled={!lot.trim() && manufacturer.trim().length < 2} onClick={search}>
            Find patients
          </button>
        </div>
        {rows.data && rows.data.length === 0 ? <span className="muted">No patient has an implant matching that</span> : null}
        {rows.data && rows.data.length ? (
          <table className="cc-table" style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Phone</th>
                <th>Implant</th>
                <th>Lot</th>
                <th>Operation</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.data.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.patient.name} <span className="muted">{r.patient.id}</span>
                  </td>
                  <td>{r.patient.phone}</td>
                  <td>
                    {r.name} <span className="muted">{r.manufacturer}</span>
                  </td>
                  <td>
                    {r.lotNumber}
                    {r.serialNumber ? <span className="muted"> / {r.serialNumber}</span> : null}
                  </td>
                  <td>{r.case.procedure}</td>
                  <td>{time(r.implantedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </Card>
  );
}

function CaseRow({ c, can }: { c: Case; can: (key: string) => boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['theatre'] });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => apiFetch(`/theatre/cases/${c.id}/${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      showToast(v.path === 'start' ? 'Operation started' : v.path === 'complete' ? 'Operation completed' : 'Operation cancelled');
      refresh();
    },
    onError: (e) => showToast(errorText(e, 'Could not update the case')),
  });
  const live = c.status === 'scheduled' || c.status === 'in_progress';
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
      <div>
        <strong>{c.procedure}</strong>
        <span className="muted">
          {' '}
          · {c.patient.name}, {c.patient.age}
          {c.patient.sex} · {c.patient.blood}
        </span>
        <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Badge variant={STATUS_BADGE[c.status]}>{c.status.replace('_', ' ')}</Badge>
          <span className="muted">
            {c.theatre.name} · {time(c.scheduledStart)}–{new Date(c.scheduledEnd).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {c.surgeonName}
            {c.anaesthetistName ? ` · anaesthesia ${c.anaesthetistName}` : ''}
          </span>
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {c.signInAt ? `Signed in by ${c.signInByName}` : 'Not signed in'}
          {c.timeOutAt ? ` · time out by ${c.timeOutByName}` : ''}
          {c.signOutAt ? ` · signed out by ${c.signOutByName}` : ''}
          {c.cancelReason ? ` · cancelled: ${c.cancelReason}` : ''}
        </div>
      </div>
      {(live || c.status === 'completed') && (can('theatre:checklist') || can('theatre:schedule') || can('theatre:read')) ? (
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide' : 'Open'}
        </button>
      ) : null}
      {open && c.status === 'completed' ? (
        <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
          <PreOp c={c} editable={false} onDone={refresh} />
          <Anaesthesia c={c} editable={false} onDone={refresh} />
          <Consumables c={c} editable={false} onDone={refresh} />
          <Implants c={c} editable={false} onDone={refresh} />
          <Recovery c={c} editable={can('theatre:checklist')} onDone={refresh} />
        </div>
      ) : null}
      {open && live ? (
        <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
          <PreOp key={`p-${c.signInAt}-${c.preOp?.assessedAt}`} c={c} editable={can('theatre:checklist')} onDone={refresh} />
          {can('theatre:checklist') && (c.signInAt || c.preOp?.consentConfirmed) ? <Checklist key={`${c.signInAt}-${c.timeOutAt}-${c.signOutAt}`} c={c} onDone={refresh} /> : null}
          {c.signInAt ? <Anaesthesia key={`a-${c.status}`} c={c} editable={can('theatre:checklist')} onDone={refresh} /> : null}
          {c.status === 'in_progress' || c.consumables.length ? <Consumables c={c} editable={can('theatre:checklist') && c.status === 'in_progress'} onDone={refresh} /> : null}
          {c.status === 'in_progress' || c.implants.length ? <Implants c={c} editable={can('theatre:checklist') && c.status === 'in_progress'} onDone={refresh} /> : null}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {can('theatre:checklist') && c.status === 'scheduled' && c.signInAt && c.timeOutAt ? (
              <button type="button" className="btn btn-primary btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: 'start' })}>
                Start operation
              </button>
            ) : null}
            {can('theatre:checklist') && c.status === 'in_progress' && c.signOutAt ? (
              <button type="button" className="btn btn-primary btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: 'complete' })}>
                Patient has left theatre
              </button>
            ) : null}
            {can('theatre:schedule') && c.status === 'scheduled' ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={act.isPending}
                onClick={() => {
                  const reason = window.prompt('Why is this operation cancelled?');
                  if (reason && reason.trim().length >= 3) act.mutate({ path: 'cancel', body: { reason: reason.trim() } });
                }}
              >
                Cancel operation
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function TheatrePage({ portal }: { portal: Portal }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can, isLoading } = useMyPermissions();
  const canRead = can('theatre:read');
  const [day, setDay] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [newTheatre, setNewTheatre] = useState('');
  const [form, setForm] = useState({ theatreId: '', patientId: '', procedure: '', surgeonName: '', anaesthetistName: '', start: '', end: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const theatres = useQuery({ queryKey: ['theatre', 'theatres'], queryFn: async () => (await apiFetch<{ theatres: Theatre[] }>('/theatres')).theatres, enabled: canRead });
  const from = new Date(`${day}T00:00:00`);
  const cases = useQuery({
    queryKey: ['theatre', 'cases', day],
    queryFn: async () =>
      (await apiFetch<{ cases: Case[] }>(`/theatre/cases?from=${from.toISOString()}&to=${new Date(from.getTime() + 86_400_000).toISOString()}`)).cases,
    enabled: canRead,
  });
  const patients = useQuery({
    queryKey: ['theatre', 'patients'],
    queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string }> }>('/patients?limit=500')).items,
    enabled: can('theatre:schedule'),
  });

  const addTheatre = useMutation({
    mutationFn: () => apiFetch('/theatres', { method: 'POST', body: JSON.stringify({ name: newTheatre.trim() }) }),
    onSuccess: () => {
      setNewTheatre('');
      void qc.invalidateQueries({ queryKey: ['theatre'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the theatre')),
  });
  const book = useMutation({
    mutationFn: () =>
      apiFetch('/theatre/cases', {
        method: 'POST',
        body: JSON.stringify({
          theatreId: form.theatreId,
          patientId: form.patientId,
          procedure: form.procedure.trim(),
          surgeonName: form.surgeonName.trim(),
          anaesthetistName: form.anaesthetistName.trim() || null,
          scheduledStart: new Date(form.start).toISOString(),
          scheduledEnd: new Date(form.end).toISOString(),
        }),
      }),
    onSuccess: () => {
      showToast('Operation booked');
      setForm((f) => ({ ...f, procedure: '', start: '', end: '' }));
      void qc.invalidateQueries({ queryKey: ['theatre'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not book the theatre')),
  });

  const live = (theatres.data ?? []).filter((t) => t.active);
  return (
    <Frame portal={portal}>
      <PageHeader
        title="Operation theatre"
        subtitle="The theatre schedule and the surgical safety checklist"
        actions={<input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} style={{ width: 170 }} />}
      />
      {isLoading ? null : !canRead ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            The theatre schedule is kept by the theatre team. Ask your administrator for a theatre role.
          </p>
        </Card>
      ) : (
        <>
          {can('theatre:administer') ? (
            <Card style={{ marginBottom: 16 }}>
              <div style={{ padding: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="muted">Theatres:</span>
                {(theatres.data ?? []).map((t) => (
                  <Badge key={t.id} variant={t.active ? 'blue' : 'muted'}>
                    {t.name}
                  </Badge>
                ))}
                <input className="input" style={{ width: 160 }} value={newTheatre} onChange={(e) => setNewTheatre(e.target.value)} placeholder="OT-2" />
                <button type="button" className="btn btn-soft btn-sm" disabled={!newTheatre.trim() || addTheatre.isPending} onClick={() => addTheatre.mutate()}>
                  Add theatre
                </button>
              </div>
            </Card>
          ) : null}

          {can('theatre:schedule') ? (
            <Card style={{ marginBottom: 16 }}>
              <div className="card-h">
                <h3>Book an operation</h3>
              </div>
              <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
                <div className="auth-field" style={{ width: 140 }}>
                  <label>Theatre</label>
                  <select className="input" value={form.theatreId} onChange={set('theatreId')}>
                    <option value="">Choose…</option>
                    {live.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="auth-field" style={{ flex: '1 1 200px' }}>
                  <label>Patient</label>
                  <select className="input" value={form.patientId} onChange={set('patientId')}>
                    <option value="">Choose a patient…</option>
                    {(patients.data ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="auth-field" style={{ flex: '1 1 200px' }}>
                  <label>Procedure</label>
                  <input className="input" value={form.procedure} onChange={set('procedure')} />
                </div>
                <div className="auth-field" style={{ flex: '1 1 150px' }}>
                  <label>Surgeon</label>
                  <input className="input" value={form.surgeonName} onChange={set('surgeonName')} />
                </div>
                <div className="auth-field" style={{ flex: '1 1 150px' }}>
                  <label>Anaesthetist</label>
                  <input className="input" value={form.anaesthetistName} onChange={set('anaesthetistName')} />
                </div>
                <div className="auth-field" style={{ width: 200 }}>
                  <label>Starts</label>
                  <input className="input" type="datetime-local" value={form.start} onChange={set('start')} />
                </div>
                <div className="auth-field" style={{ width: 200 }}>
                  <label>Ends</label>
                  <input className="input" type="datetime-local" value={form.end} onChange={set('end')} />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!form.theatreId || !form.patientId || form.procedure.trim().length < 2 || form.surgeonName.trim().length < 2 || !form.start || !form.end || book.isPending}
                  onClick={() => book.mutate()}
                >
                  Book
                </button>
              </div>
            </Card>
          ) : null}

          <Card>
            <div style={{ padding: 12, display: 'grid', gap: 8 }}>
              {cases.data && cases.data.length === 0 ? <p className="muted" style={{ textAlign: 'center', padding: 24 }}>Nothing booked on this day</p> : null}
              {(cases.data ?? []).map((c) => (
                <CaseRow key={c.id} c={c} can={can} />
              ))}
            </div>
          </Card>
          <Recall />
          {can('theatre:read') ? <Utilisation /> : null}
        </>
      )}
    </Frame>
  );
}
