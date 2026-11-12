import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';

type Shift = {
  id: string;
  cashierName: string;
  openedAt: string;
  openingFloatBdt: number;
  closedAt: string | null;
  expectedCashBdt: number | null;
  countedCashBdt: number | null;
  varianceBdt: number | null;
  closeNote: string | null;
  takings?: { cashBdt: number; otherBdt: number; count: number };
};
const bdt = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/**
 * The counter's cash drawer. A cashier opens a shift with a float; every
 * payment they take while it is open belongs to it; at the close they count
 * the drawer and the variance is recorded as it is. Whoever reconciles sees
 * every cashier's shifts.
 */
export function CashierShiftCard() {
  const { can } = useMyPermissions();
  return (
    <>
      {can('cashiershift:operate') ? <MyShift /> : null}
      {can('cashiershift:reconcile') ? <AllShifts /> : null}
    </>
  );
}

function MyShift() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [float, setFloat] = useState('');
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const current = useQuery({
    queryKey: ['cashier', 'current'],
    queryFn: async () => (await apiFetch<{ shift: Shift | null }>('/cashier/shifts/current')).shift,
    refetchInterval: 30_000,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['cashier'] });
  const open = useMutation({
    mutationFn: () =>
      apiFetch('/cashier/shifts', {
        method: 'POST',
        body: JSON.stringify({ openingFloatBdt: Number(float) }),
      }),
    onSuccess: () => {
      showToast('Shift opened');
      setFloat('');
      refresh();
    },
    onError: (e) => showToast(errorText(e, 'Could not open the shift')),
  });
  const close = useMutation({
    mutationFn: (id: string) =>
      apiFetch<Shift>(`/cashier/shifts/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          countedCashBdt: Number(counted),
          note: note.trim() || undefined,
        }),
      }),
    onSuccess: (s) => {
      const v = s.varianceBdt ?? 0;
      showToast(v === 0 ? 'Shift closed — the drawer balances' : `Shift closed — ${v > 0 ? 'over' : 'short'} by ${bdt(Math.abs(v))}`);
      setCounted('');
      setNote('');
      refresh();
    },
    onError: (e) => showToast(errorText(e, 'Could not close the shift')),
  });
  const s = current.data;
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h">
        <h3>My cash shift</h3>
      </div>
      <div style={{ padding: '0 16px 16px' }}>
        {current.isLoading ? <span className="muted">Loading…</span> : null}
        {!current.isLoading && !s ? (
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'flex-end',
              flexWrap: 'wrap',
            }}
          >
            <span className="muted" style={{ flexBasis: '100%' }}>
              No shift open. Payments you take now are not counted into a drawer.
            </span>
            <div className="auth-field" style={{ width: 160 }}>
              <label>Opening float (৳)</label>
              <input className="input" type="number" min={0} value={float} onChange={(e) => setFloat(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={float === '' || Number(float) < 0 || open.isPending} onClick={() => open.mutate()}>
              Open shift
            </button>
          </div>
        ) : null}
        {s ? (
          <div style={{ display: 'grid', gap: 8 }}>
            <div>
              Open since {when(s.openedAt)} · float {bdt(s.openingFloatBdt)} · cash taken {bdt(s.takings?.cashBdt ?? 0)} · other {bdt(s.takings?.otherBdt ?? 0)} ({s.takings?.count ?? 0} payments)
            </div>
            <div>
              <strong>Expected in the drawer: {bdt(s.openingFloatBdt + (s.takings?.cashBdt ?? 0))}</strong>
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <div className="auth-field" style={{ width: 160 }}>
                <label>Cash counted (৳)</label>
                <input className="input" type="number" min={0} value={counted} onChange={(e) => setCounted(e.target.value)} />
              </div>
              <div className="auth-field" style={{ flex: '1 1 200px' }}>
                <label>Note</label>
                <input className="input" placeholder="Explain any difference" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={counted === '' || close.isPending}
                onClick={() => {
                  if (window.confirm('Close the shift with this count? It cannot be reopened.')) close.mutate(s.id);
                }}
              >
                Close shift
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function AllShifts() {
  const shifts = useQuery({
    queryKey: ['cashier', 'all'],
    queryFn: async () => (await apiFetch<{ shifts: Shift[] }>('/cashier/shifts')).shifts,
  });
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h">
        <h3>Cashier shifts · last 7 days</h3>
      </div>
      <div
        style={{
          display: 'grid',
          gap: 6,
          fontSize: 13,
          padding: '0 16px 16px',
        }}
      >
        {shifts.data && !shifts.data.length ? <span className="muted">No shifts</span> : null}
        {(shifts.data ?? []).map((s) => (
          <div
            key={s.id}
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              alignItems: 'center',
              borderTop: '1px solid var(--color-border)',
              paddingTop: 6,
            }}
          >
            <strong>{s.cashierName}</strong>
            <span className="muted">
              {when(s.openedAt)}
              {s.closedAt ? `–${when(s.closedAt)}` : ''}
            </span>
            <span>
              float {bdt(s.openingFloatBdt)} · cash {bdt(s.takings?.cashBdt ?? 0)} · other {bdt(s.takings?.otherBdt ?? 0)}
            </span>
            {s.closedAt ? (
              <Badge variant={s.varianceBdt === 0 ? 'success' : 'danger'}>
                {s.varianceBdt === 0 ? 'balanced' : `${(s.varianceBdt ?? 0) > 0 ? 'over' : 'short'} ${bdt(Math.abs(s.varianceBdt ?? 0))}`}
              </Badge>
            ) : (
              <Badge variant="yellow">open</Badge>
            )}
            {s.closeNote ? <span className="muted">· {s.closeNote}</span> : null}
          </div>
        ))}
      </div>
    </Card>
  );
}
