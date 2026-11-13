import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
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

/**
 * Handing an order over. The pharmacist says how many of each stock item were
 * given; that many come off the shelf, first expiry first, or -- if the shelf
 * is short of any of them -- nothing does and the order stays open.
 */
function DispenseForm({ order, canMoveStock, onDone }: { order: PharmacyOrder; canMoveStock: boolean; onDone: () => void }) {
  const { showToast } = useToast();
  const [qty, setQty] = useState<Record<string, string>>({});
  const matched = order.suggested.filter((s): s is Suggested & { itemId: string } => s.itemId !== null);
  const lines = matched.map((s) => ({ itemId: s.itemId, quantity: whole(qty[s.itemId] ?? '') })).filter((l) => l.quantity > 0);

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
          {order.suggested.map((s, i) => (
            <label key={`${s.medicine}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
              <span style={{ flex: '1 1 180px' }}>
                {s.medicine}
                {s.itemId ? (
                  <span className="muted">
                    {' '}
                    · {s.item}, {s.onHand} {s.unit} on hand
                  </span>
                ) : (
                  <span className="muted"> · not on the stock list: nothing to take off the shelf</span>
                )}
              </span>
              {s.itemId && (
                <input
                  className="input"
                  inputMode="numeric"
                  style={{ width: 96 }}
                  placeholder="How many"
                  aria-label={`Quantity of ${s.medicine} handed over`}
                  value={qty[s.itemId] ?? ''}
                  onChange={(e) => setQty((q) => ({ ...q, [s.itemId as string]: e.target.value }))}
                />
              )}
            </label>
          ))}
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

export default function PharmacyOrdersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can } = useMyPermissions();
  const canMoveStock = can('inventory:adjust');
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
  const refresh = () => {
    setDispensing(null);
    setReturning(null);
    void qc.invalidateQueries({ queryKey: ['pharmacy-orders'] });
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

  return (
    <AssistantPortal activePage="pharmacy" title="Pharmacy">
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
                {dispensing === o.id && <DispenseForm order={o} canMoveStock={canMoveStock} onDone={refresh} />}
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
    </AssistantPortal>
  );
}
