import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type Suggested = { medicine: string; itemId: string | null; item: string | null; onHand: number | null; unit: string | null };
type Dispensed = { id: string; itemId: string; item: string; unit: string; controlled: boolean; batchNo: string | null; expiresAt: string | null; quantity: number; returnedQty: number };
type PharmacyOrder = {
  id: string;
  patientName: string;
  patientPhone: string;
  status: string;
  dx: string | null;
  lines: Array<{ name: string; dose: string; duration: string; generic: string | null }>;
  suggested: Suggested[];
  dispensed: Dispensed[];
  createdAt: string;
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  dispensed: 'Dispensed',
  cancelled: 'Cancelled',
};
const box = { padding: 14, border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: 8 } as const;
const whole = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : 0);

type StockItem = { id: string; name: string; generic: string | null; quantity: number; unit: string; controlled: boolean };

/**
 * Handing an order over. The pharmacist says how many of each stock item were
 * given; that many come off the shelf, first expiry first, or -- if the shelf
 * is short of any of them -- nothing does and the order stays open.
 */
function DispenseForm({ order, canMoveStock, stockItems, onDone }: { order: PharmacyOrder; canMoveStock: boolean; stockItems: StockItem[]; onDone: () => void }) {
  const { showToast } = useToast();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Record<number, { itemId: string; qty: string }>>({});
  const [extras, setExtras] = useState<Array<{ key: number; itemId: string; qty: string }>>([]);
  const [nextExtraKey, setNextExtraKey] = useState(1);

  const stockById = new Map(stockItems.map((i) => [i.id, i]));
  const totals = new Map<string, number>();
  for (const s of order.suggested) {
    if (!s.itemId) continue;
    const n = whole(qty[s.itemId] ?? '');
    if (n > 0) totals.set(s.itemId, (totals.get(s.itemId) ?? 0) + n);
  }
  for (const p of Object.values(picked)) {
    const n = whole(p.qty);
    if (p.itemId && n > 0) totals.set(p.itemId, (totals.get(p.itemId) ?? 0) + n);
  }
  for (const ex of extras) {
    const n = whole(ex.qty);
    if (ex.itemId && n > 0) totals.set(ex.itemId, (totals.get(ex.itemId) ?? 0) + n);
  }
  const lines = Array.from(totals.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));

  const dispense = useMutation({
    mutationFn: (withStock: boolean) =>
      apiFetch(`/pharmacy/orders/${order.id}/dispense`, { method: 'POST', body: JSON.stringify({ lines: withStock ? lines : [] }) }),
    onSuccess: (_res, withStock) => {
      showToast(withStock ? 'Dispensed and taken from stock' : 'Dispensed — stock not changed');
      onDone();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not dispense'),
  });

  return (
    <div style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
      {canMoveStock ? (
        <>
          <div style={{ fontSize: 13, fontWeight: 600 }}>What was handed over?</div>
          {order.suggested.map((s, i) => {
            const p = picked[i] ?? { itemId: '', qty: '' };
            const chosen = p.itemId ? stockById.get(p.itemId) : undefined;
            return (
              <div key={`${s.medicine}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
                <span style={{ flex: '1 1 180px' }}>
                  {s.medicine}
                  {s.itemId ? (
                    <span className="muted">
                      {' '}
                      · {s.item}, {s.onHand} {s.unit} on hand
                    </span>
                  ) : chosen ? (
                    <span className="muted">
                      {' '}
                      · {chosen.quantity} {chosen.unit} on hand
                    </span>
                  ) : stockItems.length === 0 ? (
                    <span className="muted"> · not on the stock list: nothing to take off the shelf</span>
                  ) : (
                    <span className="muted"> · not auto-matched</span>
                  )}
                </span>
                {s.itemId ? (
                  <input
                    className="input"
                    inputMode="numeric"
                    style={{ width: 96 }}
                    placeholder="How many"
                    aria-label={`Quantity of ${s.medicine} handed over`}
                    value={qty[s.itemId] ?? ''}
                    onChange={(e) => setQty((q) => ({ ...q, [s.itemId as string]: e.target.value }))}
                  />
                ) : stockItems.length > 0 ? (
                  <>
                    <select
                      className="input"
                      style={{ flex: '1 1 200px', maxWidth: 280 }}
                      aria-label={`Stock item for ${s.medicine}`}
                      value={p.itemId}
                      onChange={(e) => setPicked((prev) => ({ ...prev, [i]: { itemId: e.target.value, qty: prev[i]?.qty ?? '' } }))}
                    >
                      <option value="">Pick stock item…</option>
                      {stockItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                          {item.generic ? ` (${item.generic})` : ''} — {item.quantity} {item.unit}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input"
                      inputMode="numeric"
                      style={{ width: 96 }}
                      placeholder="How many"
                      aria-label={`Quantity of ${chosen?.name ?? s.medicine} handed over`}
                      disabled={!p.itemId}
                      value={p.qty}
                      onChange={(e) => setPicked((prev) => ({ ...prev, [i]: { itemId: prev[i]?.itemId ?? '', qty: e.target.value } }))}
                    />
                  </>
                ) : null}
              </div>
            );
          })}
          {extras.map((ex) => (
            <div key={ex.key} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
              <select
                className="input"
                style={{ flex: '1 1 220px' }}
                aria-label="Additional stock item"
                value={ex.itemId}
                onChange={(e) => setExtras((rows) => rows.map((r) => (r.key === ex.key ? { ...r, itemId: e.target.value } : r)))}
              >
                <option value="">Pick stock item…</option>
                {stockItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.generic ? ` (${item.generic})` : ''} — {item.quantity} {item.unit}
                  </option>
                ))}
              </select>
              <input
                className="input"
                inputMode="numeric"
                style={{ width: 96 }}
                placeholder="How many"
                aria-label="Additional stock item quantity"
                disabled={!ex.itemId}
                value={ex.qty}
                onChange={(e) => setExtras((rows) => rows.map((r) => (r.key === ex.key ? { ...r, qty: e.target.value } : r)))}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setExtras((rows) => rows.filter((r) => r.key !== ex.key))}
              >
                Remove
              </button>
            </div>
          ))}
          {stockItems.length > 0 && (
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setExtras((rows) => [...rows, { key: nextExtraKey, itemId: '', qty: '' }]);
                  setNextExtraKey((k) => k + 1);
                }}
              >
                + Add stock item
              </button>
            </div>
          )}
          <p className="muted" style={{ fontSize: 12, margin: 0 }}>
            The soonest-expiring batch goes first, never an expired one. If the shelf is short of any item, nothing is dispensed.
          </p>
        </>
      ) : (
        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
          You may hand medicine over but not change stock levels, so this records the order as dispensed and leaves the shelves as they are.
        </p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {canMoveStock && (
          <button type="button" className="btn btn-primary btn-sm" disabled={dispense.isPending || lines.length === 0} onClick={() => dispense.mutate(true)}>
            Dispense and take from stock
          </button>
        )}
        <button type="button" className={`btn btn-sm ${canMoveStock ? 'btn-ghost' : 'btn-primary'}`} disabled={dispense.isPending} onClick={() => dispense.mutate(false)}>
          Dispense without changing stock
        </button>
      </div>
    </div>
  );
}

/** Medicine brought back on a dispensed order, against the lines it was given on. */
function ReturnForm({ order, onDone }: { order: PharmacyOrder; onDone: () => void }) {
  const { showToast } = useToast();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const returnable = order.dispensed.filter((d) => d.quantity - d.returnedQty > 0);
  const lines = returnable.map((d) => ({ dispenseLineId: d.id, quantity: whole(qty[d.id] ?? '') })).filter((l) => l.quantity > 0);

  const takeBack = useMutation({
    mutationFn: () => apiFetch(`/pharmacy/orders/${order.id}/returns`, { method: 'POST', body: JSON.stringify({ reason: reason.trim(), lines }) }),
    onSuccess: () => {
      showToast('Returned to stock');
      onDone();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not take the medicine back'),
  });

  return (
    <div style={{ display: 'grid', gap: 8, paddingTop: 8 }}>
      {returnable.map((d) => (
        <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
          <span style={{ flex: '1 1 180px' }}>
            {d.item}
            <span className="muted">
              {' '}
              · {d.batchNo ? `batch ${d.batchNo}` : 'no batch'} · {d.quantity - d.returnedQty} {d.unit} can come back
            </span>
          </span>
          {d.controlled ? (
            <span className="muted">controlled drug: not returned to stock here</span>
          ) : (
            <input
              className="input"
              inputMode="numeric"
              style={{ width: 96 }}
              placeholder="How many"
              aria-label={`Quantity of ${d.item}${d.batchNo ? `, batch ${d.batchNo}` : ''} brought back`}
              value={qty[d.id] ?? ''}
              onChange={(e) => setQty((q) => ({ ...q, [d.id]: e.target.value }))}
            />
          )}
        </label>
      ))}
      <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
        <span>Why is it coming back?</span>
        <input className="input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. course stopped by the doctor" />
      </label>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>
        Units go back into the batch they left from. A batch that has since expired takes nothing back.
      </p>
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={takeBack.isPending || lines.length === 0 || reason.trim().length < 3} onClick={() => takeBack.mutate()}>
          Return to stock
        </button>
      </div>
    </div>
  );
}

export default function PharmacyOrdersPage({ portal = 'desk' }: { portal?: 'desk' | 'org' }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can } = useMyPermissions();
  const canMoveStock = can('inventory:adjust');
  const canReadStock = can('inventory:read');
  const [dispensing, setDispensing] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['pharmacy-orders'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PharmacyOrder[] }>('/pharmacy/orders');
      return res.items;
    },
    refetchInterval: 20_000,
  });
  const { data: stockItems = [] } = useQuery({
    queryKey: ['pharmacy-stock'],
    queryFn: async () => {
      const res = await apiFetch<{ items: StockItem[] }>('/inventory');
      return res.items;
    },
    enabled: canMoveStock && canReadStock,
  });
  const refresh = () => {
    setDispensing(null);
    setReturning(null);
    void qc.invalidateQueries({ queryKey: ['pharmacy-orders'] });
    void qc.invalidateQueries({ queryKey: ['pharmacy-stock'] });
  };

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/pharmacy/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      showToast('Updated');
      void qc.invalidateQueries({ queryKey: ['pharmacy-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  const open = orders.filter((o) => o.status !== 'dispensed' && o.status !== 'cancelled');
  const done = orders.filter((o) => o.status === 'dispensed' || o.status === 'cancelled');

  const Shell = portal === 'org' ? OrgPortal : AssistantPortal;

  return (
    <Shell activePage="pharmacy" title="Pharmacy">
      <PageHeader title="Pharmacy queue" subtitle="Issued prescriptions · prepare → ready → dispense" />
      <Card>
        <div className="card-h">
          <h3>Open ({open.length})</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 10 }}>
          {isLoading ? (
            <p className="muted">Loading…</p>
          ) : open.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 28 }}>
              No open pharmacy orders — new Rx issues appear here automatically
            </p>
          ) : (
            open.map((o) => (
              <div key={o.id} style={box}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{o.patientName}</strong>
                    <span className="muted"> · {o.patientPhone}</span>
                  </div>
                  <Badge variant={o.status === 'ready' ? 'success' : 'orange'}>{STATUS_LABEL[o.status] ?? o.status}</Badge>
                </div>
                {o.dx ? <div style={{ fontSize: 13 }}>Dx: {o.dx}</div> : null}
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {o.lines.map((l, i) => (
                    <li key={i}>
                      {l.name}
                      {l.generic ? ` (${l.generic})` : ''} — {l.dose} · {l.duration}
                    </li>
                  ))}
                </ul>
                <div className="muted" style={{ fontSize: 12 }}>
                  {new Date(o.createdAt).toLocaleString()}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {o.status === 'pending' && (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => update.mutate({ id: o.id, status: 'preparing' })}>
                      Start preparing
                    </button>
                  )}
                  {(o.status === 'pending' || o.status === 'preparing') && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => update.mutate({ id: o.id, status: 'ready' })}>
                      Mark ready
                    </button>
                  )}
                  {o.status === 'ready' && dispensing !== o.id && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setDispensing(o.id)}>
                      Dispense…
                    </button>
                  )}
                  {dispensing === o.id ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDispensing(null)}>
                      Not yet
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => update.mutate({ id: o.id, status: 'cancelled' })}>
                      Cancel
                    </button>
                  )}
                </div>
                {dispensing === o.id && <DispenseForm order={o} canMoveStock={canMoveStock} stockItems={stockItems} onDone={refresh} />}
              </div>
            ))
          )}
        </div>
      </Card>
      {done.length > 0 && (
        <Card style={{ marginTop: 16 }}>
          <div className="card-h">
            <h3>Recent closed</h3>
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 10 }}>
            {done.slice(0, 10).map((o) => {
              const returnable = o.dispensed.some((d) => d.quantity - d.returnedQty > 0 && !d.controlled);
              return (
                <div key={o.id} style={{ ...box, gap: 6 }}>
                  <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span>
                      <strong>{o.patientName}</strong> · {o.lines.map((l) => l.name).slice(0, 3).join(', ')}
                    </span>
                    <Badge variant={o.status === 'dispensed' ? 'success' : 'muted'}>{STATUS_LABEL[o.status]}</Badge>
                  </div>
                  {o.dispensed.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }} className="muted">
                      {o.dispensed.map((d) => (
                        <li key={d.id}>
                          {d.quantity} {d.unit} of {d.item}
                          {d.batchNo ? `, batch ${d.batchNo}` : ''}
                          {d.returnedQty > 0 ? ` — ${d.returnedQty} returned` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                  {o.status === 'dispensed' && canMoveStock && returnable && (
                    <div>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReturning(returning === o.id ? null : o.id)}>
                        {returning === o.id ? 'Close' : 'Take medicine back…'}
                      </button>
                    </div>
                  )}
                  {returning === o.id && <ReturnForm order={o} onDone={refresh} />}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </Shell>
  );
}
