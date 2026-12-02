import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { ControlledDrugsTab, StockTransfersTab, SupplierPerformanceTab } from '../../components/StoresReports';
import { useMyPermissions } from '../../hooks/roles';

type Supplier = { id: string; name: string; contactPerson: string | null; phone: string | null; active: boolean };
type Item = { id: string; name: string; quantity?: number };
type Requisition = { id: string; number: number; status: string; quotesDueAt: string | null; note: string | null; requestedByName: string; decidedByName: string | null; lines: Array<{ item: Item; quantity: number }>; order: { id: string; number: number } | null };
type Order = {
  id: string;
  number: number;
  supplier: { id: string; name: string };
  status: 'draft' | 'issued' | 'partially_received' | 'received' | 'cancelled';
  totalBdt: number;
  receivedBdt: number;
  returnedBdt: number;
  paidBdt: number;
  outstandingBdt: number;
  createdByName: string;
  lines: Array<{ id: string; item: Item; quantity: number; unitCostBdt: number; receivedQty: number; returnedQty: number; rejectedQty: number; remaining: number }>;
  receipts: Array<{ id: string; valueBdt: number; receivedByName: string; receivedAt: string; lines: Array<{ orderLineId: string; quantity: number; batchNo: string }> }>;
  payments: Array<{ id: string; amountBdt: number; method: string; paidAt: string; recordedByName: string }>;
  returns: Array<{ id: string; valueBdt: number; reason: string; returnedByName: string; returnedAt: string }>;
};
type SealedQuote = { id: string; supplier: { id: string; name: string }; status: string; createdAt: string; sealed: true };
type Quotation = { id: string; supplier: { id: string; name: string }; status: 'received' | 'accepted' | 'declined'; awardReason?: string | null; acceptedByName?: string | null; totalBdt: number; validUntil: string | null; note: string | null; recordedByName: string; lines: Array<{ item: Item; quantity: number; unitCostBdt: number }>; missingItemIds: string[] };
type Payables = { suppliers: Array<{ supplier: { id: string; name: string }; receivedBdt: number; returnedBdt: number; paidBdt: number; outstandingBdt: number; orders: Array<{ id: string; number: number; outstandingBdt: number; since: string | null }> }>; totalOutstandingBdt: number };

const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const ORDER_BADGE = { draft: 'muted', issued: 'yellow', partially_received: 'blue', received: 'success', cancelled: 'muted' } as const;

type Portal = 'admin' | 'desk' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const props = { activePage: 'procurement', title: 'Purchasing' };
  if (portal === 'admin') return <AdminPortal {...props}>{children}</AdminPortal>;
  if (portal === 'org') return <OrgPortal {...props}>{children}</OrgPortal>;
  return <AssistantPortal {...props}>{children}</AssistantPortal>;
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

/** Quotes for an approved requisition, cheapest first; accepting one drafts the order. */
function Quotes({ r, canQuote }: { r: Requisition; canQuote: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const suppliers = useSuppliers(canQuote);
  const raw = useQuery({ queryKey: ['procurement', 'quotes', r.id], queryFn: () => apiFetch<{ sealedUntil: string | null; quotations: Array<Quotation | SealedQuote> }>(`/procurement/requisitions/${r.id}/quotations`) });
  const sealedUntil = raw.data?.sealedUntil ?? null;
  // While a tender is sealed the server sends who quoted and nothing of what.
  const list = { data: raw.data ? (sealedUntil ? [] : (raw.data.quotations as Quotation[])) : undefined };
  const sealed = sealedUntil ? (raw.data!.quotations as SealedQuote[]) : [];
  const [due, setDue] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const tender = useMutation({
    mutationFn: () => apiFetch(`/procurement/requisitions/${r.id}/tender`, { method: 'POST', body: JSON.stringify({ quotesDueAt: new Date(due).toISOString() }) }),
    onSuccess: () => {
      showToast('Out to tender: quotes are sealed until it closes');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not open the tender')),
  });
  const [supplierId, setSupplierId] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [costs, setCosts] = useState<Record<string, string>>({});
  const add = useMutation({
    mutationFn: () =>
      apiFetch(`/procurement/requisitions/${r.id}/quotations`, {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          validUntil: validUntil ? new Date(`${validUntil}T23:59:59`).toISOString() : null,
          lines: r.lines.filter((l) => costs[l.item.id] !== undefined && costs[l.item.id] !== '').map((l) => ({ itemId: l.item.id, quantity: l.quantity, unitCostBdt: Number(costs[l.item.id]) })),
        }),
      }),
    onSuccess: () => {
      setSupplierId('');
      setCosts({});
      setValidUntil('');
      void qc.invalidateQueries({ queryKey: ['procurement', 'quotes', r.id] });
    },
    onError: (e) => showToast(errorText(e, 'Could not record the quote')),
  });
  const accept = useMutation({
    mutationFn: (id: string) => apiFetch<Order>(`/procurement/quotations/${id}/accept`, { method: 'POST', body: JSON.stringify({ reason: (reasons[id] ?? '').trim() || null }) }),
    onSuccess: (o) => {
      showToast(`Draft PO #${o.number} made from the quote`);
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not accept the quote')),
  });
  const quoted = Object.values(costs).filter((c) => c !== '');
  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 6, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      <strong>
        Quotations
        {r.quotesDueAt ? <span className="muted"> · tender {sealedUntil ? 'sealed until' : 'closed'} {new Date(r.quotesDueAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span> : null}
      </strong>
      {sealed.map((q) => (
        <div key={q.id} className="muted">
          {q.supplier.name} has quoted · sealed
        </div>
      ))}
      {!r.quotesDueAt && canQuote && r.status === 'approved' && raw.data && raw.data.quotations.length === 0 ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" style={{ width: 220 }} type="datetime-local" title="Tender closes" value={due} onChange={(e) => setDue(e.target.value)} />
          <button type="button" className="btn btn-soft btn-sm" disabled={!due || tender.isPending} onClick={() => tender.mutate()}>
            Put out to tender (sealed quotes)
          </button>
        </div>
      ) : null}
      {(list.data ?? []).map((q, i) => (
        <div key={q.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>
            <strong>{q.supplier.name}</strong> {taka(q.totalBdt)}
            {i === 0 && list.data!.length > 1 ? ' · cheapest' : ''}
            <span className="muted">
              {' '}
              · {q.lines.map((l) => `${l.item.name} @ ${taka(l.unitCostBdt)}`).join(', ')}
              {q.missingItemIds.length ? ` · leaves out ${q.missingItemIds.length} item(s)` : ''}
              {q.validUntil ? ` · valid to ${day(q.validUntil)}` : ''}
            </span>
          </span>
          <Badge variant={q.status === 'accepted' ? 'success' : q.status === 'declined' ? 'muted' : 'yellow'}>{q.status}</Badge>
          {q.awardReason ? <span className="muted">awarded by {q.acceptedByName}: {q.awardReason}</span> : null}
          {q.status === 'received' && r.status === 'approved' && canQuote ? (
            <>
              {r.quotesDueAt && i > 0 ? (
                <input className="input" style={{ width: 240 }} placeholder="Why this one, not the cheapest" value={reasons[q.id] ?? ''} onChange={(e) => setReasons((x) => ({ ...x, [q.id]: e.target.value }))} />
              ) : null}
              <button type="button" className="btn btn-primary btn-sm" disabled={accept.isPending || Boolean(r.quotesDueAt && i > 0 && (reasons[q.id] ?? '').trim().length < 10)} onClick={() => accept.mutate(q.id)}>
                {r.quotesDueAt ? 'Award and draft order' : 'Accept and draft order'}
              </button>
            </>
          ) : null}
        </div>
      ))}
      {raw.data && raw.data.quotations.length === 0 ? <span className="muted">No quotes yet</span> : null}
      {canQuote && r.status === 'approved' && !(r.quotesDueAt && !sealedUntil) ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ width: 180 }} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Supplier…</option>
            {(suppliers.data ?? []).filter((x) => x.active).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {r.lines.map((l) => (
            <input
              key={l.item.id}
              className="input"
              style={{ width: 150 }}
              type="number"
              min={0}
              placeholder={`${l.item.name} ৳/unit`}
              value={costs[l.item.id] ?? ''}
              onChange={(e) => setCosts((c) => ({ ...c, [l.item.id]: e.target.value }))}
            />
          ))}
          <input className="input" style={{ width: 150 }} type="date" title="Valid until" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          <button type="button" className="btn btn-soft btn-sm" disabled={!supplierId || quoted.length === 0 || add.isPending} onClick={() => add.mutate()}>
            Record quote
          </button>
        </div>
      ) : null}
    </div>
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
  const [quotesFor, setQuotesFor] = useState<string | null>(null);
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
              {(r.status === 'approved' || r.status === 'ordered') && (can('purchaseorder:create') || can('ledger:read')) ? (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setQuotesFor((v) => (v === r.id ? null : r.id))}>
                  {quotesFor === r.id ? 'Hide quotes' : 'Quotes'}
                </button>
              ) : null}
              {quotesFor === r.id ? <Quotes r={r} canQuote={can('purchaseorder:create')} /> : null}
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
  // Accepted and refused are entered side by side: what is refused at the door
  // never reaches the shelf or the bill, and is kept against the supplier.
  const [rows, setRows] = useState<Record<string, { quantity: string; batchNo: string; expiresAt: string; rejected: string; reason: string }>>({});
  const receive = useMutation({
    mutationFn: () =>
      apiFetch(`/procurement/orders/${order.id}/receipts`, {
        method: 'POST',
        body: JSON.stringify({
          lines: Object.entries(rows)
            .filter(([, r]) => Number(r.quantity) > 0 || Number(r.rejected) > 0)
            .map(([orderLineId, r]) => ({
              orderLineId,
              quantity: Number(r.quantity) || 0,
              batchNo: r.batchNo.trim(),
              expiresAt: r.expiresAt ? new Date(`${r.expiresAt}T00:00:00Z`).toISOString() : null,
              rejectedQty: Number(r.rejected) || 0,
              rejectReason: Number(r.rejected) > 0 ? r.reason.trim() : undefined,
            })),
        }),
      }),
    onSuccess: () => {
      showToast('Receipt recorded: accepted goods are in stock and on the ledger');
      setRows({});
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not receive the goods')),
  });
  const filled = Object.values(rows).filter((r) => Number(r.quantity) > 0 || Number(r.rejected) > 0);
  const incomplete = filled.some((r) => !r.batchNo.trim() || (Number(r.rejected) > 0 && r.reason.trim().length < 3));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {open.map((l) => {
        const r = rows[l.id] ?? { quantity: '', batchNo: '', expiresAt: '', rejected: '', reason: '' };
        const set = (patch: Partial<typeof r>) => setRows((x) => ({ ...x, [l.id]: { ...r, ...patch } }));
        return (
          <div key={l.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ flex: '1 1 180px' }}>
              {l.item.name} <span className="muted">· {l.remaining} to come</span>
            </span>
            <input className="input" style={{ width: 100 }} type="number" min={0} max={l.remaining} placeholder="Accepted" aria-label={`${l.item.name}: quantity accepted`} value={r.quantity} onChange={(e) => set({ quantity: e.target.value })} />
            <input className="input" style={{ width: 120 }} placeholder="Batch no." aria-label={`${l.item.name}: batch number`} value={r.batchNo} onChange={(e) => set({ batchNo: e.target.value })} />
            <input className="input" style={{ width: 160 }} type="date" title="Expiry" aria-label={`${l.item.name}: expiry`} value={r.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
            <input className="input" style={{ width: 100 }} type="number" min={0} placeholder="Refused" aria-label={`${l.item.name}: quantity refused`} value={r.rejected} onChange={(e) => set({ rejected: e.target.value })} />
            {Number(r.rejected) > 0 ? (
              <input className="input" style={{ flex: '1 1 180px' }} placeholder="Why refused? (damaged, short-dated, wrong item…)" aria-label={`${l.item.name}: why refused`} maxLength={200} value={r.reason} onChange={(e) => set({ reason: e.target.value })} />
            ) : null}
          </div>
        );
      })}
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={filled.length === 0 || incomplete || receive.isPending} onClick={() => receive.mutate()}>
          Record receipt
        </button>
      </div>
    </div>
  );
}

/** Send goods back to the supplier from batches this order delivered. */
function ReturnGoods({ order }: { order: Order }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const returnable = order.lines.filter((l) => l.receivedQty - l.returnedQty > 0);
  const batchesOf = (lineId: string) => [...new Set(order.receipts.flatMap((r) => r.lines.filter((x) => x.orderLineId === lineId).map((x) => x.batchNo)))];
  const [rows, setRows] = useState<Record<string, { quantity: string; batchNo: string }>>({});
  const [reason, setReason] = useState('');
  const send = useMutation({
    mutationFn: () =>
      apiFetch(`/procurement/orders/${order.id}/returns`, {
        method: 'POST',
        body: JSON.stringify({
          reason: reason.trim(),
          lines: Object.entries(rows)
            .filter(([, r]) => Number(r.quantity) > 0)
            .map(([orderLineId, r]) => ({ orderLineId, quantity: Number(r.quantity), batchNo: r.batchNo })),
        }),
      }),
    onSuccess: () => {
      showToast('Returned to the supplier: off the shelf and off the payable');
      setRows({});
      setReason('');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not record the return')),
  });
  const filled = Object.values(rows).filter((r) => Number(r.quantity) > 0);
  if (returnable.length === 0) return null;
  return (
    <details>
      <summary style={{ cursor: 'pointer' }}>Return goods to the supplier</summary>
      <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
        {returnable.map((l) => {
          const batches = batchesOf(l.id);
          const r = rows[l.id] ?? { quantity: '', batchNo: batches[0] ?? '' };
          const set = (patch: Partial<typeof r>) => setRows((x) => ({ ...x, [l.id]: { ...r, ...patch } }));
          return (
            <div key={l.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ flex: '1 1 180px' }}>
                {l.item.name} <span className="muted">· up to {l.receivedQty - l.returnedQty}</span>
              </span>
              <select className="input" style={{ width: 140 }} value={r.batchNo} onChange={(e) => set({ batchNo: e.target.value })}>
                {batches.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              <input className="input" style={{ width: 90 }} type="number" min={1} max={l.receivedQty - l.returnedQty} placeholder="Qty" value={r.quantity} onChange={(e) => set({ quantity: e.target.value })} />
            </div>
          );
        })}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: '1 1 240px' }} placeholder="Reason: damaged, short-dated, recalled…" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" className="btn btn-soft btn-sm" disabled={filled.length === 0 || filled.some((r) => !r.batchNo) || reason.trim().length < 3 || send.isPending} onClick={() => send.mutate()}>
            Return
          </button>
        </div>
      </div>
    </details>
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
                  Ordered {taka(o.totalBdt)} · received {taka(o.receivedBdt)}
                  {o.returnedBdt ? ` · returned ${taka(o.returnedBdt)}` : ''} · paid {taka(o.paidBdt)}
                  {o.outstandingBdt > 0 ? ` · owed ${taka(o.outstandingBdt)}` : o.outstandingBdt < 0 ? ` · supplier credit ${taka(-o.outstandingBdt)}` : ''} · by {o.createdByName}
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
                        {l.item.name} · {l.receivedQty}/{l.quantity} received{l.rejectedQty ? ` · ${l.rejectedQty} refused at the door` : ''}{l.returnedQty ? ` · ${l.returnedQty} returned` : ''} · {taka(l.unitCostBdt)} each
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
                  {(o.status === 'partially_received' || o.status === 'received') && can('goodsreceipt:create') ? <ReturnGoods order={o} /> : null}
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
                  {o.receipts.length || o.payments.length || o.returns.length ? (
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
                      {o.returns.map((r) => (
                        <div key={r.id}>
                          {day(r.returnedAt)} · returned {taka(r.valueBdt)} by {r.returnedByName}: {r.reason}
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

type StockCount = { id: string; number: number; status: 'submitted' | 'approved' | 'rejected'; note: string | null; countedByName: string; createdAt: string; decidedByName: string | null; decisionNote: string | null; lines: Array<{ item: Item; systemQty: number; countedQty: number; variance: number }> };

/** Physical counts: what was found on the shelf, approved by someone else before the stock changes. */
function CountsTab({ canSubmit, canApprove }: { canSubmit: boolean; canApprove: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const items = useItems(canSubmit);
  const list = useQuery({ queryKey: ['procurement', 'counts'], queryFn: async () => (await apiFetch<{ counts: StockCount[] }>('/inventory/counts')).counts });
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const lines = Object.entries(counted).filter(([, v]) => v !== '').map(([itemId, v]) => ({ itemId, countedQty: Number(v) }));
  const submit = useMutation({
    mutationFn: () => apiFetch('/inventory/counts', { method: 'POST', body: JSON.stringify({ note: note.trim() || null, lines }) }),
    onSuccess: () => {
      showToast('Count submitted for approval');
      setCounted({});
      setNote('');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not submit the count')),
  });
  const decide = useMutation({
    mutationFn: ({ id, step, note: n }: { id: string; step: 'approve' | 'reject'; note?: string }) => apiFetch(`/inventory/counts/${id}/${step}`, { method: 'POST', body: JSON.stringify(n ? { note: n } : {}) }),
    onSuccess: (_d, v) => {
      showToast(v.step === 'approve' ? 'Count approved: differences are in the stock ledger' : 'Count rejected');
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not decide the count')),
  });
  return (
    <>
      {canSubmit ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Count the shelf</h3>
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
            {(items.data ?? []).map((i) => (
              <div key={i.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ flex: '1 1 220px' }}>
                  {i.name} <span className="muted">· system {i.quantity ?? 0}</span>
                </span>
                <input className="input" style={{ width: 110 }} type="number" min={0} placeholder="Counted" value={counted[i.id] ?? ''} onChange={(e) => setCounted((c) => ({ ...c, [i.id]: e.target.value }))} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: '1 1 240px' }} placeholder="Note, e.g. month-end count" value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="button" className="btn btn-primary btn-sm" disabled={lines.length === 0 || submit.isPending} onClick={() => submit.mutate()}>
                Submit {lines.length || ''} item(s) for approval
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 8, fontSize: 13 }}>
          {list.data && list.data.length === 0 ? <span className="muted">No counts yet</span> : null}
          {(list.data ?? []).map((c) => (
            <div key={c.id} style={{ padding: '8px 10px', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>
                  <strong>Count #{c.number}</strong> <Badge variant={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'muted' : 'yellow'}>{c.status}</Badge>
                  <span className="muted">
                    {' '}
                    · by {c.countedByName} · {day(c.createdAt)}
                    {c.decidedByName ? ` · decided by ${c.decidedByName}` : ''}
                    {c.note ? ` · ${c.note}` : ''}
                    {c.decisionNote ? ` · ${c.decisionNote}` : ''}
                  </span>
                </span>
                {c.status === 'submitted' && canApprove ? (
                  <span style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-primary btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: c.id, step: 'approve' })}>
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={decide.isPending}
                      onClick={() => {
                        const why = window.prompt('Why is this count rejected?');
                        if (why && why.trim().length >= 3) decide.mutate({ id: c.id, step: 'reject', note: why.trim() });
                      }}
                    >
                      Reject
                    </button>
                  </span>
                ) : null}
              </div>
              {c.lines.map((l) => (
                <div key={l.item.id} className="muted">
                  {l.item.name}: system {l.systemQty}, counted {l.countedQty}
                  {l.variance ? <strong style={{ color: l.variance < 0 ? 'var(--color-danger, #c44)' : undefined }}> ({l.variance > 0 ? '+' : ''}{l.variance})</strong> : ' (agrees)'}
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

type Contract = { id: string; supplier: { id: string; name: string }; item: { id: string; name: string }; unitCostBdt: number; validFrom: string; validTo: string; reference: string | null; active: boolean; createdByName: string };

/** Prices agreed with suppliers: an order to that supplier may not price the item above one while it runs. */
function ContractsTab({ canAdminister }: { canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const suppliers = useSuppliers(canAdminister);
  const items = useItems(canAdminister);
  const list = useQuery({ queryKey: ['procurement', 'contracts'], queryFn: async () => (await apiFetch<{ contracts: Contract[] }>('/procurement/contracts')).contracts });
  const blank = { supplierId: '', itemId: '', unitCostBdt: '', validFrom: new Date().toLocaleDateString('en-CA'), validTo: '', reference: '' };
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const add = useMutation({
    mutationFn: () => apiFetch('/procurement/contracts', { method: 'POST', body: JSON.stringify({ ...f, unitCostBdt: Number(f.unitCostBdt), reference: f.reference.trim() || null }) }),
    onSuccess: () => {
      showToast('Contract recorded');
      setF(blank);
      void qc.invalidateQueries({ queryKey: ['procurement'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not record the contract')),
  });
  const end = useMutation({
    mutationFn: (id: string) => apiFetch(`/procurement/contracts/${id}/end`, { method: 'POST', body: '{}' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['procurement'] }),
    onError: (e) => showToast(errorText(e, 'Could not end the contract')),
  });
  const todayIso = new Date().toLocaleDateString('en-CA');
  return (
    <>
      {canAdminister ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Agree a price</h3>
          </div>
          <div style={{ padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <select className="input" style={{ width: 200 }} value={f.supplierId} onChange={set('supplierId')}>
              <option value="">Supplier…</option>
              {(suppliers.data ?? []).filter((x) => x.active).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select className="input" style={{ width: 200 }} value={f.itemId} onChange={set('itemId')}>
              <option value="">Item…</option>
              {(items.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
            <input className="input" style={{ width: 110 }} type="number" min={0} placeholder="৳ per unit" value={f.unitCostBdt} onChange={set('unitCostBdt')} />
            <input className="input" type="date" title="From" value={f.validFrom} onChange={set('validFrom')} />
            <input className="input" type="date" title="To" value={f.validTo} onChange={set('validTo')} />
            <input className="input" style={{ width: 140 }} placeholder="Reference" value={f.reference} onChange={set('reference')} />
            <button type="button" className="btn btn-primary btn-sm" disabled={!f.supplierId || !f.itemId || f.unitCostBdt === '' || !f.validFrom || !f.validTo || add.isPending} onClick={() => add.mutate()}>
              Record contract
            </button>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
          {list.data && list.data.length === 0 ? <span className="muted">No contracts yet</span> : null}
          {(list.data ?? []).map((c) => {
            const running = c.active && c.validFrom <= todayIso && c.validTo >= todayIso;
            return (
              <div key={c.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <Badge variant={running ? 'success' : c.active ? 'yellow' : 'muted'}>{running ? 'running' : c.active ? (c.validFrom > todayIso ? 'not yet' : 'lapsed') : 'ended'}</Badge>
                <span>
                  <strong>{c.supplier.name}</strong> · {c.item.name} at {taka(c.unitCostBdt)} · {day(c.validFrom)} to {day(c.validTo)}
                  {c.reference ? ` · ${c.reference}` : ''}
                </span>
                {canAdminister && c.active ? (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={end.isPending} onClick={() => end.mutate(c.id)}>
                    End
                  </button>
                ) : null}
              </div>
            );
          })}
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
            <strong>{s.supplier.name}</strong> · {s.outstandingBdt < 0 ? `holds a credit of ${taka(-s.outstandingBdt)}` : `owed ${taka(s.outstandingBdt)}`}{' '}
            <span className="muted">
              (received {taka(s.receivedBdt)}
              {s.returnedBdt ? `, returned ${taka(s.returnedBdt)}` : ''}, paid {taka(s.paidBdt)})
            </span>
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

export default function ProcurementPage({ portal }: { portal: Portal }) {
  const { can, isLoading } = useMyPermissions();
  const tabs = (
    [
      ['orders', 'Purchase orders', can('purchaseorder:create') || can('goodsreceipt:create') || can('ledger:read')],
      ['requisitions', 'Requisitions', can('requisition:create') || can('requisition:approve')],
      ['suppliers', 'Suppliers', can('inventory:read')],
      ['counts', 'Stock counts', can('stockcount:submit') || can('stockcount:approve')],
      ['transfers', 'Transfers', can('inventory:transfer') || can('inventory:read')],
      ['contracts', 'Contracts', can('supplier:administer') || can('purchaseorder:create') || can('ledger:read')],
      ['payables', 'Payables', can('ledger:read') || can('purchaseorder:create')],
      ['performance', 'Supplier performance', can('inventory:read')],
      ['controlled', 'Controlled drugs', can('inventory:read')],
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
      ) : tab === 'counts' ? (
        <CountsTab canSubmit={can('stockcount:submit')} canApprove={can('stockcount:approve')} />
      ) : tab === 'contracts' ? (
        <ContractsTab canAdminister={can('supplier:administer')} />
      ) : tab === 'transfers' ? (
        <StockTransfersTab canTransfer={can('inventory:transfer')} />
      ) : tab === 'performance' ? (
        <SupplierPerformanceTab />
      ) : tab === 'controlled' ? (
        <ControlledDrugsTab canAdminister={can('inventory:administer')} />
      ) : (
        <PayablesTab />
      )}
    </Frame>
  );
}
