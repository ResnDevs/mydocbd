import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorPortal } from '../../layouts/DoctorPortal';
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
};

const RISK_BADGE = { low: 'success', 'low-medium': 'yellow', medium: 'orange', high: 'danger' } as const;
const RISK_LABEL = { low: 'Low', 'low-medium': 'Low–medium (single red score)', medium: 'Medium: urgent review', high: 'High: emergency response' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Portal = 'admin' | 'desk' | 'doctor';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const props = { activePage: 'critical-care', title: 'Critical care' };
  if (portal === 'admin') return <AdminPortal {...props}>{children}</AdminPortal>;
  if (portal === 'doctor') return <DoctorPortal {...props}>{children}</DoctorPortal>;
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
      apiFetch<Obs>(`/admissions/${admissionId}/observations`, {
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
      showToast(`Recorded: NEWS2 ${o.news2} (${RISK_LABEL[o.risk]})`);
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
        <span>NEWS2 on SpO₂ scale 1. Patients with a lower target saturation score too high here. The score supports clinical judgement; it does not replace it.</span>
      </div>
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
                  </div>
                </div>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === r.admissionId ? null : r.admissionId))}>
                  {open === r.admissionId ? 'Hide' : 'Chart'}
                </button>
                {open === r.admissionId ? (
                  <>
                    <Chart admissionId={r.admissionId} canRecord={can('vitals:create')} />
                    <Fluids admissionId={r.admissionId} canRecord={can('vitals:create')} />
                    <Ventilation admissionId={r.admissionId} canRecord={can('vitals:create')} />
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      )}
    </Frame>
  );
}
