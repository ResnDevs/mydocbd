import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { apiFetch } from '../../lib/api';
import { COMMON_LAB_TESTS, LAB_STATUS_LABEL } from '../../lib/lab-tests';

type PatientRow = { id: string; name: string; phone?: string };
type LabOrderRow = {
  id: string;
  patientId: string;
  patientName: string;
  tests: string[];
  status: string;
  homeCollection: boolean;
  preferredAt: string | null;
  note: string | null;
  resultNote: string | null;
  createdAt: string;
};

export default function LabOrdersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [patientId, setPatientId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [customTest, setCustomTest] = useState('');
  const [homeCollection, setHomeCollection] = useState(false);
  const [note, setNote] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: patients = [] } = useQuery({
    queryKey: ['doctor-patients-lab'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PatientRow[] }>('/patients?limit=500');
      return res.items;
    },
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['lab-orders', statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiFetch<{ items: LabOrderRow[] }>(`/lab-orders${qs}`);
      return res.items;
    },
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/lab-orders', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          tests: selected,
          homeCollection,
          note: note.trim() || null,
        }),
      }),
    onSuccess: () => {
      showToast('Lab order placed');
      setSelected([]);
      setNote('');
      setHomeCollection(false);
      void qc.invalidateQueries({ queryKey: ['lab-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/lab-orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      showToast('Status updated');
      void qc.invalidateQueries({ queryKey: ['lab-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  const patientName = useMemo(() => patients.find((p) => p.id === patientId)?.name ?? '', [patients, patientId]);

  const toggle = (t: string) => {
    setSelected((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  return (
    <DoctorPortal activePage="labs" title="Lab orders">
      <PageHeader title="Lab & diagnostics" subtitle="Order tests · track sample → result" />
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)' }}>
        <Card>
          <div className="card-h">
            <h3>New order</h3>
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 12 }}>
            <div className="auth-field">
              <label>Patient</label>
              <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Select patient…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.phone ? ` · ${p.phone}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                Common tests
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {COMMON_LAB_TESTS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip ${selected.includes(t) ? 'chip-active' : ''}`}
                    onClick={() => toggle(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="Custom test…"
                value={customTest}
                onChange={(e) => setCustomTest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customTest.trim()) {
                    toggle(customTest.trim());
                    setCustomTest('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={!customTest.trim()}
                onClick={() => {
                  toggle(customTest.trim());
                  setCustomTest('');
                }}
              >
                Add
              </button>
            </div>
            {selected.length > 0 && (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Selected for {patientName || 'patient'}: {selected.join(', ')}
              </p>
            )}
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={homeCollection} onChange={(e) => setHomeCollection(e.target.checked)} />
              Home collection
            </label>
            <textarea className="input" rows={2} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button
              type="button"
              className="btn btn-primary"
              disabled={!patientId || selected.length === 0 || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? 'Placing…' : 'Place lab order'}
            </button>
          </div>
        </Card>

        <Card>
          <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
            <h3>Orders</h3>
            <select className="input" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(LAB_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div style={{ padding: 12 }}>
            {isLoading ? (
              <p className="muted">Loading…</p>
            ) : orders.length === 0 ? (
              <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
                No lab orders yet
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {orders.map((o) => (
                  <div
                    key={o.id}
                    style={{
                      padding: 12,
                      border: '1px solid var(--color-border)',
                      borderRadius: 10,
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{o.patientName}</strong>
                      <Badge variant={o.status === 'completed' ? 'success' : o.status === 'cancelled' ? 'danger' : 'orange'}>
                        {LAB_STATUS_LABEL[o.status] ?? o.status}
                      </Badge>
                    </div>
                    <div style={{ fontSize: 13 }}>{o.tests.join(' · ')}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {new Date(o.createdAt).toLocaleString()}
                      {o.homeCollection ? ' · Home collection' : ''}
                      {o.note ? ` · ${o.note}` : ''}
                    </div>
                    {o.status !== 'completed' && o.status !== 'cancelled' && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(['scheduled', 'sample_collected', 'completed', 'cancelled'] as const)
                          .filter((s) => s !== o.status)
                          .map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={updateStatus.isPending}
                              onClick={() => updateStatus.mutate({ id: o.id, status: s })}
                            >
                              Mark {LAB_STATUS_LABEL[s]}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </DoctorPortal>
  );
}
