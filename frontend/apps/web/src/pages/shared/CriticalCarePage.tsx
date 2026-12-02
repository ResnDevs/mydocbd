import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type Obs = {
  id: string;
  respiratoryRate: number;
  spo2: number;
  onOxygen: boolean;
  systolicBp: number;
  heartRate: number;
  consciousness: string;
  temperature: number;
  news2: number;
  redFlag: boolean;
  risk: 'low' | 'low-medium' | 'medium' | 'high';
  recordedByName: string;
  recordedAt: string;
};
type Row = {
  admissionId: string;
  patient: { id: string; name: string; age: number; sex: string };
  ward: string;
  wardKind: string;
  bed: string;
  latest: Obs | null;
  ventilation: { mode: string; fio2: number; peep: number | null } | null;
  fluidBalance24hMl: number;
  openEscalation: { id: string; news2: number; risk: string; createdAt: string } | null;
  spo2Scale: 1 | 2;
};

const RISK_BADGE = { low: 'success', 'low-medium': 'yellow', medium: 'orange', high: 'danger' } as const;
const RISK_LABEL = { low: 'Low', 'low-medium': 'Low–medium (single red score)', medium: 'Medium: urgent review', high: 'High: emergency response' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Portal = 'admin' | 'desk' | 'doctor' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const props = { activePage: 'critical-care', title: 'Critical care' };
  if (portal === 'admin') return <AdminPortal {...props}>{children}</AdminPortal>;
  if (portal === 'doctor') return <DoctorPortal {...props}>{children}</DoctorPortal>;
  if (portal === 'org') return <OrgPortal {...props}>{children}</OrgPortal>;
  return <AssistantPortal {...props}>{children}</AssistantPortal>;
}

const blank = { respiratoryRate: '', spo2: '', systolicBp: '', heartRate: '', temperature: '', consciousness: 'A', onOxygen: false };

/** Record a set and see the chart. The score is worked out on the server when the set is saved. */
function Chart({ admissionId, canRecord }: { admissionId: string; canRecord: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState(blank);
  const chart = useQuery({ queryKey: ['obs', admissionId], queryFn: () => apiFetch<{ observations: Obs[] }>(`/admissions/${admissionId}/observations`) });
  const record = useMutation({
    mutationFn: () =>
      apiFetch<Obs & { escalated: boolean; notified: boolean }>(`/admissions/${admissionId}/observations`, {
        method: 'POST',
        body: JSON.stringify({
          respiratoryRate: Number(f.respiratoryRate),
          spo2: Number(f.spo2),
          onOxygen: f.onOxygen,
          systolicBp: Number(f.systolicBp),
          heartRate: Number(f.heartRate),
          consciousness: f.consciousness,
          temperature: Number(f.temperature),
        }),
      }),
    onSuccess: (o) => {
      showToast(
        `Recorded: NEWS2 ${o.news2} (${RISK_LABEL[o.risk]})` +
          (o.escalated ? (o.notified ? ' — the admitting doctor has been alerted' : ' — escalate now: no admitting doctor is recorded') : ''),
      );
      setF(blank);
      void qc.invalidateQueries({ queryKey: ['obs'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not record the observations'),
  });
  const num = (k: 'respiratoryRate' | 'spo2' | 'systolicBp' | 'heartRate' | 'temperature', label: string, width = 90) => (
    <div className="auth-field" style={{ width }}>
      <label>{label}</label>
      <input className="input" type="number" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} />
    </div>
  );
  const complete = ['respiratoryRate', 'spo2', 'systolicBp', 'heartRate', 'temperature'].every((k) => f[k as keyof typeof f] !== '');
  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      {canRecord ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          {num('respiratoryRate', 'Resp. rate')}
          {num('spo2', 'SpO₂ %')}
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={f.onOxygen} onChange={(e) => setF((x) => ({ ...x, onOxygen: e.target.checked }))} />
            On oxygen
          </label>
          {num('systolicBp', 'Systolic BP')}
          {num('heartRate', 'Pulse')}
          <div className="auth-field" style={{ width: 140 }}>
            <label>Consciousness</label>
            <select className="input" value={f.consciousness} onChange={(e) => setF((x) => ({ ...x, consciousness: e.target.value }))}>
              <option value="A">Alert</option>
              <option value="C">New confusion</option>
              <option value="V">Voice</option>
              <option value="P">Pain</option>
              <option value="U">Unresponsive</option>
            </select>
          </div>
          {num('temperature', 'Temp °C')}
          <button type="button" className="btn btn-primary btn-sm" disabled={!complete || record.isPending} onClick={() => record.mutate()}>
            Record
          </button>
        </div>
      ) : null}
      <div style={{ display: 'grid', gap: 2 }}>
        {(chart.data?.observations ?? []).slice(0, 12).map((o) => (
          <div key={o.id} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 120px', gap: 8 }}>
            <span className="muted">{when(o.recordedAt)}</span>
            <span>
              RR {o.respiratoryRate} · SpO₂ {o.spo2}%{o.onOxygen ? ' on O₂' : ''} · BP {o.systolicBp} · HR {o.heartRate} · {o.consciousness} · {o.temperature}°C
            </span>
            <span>
              <Badge variant={RISK_BADGE[o.risk]}>NEWS2 {o.news2}</Badge>
            </span>
          </div>
        ))}
        {chart.data && chart.data.observations.length === 0 ? <span className="muted">No observations yet</span> : null}
      </div>
    </div>
  );
}

const IN_ROUTES = ['iv', 'oral', 'blood', 'feed'];
const OUT_ROUTES = ['urine', 'drain', 'vomit', 'aspirate', 'stool', 'other'];

/** Fluid in and out, and the balance over the last day. */
function Fluids({ admissionId, canRecord }: { admissionId: string; canRecord: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ direction: 'in', route: 'iv', volumeMl: '' });
  const chart = useQuery({
    queryKey: ['obs', 'fluids', admissionId],
    queryFn: () => apiFetch<{ inMl: number; outMl: number; balanceMl: number; entries: Array<{ id: string; direction: string; route: string; volumeMl: number; recordedAt: string }> }>(`/admissions/${admissionId}/fluids`),
  });
  const add = useMutation({
    mutationFn: () => apiFetch(`/admissions/${admissionId}/fluids`, { method: 'POST', body: JSON.stringify({ direction: f.direction, route: f.route, volumeMl: Number(f.volumeMl) }) }),
    onSuccess: () => {
      setF((x) => ({ ...x, volumeMl: '' }));
      void qc.invalidateQueries({ queryKey: ['obs'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not record the fluid'),
  });
  const d = chart.data;
  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 6, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      <strong>
        Fluid balance, last 24 h{d ? `: in ${d.inMl} ml · out ${d.outMl} ml · ${d.balanceMl > 0 ? '+' : ''}${d.balanceMl} ml` : ''}
      </strong>
      {canRecord ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ width: 90 }} value={f.direction} onChange={(e) => setF({ direction: e.target.value, route: e.target.value === 'in' ? 'iv' : 'urine', volumeMl: f.volumeMl })}>
            <option value="in">In</option>
            <option value="out">Out</option>
          </select>
          <select className="input" style={{ width: 120 }} value={f.route} onChange={(e) => setF((x) => ({ ...x, route: e.target.value }))}>
            {(f.direction === 'in' ? IN_ROUTES : OUT_ROUTES).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <input className="input" style={{ width: 100 }} type="number" min={1} placeholder="ml" value={f.volumeMl} onChange={(e) => setF((x) => ({ ...x, volumeMl: e.target.value }))} />
          <button type="button" className="btn btn-soft btn-sm" disabled={!(Number(f.volumeMl) > 0) || add.isPending} onClick={() => add.mutate()}>
            Record
          </button>
        </div>
      ) : null}
      <div className="muted" style={{ display: 'grid', gap: 2 }}>
        {(d?.entries ?? []).slice(0, 10).map((e) => (
          <div key={e.id}>
            {when(e.recordedAt)} · {e.direction} {e.route} {e.volumeMl} ml
          </div>
        ))}
      </div>
    </div>
  );
}

const MODES = ['VC-AC', 'PC-AC', 'SIMV', 'PSV', 'CPAP', 'BiPAP', 'HFNC'];

/** Ventilator and respiratory-support settings as charted. */
function Ventilation({ admissionId, canRecord }: { admissionId: string; canRecord: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [v, setV] = useState({ mode: 'CPAP', fio2: '', peep: '', tidalVolumeMl: '', setRate: '', pressureSupport: '' });
  const chart = useQuery({
    queryKey: ['obs', 'vent', admissionId],
    queryFn: () => apiFetch<{ settings: Array<{ id: string; mode: string; fio2: number; peep: number | null; tidalVolumeMl: number | null; setRate: number | null; pressureSupport: number | null; recordedAt: string }> }>(`/admissions/${admissionId}/ventilation`),
  });
  const n = (x: string) => (x === '' ? null : Number(x));
  const add = useMutation({
    mutationFn: () =>
      apiFetch(`/admissions/${admissionId}/ventilation`, {
        method: 'POST',
        body: JSON.stringify({ mode: v.mode, fio2: Number(v.fio2), peep: n(v.peep), tidalVolumeMl: n(v.tidalVolumeMl), setRate: n(v.setRate), pressureSupport: n(v.pressureSupport) }),
      }),
    onSuccess: () => {
      setV((x) => ({ ...x, fio2: '', peep: '', tidalVolumeMl: '', setRate: '', pressureSupport: '' }));
      void qc.invalidateQueries({ queryKey: ['obs'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not record the setting'),
  });
  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 6, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      <strong>Ventilation</strong>
      {canRecord ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ width: 100 }} value={v.mode} onChange={(e) => setV((x) => ({ ...x, mode: e.target.value }))}>
            {MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          {(['fio2', 'peep', 'tidalVolumeMl', 'setRate', 'pressureSupport'] as const).map((k) => (
            <input
              key={k}
              className="input"
              style={{ width: 90 }}
              type="number"
              placeholder={{ fio2: 'FiO₂ %', peep: 'PEEP', tidalVolumeMl: 'Vt ml', setRate: 'Rate', pressureSupport: 'PS' }[k]}
              value={v[k]}
              onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))}
            />
          ))}
          <button type="button" className="btn btn-soft btn-sm" disabled={!(Number(v.fio2) >= 21) || add.isPending} onClick={() => add.mutate()}>
            Record
          </button>
        </div>
      ) : null}
      <div className="muted" style={{ display: 'grid', gap: 2 }}>
        {(chart.data?.settings ?? []).slice(0, 10).map((x) => (
          <div key={x.id}>
            {when(x.recordedAt)} · {x.mode} · FiO₂ {x.fio2}%{x.peep !== null ? ` · PEEP ${x.peep}` : ''}
            {x.tidalVolumeMl !== null ? ` · Vt ${x.tidalVolumeMl}` : ''}
            {x.setRate !== null ? ` · rate ${x.setRate}` : ''}
            {x.pressureSupport !== null ? ` · PS ${x.pressureSupport}` : ''}
          </div>
        ))}
        {chart.data && chart.data.settings.length === 0 ? <span>No settings charted</span> : null}
      </div>
    </div>
  );
}

type InfusionRow = { id: string; drug: string; concentration: string; startedAt: string; startedByName: string; stoppedAt: string | null; stoppedByName: string | null; rateMlPerHour: number; rates: Array<{ rateMlPerHour: number; changedAt: string; changedByName: string }> };

/** Running infusions and their rate history. A stopped infusion is closed for good. */
function Infusions({ admissionId, canRecord }: { admissionId: string; canRecord: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ drug: '', concentration: '', rate: '' });
  const [rates, setRates] = useState<Record<string, string>>({});
  const chart = useQuery({ queryKey: ['obs', 'infusions', admissionId], queryFn: () => apiFetch<{ infusions: InfusionRow[] }>(`/admissions/${admissionId}/infusions`) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['obs', 'infusions', admissionId] });
  const fail = (fallback: string) => (e: unknown) => showToast(e instanceof Error ? e.message : fallback);
  const start = useMutation({
    mutationFn: () => apiFetch(`/admissions/${admissionId}/infusions`, { method: 'POST', body: JSON.stringify({ drug: f.drug.trim(), concentration: f.concentration.trim(), rateMlPerHour: Number(f.rate) }) }),
    onSuccess: () => {
      setF({ drug: '', concentration: '', rate: '' });
      refresh();
    },
    onError: fail('Could not start the infusion'),
  });
  const change = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: 'rate' | 'stop'; body?: unknown }) =>
      apiFetch(`/admissions/${admissionId}/infusions/${id}/${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      setRates((r) => ({ ...r, [v.id]: '' }));
      refresh();
    },
    onError: fail('Could not change the infusion'),
  });
  const rows = chart.data?.infusions ?? [];
  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 6, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      <strong>Infusions</strong>
      {canRecord ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" style={{ flex: '1 1 150px' }} placeholder="Drug" value={f.drug} onChange={(e) => setF((x) => ({ ...x, drug: e.target.value }))} />
          <input className="input" style={{ flex: '1 1 150px' }} placeholder="Concentration, e.g. 4 mg in 50 ml" value={f.concentration} onChange={(e) => setF((x) => ({ ...x, concentration: e.target.value }))} />
          <input className="input" style={{ width: 100 }} type="number" min={0} placeholder="ml/h" value={f.rate} onChange={(e) => setF((x) => ({ ...x, rate: e.target.value }))} />
          <button type="button" className="btn btn-soft btn-sm" disabled={f.drug.trim().length < 2 || !f.concentration.trim() || f.rate === '' || start.isPending} onClick={() => start.mutate()}>
            Start
          </button>
        </div>
      ) : null}
      {rows.map((i) => (
        <div key={i.id} style={{ display: 'grid', gap: 2 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>
              <strong>{i.drug}</strong> <span className="muted">{i.concentration}</span>
            </span>
            {i.stoppedAt ? <Badge variant="muted">stopped {when(i.stoppedAt)} by {i.stoppedByName}</Badge> : <Badge variant="blue">{i.rateMlPerHour} ml/h</Badge>}
            {canRecord && !i.stoppedAt ? (
              <>
                <input className="input" style={{ width: 90 }} type="number" min={0} placeholder="New ml/h" value={rates[i.id] ?? ''} onChange={(e) => setRates((r) => ({ ...r, [i.id]: e.target.value }))} />
                <button type="button" className="btn btn-soft btn-sm" disabled={!rates[i.id] || change.isPending} onClick={() => change.mutate({ id: i.id, path: 'rate', body: { rateMlPerHour: Number(rates[i.id]) } })}>
                  Change rate
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={change.isPending} onClick={() => window.confirm(`Stop ${i.drug}?`) && change.mutate({ id: i.id, path: 'stop' })}>
                  Stop
                </button>
              </>
            ) : null}
          </div>
          <div className="muted">
            {i.rates.map((r) => `${when(r.changedAt)} ${r.rateMlPerHour} ml/h (${r.changedByName})`).join(' → ')}
          </div>
        </div>
      ))}
      {chart.data && rows.length === 0 ? <span className="muted">No infusions charted</span> : null}
    </div>
  );
}

/** Which SpO2 scale the patient is scored on; a clinician's decision. */
function ScaleSwitch({ admissionId, scale, canSet }: { admissionId: string; scale: 1 | 2; canSet: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const set = useMutation({
    mutationFn: (next: 1 | 2) => apiFetch(`/admissions/${admissionId}/spo2-scale`, { method: 'PUT', body: JSON.stringify({ scale: next }) }),
    onSuccess: (_d, next) => {
      showToast(`Later observations are scored on SpO₂ scale ${next}`);
      void qc.invalidateQueries({ queryKey: ['obs'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not change the scale'),
  });
  return (
    <div style={{ flexBasis: '100%', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
      <span className="muted">Scored on SpO₂ scale {scale}{scale === 2 ? ' (target 88–92%)' : ''}</span>
      {canSet ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={set.isPending}
          onClick={() => {
            const next = scale === 1 ? 2 : 1;
            if (window.confirm(next === 2 ? 'Score this patient on SpO₂ scale 2? Only for a patient with a prescribed target saturation of 88–92%.' : 'Return this patient to SpO₂ scale 1?')) set.mutate(next);
          }}
        >
          {scale === 1 ? 'Use scale 2' : 'Back to scale 1'}
        </button>
      ) : null}
    </div>
  );
}

type Escalation = { id: string; news2: number; risk: 'medium' | 'high'; createdAt: string; notifiedCount: number; reminderCount: number; patient: { id: string; name: string }; ward: string; bed: string };

/** Escalations not yet answered, and the clinician's answer. */
function Escalations({ canAnswer }: { canAnswer: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['obs', 'escalations'], queryFn: async () => (await apiFetch<{ escalations: Escalation[] }>('/observations/escalations')).escalations, refetchInterval: 30_000 });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answer = useMutation({
    mutationFn: (id: string) => apiFetch(`/observations/escalations/${id}/acknowledge`, { method: 'POST', body: JSON.stringify({ response: (answers[id] ?? '').trim() }) }),
    onSuccess: () => {
      showToast('Escalation answered');
      void qc.invalidateQueries({ queryKey: ['obs'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not answer the escalation'),
  });
  const rows = list.data ?? [];
  if (rows.length === 0) return null;
  return (
    <Card style={{ marginBottom: 12, borderColor: 'var(--color-danger, #d92d20)' }}>
      <div className="card-h">
        <h3>Escalations waiting for review ({rows.length})</h3>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 8, fontSize: 13 }}>
        {rows.map((e) => (
          <div key={e.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge variant={RISK_BADGE[e.risk]}>NEWS2 {e.news2}</Badge>
            <span>
              <strong>{e.patient.name}</strong> · {e.ward} bed {e.bed} · {when(e.createdAt)} · {e.notifiedCount ? `${e.notifiedCount} doctor(s) notified` : 'nobody on record to notify: escalate by phone'}
              {e.reminderCount ? ` · paged again ${e.reminderCount}×` : ''}
            </span>
            {canAnswer ? (
              <>
                <input className="input" style={{ flex: '1 1 220px' }} placeholder="What was done or decided" value={answers[e.id] ?? ''} onChange={(ev) => setAnswers((a) => ({ ...a, [e.id]: ev.target.value }))} />
                <button type="button" className="btn btn-primary btn-sm" disabled={(answers[e.id] ?? '').trim().length < 3 || answer.isPending} onClick={() => answer.mutate(e.id)}>
                  Answer
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Who is on call for each ward: told of escalations alongside the admitting doctor. */
function OnCall() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const wards = useQuery({ queryKey: ['obs', 'wards'], queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/org/hospital/wards') });
  const doctors = useQuery({ queryKey: ['obs', 'doctors'], queryFn: () => apiFetch<Array<{ userId: string; name: string; external?: boolean }>>('/org/doctors'), retry: false });
  const [wardId, setWardId] = useState('');
  const ward = wardId || wards.data?.[0]?.id || '';
  const rota = useQuery({ queryKey: ['obs', 'on-call', ward], queryFn: async () => (await apiFetch<{ onCall: Array<{ id: string; user: { name: string }; startsAt: string; endsAt: string }> }>(`/wards/${ward}/on-call`)).onCall, enabled: Boolean(ward) });
  const [f, setF] = useState({ userId: '', starts: '', ends: '' });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['obs', 'on-call'] });
  const add = useMutation({
    mutationFn: () => apiFetch(`/wards/${ward}/on-call`, { method: 'POST', body: JSON.stringify({ userId: f.userId, startsAt: new Date(f.starts).toISOString(), endsAt: new Date(f.ends).toISOString() }) }),
    onSuccess: () => {
      setF({ userId: '', starts: '', ends: '' });
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add the shift'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/wards/${ward}/on-call/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not remove the shift'),
  });
  const list = Array.isArray(doctors.data) ? doctors.data.filter((d) => !d.external) : [];
  return (
    <Card style={{ marginTop: 12 }}>
      <div className="card-h">
        <h3>On call</h3>
        <select className="input" style={{ width: 200 }} value={ward} onChange={(e) => setWardId(e.target.value)}>
          {(wards.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
        {(rota.data ?? []).map((r) => (
          <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>
              <strong>{r.user.name}</strong> · {when(r.startsAt)} – {when(r.endsAt)}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={remove.isPending} onClick={() => remove.mutate(r.id)}>
              Remove
            </button>
          </div>
        ))}
        {rota.data && rota.data.length === 0 ? <span className="muted">Nobody on call; escalations go to the admitting doctor only</span> : null}
        {list.length ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <select className="input" style={{ width: 200 }} value={f.userId} onChange={(e) => setF((x) => ({ ...x, userId: e.target.value }))}>
              <option value="">Doctor…</option>
              {list.map((d) => (
                <option key={d.userId} value={d.userId}>
                  {d.name}
                </option>
              ))}
            </select>
            <input className="input" style={{ width: 220 }} type="datetime-local" title="On call from" value={f.starts} onChange={(e) => setF((x) => ({ ...x, starts: e.target.value }))} />
            <input className="input" style={{ width: 220 }} type="datetime-local" title="On call until" value={f.ends} onChange={(e) => setF((x) => ({ ...x, ends: e.target.value }))} />
            <button type="button" className="btn btn-soft btn-sm" disabled={!ward || !f.userId || !f.starts || !f.ends || add.isPending} onClick={() => add.mutate()}>
              Add shift
            </button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export default function CriticalCarePage({ portal }: { portal: Portal }) {
  const { can, isLoading } = useMyPermissions();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const allowed = can('admission:read') && can('vitals:read');
  const board = useQuery({
    queryKey: ['obs', 'board', all],
    queryFn: async () => (await apiFetch<{ patients: Row[] }>(`/observations/board${all ? '?all=1' : ''}`)).patients,
    enabled: allowed,
    refetchInterval: 60_000,
  });

  return (
    <Frame portal={portal}>
      <PageHeader
        title="Critical care"
        subtitle="Observation charts scored with NEWS2, highest first"
        actions={
          <button type="button" className={`btn btn-sm ${all ? 'btn-primary' : 'btn-soft'}`} onClick={() => setAll((v) => !v)}>
            {all ? 'All wards' : 'ICU, CCU and HDU'}
          </button>
        }
      />
      <div className="rr-warn" style={{ marginBottom: 12 }}>
        <span>NEWS2. SpO₂ is scored on scale 1 unless a clinician has put the patient on scale 2 (target 88–92%). The score supports clinical judgement; it does not replace it.</span>
      </div>
      {!isLoading && allowed ? <Escalations canAnswer={can('encounter:create')} /> : null}
      {isLoading ? null : !allowed ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            Observation charts are for ward staff.
          </p>
        </Card>
      ) : (
        <Card>
          <div style={{ padding: 12, display: 'grid', gap: 8 }}>
            {board.data && board.data.length === 0 ? <p className="muted" style={{ textAlign: 'center', padding: 24 }}>Nobody is admitted here</p> : null}
            {(board.data ?? []).map((r) => (
              <div
                key={r.admissionId}
                style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10 }}
              >
                <div>
                  <strong>{r.patient.name}</strong>
                  <span className="muted">
                    {' '}
                    · {r.patient.age}
                    {r.patient.sex} · {r.ward} · bed {r.bed}
                  </span>
                  <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {r.latest ? (
                      <>
                        <Badge variant={RISK_BADGE[r.latest.risk]}>
                          NEWS2 {r.latest.news2} · {RISK_LABEL[r.latest.risk]}
                        </Badge>
                        <span className="muted">
                          {when(r.latest.recordedAt)} by {r.latest.recordedByName}
                        </span>
                      </>
                    ) : (
                      <Badge variant="muted">No observations yet</Badge>
                    )}
                    {r.ventilation ? <Badge variant="blue">{r.ventilation.mode} · FiO₂ {r.ventilation.fio2}%{r.ventilation.peep !== null ? ` · PEEP ${r.ventilation.peep}` : ''}</Badge> : null}
                    <span className="muted">· 24 h balance {r.fluidBalance24hMl > 0 ? '+' : ''}{r.fluidBalance24hMl} ml</span>
                    {r.spo2Scale === 2 ? <Badge variant="blue">SpO₂ scale 2</Badge> : null}
                    {r.openEscalation ? <Badge variant="danger">Escalated {when(r.openEscalation.createdAt)}, not yet answered</Badge> : null}
                  </div>
                </div>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === r.admissionId ? null : r.admissionId))}>
                  {open === r.admissionId ? 'Hide' : 'Chart'}
                </button>
                {open === r.admissionId ? (
                  <>
                    <ScaleSwitch admissionId={r.admissionId} scale={r.spo2Scale} canSet={can('encounter:create')} />
                    <Chart admissionId={r.admissionId} canRecord={can('vitals:create')} />
                    <Fluids admissionId={r.admissionId} canRecord={can('vitals:create')} />
                    <Ventilation admissionId={r.admissionId} canRecord={can('vitals:create')} />
                    <Infusions admissionId={r.admissionId} canRecord={can('vitals:create') || can('medication:administer_dose')} />
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      )}
      {!isLoading && can('ward:administer') ? <OnCall /> : null}
    </Frame>
  );
}
