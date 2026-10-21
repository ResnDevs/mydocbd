import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { HospitalFrame } from '../../layouts/HospitalFrame';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface Admission {
  id: string; status: string; patient: string; patientId: string;
  age: number; sex: string; blood: string; phone: string;
  ward: string; wardKind: string; bed: string; doctor: string | null;
  reason: string | null; diagnosis: string | null;
  attendantName: string | null; attendantPhone: string | null;
  admittedAt: string; dischargedAt: string | null; dischargeType: string | null; days: number;
}
interface BedRow { id: string; label: string; status: string; ward: string }

const DISCHARGE_TYPES = [
  ['recovered', 'Recovered'],
  ['referred', 'Referred out'],
  ['dama', 'Left against advice'],
  ['absconded', 'Absconded'],
  ['expired', 'Expired'],
] as const;

/** Current and past stays, with the two actions that move a patient. */
export default function AdmissionsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'admitted' | 'discharged' | 'all'>('admitted');
  const [moving, setMoving] = useState<Admission | null>(null);
  const [closing, setClosing] = useState<Admission | null>(null);

  const list = useQuery<Admission[]>({
    queryKey: ['hospital-admissions', filter],
    queryFn: () => apiFetch(`/org/hospital/admissions?status=${filter}`),
  });
  const freeBeds = useQuery<BedRow[]>({
    queryKey: ['hospital-beds', 'free'],
    queryFn: () => apiFetch('/org/hospital/beds?status=free'),
    enabled: Boolean(moving),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['hospital-admissions'] });
    void qc.invalidateQueries({ queryKey: ['hospital-beds'] });
    void qc.invalidateQueries({ queryKey: ['hospital-overview'] });
  };

  const transfer = useMutation({
    mutationFn: ({ id, toBedId }: { id: string; toBedId: string }) =>
      apiFetch(`/org/hospital/admissions/${id}/transfer`, { method: 'POST', body: JSON.stringify({ toBedId }) }),
    onSuccess: () => { setMoving(null); refresh(); showToast('Patient moved'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not move the patient'),
  });

  const discharge = useMutation({
    mutationFn: ({ id, dischargeType, summary }: { id: string; dischargeType: string; summary: string }) =>
      apiFetch(`/org/hospital/admissions/${id}/discharge`, {
        method: 'POST',
        body: JSON.stringify({ dischargeType, summary: summary.trim() || undefined }),
      }),
    onSuccess: () => { setClosing(null); refresh(); showToast('Discharged'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not discharge'),
  });

  return (
    <HospitalFrame activePage="admissions" title="Admissions">
      <PageHeader title="Admissions" subtitle="Who is in a bed, and who has been discharged." />

      <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        {(['admitted', 'discharged', 'all'] as const).map((f) => (
          <button key={f} type="button" className={`btn ${filter === f ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setFilter(f)}>
            {f === 'admitted' ? 'Currently admitted' : f === 'discharged' ? 'Discharged' : 'All'}
          </button>
        ))}
      </div>

      <PageState loading={list.isLoading} error={list.error} onRetry={() => list.refetch()}>
        <Card>
          <div className="card-h">
            <h3>{filter === 'admitted' ? 'In a bed' : filter === 'discharged' ? 'Discharged' : 'All stays'}</h3>
            <Badge>{list.data?.length ?? 0}</Badge>
          </div>
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead>
                <tr>
                  <th scope="col">Patient</th><th scope="col">Ward / bed</th><th scope="col">Reason</th>
                  <th scope="col">Admitted</th><th scope="col">Days</th><th scope="col">Status</th><th scope="col" />
                </tr>
              </thead>
              <tbody>
                {(list.data ?? []).map((a) => (
                  <tr key={a.id}>
                    <td>
                      <b>{a.patient}</b><br />
                      <span className="muted">{a.age}{a.sex} · {a.blood} · {a.phone}</span>
                    </td>
                    <td>{a.ward} · {a.bed}</td>
                    <td>{a.reason ?? a.diagnosis ?? '—'}</td>
                    <td>{new Date(a.admittedAt).toLocaleDateString()}</td>
                    <td>{a.days}</td>
                    <td><Badge variant={a.status === 'admitted' ? 'orange' : 'success'}>{a.dischargeType ?? a.status}</Badge></td>
                    <td>
                      {a.status === 'admitted' && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoving(a)}>Move</button>
                          <button type="button" className="btn btn-soft btn-sm" onClick={() => setClosing(a)}>Discharge</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {(list.data ?? []).length === 0 && (
                  <tr><td colSpan={7}><p className="qrow-empty">Nothing here yet.</p></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </PageState>

      {moving && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Move patient">
          <div className="modal">
            <div className="card-h">
              <h3>Move {moving.patient}</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoving(null)}>Close</button>
            </div>
            <div style={{ padding: 16 }}>
              <p className="muted">Currently in {moving.ward} · {moving.bed}. Only free beds are listed.</p>
              <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 12 }}>
                {(freeBeds.data ?? []).length === 0 ? (
                  <p className="qrow-empty">No free bed anywhere. Free one up first.</p>
                ) : (
                  (freeBeds.data ?? []).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="btn btn-ghost"
                      style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 6 }}
                      disabled={transfer.isPending}
                      onClick={() => transfer.mutate({ id: moving.id, toBedId: b.id })}
                    >
                      {b.ward} · {b.label}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {closing && <DischargeDialog admission={closing} onClose={() => setClosing(null)} onConfirm={(t, s) => discharge.mutate({ id: closing.id, dischargeType: t, summary: s })} pending={discharge.isPending} />}
    </HospitalFrame>
  );
}

function DischargeDialog({
  admission, onClose, onConfirm, pending,
}: {
  admission: Admission;
  onClose: () => void;
  onConfirm: (type: string, summary: string) => void;
  pending: boolean;
}) {
  const [type, setType] = useState<string>('recovered');
  const [summary, setSummary] = useState('');
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Discharge patient">
      <div className="modal">
        <div className="card-h">
          <h3>Discharge {admission.patient}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
        <div style={{ padding: 16, display: 'grid', gap: 12 }}>
          <label className="field">
            <span>Outcome</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              {DISCHARGE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Discharge summary</span>
            <textarea className="input" rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </label>
          <p className="muted">
            {admission.ward} · {admission.bed} goes to cleaning, not straight back to free.
          </p>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => onConfirm(type, summary)}>
            {pending ? 'Discharging…' : 'Discharge'}
          </button>
        </div>
      </div>
    </div>
  );
}
