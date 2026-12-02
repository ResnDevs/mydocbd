import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';
import { getSession } from '../lib/session';

type Invoice = {
  id: string;
  number: string;
  status: string;
  subtotalBdt?: number;
  discountBdt?: number;
  totalBdt: number;
  paidBdt: number;
  creditedBdt: number;
  dueBdt: number;
  createdAt: string;
  patient: { name: string; phone: string } | null;
  creditNotes: Array<{ id: string; number: string; amountBdt: number; reason: string; refunded: boolean; status: 'approved' | 'pending' | 'rejected'; refundMethod: string | null; issuedById: string; issuedByName: string; decidedByName: string | null; decisionNote: string | null }>;
};
type PatientOption = { id: string; name: string; phone: string };
type ServiceOption = { id: string; code: string; name: string; category: string; priceBdt: number };
type DraftLine = { key: number; serviceItemId: string; description: string; qty: string; unitPriceBdt: string };
const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'other'];
const bdt = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const STATUS: Record<string, 'success' | 'yellow' | 'muted' | 'blue'> = { paid: 'success', partly_paid: 'blue', issued: 'yellow', void: 'muted', draft: 'muted' };

/**
 * Patient invoices: create an invoice (with optional discount), take a
 * payment, or credit part of a bill. A credit that leaves the patient paid
 * beyond the new total refunds the difference in the same step, and the server
 * asks for the refund method and permission then.
 *
 * Above the clinic's approval threshold a credit waits: it is shown here as
 * pending, and someone other than whoever asked approves or rejects it.
 */
export function InvoicesCard() {
  const { can } = useMyPermissions();
  // Only to hide the decision buttons on one's own request; the server refuses it regardless.
  const myUserId = getSession()?.user.id;
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'due' | 'all'>('due');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [discount, setDiscount] = useState('');
  const [note, setNote] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([{ key: 1, serviceItemId: '', description: '', qty: '1', unitPriceBdt: '' }]);
  const [nextLineKey, setNextLineKey] = useState(2);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pay, setPay] = useState({ amount: '', method: 'cash' });
  const [cn, setCn] = useState({ amount: '', reason: '', refundMethod: 'cash' });
  const list = useQuery({
    queryKey: ['invoices', filter],
    queryFn: () => apiFetch<Invoice[]>(`/invoices?status=${filter}`),
    enabled: can('invoice:read'),
  });
  const patients = useQuery({
    queryKey: ['invoices-patients'],
    queryFn: async () => {
      const res = await apiFetch<{ items?: PatientOption[] } | PatientOption[]>('/patients?limit=200');
      return Array.isArray(res) ? res : (res.items ?? []);
    },
    enabled: creating && can('invoice:create'),
  });
  const services = useQuery({
    queryKey: ['invoices-services'],
    queryFn: () => apiFetch<ServiceOption[]>('/billing/services'),
    enabled: creating && can('invoice:create') && can('pricelist:read'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['invoices'] });
    void qc.invalidateQueries({ queryKey: ['cashier'] });
  };
  const validLines = draftLines
    .map((l) => ({
      description: l.description.trim(),
      qty: Math.max(1, Math.floor(Number(l.qty) || 1)),
      unitPriceBdt: Math.max(0, Math.floor(Number(l.unitPriceBdt) || 0)),
      ...(l.serviceItemId ? { serviceItemId: l.serviceItemId } : {}),
    }))
    .filter((l) => l.description.length > 0);
  const subtotalBdt = validLines.reduce((sum, l) => sum + l.qty * l.unitPriceBdt, 0);
  const discountBdt = Math.max(0, Math.floor(Number(discount) || 0));
  const clampedDiscount = Math.min(discountBdt, subtotalBdt);
  const netTotalBdt = Math.max(0, subtotalBdt - clampedDiscount);
  const discountPct = subtotalBdt > 0 ? Math.round((clampedDiscount / subtotalBdt) * 100) : 0;

  const createInvoice = useMutation({
    mutationFn: () =>
      apiFetch<Invoice>('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          discountBdt,
          ...(note.trim() ? { note: note.trim() } : {}),
          lines: validLines,
        }),
      }),
    onSuccess: (created) => {
      showToast(`Invoice ${created.number} created (${bdt(created.totalBdt)})`);
      setCreating(false);
      setPatientId('');
      setDiscount('');
      setNote('');
      setDraftLines([{ key: 1, serviceItemId: '', description: '', qty: '1', unitPriceBdt: '' }]);
      setNextLineKey(2);
      setCreateError(null);
      refresh();
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : 'Could not create the invoice';
      setCreateError(msg);
      showToast(msg);
    },
  });
  const payment = useMutation({
    mutationFn: (id: string) => apiFetch(`/invoices/${id}/payments`, { method: 'POST', body: JSON.stringify({ amountBdt: Number(pay.amount), method: pay.method }) }),
    onSuccess: () => {
      showToast('Payment taken');
      setPay({ amount: '', method: 'cash' });
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not take the payment'),
  });
  const credit = useMutation({
    mutationFn: ({ inv, refund }: { inv: Invoice; refund: number }) =>
      apiFetch<{ creditNote: { number: string }; refundedBdt: number; pending: boolean }>(`/invoices/${inv.id}/credit-notes`, {
        method: 'POST',
        body: JSON.stringify({ amountBdt: Number(cn.amount), reason: cn.reason.trim(), ...(refund > 0 && { refundMethod: cn.refundMethod }) }),
      }),
    onSuccess: (r) => {
      showToast(
        r.pending
          ? `${r.creditNote.number} is above the clinic's approval limit: it waits for someone else to approve it`
          : r.refundedBdt
            ? `${r.creditNote.number} issued · ${bdt(r.refundedBdt)} refunded`
            : `${r.creditNote.number} issued`,
      );
      setCn({ amount: '', reason: '', refundMethod: 'cash' });
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not issue the credit note'),
  });
  const decide = useMutation({
    mutationFn: ({ inv, noteId, step, note, refundMethod }: { inv: Invoice; noteId: string; step: 'approve' | 'reject'; note?: string; refundMethod?: string }) =>
      apiFetch<{ refundedBdt?: number }>(`/invoices/${inv.id}/credit-notes/${noteId}/${step}`, {
        method: 'POST',
        body: JSON.stringify(step === 'reject' ? { note } : refundMethod ? { refundMethod } : {}),
      }),
    onSuccess: (r, v) => {
      showToast(v.step === 'reject' ? 'Credit rejected; the bill is unchanged' : r.refundedBdt ? `Credit approved · ${bdt(r.refundedBdt)} refunded` : 'Credit approved');
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not decide the credit'),
  });
  if (!can('invoice:read')) return null;
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3>Invoices</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {can('invoice:create') ? (
            <button
              type="button"
              className={`btn btn-sm ${creating ? 'btn-ghost' : 'btn-primary'}`}
              onClick={() => {
                setCreating((v) => !v);
                setCreateError(null);
              }}
            >
              {creating ? 'Cancel' : '+ New invoice'}
            </button>
          ) : null}
          <select className="input" style={{ width: 140 }} value={filter} onChange={(e) => setFilter(e.target.value as 'due' | 'all')}>
            <option value="due">With money due</option>
            <option value="all">All recent</option>
          </select>
        </div>
      </div>
      {creating && can('invoice:create') ? (
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)', display: 'grid', gap: 10, fontSize: 13 }}>
          {createError ? (
            <div className="banner banner-warn" role="alert" style={{ margin: 0 }}>
              {createError}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="input"
              aria-label="Patient"
              style={{ flex: '1 1 220px' }}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
            >
              <option value="">Select patient…</option>
              {(patients.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.phone})
                </option>
              ))}
            </select>
            <input
              className="input"
              aria-label="Invoice note"
              style={{ flex: '1 1 200px' }}
              placeholder="Note (optional)"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {draftLines.map((line) => (
            <div key={line.key} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {(services.data ?? []).length > 0 ? (
                <select
                  className="input"
                  aria-label="Price list service"
                  style={{ flex: '0 1 180px' }}
                  value={line.serviceItemId}
                  onChange={(e) => {
                    const svc = (services.data ?? []).find((s) => s.id === e.target.value);
                    setDraftLines((rows) =>
                      rows.map((r) =>
                        r.key === line.key
                          ? {
                              ...r,
                              serviceItemId: e.target.value,
                              description: svc ? svc.name : r.description,
                              unitPriceBdt: svc ? String(svc.priceBdt) : r.unitPriceBdt,
                            }
                          : r,
                      ),
                    );
                  }}
                >
                  <option value="">Custom line…</option>
                  {(services.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({bdt(s.priceBdt)})
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                className="input"
                aria-label="Line description"
                style={{ flex: '1 1 180px' }}
                placeholder="Description (e.g. Consultation)"
                maxLength={160}
                value={line.description}
                onChange={(e) => setDraftLines((rows) => rows.map((r) => (r.key === line.key ? { ...r, description: e.target.value } : r)))}
              />
              <input
                className="input"
                aria-label="Quantity"
                type="number"
                min={1}
                max={999}
                style={{ width: 72 }}
                value={line.qty}
                onChange={(e) => setDraftLines((rows) => rows.map((r) => (r.key === line.key ? { ...r, qty: e.target.value } : r)))}
              />
              <input
                className="input"
                aria-label="Unit price in BDT"
                type="number"
                min={0}
                style={{ width: 110 }}
                placeholder="Price ৳"
                value={line.unitPriceBdt}
                onChange={(e) => setDraftLines((rows) => rows.map((r) => (r.key === line.key ? { ...r, unitPriceBdt: e.target.value } : r)))}
              />
              {draftLines.length > 1 ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setDraftLines((rows) => rows.filter((r) => r.key !== line.key))}
                >
                  Remove
                </button>
              ) : null}
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDraftLines((rows) => [...rows, { key: nextLineKey, serviceItemId: '', description: '', qty: '1', unitPriceBdt: '' }]);
                  setNextLineKey((k) => k + 1);
                }}
              >
                + Add line
              </button>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className="muted">Discount ৳</span>
                <input
                  className="input"
                  aria-label="Discount in BDT"
                  type="number"
                  min={0}
                  style={{ width: 110 }}
                  placeholder="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="muted">
                Subtotal {bdt(subtotalBdt)}
                {clampedDiscount > 0 ? ` · Discount ${bdt(clampedDiscount)} (${discountPct}%)` : ''} · <strong>Total {bdt(netTotalBdt)}</strong>
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!patientId || validLines.length === 0 || createInvoice.isPending}
                onClick={() => {
                  setCreateError(null);
                  createInvoice.mutate();
                }}
              >
                Create invoice
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div style={{ display: 'grid', gap: 8, fontSize: 13, padding: '0 16px 16px' }}>
        {list.data && !list.data.length ? <span className="muted">No invoices</span> : null}
        {(list.data ?? []).map((inv) => {
          const amount = Number(cn.amount) || 0;
          const refund = Math.max(0, inv.paidBdt - (inv.totalBdt - amount));
          return (
            <div key={inv.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8, display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong>{inv.number}</strong>
                <Badge variant={STATUS[inv.status] ?? 'muted'}>{inv.status.replace('_', ' ')}</Badge>
                <span>{inv.patient?.name ?? ''}</span>
                <span className="muted">
                  total {bdt(inv.totalBdt)}
                  {inv.creditedBdt ? ` (after ${bdt(inv.creditedBdt)} credited)` : ''} · paid {bdt(inv.paidBdt)} · due {bdt(inv.dueBdt)}
                </span>
                {inv.status !== 'void' && inv.status !== 'draft' ? (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setOpen((o) => (o === inv.id ? null : inv.id))}>
                    {open === inv.id ? 'Close' : 'Open'}
                  </button>
                ) : null}
              </div>
              {inv.creditNotes.map((c) => {
                // What approving would refund, on the invoice as it is now.
                const wouldRefund = Math.max(0, inv.paidBdt - (inv.totalBdt - c.amountBdt));
                const mine = myUserId !== undefined && c.issuedById === myUserId;
                return (
                  <div key={c.id} style={{ fontSize: 12, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="muted">
                      {c.number} · {bdt(c.amountBdt)} off · {c.reason} · asked by {c.issuedByName}
                      {c.refunded ? ' · refunded' : ''}
                      {c.status === 'rejected' ? ` · rejected by ${c.decidedByName ?? 'someone'}${c.decisionNote ? `: ${c.decisionNote}` : ''}` : ''}
                    </span>
                    {c.status === 'pending' ? <Badge variant="yellow">waiting for approval</Badge> : c.status === 'rejected' ? <Badge variant="muted">rejected</Badge> : null}
                    {c.status === 'pending' && can('invoice:void') && !mine ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          disabled={decide.isPending || (wouldRefund > 0 && !can('payment:refund'))}
                          title={wouldRefund > 0 && !can('payment:refund') ? 'This credit returns money: it needs someone who may refund' : undefined}
                          onClick={() => {
                            const method = wouldRefund > 0 ? (c.refundMethod ?? window.prompt(`Approving refunds ${bdt(wouldRefund)}. How? (${METHODS.join(', ')})`, 'cash') ?? '') : '';
                            if (wouldRefund > 0 && !METHODS.includes(method)) return;
                            if (window.confirm(`Approve ${c.number}: ${bdt(c.amountBdt)} off ${inv.number}${wouldRefund ? `, refunding ${bdt(wouldRefund)} by ${method}` : ''}?`)) {
                              decide.mutate({ inv, noteId: c.id, step: 'approve', refundMethod: method || undefined });
                            }
                          }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={decide.isPending}
                          onClick={() => {
                            const why = window.prompt(`Why is ${c.number} rejected?`);
                            if (why && why.trim().length >= 3) decide.mutate({ inv, noteId: c.id, step: 'reject', note: why.trim() });
                          }}
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                    {c.status === 'pending' && mine ? <span className="muted">· someone else decides it</span> : null}
                  </div>
                );
              })}
              {open === inv.id ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {can('payment:record') && inv.dueBdt > 0 ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input className="input" style={{ width: 120 }} type="number" min={1} max={inv.dueBdt} placeholder={`up to ${inv.dueBdt}`} value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} />
                      <select className="input" style={{ width: 110 }} value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                        {METHODS.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                      <button type="button" className="btn btn-primary btn-sm" disabled={!pay.amount || payment.isPending} onClick={() => payment.mutate(inv.id)}>
                        Take payment
                      </button>
                    </div>
                  ) : null}
                  {can('invoice:void') && inv.totalBdt > 0 ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input className="input" style={{ width: 120 }} type="number" min={1} max={inv.totalBdt} placeholder="credit ৳" value={cn.amount} onChange={(e) => setCn((c) => ({ ...c, amount: e.target.value }))} />
                      <input className="input" style={{ flex: '1 1 200px' }} placeholder="Why the bill is reduced" value={cn.reason} onChange={(e) => setCn((c) => ({ ...c, reason: e.target.value }))} />
                      {refund > 0 ? (
                        <>
                          <span className="muted">refunds {bdt(refund)} by</span>
                          <select className="input" style={{ width: 110 }} value={cn.refundMethod} onChange={(e) => setCn((c) => ({ ...c, refundMethod: e.target.value }))}>
                            {METHODS.map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </select>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        disabled={!amount || cn.reason.trim().length < 3 || credit.isPending}
                        onClick={() => {
                          if (window.confirm(`Issue a credit note of ${bdt(amount)} on ${inv.number}${refund ? ` and refund ${bdt(refund)}` : ''}?`)) credit.mutate({ inv, refund });
                        }}
                      >
                        Issue credit note
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
