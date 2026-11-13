import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';

const bdt = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Perf = {
  supplierId: string;
  name: string;
  orders: number;
  orderedBdt: number;
  receivedBdt: number;
  returnedBdt: number;
  fillRatePct: number | null;
  returnRatePct: number | null;
  rejectedUnits: number;
  rejectionRatePct: number | null;
  onTimePct: number | null;
  ordersWithDueDate: number;
  averageLeadDays: number | null;
};

/** Each supplier's orders over the last year: value, fill rate, returns, on-time delivery and lead time. */
export function SupplierPerformanceTab() {
  const q = useQuery({ queryKey: ['procurement', 'performance'], queryFn: () => apiFetch<{ suppliers: Perf[] }>('/procurement/suppliers/performance') });
  return (
    <Card>
      <div className="card-h">
        <h3>Supplier performance · last 12 months</h3>
      </div>
      <div style={{ padding: '0 16px 16px', overflowX: 'auto' }}>
        {q.data && !q.data.suppliers.length ? <span className="muted">No orders issued in the period</span> : null}
        {q.data?.suppliers.length ? (
          <table className="table" style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Orders</th>
                <th>Ordered</th>
                <th>Received</th>
                <th>Fill rate</th>
                <th>Returned</th>
                <th>Refused at the door</th>
                <th>On time</th>
                <th>Lead days</th>
              </tr>
            </thead>
            <tbody>
              {q.data.suppliers.map((s) => (
                <tr key={s.supplierId}>
                  <td>{s.name}</td>
                  <td>{s.orders}</td>
                  <td>{bdt(s.orderedBdt)}</td>
                  <td>{bdt(s.receivedBdt)}</td>
                  <td>{pct(s.fillRatePct)}</td>
                  <td>
                    {bdt(s.returnedBdt)} ({pct(s.returnRatePct)})
                  </td>
                  <td title="Units refused on delivery, as a share of every unit the supplier delivered">
                    {s.rejectedUnits} ({pct(s.rejectionRatePct)})
                  </td>
                  <td title={`${s.ordersWithDueDate} delivered orders had a due date`}>{pct(s.onTimePct)}</td>
                  <td>{s.averageLeadDays ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </Card>
  );
}

type RegisterItem = {
  item: { id: string; name: string; unit: string; onHand: number; controlledSince: string };
  entries: Array<{ at: string; reason: string; delta: number; balanceAfter: number; batchNo: string | null; refType: string | null; note: string | null; by: string | null }>;
};

/**
 * Controlled drugs: mark an item, and the register of every movement since.
 * A marked item cannot be adjusted by one person -- a difference goes through
 * a stock count someone else approves -- and is skipped by the expired sweep.
 */
export function ControlledDrugsTab({ canAdminister }: { canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [pick, setPick] = useState('');
  const items = useQuery({ queryKey: ['procurement', 'inventory'], queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string; controlled?: boolean }> }>('/inventory')).items });
  const reg = useQuery({ queryKey: ['procurement', 'register'], queryFn: async () => (await apiFetch<{ register: RegisterItem[] }>('/inventory/controlled/register')).register });
  const mark = useMutation({
    mutationFn: ({ id, controlled }: { id: string; controlled: boolean }) => apiFetch(`/inventory/${id}/controlled`, { method: 'PUT', body: JSON.stringify({ controlled }) }),
    onSuccess: () => {
      showToast('Updated');
      setPick('');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update the item'),
  });
  return (
    <Card>
      <div className="card-h">
        <h3>Controlled drugs register</h3>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 12, fontSize: 13 }}>
        {canAdminister ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input" style={{ flex: '1 1 240px' }} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Mark an item as controlled…</option>
              {(items.data ?? [])
                .filter((i) => !i.controlled)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
            </select>
            <button type="button" className="btn btn-soft btn-sm" disabled={!pick || mark.isPending} onClick={() => mark.mutate({ id: pick, controlled: true })}>
              Mark controlled
            </button>
          </div>
        ) : null}
        {reg.data && !reg.data.length ? <span className="muted">No controlled items</span> : null}
        {(reg.data ?? []).map((r) => (
          <div key={r.item.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8, display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>{r.item.name}</strong>
              <Badge variant="danger">controlled</Badge>
              <span className="muted">
                on hand {r.item.onHand} {r.item.unit} · since {when(r.item.controlledSince)}
              </span>
              {canAdminister ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ marginLeft: 'auto' }}
                  disabled={mark.isPending}
                  onClick={() => {
                    if (window.confirm(`Stop treating ${r.item.name} as controlled? Its register stops here.`)) mark.mutate({ id: r.item.id, controlled: false });
                  }}
                >
                  Unmark
                </button>
              ) : null}
            </div>
            {r.entries.length ? (
              r.entries.map((e, i) => (
                <div key={i} className="muted" style={{ fontSize: 12 }}>
                  {when(e.at)} · {e.reason}
                  {e.refType ? ` (${e.refType})` : ''} · {e.delta > 0 ? `+${e.delta}` : e.delta} → {e.balanceAfter}
                  {e.batchNo ? ` · batch ${e.batchNo}` : ''}
                  {e.by ? ` · ${e.by}` : ''}
                  {e.note ? ` · ${e.note}` : ''}
                </div>
              ))
            ) : (
              <span className="muted">No movements since it was marked</span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

type Transfer = { id: string; number: number; from: { id: string; name: string; unit: string }; to: { id: string; name: string }; quantity: number; note: string | null; movedByName: string; at: string };

/**
 * Stock moved between two of the clinic's own items: the store and a chamber's
 * cupboard. It leaves one and arrives at the other together, batches keeping
 * their number and expiry, or -- if the source is short of usable stock -- not
 * at all.
 */
export function StockTransfersTab({ canTransfer }: { canTransfer: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ fromItemId: '', toItemId: '', quantity: '', note: '' });
  const items = useQuery({ queryKey: ['procurement', 'inventory'], queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string; quantity?: number; unit?: string }> }>('/inventory')).items });
  const list = useQuery({ queryKey: ['procurement', 'transfers'], queryFn: async () => (await apiFetch<{ transfers: Transfer[] }>('/inventory/transfers')).transfers });
  const move = useMutation({
    mutationFn: () =>
      apiFetch('/inventory/transfers', { method: 'POST', body: JSON.stringify({ fromItemId: form.fromItemId, toItemId: form.toItemId, quantity: Number(form.quantity), note: form.note.trim() || undefined }) }),
    onSuccess: () => {
      showToast('Transferred');
      setForm({ fromItemId: '', toItemId: '', quantity: '', note: '' });
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not transfer'),
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const ready = form.fromItemId && form.toItemId && form.fromItemId !== form.toItemId && Number(form.quantity) > 0;
  const label = (i: { name: string; quantity?: number; unit?: string }) => `${i.name}${i.quantity !== undefined ? ` (${i.quantity} ${i.unit ?? ''})`.replace(' )', ')') : ''}`;

  return (
    <Card>
      <div className="card-h">
        <h3>Stock transfers</h3>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 12 }}>
        {canTransfer ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input" style={{ flex: '1 1 200px' }} aria-label="Item to take from" value={form.fromItemId} onChange={set('fromItemId')}>
              <option value="">From…</option>
              {(items.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {label(i)}
                </option>
              ))}
            </select>
            <select className="input" style={{ flex: '1 1 200px' }} aria-label="Item to move into" value={form.toItemId} onChange={set('toItemId')}>
              <option value="">To…</option>
              {(items.data ?? [])
                .filter((i) => i.id !== form.fromItemId)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {label(i)}
                  </option>
                ))}
            </select>
            <input className="input" style={{ width: 110 }} type="number" min={1} placeholder="How many" aria-label="Quantity to transfer" value={form.quantity} onChange={set('quantity')} />
            <input className="input" style={{ flex: '1 1 160px' }} placeholder="Note (optional)" aria-label="Note" maxLength={300} value={form.note} onChange={set('note')} />
            <button type="button" className="btn btn-primary btn-sm" disabled={!ready || move.isPending} onClick={() => move.mutate()}>
              Transfer
            </button>
          </div>
        ) : null}
        <span className="muted" style={{ fontSize: 13 }}>
          The soonest-expiring batch moves first and expired stock is never sent on. A controlled drug transfers only to another controlled item.
        </span>
        {list.data && !list.data.length ? <span className="muted">No transfers yet</span> : null}
        {list.data?.length ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="cc-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>When</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Quantity</th>
                  <th>By</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((t) => (
                  <tr key={t.id}>
                    <td>{t.number}</td>
                    <td>{when(t.at)}</td>
                    <td>{t.from.name}</td>
                    <td>{t.to.name}</td>
                    <td>
                      {t.quantity} {t.from.unit}
                    </td>
                    <td>{t.movedByName}</td>
                    <td>{t.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
