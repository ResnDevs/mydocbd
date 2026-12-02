import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';

const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const fail = (showToast: (m: string) => void, fallback: string) => (e: unknown) => showToast(e instanceof Error ? e.message : fallback);
type Staff = { id: string; name: string; designation: string; active: boolean };
const useStaff = () => useQuery({ queryKey: ['hr', 'employees'], queryFn: async () => (await apiFetch<{ employees: Staff[] }>('/hr/employees')).employees });

type Loan = {
  id: string;
  employee: { id: string; name: string; designation: string };
  kind: 'loan' | 'advance';
  principalBdt: number;
  instalmentBdt: number;
  repaidBdt: number;
  outstandingBdt: number;
  reason: string;
  status: 'requested' | 'active' | 'repaid' | 'rejected';
  payoutMethod: string;
  requestedByName: string;
  decidedByName: string | null;
  decisionNote: string | null;
};
const LOAN_BADGE = { requested: 'yellow', active: 'blue', repaid: 'success', rejected: 'muted' } as const;

/**
 * Staff loans and advances. HR records one; someone else who approves payroll
 * pays it out, and each approved payroll after takes an instalment back, never
 * more than the pay left.
 */
export function LoansTab({ canRecord, canApprove }: { canRecord: boolean; canApprove: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const staff = useStaff();
  const loans = useQuery({ queryKey: ['hr', 'loans'], queryFn: async () => (await apiFetch<{ loans: Loan[] }>('/hr/loans')).loans });
  const [form, setForm] = useState({ employeeId: '', kind: 'loan', principal: '', instalment: '', reason: '', payoutMethod: 'cash' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const refresh = () => void qc.invalidateQueries({ queryKey: ['hr', 'loans'] });
  const record = useMutation({
    mutationFn: () =>
      apiFetch('/hr/loans', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: form.employeeId,
          kind: form.kind,
          principalBdt: Number(form.principal),
          ...(form.kind === 'loan' ? { instalmentBdt: Number(form.instalment) } : {}),
          reason: form.reason.trim(),
          payoutMethod: form.payoutMethod,
        }),
      }),
    onSuccess: () => {
      showToast('Recorded — someone else approves and pays it out');
      setForm({ employeeId: '', kind: 'loan', principal: '', instalment: '', reason: '', payoutMethod: 'cash' });
      refresh();
    },
    onError: fail(showToast, 'Could not record the loan'),
  });
  const decide = useMutation({
    mutationFn: ({ id, step, note }: { id: string; step: 'approve' | 'reject'; note?: string }) => apiFetch(`/hr/loans/${id}/${step}`, { method: 'POST', body: JSON.stringify(note ? { note } : {}) }),
    onSuccess: (_r, v) => {
      showToast(v.step === 'approve' ? 'Approved and paid out — posted to the ledger' : 'Rejected');
      refresh();
    },
    onError: fail(showToast, 'Could not decide the loan'),
  });
  const ready = form.employeeId && Number(form.principal) > 0 && (form.kind === 'advance' || (Number(form.instalment) > 0 && Number(form.instalment) <= Number(form.principal))) && form.reason.trim().length >= 3;

  return (
    <Card>
      <div className="card-h">
        <h3>Loans and advances</h3>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 10, fontSize: 13 }}>
        {canRecord ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input" style={{ flex: '1 1 180px' }} aria-label="Employee" value={form.employeeId} onChange={set('employeeId')}>
              <option value="">Employee…</option>
              {(staff.data ?? []).filter((e) => e.active).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.designation}
                </option>
              ))}
            </select>
            <select className="input" style={{ width: 120 }} aria-label="Kind" value={form.kind} onChange={set('kind')}>
              <option value="loan">Loan</option>
              <option value="advance">Advance</option>
            </select>
            <input className="input" style={{ width: 110 }} type="number" min={1} placeholder="Amount ৳" aria-label="Amount" value={form.principal} onChange={set('principal')} />
            {form.kind === 'loan' ? <input className="input" style={{ width: 130 }} type="number" min={1} placeholder="Per month ৳" aria-label="Monthly instalment" value={form.instalment} onChange={set('instalment')} /> : <span className="muted">repaid from the next pay</span>}
            <select className="input" style={{ width: 110 }} aria-label="Paid out by" value={form.payoutMethod} onChange={set('payoutMethod')}>
              {['cash', 'bank', 'bkash', 'nagad'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <input className="input" style={{ flex: '1 1 180px' }} placeholder="Reason" aria-label="Reason" maxLength={300} value={form.reason} onChange={set('reason')} />
            <button type="button" className="btn btn-primary btn-sm" disabled={!ready || record.isPending} onClick={() => record.mutate()}>
              Record
            </button>
          </div>
        ) : null}
        {loans.data && !loans.data.length ? <span className="muted">No loans or advances</span> : null}
        {(loans.data ?? []).map((l) => (
          <div key={l.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong>{l.employee.name}</strong>
            <Badge variant={LOAN_BADGE[l.status]}>{l.status}</Badge>
            <span className="muted">
              {l.kind} of {taka(l.principalBdt)} · {taka(l.instalmentBdt)}/month · {taka(l.outstandingBdt)} outstanding · {l.reason} · recorded by {l.requestedByName}
              {l.decidedByName ? ` · ${l.status === 'rejected' ? 'rejected' : 'approved'} by ${l.decidedByName}` : ''}
              {l.decisionNote ? `: ${l.decisionNote}` : ''}
            </span>
            {l.status === 'requested' && canApprove ? (
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  disabled={decide.isPending}
                  onClick={() => {
                    if (window.confirm(`Approve and pay out ${taka(l.principalBdt)} to ${l.employee.name} by ${l.payoutMethod}?`)) decide.mutate({ id: l.id, step: 'approve' });
                  }}
                >
                  Approve &amp; pay out
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={decide.isPending}
                  onClick={() => {
                    const note = window.prompt('Why is it rejected?');
                    if (note && note.trim().length >= 3) decide.mutate({ id: l.id, step: 'reject', note: note.trim() });
                  }}
                >
                  Reject
                </button>
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

type GratuityRow = {
  id: string;
  name: string;
  designation: string;
  joinedAt: string;
  active: boolean;
  provisionBdt: number;
  earnedTodayBdt: number;
  completedYears: number;
  owedIfLeftTodayBdt: number;
  settlement: { leftOn: string; owedBdt: number; providedBdt: number; settledByName: string } | null;
};
type Rules = { daysPerYear: number; longServiceYears: number; longServiceDaysPerYear: number; minYears: number };

/**
 * Gratuity: what each employee has earned, what the books provide for it, and
 * what they would be paid if they left today. Settled once, on leaving.
 */
export function GratuityTab({ canAdminister, canSettle }: { canAdminister: boolean; canSettle: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const data = useQuery({ queryKey: ['hr', 'gratuity'], queryFn: () => apiFetch<{ policy: Rules; employees: GratuityRow[] }>('/hr/gratuity') });
  const [rules, setRules] = useState<Record<keyof Rules, string> | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['hr'] });
  const savePolicy = useMutation({
    mutationFn: (r: Record<keyof Rules, string>) => apiFetch('/hr/gratuity-policy', { method: 'PUT', body: JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]))) }),
    onSuccess: () => {
      showToast('Gratuity rules saved');
      setRules(null);
      refresh();
    },
    onError: fail(showToast, 'Could not save the rules'),
  });
  const settle = useMutation({
    mutationFn: ({ id, leftOn, payoutMethod }: { id: string; leftOn: string; payoutMethod: string }) => apiFetch(`/hr/employees/${id}/gratuity/settle`, { method: 'POST', body: JSON.stringify({ leftOn, payoutMethod }) }),
    onSuccess: () => {
      showToast('Gratuity settled and posted; the employee is now inactive');
      refresh();
    },
    onError: fail(showToast, 'Could not settle'),
  });
  const p = data.data?.policy;
  const total = (data.data?.employees ?? []).reduce((t, e) => t + e.provisionBdt, 0);

  return (
    <Card>
      <div className="card-h">
        <h3>Gratuity</h3>
        <Badge>provision {taka(total)}</Badge>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 10, fontSize: 13 }}>
        {p ? (
          <p className="muted" style={{ margin: 0 }}>
            {p.daysPerYear} days' basic per completed year, {p.longServiceDaysPerYear} days per year once service exceeds {p.longServiceYears} years, nothing before {p.minYears} completed
            year{p.minYears === 1 ? '' : 's'}. Accrued at each approved payroll. ⚠️ These follow one reading of the Labour Act 2006 §2(10); have an accountant confirm them.
            {canAdminister && !rules ? (
              <>
                {' '}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRules({ daysPerYear: String(p.daysPerYear), longServiceYears: String(p.longServiceYears), longServiceDaysPerYear: String(p.longServiceDaysPerYear), minYears: String(p.minYears) })}>
                  Change
                </button>
              </>
            ) : null}
          </p>
        ) : null}
        {rules ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {(
              [
                ['daysPerYear', 'Days per year'],
                ['longServiceYears', 'Long service after (years)'],
                ['longServiceDaysPerYear', 'Days per year, long service'],
                ['minYears', 'Minimum years'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} style={{ display: 'grid', gap: 2 }}>
                <span className="muted">{label}</span>
                <input className="input" style={{ width: 110 }} type="number" min={0} value={rules[k]} onChange={(e) => setRules({ ...rules, [k]: e.target.value })} />
              </label>
            ))}
            <button type="button" className="btn btn-primary btn-sm" disabled={savePolicy.isPending} onClick={() => savePolicy.mutate(rules)}>
              Save
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRules(null)}>
              Cancel
            </button>
          </div>
        ) : null}
        <div style={{ overflowX: 'auto' }}>
          <table className="cc-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Joined</th>
                <th>Years</th>
                <th>Provision</th>
                <th>If they left today</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data.data?.employees ?? []).map((e) => (
                <tr key={e.id}>
                  <td>
                    {e.name}
                    <div className="muted">{e.designation}</div>
                  </td>
                  <td>{e.joinedAt}</td>
                  <td>{e.completedYears}</td>
                  <td>{e.settlement ? '—' : taka(e.provisionBdt)}</td>
                  <td>{e.settlement ? `settled ${taka(e.settlement.owedBdt)} on ${e.settlement.leftOn}` : taka(e.owedIfLeftTodayBdt)}</td>
                  <td>
                    {!e.settlement && canSettle ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={settle.isPending}
                        onClick={() => {
                          const leftOn = window.prompt(`Last working day for ${e.name} (YYYY-MM-DD)`, new Date().toISOString().slice(0, 10));
                          if (!leftOn || !/^\d{4}-\d{2}-\d{2}$/.test(leftOn)) return;
                          const payoutMethod = window.prompt('Paid by (cash, bank, bkash, nagad)', 'bank') ?? '';
                          if (!['cash', 'bank', 'bkash', 'nagad'].includes(payoutMethod)) return;
                          if (window.confirm(`Settle ${e.name}'s gratuity as of ${leftOn} and mark them as having left?`)) settle.mutate({ id: e.id, leftOn, payoutMethod });
                        }}
                      >
                        Settle on leaving
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

type Shift = { id: string; employee: { id: string; name: string; designation: string }; ward: { id: string; name: string } | null; date: string; shift: 'morning' | 'evening' | 'night'; note: string | null; onLeave: boolean };
const SHIFTS = ['morning', 'evening', 'night'] as const;
const HOURS = { morning: '08–14', evening: '14–20', night: '20–08' } as const;
const addDays = (ymd: string, n: number) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** Monday of the week the date falls in. */
const weekOf = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * A week of shifts, day by day. Never a third shift in a row for anyone, and
 * never on a day of approved leave; leave approved after a shift was set is
 * shown on it, for whoever has to cover.
 */
export function RosterTab({ canWrite }: { canWrite: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const staff = useStaff();
  const wards = useQuery({ queryKey: ['hr', 'wards'], queryFn: async () => apiFetch<Array<{ id: string; name: string; active: boolean }>>('/org/hospital/wards'), enabled: canWrite });
  const [week, setWeek] = useState(() => weekOf(new Date().toISOString().slice(0, 10)));
  const [form, setForm] = useState({ employeeId: '', date: week, shift: 'morning', wardId: '' });
  const to = addDays(week, 6);
  const list = useQuery({ queryKey: ['hr', 'roster', week], queryFn: async () => (await apiFetch<{ shifts: Shift[] }>(`/hr/roster?from=${week}&to=${to}`)).shifts });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['hr', 'roster'] });
  const add = useMutation({
    mutationFn: () => apiFetch('/hr/roster', { method: 'POST', body: JSON.stringify({ employeeId: form.employeeId, date: form.date, shift: form.shift, ...(form.wardId ? { wardId: form.wardId } : {}) }) }),
    onSuccess: () => {
      showToast('Added to the roster');
      refresh();
    },
    onError: fail(showToast, 'Could not add the shift'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/hr/roster/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
    onError: fail(showToast, 'Could not remove the shift'),
  });
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card>
      <div className="card-h" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3>Shift roster</h3>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>
            ‹
          </button>
          <span className="muted" style={{ fontSize: 13 }}>
            {week} to {to}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>
            ›
          </button>
        </span>
      </div>
      <div style={{ padding: '0 16px 16px', display: 'grid', gap: 10, fontSize: 13 }}>
        {canWrite ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input" style={{ flex: '1 1 180px' }} aria-label="Employee" value={form.employeeId} onChange={set('employeeId')}>
              <option value="">Employee…</option>
              {(staff.data ?? []).filter((e) => e.active).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.designation}
                </option>
              ))}
            </select>
            <input className="input" style={{ width: 160 }} type="date" aria-label="Date" value={form.date} onChange={set('date')} />
            <select className="input" style={{ width: 150 }} aria-label="Shift" value={form.shift} onChange={set('shift')}>
              {SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {s} ({HOURS[s]})
                </option>
              ))}
            </select>
            <select className="input" style={{ width: 160 }} aria-label="Ward" value={form.wardId} onChange={set('wardId')}>
              <option value="">No ward</option>
              {(Array.isArray(wards.data) ? wards.data : []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-primary btn-sm" disabled={!form.employeeId || !form.date || add.isPending} onClick={() => add.mutate()}>
              Add shift
            </button>
          </div>
        ) : null}
        {days.map((d) => {
          const today = (list.data ?? []).filter((s) => s.date === d);
          return (
            <div key={d} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
              <strong>{new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</strong>
              {today.length === 0 ? <span className="muted"> · nobody rostered</span> : null}
              {SHIFTS.map((sh) =>
                today
                  .filter((s) => s.shift === sh)
                  .map((s) => (
                    <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', paddingLeft: 12 }}>
                      <span style={{ width: 120 }}>
                        {sh} <span className="muted">{HOURS[sh]}</span>
                      </span>
                      <span>{s.employee.name}</span>
                      {s.ward ? <span className="muted">· {s.ward.name}</span> : null}
                      {s.onLeave ? <Badge variant="orange">on leave — needs cover</Badge> : null}
                      {canWrite ? (
                        <button type="button" className="btn btn-ghost btn-sm" disabled={remove.isPending} onClick={() => remove.mutate(s.id)}>
                          Remove
                        </button>
                      ) : null}
                    </div>
                  )),
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** The caller's own loans (with self-service request) and the next four weeks of their shifts. */
export function MyLoansAndShifts() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const loans = useQuery({ queryKey: ['my-loans'], queryFn: () => apiFetch<{ linked: boolean; loans: Loan[] }>('/me/loans') });
  const shifts = useQuery({ queryKey: ['my-roster'], queryFn: () => apiFetch<{ linked: boolean; shifts: Shift[] }>('/me/roster') });
  const [requesting, setRequesting] = useState(false);
  const [form, setForm] = useState({ kind: 'loan' as 'loan' | 'advance', principal: '', instalment: '', reason: '', payoutMethod: 'cash' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const requestLoan = useMutation({
    mutationFn: () =>
      apiFetch('/me/loans', {
        method: 'POST',
        body: JSON.stringify({
          kind: form.kind,
          principalBdt: Number(form.principal),
          ...(form.kind === 'loan' ? { instalmentBdt: Number(form.instalment) } : {}),
          reason: form.reason.trim(),
          payoutMethod: form.payoutMethod,
        }),
      }),
    onSuccess: () => {
      showToast('Loan request submitted for approval');
      setRequesting(false);
      setForm({ kind: 'loan', principal: '', instalment: '', reason: '', payoutMethod: 'cash' });
      void qc.invalidateQueries({ queryKey: ['my-loans'] });
    },
    onError: fail(showToast, 'Could not submit loan request'),
  });

  const ready =
    Number(form.principal) > 0 &&
    (form.kind === 'advance' || (Number(form.instalment) > 0 && Number(form.instalment) <= Number(form.principal))) &&
    form.reason.trim().length >= 3;

  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>My shifts</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 4, fontSize: 13 }}>
          {shifts.data && shifts.data.shifts.length === 0 ? <span className="muted">No shifts rostered in the next four weeks</span> : null}
          {(shifts.data?.shifts ?? []).map((s) => (
            <div key={s.id}>
              <strong>{new Date(`${s.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</strong> · {s.shift} ({HOURS[s.shift]})
              {s.ward ? ` · ${s.ward.name}` : ''}
              {s.onLeave ? ' · you are on leave that day' : ''}
            </div>
          ))}
        </div>
      </Card>
      {loans.data?.linked ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h3>My loans and advances</h3>
            <button type="button" className={`btn btn-sm ${requesting ? 'btn-ghost' : 'btn-soft'}`} onClick={() => setRequesting((v) => !v)}>
              {requesting ? 'Cancel' : '+ Request loan / advance'}
            </button>
          </div>
          {requesting ? (
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
              <select className="input" style={{ width: 120 }} aria-label="Kind" value={form.kind} onChange={set('kind')}>
                <option value="loan">Loan</option>
                <option value="advance">Advance</option>
              </select>
              <input className="input" style={{ width: 110 }} type="number" min={1} placeholder="Amount ৳" aria-label="Amount" value={form.principal} onChange={set('principal')} />
              {form.kind === 'loan' ? (
                <input className="input" style={{ width: 130 }} type="number" min={1} placeholder="Per month ৳" aria-label="Monthly instalment" value={form.instalment} onChange={set('instalment')} />
              ) : (
                <span className="muted">repaid from the next pay</span>
              )}
              <select className="input" style={{ width: 110 }} aria-label="Paid out by" value={form.payoutMethod} onChange={set('payoutMethod')}>
                {['cash', 'bank', 'bkash', 'nagad'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <input className="input" style={{ flex: '1 1 180px' }} placeholder="Reason" aria-label="Reason" maxLength={300} value={form.reason} onChange={set('reason')} />
              <button type="button" className="btn btn-primary btn-sm" disabled={!ready || requestLoan.isPending} onClick={() => requestLoan.mutate()}>
                Submit request
              </button>
            </div>
          ) : null}
          <div style={{ padding: 12, display: 'grid', gap: 4, fontSize: 13 }}>
            {loans.data.loans.length === 0 ? <span className="muted">No loans or advances</span> : null}
            {loans.data.loans.map((l) => (
              <div key={l.id}>
                {l.kind} of {taka(l.principalBdt)} · <Badge variant={LOAN_BADGE[l.status]}>{l.status}</Badge> · {taka(l.outstandingBdt)} outstanding · {taka(l.instalmentBdt)} a month
                {l.decisionNote ? <span className="muted"> · {l.decisionNote}</span> : null}
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
