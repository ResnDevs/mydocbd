import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { HospitalFrame } from '../../layouts/HospitalFrame';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface Dept { id: string; name: string; code: string | null; active: boolean; wards: number; head: string | null }
interface Ward { id: string; name: string; kind: string; floor: string | null; active: boolean; department: string | null; beds: number }

const WARD_KINDS = ['general', 'cabin', 'icu', 'ccu', 'hdu', 'maternity', 'emergency', 'isolation'];

/** The structure behind the bed board: departments, wards, and the beds in them. */
export default function WardsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [deptName, setDeptName] = useState('');
  const [wardName, setWardName] = useState('');
  const [wardKind, setWardKind] = useState('general');
  const [wardDept, setWardDept] = useState('');
  const [bedWard, setBedWard] = useState('');
  const [bedFrom, setBedFrom] = useState('1');
  const [bedTo, setBedTo] = useState('10');
  const [bedRate, setBedRate] = useState('0');

  const depts = useQuery<Dept[]>({ queryKey: ['hospital-departments'], queryFn: () => apiFetch('/org/hospital/departments') });
  const wards = useQuery<Ward[]>({ queryKey: ['hospital-wards'], queryFn: () => apiFetch('/org/hospital/wards') });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['hospital-departments'] });
    void qc.invalidateQueries({ queryKey: ['hospital-wards'] });
    void qc.invalidateQueries({ queryKey: ['hospital-overview'] });
    void qc.invalidateQueries({ queryKey: ['hospital-beds'] });
  };

  const addDept = useMutation({
    mutationFn: () => apiFetch('/org/hospital/departments', { method: 'POST', body: JSON.stringify({ name: deptName.trim() }) }),
    onSuccess: () => { setDeptName(''); refresh(); showToast('Department added'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add that department'),
  });

  const addWard = useMutation({
    mutationFn: () =>
      apiFetch('/org/hospital/wards', {
        method: 'POST',
        body: JSON.stringify({ name: wardName.trim(), kind: wardKind, departmentId: wardDept || undefined }),
      }),
    onSuccess: () => { setWardName(''); refresh(); showToast('Ward added'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add that ward'),
  });

  /**
   * Beds are created as a numbered range, because nobody adds one bed — a ward
   * arrives with twenty, and twenty single-row forms is how data entry gets
   * skipped and the board stays empty.
   */
  const addBeds = useMutation({
    mutationFn: async () => {
      const from = Number(bedFrom);
      const to = Number(bedTo);
      if (!bedWard) throw new Error('Pick a ward first.');
      if (!Number.isInteger(from) || !Number.isInteger(to) || to < from) throw new Error('Give a valid number range.');
      if (to - from > 199) throw new Error('Add at most 200 beds at a time.');
      const results = await Promise.allSettled(
        Array.from({ length: to - from + 1 }, (_, i) =>
          apiFetch('/org/hospital/beds', {
            method: 'POST',
            body: JSON.stringify({ wardId: bedWard, label: String(from + i), dailyRateBdt: Number(bedRate) || 0 }),
          }),
        ),
      );
      const made = results.filter((r) => r.status === 'fulfilled').length;
      // Duplicates are expected when topping a ward up; report rather than fail.
      return { made, skipped: results.length - made };
    },
    onSuccess: ({ made, skipped }) => {
      refresh();
      showToast(skipped ? `${made} beds added, ${skipped} already existed` : `${made} beds added`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add beds'),
  });

  return (
    <HospitalFrame activePage="wards" title="Wards & beds">
      <PageHeader title="Wards & beds" subtitle="The structure the bed board is built from." />

      <Card>
        <div className="card-h"><h3>Departments</h3><Badge>{depts.data?.length ?? 0}</Badge></div>
        <div style={{ display: 'flex', gap: 8, padding: 16, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: '1 1 220px' }} placeholder="Medicine, Surgery, Paediatrics…" value={deptName} onChange={(e) => setDeptName(e.target.value)} />
          <button type="button" className="btn btn-primary" disabled={deptName.trim().length < 2 || addDept.isPending} onClick={() => addDept.mutate()}>Add department</button>
        </div>
        <PageState loading={depts.isLoading} error={depts.error} onRetry={() => depts.refetch()}>
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead><tr><th scope="col">Name</th><th scope="col">Head</th><th scope="col">Wards</th></tr></thead>
              <tbody>
                {(depts.data ?? []).map((d) => (
                  <tr key={d.id}><td>{d.name}</td><td>{d.head ?? '—'}</td><td>{d.wards}</td></tr>
                ))}
                {(depts.data ?? []).length === 0 && <tr><td colSpan={3}><p className="qrow-empty">No departments yet.</p></td></tr>}
              </tbody>
            </table>
          </div>
        </PageState>
      </Card>

      <Card>
        <div className="card-h"><h3>Wards</h3><Badge>{wards.data?.length ?? 0}</Badge></div>
        <div style={{ display: 'flex', gap: 8, padding: 16, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: '1 1 180px' }} placeholder="Ward name" value={wardName} onChange={(e) => setWardName(e.target.value)} />
          <select className="input" value={wardKind} onChange={(e) => setWardKind(e.target.value)}>
            {WARD_KINDS.map((k) => <option key={k} value={k}>{k.toUpperCase()}</option>)}
          </select>
          <select className="input" value={wardDept} onChange={(e) => setWardDept(e.target.value)}>
            <option value="">No department</option>
            {(depts.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="button" className="btn btn-primary" disabled={wardName.trim().length < 1 || addWard.isPending} onClick={() => addWard.mutate()}>Add ward</button>
        </div>
        <PageState loading={wards.isLoading} error={wards.error} onRetry={() => wards.refetch()}>
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead><tr><th scope="col">Ward</th><th scope="col">Type</th><th scope="col">Department</th><th scope="col">Beds</th></tr></thead>
              <tbody>
                {(wards.data ?? []).map((w) => (
                  <tr key={w.id}>
                    <td>{w.name}</td>
                    <td><Badge variant={w.kind === 'icu' || w.kind === 'ccu' ? 'danger' : 'muted'}>{w.kind}</Badge></td>
                    <td>{w.department ?? '—'}</td>
                    <td>{w.beds}</td>
                  </tr>
                ))}
                {(wards.data ?? []).length === 0 && <tr><td colSpan={4}><p className="qrow-empty">No wards yet.</p></td></tr>}
              </tbody>
            </table>
          </div>
        </PageState>
      </Card>

      <Card>
        <div className="card-h"><h3>Add beds</h3></div>
        <div style={{ display: 'flex', gap: 8, padding: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: '1 1 200px' }}>
            <span>Ward</span>
            <select className="input" value={bedWard} onChange={(e) => setBedWard(e.target.value)}>
              <option value="">Pick a ward</option>
              {(wards.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <label className="field" style={{ width: 110 }}>
            <span>From</span>
            <input className="input" value={bedFrom} onChange={(e) => setBedFrom(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field" style={{ width: 110 }}>
            <span>To</span>
            <input className="input" value={bedTo} onChange={(e) => setBedTo(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field" style={{ width: 150 }}>
            <span>Tariff ৳/day</span>
            <input className="input" value={bedRate} onChange={(e) => setBedRate(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button type="button" className="btn btn-primary" disabled={!bedWard || addBeds.isPending} onClick={() => addBeds.mutate()}>
            {addBeds.isPending ? 'Adding…' : 'Add beds'}
          </button>
        </div>
      </Card>
    </HospitalFrame>
  );
}
