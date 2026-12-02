import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { useMyPermissions } from '../../hooks/roles';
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

type Batch = {
  id: string;
  batchNo: string;
  expiresAt: string | null;
  expired: boolean;
  quantity: number;
  receivedQty: number;
  supplier: string | null;
};

type Movement = { id: string; at: string; reason: string; delta: number; balanceAfter: number; batchNo: string | null; note: string | null };

type ExpiringBatch = { id: string; itemId: string; itemName: string; unit: string; batchNo: string; quantity: number; expiresAt: string; expired: boolean };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Batches, deliveries and the ledger for one item. */
function StockDetail({ itemId, unit }: { itemId: string; unit: string }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [batchNo, setBatchNo] = useState('');
  const [qty, setQty] = useState('');
  const [expiry, setExpiry] = useState('');
  const [supplier, setSupplier] = useState('');

  const batches = useQuery({
    queryKey: ['inventory-batches', itemId],
    queryFn: () => apiFetch<{ batches: Batch[]; unbatched: number }>(`/inventory/${itemId}/batches`),
  });
  const ledger = useQuery({
    queryKey: ['inventory-ledger', itemId],
    queryFn: () => apiFetch<{ movements: Movement[] }>(`/inventory/${itemId}/movements?limit=10`),
  });

  const receive = useMutation({
    mutationFn: () =>
      apiFetch(`/inventory/${itemId}/batches`, {
        method: 'POST',
        body: JSON.stringify({
          batchNo: batchNo.trim(),
          quantity: Number(qty),
          // Usable through the printed date: the end of that day.
          expiresAt: expiry ? new Date(`${expiry}T23:59:59`).toISOString() : null,
          supplier: supplier.trim() || null,
        }),
      }),
    onSuccess: () => {
      showToast('Delivery received');
      setBatchNo('');
      setQty('');
      setExpiry('');
      setSupplier('');
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['inventory-batches', itemId] });
      void qc.invalidateQueries({ queryKey: ['inventory-ledger', itemId] });
      void qc.invalidateQueries({ queryKey: ['inventory-expiring'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not receive'),
  });

  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 12, paddingTop: 8, borderTop: '1px dashed var(--color-border)' }}>
      <div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Batches · dispensed soonest-expiring first; expired stock is never dispensed</div>
        {batches.isLoading ? (
          <p className="muted">Loading…</p>
        ) : (
          <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            {(batches.data?.batches ?? []).map((b) => (
              <div key={b.id} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong>{b.batchNo}</strong>
                <span>
                  {b.quantity} of {b.receivedQty} {unit}
                </span>
                <span className="muted">{b.expiresAt ? `expires ${day(b.expiresAt)}` : 'no expiry'}</span>
                {b.expired && b.quantity > 0 ? <Badge variant="danger">Expired</Badge> : null}
                {b.supplier ? <span className="muted">· {b.supplier}</span> : null}
              </div>
            ))}
            {batches.data && batches.data.unbatched > 0 ? (
              <div className="muted">
                {batches.data.unbatched} {unit} without a batch (counted before batches were recorded)
              </div>
            ) : null}
            {batches.data && batches.data.batches.length === 0 && batches.data.unbatched === 0 ? <div className="muted">Nothing in stock</div> : null}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
        <div className="auth-field" style={{ flex: '1 1 120px' }}>
          <label>Batch no.</label>
          <input className="input" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="AX2041" />
        </div>
        <div className="auth-field" style={{ width: 90 }}>
          <label>Qty</label>
          <input className="input" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div className="auth-field" style={{ width: 150 }}>
          <label>Expiry</label>
          <input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </div>
        <div className="auth-field" style={{ flex: '1 1 120px' }}>
          <label>Supplier</label>
          <input className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Optional" />
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!batchNo.trim() || !(Number(qty) > 0) || receive.isPending}
          onClick={() => receive.mutate()}
        >
          Receive delivery
        </button>
      </div>

      <div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Recent movements</div>
        <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
          {(ledger.data?.movements ?? []).map((m) => (
            <div key={m.id}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ minWidth: 90 }}>{day(m.at)}</span>
                <span style={{ minWidth: 70 }}>{m.reason}</span>
                <span style={{ minWidth: 40, color: m.delta < 0 ? 'var(--color-danger, #c44)' : undefined }}>{m.delta > 0 ? `+${m.delta}` : m.delta}</span>
                <span className="muted">→ {m.balanceAfter}</span>
                {m.batchNo ? <span className="muted">· {m.batchNo}</span> : null}
              </div>
              {/* Its own line: wrapped inline, it read as part of the row below. */}
              {m.note ? <div className="muted" style={{ paddingLeft: 12 }}>{m.note}</div> : null}
            </div>
          ))}
          {ledger.data && ledger.data.movements.length === 0 ? <span className="muted">No movements recorded</span> : null}
        </div>
      </div>
    </div>
  );
}

export default function InventoryPage({ portal = 'doctor' }: { portal?: 'doctor' | 'org' }) {
  const { showToast } = useToast();
  const { can } = useMyPermissions();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [generic, setGeneric] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [reorderAt, setReorderAt] = useState('10');
  const [lowOnly, setLowOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const expiring = useQuery({
    queryKey: ['inventory-expiring'],
    queryFn: () => apiFetch<{ batches: ExpiringBatch[] }>('/inventory/expiring?days=60'),
  });
  const writeOff = useMutation({
    mutationFn: () => apiFetch<{ batches: number; units: number }>('/inventory/expired/write-off', { method: 'POST' }),
    onSuccess: (r) => {
      showToast(r.units ? `Wrote off ${r.units} expired units` : 'Nothing expired to write off');
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['inventory-expiring'] });
      void qc.invalidateQueries({ queryKey: ['inventory-batches'] });
      void qc.invalidateQueries({ queryKey: ['inventory-ledger'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Write-off failed'),
  });
  const expiringRows = expiring.data?.batches ?? [];
  const expiredCount = expiringRows.filter((b) => b.expired).length;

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

  // A change to a count goes with its reason: who moved what, and why, is what
  // the stock ledger is for.
  const [adjusting, setAdjusting] = useState<{ id: string; delta: string; reason: string } | null>(null);
  const [moving, setMoving] = useState<{ fromItemId: string; toItemId: string; quantity: string } | null>(null);
  const transfer = useMutation({
    mutationFn: (t: { fromItemId: string; toItemId: string; quantity: string }) =>
      apiFetch('/inventory/transfers', { method: 'POST', body: JSON.stringify({ fromItemId: t.fromItemId, toItemId: t.toItemId, quantity: Number(t.quantity) }) }),
    onSuccess: () => {
      showToast('Transferred');
      setMoving(null);
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['inventory-batches'] });
      void qc.invalidateQueries({ queryKey: ['inventory-ledger'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Transfer failed'),
  });
  const adjust = useMutation({
    mutationFn: ({ id, delta, reason }: { id: string; delta: number; reason: string }) =>
      apiFetch(`/inventory/${id}/movements`, { method: 'POST', body: JSON.stringify({ delta, reason }) }),
    onSuccess: () => {
      setAdjusting(null);
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['inventory-batches'] });
      void qc.invalidateQueries({ queryKey: ['inventory-ledger'] });
    },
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

  const Shell = portal === 'org' ? OrgPortal : DoctorPortal;

  return (
    <Shell activePage="inventory" title="Inventory">
      <PageHeader
        title="Clinic inventory"
        subtitle="Chamber pharmacy & consumables · low-stock alerts"
        actions={
          <button type="button" className={`btn btn-sm ${lowOnly ? 'btn-primary' : 'btn-soft'}`} onClick={() => setLowOnly((v) => !v)}>
            {lowOnly ? 'Showing low stock' : `Low stock${data?.lowCount ? ` (${data.lowCount})` : ''}`}
          </button>
        }
      />

      {expiringRows.length > 0 ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Expiring within 60 days</h3>
            {expiredCount > 0 ? (
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={writeOff.isPending}
                onClick={() => {
                  if (window.confirm(`Write off ${expiredCount} expired batch${expiredCount === 1 ? '' : 'es'}? The stock leaves the count.`)) writeOff.mutate();
                }}
              >
                Write off expired ({expiredCount})
              </button>
            ) : null}
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 4, fontSize: 13 }}>
            {expiringRows.map((b) => (
              <div key={b.id} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong>{b.itemName}</strong>
                <span className="muted">batch {b.batchNo}</span>
                <span>
                  {b.quantity} {b.unit}
                </span>
                <span className="muted">{day(b.expiresAt)}</span>
                {b.expired ? <Badge variant="danger">Expired</Badge> : <Badge>Expiring</Badge>}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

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
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === item.id ? null : item.id))}>
                      {open === item.id ? 'Hide batches' : 'Batches'}
                    </button>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => setAdjusting(adjusting?.id === item.id ? null : { id: item.id, delta: '', reason: '' })}>
                      Adjust
                    </button>
                    {items.length > 1 && can('inventory:transfer') ? (
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => setMoving(moving?.fromItemId === item.id ? null : { fromItemId: item.id, toItemId: '', quantity: '' })}>
                        Transfer
                      </button>
                    ) : null}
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
                  {adjusting?.id === item.id ? (
                    <div style={{ flexBasis: '100%', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input className="input" style={{ width: 110 }} inputMode="numeric" placeholder="+10 or −2" aria-label={`Change to ${item.name}`} value={adjusting.delta} onChange={(e) => setAdjusting({ ...adjusting, delta: e.target.value })} />
                      <input className="input" style={{ flex: '1 1 200px' }} placeholder="Why? (broken, found, donated…)" aria-label="Reason for the change" maxLength={200} value={adjusting.reason} onChange={(e) => setAdjusting({ ...adjusting, reason: e.target.value })} />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={adjust.isPending || !/^[+-]?\d+$/.test(adjusting.delta.trim().replace('−', '-')) || Number(adjusting.delta.trim().replace('−', '-')) === 0 || adjusting.reason.trim().length < 3}
                        onClick={() => adjust.mutate({ id: item.id, delta: Number(adjusting.delta.trim().replace('−', '-')), reason: adjusting.reason.trim() })}
                      >
                        Record
                      </button>
                    </div>
                  ) : null}
                  {moving?.fromItemId === item.id ? (
                    <div style={{ flexBasis: '100%', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: 13 }}>Move</span>
                      <input className="input" style={{ width: 90 }} inputMode="numeric" placeholder="How many" aria-label={`Quantity of ${item.name} to transfer`} value={moving.quantity} onChange={(e) => setMoving({ ...moving, quantity: e.target.value })} />
                      <span style={{ fontSize: 13 }}>to</span>
                      <select className="input" style={{ flex: '1 1 200px' }} aria-label="Item to transfer into" value={moving.toItemId} onChange={(e) => setMoving({ ...moving, toItemId: e.target.value })}>
                        <option value="">Choose the item to move it into…</option>
                        {items
                          .filter((x) => x.id !== item.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name} ({x.quantity} {x.unit})
                            </option>
                          ))}
                      </select>
                      <button type="button" className="btn btn-primary btn-sm" disabled={transfer.isPending || !moving.toItemId || !(Number(moving.quantity) > 0)} onClick={() => transfer.mutate(moving)}>
                        Transfer
                      </button>
                    </div>
                  ) : null}
                  {open === item.id ? <StockDetail itemId={item.id} unit={item.unit} /> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </Shell>
  );
}
