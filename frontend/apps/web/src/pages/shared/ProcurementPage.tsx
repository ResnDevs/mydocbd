import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type Supplier = { id: string; name: string; contactPerson: string | null; phone: string | null; active: boolean };
type Item = { id: string; name: string; quantity?: number };
type Requisition = { id: string; number: number; status: string; note: string | null; requestedByName: string; decidedByName: string | null; lines: Array<{ item: Item; quantity: number }>; order: { id: string; number: number } | null };
type Order = {
  id: string;
  number: number;
  supplier: { id: string; name: string };
  status: 'draft' | 'issued' | 'partially_received' | 'received' | 'cancelled';
  totalBdt: number;
  receivedBdt: number;
  paidBdt: number;
  outstandingBdt: number;
  createdByName: string;
  lines: Array<{ id: string; item: Item; quantity: number; unitCostBdt: number; receivedQty: number; remaining: number }>;
  receipts: Array<{ id: string; valueBdt: number; receivedByName: string; receivedAt: string }>;
  payments: Array<{ id: string; amountBdt: number; method: string; paidAt: string; recordedByName: string }>;
};
type Payables = { suppliers: Array<{ supplier: { id: string; name: string }; receivedBdt: number; paidBdt: number; outstandingBdt: number; orders: Array<{ id: string; number: number; outstandingBdt: number; since: string | null }> }>; totalOutstandingBdt: number };

const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const ORDER_BADGE = { draft: 'muted', issued: 'yellow', partially_received: 'blue', received: 'success', cancelled: 'muted' } as const;

function Frame({ portal, children }: { portal: 'admin' | 'desk'; children: ReactNode }) {
  const props = { activePage: 'procurement', title: 'Purchasing' };
  return portal === 'admin' ? <AdminPortal {...props}>{children}</AdminPortal> : <AssistantPortal {...props}>{children}</AssistantPortal>;
}

function useItems(enabled: boolean) {
  return useQuery({ queryKey: ['procurement', 'items'], queryFn: async () => (await apiFetch<{ items: Item[] }>('/inventory')).items, enabled });
}
function useSuppliers(enabled: boolean) {
  return useQuery({ queryKey: ['procurement', 'suppliers'], queryFn: async () => (await apiFetch<{ suppliers: Supplier[] }>('/procurement/suppliers')).suppliers, enabled });
}

/** Lines of item and quantity (and, on an order, unit cost) for a form. */
function LineEditor({ items, lines, setLines, withCost }: { items: Item[]; lines: Array<{ itemId: string; quantity: string; unitCostBdt: string }>; setLines: (l: Array<{ itemId: string; quantity: string; unitCostBdt: string }>) => void; withCost: boolean }) {
  const set = (i: number, patch: Partial<{ itemId: string; quantity: string; unitCostBdt: string }>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {lines.map((l, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ flex: '1 1 220px' }} value={l.itemId} onChange={(e) => set(i, { itemId: e.target.value })}>
            <option value="">Item…</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name}
                {typeof it.quantity === 'number' ? ` (${it.quantity} in stock)` : ''}
              </option>
            ))}
          </select>
          <input className="input" style={{ width: 100 }} type="number" min={1} placeholder="Qty" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
          {withCost ? <input className="input" style={{ width: 120 }} type="number" min={0} placeholder="Unit ৳" value={l.unitCostBdt} onChange={(e) => set(i, { unitCostBdt: e.target.value })} /> : null}
          {lines.length > 1 ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
              Remove
            </button>
          ) : null}
        </div>
      ))}
      <div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines([...lines, { itemId: '', quantity: '', unitCostBdt: '' }])}>
          Add a line
        </button>
      </div>
    </div>
  );
}
const blankLine = () => ({ itemId: '', quantity: '', unitCostBdt: '' });

function SuppliersTab({ canAdminister }: { canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const suppliers = useSuppliers(true);
  const [form, setForm] = useState({ name: '', contactPerson: '', phone: '' });
  const add = useMutation({
    mutationFn: () => apiFetch('/procurement/suppliers', { method: 'POST', body: JSON.stringify({ name: form.name.trim(), contactPerson: form.contactPerson.trim() || null, phone: form.phone.trim() || null }) }),
    onSuccess: () => {
      setForm({ name: '', contactPerson: '', phone: '' });
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the supplier')),
  });
  const toggle = useMutation({
    mutationFn: (s: Supplier) => apiFetch(`/procurement/suppliers/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active: !s.active }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['procurement'] }),
  });
  return (
    <Card>
      {canAdminister ? (
        <div style={{ padding: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', borderBottom: '1px solid var(--color-border)' }}>
          <div className="auth-field" style={{ flex: '1 1 200px' }}>
            <label>Supplier</label>
            <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="auth-field" style={{ flex: '1 1 160px' }}>
            <label>Contact</label>
            <input className="input" value={form.contactPerson} onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))} />
          </div>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Phone</label>
            <input className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </div>
          <button type="button" className="btn btn-primary" disabled={form.name.trim().length < 2 || add.isPending} onClick={() => add.mutate()}>
            Add
          </button>
        </div>
      ) : null}
      <div style={{ padding: 12, display: 'grid', gap: 6 }}>
        {suppliers.data && suppliers.data.length === 0 ? <span className="muted">No suppliers yet</span> : null}
        {(suppliers.data ?? []).map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              <strong style={s.active ? undefined : { textDecoration: 'line-through' }}>{s.name}</strong>
              <span className="muted">
                {s.contactPerson ? ` · ${s.contactPerson}` : ''}
                {s.phone ? ` · ${s.phone}` : ''}
              </span>
            </span>
            {canAdminister ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle.mutate(s)}>
                {s.active ? 'Deactivate' : 'Reactivate'}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

function RequisitionsTab({ can }: { can: (k: string) => boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const items = useItems(true);
  const list = useQuery({ queryKey: ['procurement', 'requisitions'], queryFn: async () => (await apiFetch<{ requisitions: Requisition[] }>('/procurement/requisitions')).requisitions });
  const [lines, setLines] = useState([blankLine()]);
  const [note, setNote] = useState('');
  const raise = useMutation({
    mutationFn: () => apiFetch('/procurement/requisitions', { method: 'POST', body: JSON.stringify({ note: note.trim() || null, lines: lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })) }) }),
    onSuccess: () => {
      showToast('Requisition raised');
      setLines([blankLine()]);
      setNote('');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not raise the requisition')),
  });
  const decide = useMutation({
    mutationFn: ({ id, step }: { id: string; step: 'approve' | 'reject' }) => apiFetch(`/procurement/requisitions/${id}/${step}`, { method: 'POST', body: '{}' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['procurement'] }),
    onError: (e) => showToast(errorText(e, 'Could not decide the requisition')),
  });
  return (
    <>
      {can('requisition:create') ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Raise a requisition</h3>
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <LineEditor items={items.data ?? []} lines={lines} setLines={setLines} withCost={false} />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div className="auth-field" style={{ flex: '1 1 260px' }}>
                <label>Note</label>
                <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it is needed" />
              </div>
              <button type="button" className="btn btn-primary" disabled={lines.some((l) => !l.itemId || !(Number(l.quantity) > 0)) || raise.isPending} onClick={() => raise.mutate()}>
                Raise
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {list.data && list.data.length === 0 ? <span className="muted">No requisitions yet</span> : null}
          {(list.data ?? []).map((r) => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
              <div>
                <strong>#{r.number}</strong> <Badge variant={r.status === 'approved' ? 'success' : r.status === 'pending' ? 'yellow' : r.status === 'ordered' ? 'blue' : 'muted'}>{r.status}</Badge>
                <span className="muted"> · by {r.requestedByName}{r.decidedByName ? ` · decided by ${r.decidedByName}` : ''}{r.order ? ` · on PO #${r.order.number}` : ''}</span>
                <div style={{ fontSize: 13 }}>{r.lines.map((l) => `${l.item.name} × ${l.quantity}`).join(', ')}{r.note ? ` — ${r.note}` : ''}</div>
              </div>
              {r.status === 'pending' && can('requisition:approve') ? (
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-primary btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, step: 'approve' })}>
                    Approve
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, step: 'reject' })}>
                    Reject
                  </button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function Receive({ order }: { order: Order }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const open = order.lines.filter((l) => l.remaining > 0);
  const [rows, setRows] = useState<Record<string, { quantity: string; batchNo: string; expiresAt: string }>>({});
  const receive = useMutation({
    mutationFn: () =>
      apiFetch(`/procurement/orders/${order.id}/receipts`, {
        method: 'POST',
        body: JSON.stringify({
          lines: Object.entries(rows)
            .filter(([, r]) => Number(r.quantity) > 0)
            .map(([orderLineId, r]) => ({ orderLineId, quantity: Number(r.quantity), batchNo: r.batchNo.trim(), expiresAt: r.expiresAt ? new Date(`${r.expiresAt}T00:00:00Z`).toISOString() : null })),
        }),
      }),
    onSuccess: () => {
      showToast('Goods received into stock and posted to the ledger');
      setRows({});
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not receive the goods')),
  });
  const filled = Object.values(rows).filter((r) => Number(r.quantity) > 0);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {open.map((l) => {
        const r = rows[l.id] ?? { quantity: '', batchNo: '', expiresAt: '' };
        const set = (patch: Partial<typeof r>) => setRows((x) => ({ ...x, [l.id]: { ...r, ...patch } }));
        return (
          <div key={l.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ flex: '1 1 180px' }}>
              {l.item.name} <span className="muted">· {l.remaining} to come</span>
            </span>
            <input className="input" style={{ width: 90 }} type="number" min={1} max={l.remaining} placeholder="Qty" value={r.quantity} onChange={(e) => set({ quantity: e.target.value })} />
            <input className="input" style={{ width: 120 }} placeholder="Batch no." value={r.batchNo} onChange={(e) => set({ batchNo: e.target.value })} />
            <input className="input" style={{ width: 160 }} type="date" title="Expiry" value={r.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
          </div>
        );
      })}
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={filled.length === 0 || filled.some((r) => !r.batchNo.trim()) || receive.isPending} onClick={() => receive.mutate()}>
          Receive goods
        </button>
      </div>
    </div>
  );
}

function OrdersTab({ can }: { can: (k: string) => boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const canCreate = can('purchaseorder:create');
  const items = useItems(canCreate);
  const suppliers = useSuppliers(canCreate);
  const approved = useQuery({
    queryKey: ['procurement', 'requisitions', 'approved'],
    queryFn: async () => (await apiFetch<{ requisitions: Requisition[] }>('/procurement/requisitions?status=approved')).requisitions,
    enabled: canCreate && (can('requisition:create') || can('requisition:approve')),
  });
  const orders = useQuery({ queryKey: ['procurement', 'orders'], queryFn: async () => (await apiFetch<{ orders: Order[] }>('/procurement/orders')).orders });
  const [supplierId, setSupplierId] = useState('');
  const [requisitionId, setRequisitionId] = useState('');
  const [lines, setLines] = useState([blankLine()]);
  const [open, setOpen] = useState<string | null>(null);
  const [pay, setPay] = useState({ amount: '', method: 'bank' });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/procurement/orders', {
        method: 'POST',
        body: JSON.stringify({ supplierId, requisitionId: requisitionId || null, lines: lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity), unitCostBdt: Number(l.unitCostBdt) || 0 })) }),
      }),
    onSuccess: () => {
      showToast('Purchase order drafted');
      setLines([blankLine()]);
      setRequisitionId('');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not draft the order')),
  });
  const act = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: string; body?: unknown }) => apiFetch(`/procurement/orders/${id}/${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      showToast(v.path === 'issue' ? 'Order issued to the supplier' : v.path === 'cancel' ? 'Order cancelled' : 'Payment recorded and posted');
      setPay({ amount: '', method: 'bank' });
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not update the order')),
  });
  const fromRequisition = (id: string) => {
    setRequisitionId(id);
    const r = approved.data?.find((x) => x.id === id);
    if (r) setLines(r.lines.map((l) => ({ itemId: l.item.id, quantity: String(l.quantity), unitCostBdt: '' })));
  };

  return (
    <>
      {canCreate ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Draft a purchase order</h3>
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div className="auth-field" style={{ flex: '1 1 200px' }}>
                <label>Supplier</label>
                <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">Choose…</option>
                  {(suppliers.data ?? []).filter((s) => s.active).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="auth-field" style={{ flex: '1 1 200px' }}>
                <label>From requisition (optional)</label>
                <select className="input" value={requisitionId} onChange={(e) => fromRequisition(e.target.value)}>
                  <option value="">None</option>
                  {(approved.data ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.number} · {r.lines.length} line{r.lines.length === 1 ? '' : 's'} · {r.requestedByName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <LineEditor items={items.data ?? []} lines={lines} setLines={setLines} withCost />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="muted">Total {taka(lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCostBdt) || 0), 0))}</span>
              <button type="button" className="btn btn-primary" disabled={!supplierId || lines.some((l) => !l.itemId || !(Number(l.quantity) > 0)) || create.isPending} onClick={() => create.mutate()}>
                Draft order
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {orders.data && orders.data.length === 0 ? <span className="muted">No purchase orders yet</span> : null}
          {(orders.data ?? []).map((o) => (
            <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
              <div>
                <strong>PO #{o.number}</strong> · {o.supplier.name} <Badge variant={ORDER_BADGE[o.status]}>{o.status.replace('_', ' ')}</Badge>
                <div className="muted" style={{ fontSize: 13 }}>
                  Ordered {taka(o.totalBdt)} · received {taka(o.receivedBdt)} · paid {taka(o.paidBdt)}
                  {o.outstandingBdt ? ` · owed ${taka(o.outstandingBdt)}` : ''} · by {o.createdByName}
                </div>
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === o.id ? null : o.id))}>
                {open === o.id ? 'Hide' : 'Open'}
              </button>
              {open === o.id ? (
                <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
                  <div style={{ display: 'grid', gap: 2 }}>
                    {o.lines.map((l) => (
                      <div key={l.id}>
                        {l.item.name} · {l.receivedQty}/{l.quantity} received · {taka(l.unitCostBdt)} each
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {o.status === 'draft' && canCreate ? (
                      <button type="button" className="btn btn-primary btn-sm" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, path: 'issue' })}>
                        Issue to supplier
                      </button>
                    ) : null}
                    {(o.status === 'draft' || o.status === 'issued') && o.receivedBdt === 0 && canCreate ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, path: 'cancel' })}>
                        Cancel order
                      </button>
                    ) : null}
                  </div>
                  {(o.status === 'issued' || o.status === 'partially_received') && can('goodsreceipt:create') ? <Receive order={o} /> : null}
                  {o.outstandingBdt > 0 && can('ledger:post') ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input className="input" style={{ width: 120 }} type="number" min={1} max={o.outstandingBdt} placeholder={`Up to ${o.outstandingBdt}`} value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} />
                      <select className="input" style={{ width: 120 }} value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                        {['bank', 'cash', 'bkash', 'nagad', 'rocket', 'card'].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                      <button type="button" className="btn btn-primary btn-sm" disabled={!(Number(pay.amount) > 0) || act.isPending} onClick={() => act.mutate({ id: o.id, path: 'payments', body: { amountBdt: Number(pay.amount), method: pay.method } })}>
                        Pay supplier
                      </button>
                    </div>
                  ) : null}
                  {o.receipts.length || o.payments.length ? (
                    <div className="muted" style={{ display: 'grid', gap: 2 }}>
                      {o.receipts.map((r) => (
                        <div key={r.id}>
                          {day(r.receivedAt)} · received {taka(r.valueBdt)} by {r.receivedByName}
                        </div>
                      ))}
                      {o.payments.map((p) => (
                        <div key={p.id}>
                          {day(p.paidAt)} · paid {taka(p.amountBdt)} by {p.method} ({p.recordedByName})
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function PayablesTab() {
  const q = useQuery({ queryKey: ['procurement', 'payables'], queryFn: () => apiFetch<Payables>('/procurement/payables') });
  return (
    <Card>
      <div className="card-h">
        <h3>Owed to suppliers</h3>
        <strong>{q.data ? taka(q.data.totalOutstandingBdt) : ''}</strong>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 8, fontSize: 13 }}>
        {q.data && q.data.suppliers.length === 0 ? <span className="muted">Nothing received yet</span> : null}
        {(q.data?.suppliers ?? []).map((s) => (
          <div key={s.supplier.id}>
            <strong>{s.supplier.name}</strong> · owed {taka(s.outstandingBdt)} <span className="muted">(received {taka(s.receivedBdt)}, paid {taka(s.paidBdt)})</span>
            {s.orders.map((o) => (
              <div key={o.id} className="muted" style={{ paddingLeft: 12 }}>
                PO #{o.number}: {taka(o.outstandingBdt)}
                {o.since ? ` since ${day(o.since)}` : ''}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function ProcurementPage({ portal }: { portal: 'admin' | 'desk' }) {
  const { can, isLoading } = useMyPermissions();
  const tabs = (
    [
      ['orders', 'Purchase orders', can('purchaseorder:create') || can('goodsreceipt:create') || can('ledger:read')],
      ['requisitions', 'Requisitions', can('requisition:create') || can('requisition:approve')],
      ['suppliers', 'Suppliers', can('inventory:read')],
      ['payables', 'Payables', can('ledger:read') || can('purchaseorder:create')],
    ] as const
  ).filter(([, , ok]) => ok);
  const [chosen, setTab] = useState<string | null>(null);
  const tab = chosen ?? tabs[0]?.[0] ?? null;
  return (
    <Frame portal={portal}>
      <PageHeader
        title="Purchasing"
        subtitle="Suppliers, requisitions, purchase orders, goods received and what is owed"
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {tabs.map(([id, label]) => (
              <button key={id} type="button" className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-soft'}`} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
        }
      />
      {isLoading ? null : tab === null ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            Purchasing is run by the procurement team.
          </p>
        </Card>
      ) : tab === 'orders' ? (
        <OrdersTab can={can} />
      ) : tab === 'requisitions' ? (
        <RequisitionsTab can={can} />
      ) : tab === 'suppliers' ? (
        <SuppliersTab canAdminister={can('supplier:administer')} />
      ) : (
        <PayablesTab />
      )}
    </Frame>
  );
}
