import { MyLoansAndShifts } from '../../components/HrExtras';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { apiFetch } from '../../lib/api';
import { TaxCertificate } from '../../components/TaxCertificate';

type Leave = { id: string; kind: string; fromDate: string; toDate: string; days: number; reason: string; status: string; decidedByName: string | null; decisionNote: string | null };
type Payslip = { period: string; grossBdt: number; unpaidDays: number; deductionBdt: number; pfBdt: number; taxBdt: number; loanBdt?: number; netBdt: number };

const KINDS: Array<[string, string]> = [
  ['casual', 'Casual'],
  ['sick', 'Sick'],
  ['earned', 'Earned'],
  ['maternity', 'Maternity'],
  ['unpaid', 'Unpaid'],
];
const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const todayIso = () => new Date().toLocaleDateString('en-CA');

function Frame({ portal, children }: { portal: 'doctor' | 'desk' | 'admin'; children: ReactNode }) {
  if (portal === 'doctor') return <DoctorPortal activePage="my-hr" title="Leave & pay">{children}</DoctorPortal>;
  if (portal === 'admin') return <AdminPortal activePage="my-hr" title="Leave & pay">{children}</AdminPortal>;
  return <AssistantPortal activePage="my-hr" title="Leave & pay">{children}</AssistantPortal>;
}

/**
 * A staff member's own leave and payslips. Both read the caller's employee
 * record from the session on the server; there is no employee id to change.
 */
export default function MyHrPage({ portal }: { portal: 'doctor' | 'desk' | 'admin' }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const leave = useQuery({ queryKey: ['my-leave'], queryFn: () => apiFetch<{ linked: boolean; requests: Leave[] }>('/me/leave') });
  const linked = leave.data?.linked === true;
  const pay = useQuery({ queryKey: ['my-payslips'], queryFn: () => apiFetch<{ linked: boolean; payslips: Payslip[] }>('/me/payslips'), enabled: linked });
  const balance = useQuery({ queryKey: ['my-leave-balance'], queryFn: () => apiFetch<{ year: number; balances: Array<{ kind: string; allowed: number; taken: number; pending: number; remaining: number }> }>('/me/leave-balance'), enabled: linked });
  const [kind, setKind] = useState('casual');
  const [fromDate, setFrom] = useState(todayIso());
  const [toDate, setTo] = useState(todayIso());
  const [reason, setReason] = useState('');

  const request = useMutation({
    mutationFn: () => apiFetch('/me/leave', { method: 'POST', body: JSON.stringify({ kind, fromDate, toDate, reason: reason.trim() }) }),
    onSuccess: () => {
      showToast('Leave requested');
      setReason('');
      void qc.invalidateQueries({ queryKey: ['my-leave'] });
      void qc.invalidateQueries({ queryKey: ['my-leave-balance'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not request leave'),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => apiFetch(`/me/leave/${id}/cancel`, { method: 'POST', body: '{}' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-leave'] });
      void qc.invalidateQueries({ queryKey: ['my-leave-balance'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not withdraw the request'),
  });

  return (
    <Frame portal={portal}>
      <PageHeader title="Leave & pay" subtitle="Your own leave requests and payslips" />
      {leave.isLoading ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            Loading…
          </p>
        </Card>
      ) : !linked ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            Your account is not linked to an employee record yet. Ask HR to link it.
          </p>
        </Card>
      ) : (
        <>
          <Card style={{ marginBottom: 16 }}>
            <div className="card-h">
              <h3>Leave left in {balance.data?.year ?? ''}</h3>
            </div>
            <div style={{ padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(balance.data?.balances ?? []).map((b) => (
                <div key={b.kind} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, minWidth: 110 }}>
                  <div className="muted" style={{ textTransform: 'capitalize' }}>{b.kind}</div>
                  <strong>{b.remaining}</strong> <span className="muted">of {b.allowed}</span>
                  {b.pending ? <div className="muted" style={{ fontSize: 12 }}>{b.pending} pending</div> : null}
                </div>
              ))}
            </div>
          </Card>
          <Card style={{ marginBottom: 16 }}>
            <div className="card-h">
              <h3>Request leave</h3>
            </div>
            <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
              <div className="auth-field" style={{ width: 140 }}>
                <label>Kind</label>
                <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
                  {KINDS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="auth-field" style={{ width: 160 }}>
                <label>From</label>
                <input className="input" type="date" value={fromDate} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="auth-field" style={{ width: 160 }}>
                <label>To</label>
                <input className="input" type="date" value={toDate} min={fromDate} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="auth-field" style={{ flex: '1 1 220px' }}>
                <label>Reason</label>
                <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <button type="button" className="btn btn-primary" disabled={reason.trim().length < 3 || toDate < fromDate || request.isPending} onClick={() => request.mutate()}>
                Request
              </button>
            </div>
          </Card>
          <Card style={{ marginBottom: 16 }}>
            <div className="card-h">
              <h3>My requests</h3>
            </div>
            <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
              {leave.data && leave.data.requests.length === 0 ? <span className="muted">No leave requested</span> : null}
              {(leave.data?.requests ?? []).map((l) => (
                <div key={l.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    {l.kind} · {l.fromDate}
                    {l.toDate !== l.fromDate ? ` to ${l.toDate}` : ''} · {l.days} day{l.days === 1 ? '' : 's'} <span className="muted">· {l.reason}</span>
                  </span>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Badge variant={l.status === 'approved' ? 'success' : l.status === 'pending' ? 'yellow' : 'muted'}>
                      {l.status}
                      {l.decidedByName ? ` by ${l.decidedByName}` : ''}
                    </Badge>
                    {l.status === 'pending' ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(l.id)}>
                        Withdraw
                      </button>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <MyLoansAndShifts />
          <div style={{ marginBottom: 16 }}>
            <TaxCertificate path="/me/tax-certificate" />
          </div>
          <Card>
            <div className="card-h">
              <h3>Payslips</h3>
            </div>
            <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
              {pay.data && pay.data.payslips.length === 0 ? <span className="muted">No approved payroll yet</span> : null}
              {(pay.data?.payslips ?? []).map((p) => (
                <div key={p.period} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 110px', gap: 8 }}>
                  <strong>{p.period}</strong>
                  <span className="muted">
                    Gross {taka(p.grossBdt)}
                    {p.deductionBdt ? ` · ${p.unpaidDays} unpaid day${p.unpaidDays === 1 ? '' : 's'}, −${taka(p.deductionBdt)}` : ''}
                    {p.pfBdt ? ` · PF −${taka(p.pfBdt)}` : ''}
                    {p.taxBdt ? ` · tax −${taka(p.taxBdt)}` : ''}
                    {p.loanBdt ? ` · loan −${taka(p.loanBdt)}` : ''}
                  </span>
                  <strong style={{ textAlign: 'right' }}>{taka(p.netBdt)}</strong>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </Frame>
  );
}
