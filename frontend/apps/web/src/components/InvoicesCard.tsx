import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';

type Invoice = {
  id: string;
  number: string;
  status: string;
  totalBdt: number;
  paidBdt: number;
  creditedBdt: number;
  dueBdt: number;
  createdAt: string;
  patient: { name: string; phone: string } | null;
  creditNotes: Array<{ id: string; number: string; amountBdt: number; reason: string; refunded: boolean; issuedByName: string }>;
};
const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'other'];
const bdt = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const STATUS: Record<string, 'success' | 'yellow' | 'muted' | 'blue'> = { paid: 'success', partly_paid: 'blue', issued: 'yellow', void: 'muted', draft: 'muted' };

/**
 * Patient invoices: take a payment, or credit part of a bill. A credit that
 * leaves the patient paid beyond the new total refunds the difference in the
 * same step, and the server asks for the refund method and permission then.
 */
export function InvoicesCard() {
  const { can } = useMyPermissions();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'due' | 'all'>('due');
  const [open, setOpen] = useState<string | null>(null);
  const [pay, setPay] = useState({ amount: '', method: 'cash' });
  const [cn, setCn] = useState({ amount: '', reason: '', refundMethod: 'cash' });
  const list = useQuery({
    queryKey: ['invoices', filter],
    queryFn: () => apiFetch<Invoice[]>(`/invoices?status=${filter}`),
    enabled: can('invoice:read'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['invoices'] });
    void qc.invalidateQueries({ queryKey: ['cashier'] });
  };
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
      apiFetch<{ creditNote: { number: string }; refundedBdt: number }>(`/invoices/${inv.id}/credit-notes`, {
        method: 'POST',
        body: JSON.stringify({ amountBdt: Number(cn.amount), reason: cn.reason.trim(), ...(refund > 0 && { refundMethod: cn.refundMethod }) }),
      }),
    onSuccess: (r) => {
      showToast(r.refundedBdt ? `${r.creditNote.number} issued · ${bdt(r.refundedBdt)} refunded` : `${r.creditNote.number} issued`);
      setCn({ amount: '', reason: '', refundMethod: 'cash' });
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not issue the credit note'),
  });
  if (!can('invoice:read')) return null;
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Invoices</h3>
        <select className="input" style={{ width: 140 }} value={filter} onChange={(e) => setFilter(e.target.value as 'due' | 'all')}>
          <option value="due">With money due</option>
          <option value="all">All recent</option>
        </select>
      </div>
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
              {inv.creditNotes.map((c) => (
                <div key={c.id} className="muted" style={{ fontSize: 12 }}>
                  {c.number} · {bdt(c.amountBdt)} off · {c.reason} · {c.issuedByName}
                  {c.refunded ? ' · refunded' : ''}
                </div>
              ))}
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
