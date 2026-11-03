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
type Row = { admissionId: string; patient: { id: string; name: string; age: number; sex: string }; ward: string; wardKind: string; bed: string; latest: Obs | null };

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
                  </div>
                </div>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === r.admissionId ? null : r.admissionId))}>
                  {open === r.admissionId ? 'Hide' : 'Chart'}
                </button>
                {open === r.admissionId ? <Chart admissionId={r.admissionId} canRecord={can('vitals:create')} /> : null}
              </div>
            ))}
          </div>
        </Card>
      )}
    </Frame>
  );
}
