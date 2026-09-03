import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { apiFetch } from '../../lib/api';

type InventoryRow = {
  id: string;
  name: string;
  generic: string | null;
  quantity: number;
  unit: string;
  reorderAt: number;
  low: boolean;
  updatedAt: string;
};

export default function InventoryPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [generic, setGeneric] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [reorderAt, setReorderAt] = useState('10');
  const [lowOnly, setLowOnly] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['inventory', lowOnly],
    queryFn: () => apiFetch<{ items: InventoryRow[]; lowCount: number }>(`/inventory${lowOnly ? '?lowOnly=1' : ''}`),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          generic: generic.trim() || null,
          quantity: Number(quantity) || 0,
          reorderAt: Number(reorderAt) || 10,
        }),
      }),
    onSuccess: () => {
      showToast('Item added');
      setName('');
      setGeneric('');
      setQuantity('0');
      void qc.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const adjust = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiFetch(`/inventory/${id}`, { method: 'PATCH', body: JSON.stringify({ delta }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['inventory'] }),
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/inventory/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      showToast('Removed');
      void qc.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Delete failed'),
  });

  const items = data?.items ?? [];

  return (
    <DoctorPortal activePage="inventory" title="Inventory">
      <PageHeader
        title="Clinic inventory"
        subtitle="Chamber pharmacy & consumables · low-stock alerts"
        actions={
          <button type="button" className={`btn btn-sm ${lowOnly ? 'btn-primary' : 'btn-soft'}`} onClick={() => setLowOnly((v) => !v)}>
            {lowOnly ? 'Showing low stock' : `Low stock${data?.lowCount ? ` (${data.lowCount})` : ''}`}
          </button>
        }
      />

      <Card style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>Add item</h3>
        </div>
        <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ flex: '1 1 160px' }}>
            <label>Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Paracetamol 500mg" />
          </div>
          <div className="auth-field" style={{ flex: '1 1 140px' }}>
            <label>Generic</label>
            <input className="input" value={generic} onChange={(e) => setGeneric(e.target.value)} placeholder="Acetaminophen" />
          </div>
          <div className="auth-field" style={{ width: 100 }}>
            <label>Qty</label>
            <input className="input" type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <div className="auth-field" style={{ width: 100 }}>
            <label>Reorder at</label>
            <input className="input" type="number" min={0} value={reorderAt} onChange={(e) => setReorderAt(e.target.value)} />
          </div>
          <button type="button" className="btn btn-primary" disabled={!name.trim() || create.isPending} onClick={() => create.mutate()}>
            Add
          </button>
        </div>
      </Card>

      <Card>
        <div className="card-h">
          <h3>Stock</h3>
        </div>
        <div style={{ padding: 12 }}>
          {isLoading ? (
            <p className="muted">Loading…</p>
          ) : items.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              No inventory items yet
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 10,
                    background: item.low ? 'color-mix(in srgb, var(--color-danger, #c44) 8%, transparent)' : undefined,
                  }}
                >
                  <div>
                    <strong>{item.name}</strong>
                    {item.generic ? <span className="muted"> · {item.generic}</span> : null}
                    <div style={{ fontSize: 13, marginTop: 2 }}>
                      {item.quantity} {item.unit}
                      {item.low ? (
                        <>
                          {' '}
                          <Badge variant="danger">Low (≤{item.reorderAt})</Badge>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => adjust.mutate({ id: item.id, delta: -1 })}>
                      −1
                    </button>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => adjust.mutate({ id: item.id, delta: 1 })}>
                      +1
                    </button>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => adjust.mutate({ id: item.id, delta: 10 })}>
                      +10
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        if (window.confirm(`Remove ${item.name}?`)) remove.mutate(item.id);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </DoctorPortal>
  );
}
