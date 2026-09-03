import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch } from '../../lib/api';
import { COMMON_LAB_TESTS, LAB_STATUS_LABEL } from '../../lib/lab-tests';

type PatientRow = { id: string; name: string; phone?: string };
type LabOrderRow = {
  id: string;
  patientName: string;
  tests: string[];
  status: string;
  homeCollection: boolean;
  note: string | null;
  createdAt: string;
};

export default function AssistantLabOrdersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [patientId, setPatientId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [homeCollection, setHomeCollection] = useState(false);

  const { data: patients = [] } = useQuery({
    queryKey: ['assistant-patients-lab'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PatientRow[] }>('/patients?limit=500');
      return res.items;
    },
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['desk-lab-orders'],
    queryFn: async () => {
      const res = await apiFetch<{ items: LabOrderRow[] }>('/lab-orders');
      return res.items;
    },
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/lab-orders', {
        method: 'POST',
        body: JSON.stringify({ patientId, tests: selected, homeCollection }),
      }),
    onSuccess: () => {
      showToast('Lab order placed');
      setSelected([]);
      void qc.invalidateQueries({ queryKey: ['desk-lab-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/lab-orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      showToast('Updated');
      void qc.invalidateQueries({ queryKey: ['desk-lab-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  return (
    <AssistantPortal activePage="labs" title="Lab orders">
      <PageHeader title="Lab orders" subtitle="Book tests · mark sample collected · complete" />
      <div style={{ display: 'grid', gap: 16 }}>
        <Card>
          <div className="card-h">
            <h3>Book for patient</h3>
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Select patient…</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.phone ? ` · ${p.phone}` : ''}
                </option>
              ))}
            </select>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {COMMON_LAB_TESTS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${selected.includes(t) ? 'chip-active' : ''}`}
                  onClick={() => setSelected((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))}
                >
                  {t}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={homeCollection} onChange={(e) => setHomeCollection(e.target.checked)} />
              Home collection
            </label>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: 'fit-content' }}
              disabled={!patientId || selected.length === 0 || create.isPending}
              onClick={() => create.mutate()}
            >
              Place order
            </button>
          </div>
        </Card>

        <Card>
          <div className="card-h">
            <h3>Open orders</h3>
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 8 }}>
            {isLoading ? (
              <p className="muted">Loading…</p>
            ) : orders.length === 0 ? (
              <p className="muted" style={{ textAlign: 'center', padding: 24 }}>
                No orders
              </p>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 10,
                  }}
                >
                  <div>
                    <strong>{o.patientName}</strong>
                    <div style={{ fontSize: 13 }}>{o.tests.join(' · ')}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {new Date(o.createdAt).toLocaleString()}
                      {o.homeCollection ? ' · Home' : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Badge variant={o.status === 'completed' ? 'success' : 'orange'}>{LAB_STATUS_LABEL[o.status] ?? o.status}</Badge>
                    {o.status === 'requested' && (
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => updateStatus.mutate({ id: o.id, status: 'sample_collected' })}>
                        Sample taken
                      </button>
                    )}
                    {o.status === 'sample_collected' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => updateStatus.mutate({ id: o.id, status: 'completed' })}>
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </AssistantPortal>
  );
}
