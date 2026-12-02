import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch, getApiToken } from '../../lib/api';
import { TaxCertificate } from '../../components/TaxCertificate';
import { useMyPermissions } from '../../hooks/roles';
import { GratuityTab, LoansTab, RosterTab } from '../../components/HrExtras';

type Employee = {
  id: string;
  name: string;
  designation: string;
  department: string | null;
  joinedAt: string;
  basicBdt: number;
  allowancesBdt: number;
  pfPercent: number;
  monthlyTaxBdt: number;
  taxCategory: TaxCategory;
  annualTaxRebateBdt: number;
  pay: { method: PayMethod; bankName: string | null; bankBranch: string | null; accountName: string | null; accountNumberEnding: string | null; routingNumber: string | null; walletNumber: string | null };
  active: boolean;
  account: { id: string; name: string; role: string } | null;
};
type PayMethod = 'bank' | 'bkash' | 'nagad' | 'cash';
type TaxCategory = 'general' | 'female_or_senior' | 'disabled' | 'freedom_fighter';
const TAX_CATEGORY_LABEL: Record<TaxCategory, string> = { general: 'General', female_or_senior: 'Woman, or 65 and over', disabled: 'Person with a disability', freedom_fighter: 'War-wounded freedom fighter' };
type BankFile = {
  period: string;
  bank: Array<{ employeeId: string; employee: string; accountName: string; bankName: string; branch: string | null; routingNumber: string; accountNumber: string; amountBdt: number }>;
  bankTotalBdt: number;
  missingBankDetails: Array<{ employeeId: string; employee: string; amountBdt: number }>;
  bkash: Array<{ employeeId: string; employee: string; walletNumber: string | null; amountBdt: number }>;
  nagad: Array<{ employeeId: string; employee: string; walletNumber: string | null; amountBdt: number }>;
  cash: Array<{ employeeId: string; employee: string; amountBdt: number }>;
};
type TaxRow = {
  employee: { id: string; name: string; designation: string; taxCategory: TaxCategory };
  earnedBdt: number;
  remainingMonths: number;
  projectedBdt: number;
  working: { exemptBdt: number; taxableBdt: number; thresholdBdt: number; grossTaxBdt: number; rebateBdt: number; minimumApplied: boolean; taxBdt: number };
  withheldBdt: number;
  leftBdt: number;
  suggestedMonthlyBdt: number;
  currentMonthlyBdt: number;
};
type TaxRules = { exemptDivisor: number; exemptCapBdt: number; thresholds: Record<TaxCategory, number>; bands: Array<{ widthBdt: number | null; ratePercent: number }>; minimumTaxBdt: number; custom?: boolean };
type Leave = {
  id: string;
  employee: { id: string; name: string; designation: string };
  kind: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decidedByName: string | null;
};
type Run = { id: string; period: string; status: 'draft' | 'approved'; grossBdt: number; deductionsBdt: number; pfBdt: number; taxBdt: number; netBdt: number; preparedByName: string; approvedByName: string | null };
type RunDetail = Run & {
  payslips: Array<{ employee: { id: string; name: string; designation: string }; grossBdt: number; unpaidDays: number; deductionBdt: number; pfBdt: number; taxBdt: number; netBdt: number }>;
};

const ATTENDANCE: Array<[string, string]> = [
  ['present', 'Present'],
  ['absent', 'Absent'],
  ['half_day', 'Half day'],
  ['leave', 'On leave'],
  ['holiday', 'Holiday'],
];
const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
const todayIso = () => new Date().toLocaleDateString('en-CA');
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

type Portal = 'admin' | 'desk' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  if (portal === 'admin') return <AdminPortal activePage="hr" title="People">{children}</AdminPortal>;
  if (portal === 'org') return <OrgPortal activePage="hr" title="People">{children}</OrgPortal>;
  return <AssistantPortal activePage="hr" title="People">{children}</AssistantPortal>;
}

const blankPay = { payMethod: 'cash' as PayMethod, bankName: '', bankBranch: '', bankAccountName: '', bankAccountNumber: '', bankRoutingNumber: '', walletNumber: '', taxCategory: 'general' as TaxCategory, rebate: '' };
type PayForm = typeof blankPay;
/** The pay fields as the API takes them. A blank account number leaves the one on record alone. */
const payBody = (f: PayForm, keepBlankAccount: boolean) => ({
  payMethod: f.payMethod,
  bankName: f.bankName.trim() || null,
  bankBranch: f.bankBranch.trim() || null,
  bankAccountName: f.bankAccountName.trim() || null,
  ...(keepBlankAccount && !f.bankAccountNumber.trim() ? {} : { bankAccountNumber: f.bankAccountNumber.trim() || null }),
  bankRoutingNumber: f.bankRoutingNumber.trim() || null,
  walletNumber: f.walletNumber.trim() || null,
  taxCategory: f.taxCategory,
  annualTaxRebateBdt: Number(f.rebate) || 0,
});
function PayFields({ f, setF, accountHint }: { f: PayForm; setF: (f: PayForm) => void; accountHint?: string | null }) {
  const set = (k: keyof PayForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="auth-field" style={{ width: 130 }}>
        <label>Paid by</label>
        <select className="input" value={f.payMethod} onChange={set('payMethod')}>
          <option value="cash">Cash</option>
          <option value="bank">Bank transfer</option>
          <option value="bkash">bKash</option>
          <option value="nagad">Nagad</option>
        </select>
      </div>
      {f.payMethod === 'bank' ? (
        <>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Bank</label>
            <input className="input" value={f.bankName} onChange={set('bankName')} placeholder="Sonali Bank" />
          </div>
          <div className="auth-field" style={{ width: 130 }}>
            <label>Branch</label>
            <input className="input" value={f.bankBranch} onChange={set('bankBranch')} />
          </div>
          <div className="auth-field" style={{ width: 170 }}>
            <label>Account name</label>
            <input className="input" value={f.bankAccountName} onChange={set('bankAccountName')} />
          </div>
          <div className="auth-field" style={{ width: 170 }}>
            <label>Account number</label>
            <input className="input" inputMode="numeric" value={f.bankAccountNumber} onChange={set('bankAccountNumber')} placeholder={accountHint ? `ends ${accountHint}; blank keeps it` : ''} />
          </div>
          <div className="auth-field" style={{ width: 130 }}>
            <label>Routing no.</label>
            <input className="input" inputMode="numeric" maxLength={9} value={f.bankRoutingNumber} onChange={set('bankRoutingNumber')} placeholder="9 digits" />
          </div>
        </>
      ) : f.payMethod !== 'cash' ? (
        <div className="auth-field" style={{ width: 150 }}>
          <label>Wallet number</label>
          <input className="input" inputMode="numeric" value={f.walletNumber} onChange={set('walletNumber')} placeholder="01XXXXXXXXX" />
        </div>
      ) : null}
      <div className="auth-field" style={{ width: 200 }}>
        <label>Tax category</label>
        <select className="input" value={f.taxCategory} onChange={set('taxCategory')}>
          {(Object.keys(TAX_CATEGORY_LABEL) as TaxCategory[]).map((c) => (
            <option key={c} value={c}>
              {TAX_CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="auth-field" style={{ width: 130 }}>
        <label>Tax rebate / year</label>
        <input className="input" type="number" min={0} value={f.rebate} onChange={set('rebate')} />
      </div>
    </>
  );
}

function EditPay({ e, onDone }: { e: Employee; onDone: () => void }) {
  const { showToast } = useToast();
  const [f, setF] = useState<PayForm>({
    payMethod: e.pay.method,
    bankName: e.pay.bankName ?? '',
    bankBranch: e.pay.bankBranch ?? '',
    bankAccountName: e.pay.accountName ?? '',
    bankAccountNumber: '',
    bankRoutingNumber: e.pay.routingNumber ?? '',
    walletNumber: e.pay.walletNumber ?? '',
    taxCategory: e.taxCategory,
    rebate: e.annualTaxRebateBdt ? String(e.annualTaxRebateBdt) : '',
  });
  const save = useMutation({
    mutationFn: () => apiFetch(`/hr/employees/${e.id}`, { method: 'PATCH', body: JSON.stringify(payBody(f, true)) }),
    onSuccess: () => {
      showToast('Pay details saved');
      onDone();
    },
    onError: (err) => showToast(errorText(err, 'Could not save the pay details')),
  });
  return (
    <div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', paddingTop: 8, borderTop: '1px dashed var(--color-border)' }}>
      <PayFields f={f} setF={setF} accountHint={e.pay.accountNumberEnding} />
      <button type="button" className="btn btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>
        Save
      </button>
    </div>
  );
}

function EmployeesTab({ canAdminister }: { canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['hr', 'employees'], queryFn: async () => (await apiFetch<{ employees: Employee[] }>('/hr/employees?includeInactive=1')).employees });
  const staff = useQuery({
    queryKey: ['hr', 'staff-accounts'],
    queryFn: async () => (await apiFetch<{ accounts: Array<{ id: string; name: string; role: string }> }>('/hr/staff-accounts')).accounts,
    enabled: canAdminister,
  });
  const [form, setForm] = useState({ name: '', designation: '', department: '', joinedAt: todayIso(), basic: '', allowances: '', pf: '', tax: '', userId: '' });
  const [pay, setPay] = useState<PayForm>(blankPay);
  const [editing, setEditing] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const add = useMutation({
    mutationFn: () =>
      apiFetch('/hr/employees', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          designation: form.designation.trim(),
          department: form.department.trim() || null,
          joinedAt: form.joinedAt,
          basicBdt: Number(form.basic) || 0,
          allowancesBdt: Number(form.allowances) || 0,
          pfPercent: Number(form.pf) || 0,
          monthlyTaxBdt: Number(form.tax) || 0,
          userId: form.userId || null,
          ...payBody(pay, false),
        }),
      }),
    onSuccess: () => {
      showToast('Employee added');
      setForm({ name: '', designation: '', department: '', joinedAt: todayIso(), basic: '', allowances: '', pf: '', tax: '', userId: '' });
      setPay(blankPay);
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the employee')),
  });
  const toggle = useMutation({
    mutationFn: (e: Employee) => apiFetch(`/hr/employees/${e.id}`, { method: 'PATCH', body: JSON.stringify({ active: !e.active }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['hr'] }),
    onError: (e) => showToast(errorText(e, 'Could not change the employee')),
  });

  return (
    <>
      {canAdminister ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Add an employee</h3>
          </div>
          <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ flex: '1 1 180px' }}>
              <label>Name</label>
              <input className="input" value={form.name} onChange={set('name')} />
            </div>
            <div className="auth-field" style={{ flex: '1 1 140px' }}>
              <label>Designation</label>
              <input className="input" value={form.designation} onChange={set('designation')} placeholder="Staff nurse" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 120px' }}>
              <label>Department</label>
              <input className="input" value={form.department} onChange={set('department')} />
            </div>
            <div className="auth-field" style={{ width: 160 }}>
              <label>Joined</label>
              <input className="input" type="date" value={form.joinedAt} onChange={set('joinedAt')} />
            </div>
            <div className="auth-field" style={{ width: 120 }}>
              <label>Basic (৳/month)</label>
              <input className="input" type="number" min={0} value={form.basic} onChange={set('basic')} />
            </div>
            <div className="auth-field" style={{ width: 120 }}>
              <label>Allowances</label>
              <input className="input" type="number" min={0} value={form.allowances} onChange={set('allowances')} />
            </div>
            <div className="auth-field" style={{ width: 100 }}>
              <label>PF %</label>
              <input className="input" type="number" min={0} max={50} value={form.pf} onChange={set('pf')} />
            </div>
            <div className="auth-field" style={{ width: 130 }}>
              <label>Tax / month (৳)</label>
              <input className="input" type="number" min={0} value={form.tax} onChange={set('tax')} />
            </div>
            <div className="auth-field" style={{ flex: '1 1 180px' }}>
              <label>Sign-in account (optional)</label>
              <select className="input" value={form.userId} onChange={set('userId')}>
                <option value="">None</option>
                {(staff.data ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.role}
                  </option>
                ))}
              </select>
            </div>
            <PayFields f={pay} setF={setPay} />
            <button
              type="button"
              className="btn btn-primary"
              disabled={form.name.trim().length < 2 || form.designation.trim().length < 2 || !form.basic || add.isPending}
              onClick={() => add.mutate()}
            >
              Add
            </button>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 6 }}>
          {list.data && list.data.length === 0 ? <p className="muted" style={{ textAlign: 'center', padding: 24 }}>No employees recorded yet</p> : null}
          {(list.data ?? []).map((e) => (
            <div key={e.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid var(--color-border)' }}>
              <div>
                <strong style={e.active ? undefined : { textDecoration: 'line-through' }}>{e.name}</strong>
                <span className="muted">
                  {' '}
                  · {e.designation}
                  {e.department ? ` · ${e.department}` : ''} · joined {e.joinedAt}
                </span>
                <div style={{ fontSize: 13, marginTop: 2, display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span>
                    {taka(e.basicBdt + e.allowancesBdt)} a month{e.pfPercent ? ` · PF ${e.pfPercent}%` : ''}
                    {e.monthlyTaxBdt ? ` · tax ${taka(e.monthlyTaxBdt)}` : ''}
                    {' · '}
                    {e.pay.method === 'bank'
                      ? e.pay.accountNumberEnding && e.pay.routingNumber
                        ? `${e.pay.bankName} ••${e.pay.accountNumberEnding}`
                        : 'bank details incomplete'
                      : e.pay.method === 'cash'
                        ? 'paid in cash'
                        : `${e.pay.method} ${e.pay.walletNumber ?? ''}`}
                  </span>
                  {e.account ? <Badge variant="blue">Signs in as {e.account.name}</Badge> : null}
                  {!e.active ? <Badge variant="muted">Left</Badge> : null}
                </div>
              </div>
              {canAdminister ? (
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setEditing((v) => (v === e.id ? null : e.id))}>
                    {editing === e.id ? 'Close' : 'Pay details'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(e)}>
                    {e.active ? 'Mark as left' : 'Reinstate'}
                  </button>
                </span>
              ) : null}
              {editing === e.id ? (
                <EditPay
                  e={e}
                  onDone={() => {
                    setEditing(null);
                    void qc.invalidateQueries({ queryKey: ['hr'] });
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function AttendanceTab({ canUpdate }: { canUpdate: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayIso());
  const [edits, setEdits] = useState<Record<string, string>>({});
  const sheet = useQuery({
    queryKey: ['hr', 'attendance', date],
    queryFn: () => apiFetch<{ rows: Array<{ employeeId: string; name: string; designation: string; status: string | null }> }>(`/hr/attendance?date=${date}`),
  });
  const save = useMutation({
    mutationFn: () => apiFetch('/hr/attendance', { method: 'PUT', body: JSON.stringify({ date, entries: Object.entries(edits).map(([employeeId, status]) => ({ employeeId, status })) }) }),
    onSuccess: () => {
      showToast('Attendance saved');
      setEdits({});
      void qc.invalidateQueries({ queryKey: ['hr', 'attendance'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not save attendance')),
  });
  const rows = sheet.data?.rows ?? [];
  return (
    <Card>
      <div className="card-h">
        <h3>Attendance</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            className="input"
            type="date"
            max={todayIso()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setEdits({});
            }}
            style={{ width: 170 }}
          />
          {canUpdate ? (
            <>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setEdits((x) => ({ ...Object.fromEntries(rows.filter((r) => !r.status).map((r) => [r.employeeId, 'present'])), ...x }))}>
                Everyone else present
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={Object.keys(edits).length === 0 || save.isPending} onClick={() => save.mutate()}>
                Save {Object.keys(edits).length || ''}
              </button>
            </>
          ) : null}
        </div>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 6 }}>
        {rows.length === 0 ? <span className="muted">Nobody was employed on this date</span> : null}
        {rows.map((r) => (
          <div key={r.employeeId} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              {r.name} <span className="muted">· {r.designation}</span>
            </span>
            {canUpdate ? (
              <select className="input" style={{ width: 150 }} value={edits[r.employeeId] ?? r.status ?? ''} onChange={(e) => setEdits((x) => ({ ...x, [r.employeeId]: e.target.value }))}>
                <option value="" disabled>
                  Not recorded
                </option>
                {ATTENDANCE.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            ) : (
              <span className="muted">{ATTENDANCE.find(([v]) => v === r.status)?.[1] ?? 'Not recorded'}</span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

/** The yearly allowance of each kind of paid leave. */
function LeavePolicy({ canEdit }: { canEdit: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const policy = useQuery({ queryKey: ['hr', 'leave-policy'], queryFn: async () => (await apiFetch<{ policy: Array<{ kind: string; daysPerYear: number; default: number }> }>('/hr/leave-policy')).policy });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => apiFetch('/hr/leave-policy', { method: 'PUT', body: JSON.stringify({ policy: Object.entries(edits).map(([kind, v]) => ({ kind, daysPerYear: Number(v) })) }) }),
    onSuccess: () => {
      showToast('Leave allowances saved');
      setEdits({});
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not save the allowances')),
  });
  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ padding: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <span className="muted">Days a year:</span>
        {(policy.data ?? []).map((p) => (
          <div key={p.kind} className="auth-field" style={{ width: 110 }}>
            <label style={{ textTransform: 'capitalize' }}>{p.kind}</label>
            <input className="input" type="number" min={0} disabled={!canEdit} value={edits[p.kind] ?? String(p.daysPerYear)} onChange={(e) => setEdits((x) => ({ ...x, [p.kind]: e.target.value }))} />
          </div>
        ))}
        {canEdit ? (
          <button type="button" className="btn btn-soft btn-sm" disabled={Object.keys(edits).length === 0 || save.isPending} onClick={() => save.mutate()}>
            Save allowances
          </button>
        ) : null}
        <span className="muted" style={{ fontSize: 12 }}>Unpaid leave has no allowance.</span>
      </div>
    </Card>
  );
}

function LeaveTab({ canDecide }: { canDecide: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'pending' | ''>('pending');
  const list = useQuery({ queryKey: ['hr', 'leave', status], queryFn: async () => (await apiFetch<{ requests: Leave[] }>(`/hr/leave${status ? `?status=${status}` : ''}`)).requests });
  const decide = useMutation({
    mutationFn: ({ id, step }: { id: string; step: 'approve' | 'reject' }) => apiFetch(`/hr/leave/${id}/${step}`, { method: 'POST', body: '{}' }),
    onSuccess: (_d, v) => {
      showToast(v.step === 'approve' ? 'Leave approved' : 'Leave rejected');
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not decide the request')),
  });
  return (
    <Card>
      <div className="card-h">
        <h3>Leave requests</h3>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setStatus((s) => (s ? '' : 'pending'))}>
          {status ? 'Show all' : 'Pending only'}
        </button>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 8 }}>
        {list.data && list.data.length === 0 ? <span className="muted">{status ? 'Nothing waiting for a decision' : 'No leave requested yet'}</span> : null}
        {(list.data ?? []).map((l) => (
          <div key={l.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
            <div>
              <strong>{l.employee.name}</strong>
              <span className="muted">
                {' '}
                · {l.kind} · {l.fromDate}
                {l.toDate !== l.fromDate ? ` to ${l.toDate}` : ''} · {l.days} day{l.days === 1 ? '' : 's'}
              </span>
              <div style={{ fontSize: 13, marginTop: 2 }}>{l.reason}</div>
            </div>
            {l.status === 'pending' && canDecide ? (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: l.id, step: 'approve' })}>
                  Approve
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: l.id, step: 'reject' })}>
                  Reject
                </button>
              </div>
            ) : (
              <Badge variant={l.status === 'approved' ? 'success' : l.status === 'pending' ? 'yellow' : 'muted'}>
                {l.status}
                {l.decidedByName ? ` by ${l.decidedByName}` : ''}
              </Badge>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

function RunDetailView({ id }: { id: string }) {
  const run = useQuery({ queryKey: ['hr', 'run', id], queryFn: () => apiFetch<RunDetail>(`/hr/payroll/runs/${id}`) });
  return (
    <div style={{ flexBasis: '100%', paddingTop: 8, borderTop: '1px dashed var(--color-border)', display: 'grid', gap: 4, fontSize: 13 }}>
      {(run.data?.payslips ?? []).map((p) => (
        <div key={p.employee.id} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 90px 90px 110px 90px', gap: 8 }}>
          <span>
            {p.employee.name} <span className="muted">· {p.employee.designation}</span>
          </span>
          <span style={{ textAlign: 'right' }}>{taka(p.grossBdt)}</span>
          <span className="muted" style={{ textAlign: 'right' }}>
            {p.unpaidDays ? `${p.unpaidDays} unpaid` : ''}
          </span>
          <span style={{ textAlign: 'right' }}>{p.deductionBdt ? `−${taka(p.deductionBdt)}` : ''}</span>
          <span className="muted" style={{ textAlign: 'right' }}>
            {p.pfBdt ? `PF ${taka(p.pfBdt)}` : ''}
            {p.taxBdt ? ` tax ${taka(p.taxBdt)}` : ''}
          </span>
          <strong style={{ textAlign: 'right' }}>{taka(p.netBdt)}</strong>
        </div>
      ))}
      {run.data && run.data.payslips.length === 0 ? <span className="muted">Nobody was employed in this month</span> : null}
    </div>
  );
}

async function downloadCsv(path: string, filename: string) {
  const token = getApiToken();
  const res = await fetch(`${import.meta.env.VITE_API_URL ?? '/api/v1'}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error('Could not download the file');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Who is paid how for an approved month, and the file the bank pays from. */
function BankFileView({ run }: { run: Run }) {
  const { showToast } = useToast();
  const file = useQuery({ queryKey: ['hr', 'bank-file', run.id], queryFn: () => apiFetch<BankFile>(`/hr/payroll/runs/${run.id}/bank-transfer`) });
  const d = file.data;
  return (
    <div style={{ flexBasis: '100%', paddingTop: 8, borderTop: '1px dashed var(--color-border)', display: 'grid', gap: 6, fontSize: 13 }}>
      {d ? (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong>
              Bank transfer: {d.bank.length} account(s), {taka(d.bankTotalBdt)}
            </strong>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={d.bank.length === 0}
              onClick={() => downloadCsv(`/hr/payroll/runs/${run.id}/bank-transfer?format=csv`, `salary-${run.period}-bank.csv`).catch((e) => showToast(errorText(e, 'Could not download')))}
            >
              Download bank file (CSV)
            </button>
          </div>
          {d.missingBankDetails.length ? (
            <div style={{ color: 'var(--color-danger, #b42318)' }}>
              Left out, bank details incomplete: {d.missingBankDetails.map((m) => `${m.employee} (${taka(m.amountBdt)})`).join(', ')}
            </div>
          ) : null}
          {(['bkash', 'nagad'] as const).map((m) =>
            d[m].length ? (
              <div key={m}>
                {m === 'bkash' ? 'bKash' : 'Nagad'}: {d[m].map((x) => `${x.employee} ${x.walletNumber ?? 'no number'} ${taka(x.amountBdt)}`).join(', ')}
              </div>
            ) : null,
          )}
          {d.cash.length ? <div className="muted">Cash: {d.cash.map((x) => `${x.employee} ${taka(x.amountBdt)}`).join(', ')}</div> : null}
        </>
      ) : null}
    </div>
  );
}

const thisTaxYear = () => {
  const d = new Date();
  return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
};

/** The employer's statement of tax deducted from salaries: the figures a withholding return is filled in from. */
function Withholding({ year }: { year: number }) {
  const { showToast } = useToast();
  const st = useQuery({
    queryKey: ['hr', 'withholding', year],
    queryFn: () => apiFetch<{ taxYear: string; months: Array<{ period: string; employees: number; earnedBdt: number; taxBdt: number }>; totals: { earnedBdt: number; taxBdt: number } }>(`/hr/tax/withholding?year=${year}`),
  });
  const d = st.data;
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="card-h">
        <h3>Tax withheld from salaries {d?.taxYear ?? ''}</h3>
        <button type="button" className="btn btn-soft btn-sm" disabled={!d || d.months.length === 0} onClick={() => downloadCsv(`/hr/tax/withholding?year=${year}&format=csv`, `tax-withheld-${year}.csv`).catch((e) => showToast(errorText(e, 'Could not download')))}>
          Download (CSV)
        </button>
      </div>
      <div style={{ padding: 12, fontSize: 13, display: 'grid', gap: 4 }}>
        {d && d.months.length === 0 ? <span className="muted">No approved payroll in this tax year</span> : null}
        {(d?.months ?? []).map((m) => (
          <div key={m.period} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 140px 140px', gap: 8 }}>
            <strong>{m.period}</strong>
            <span className="muted">{m.employees} employee(s)</span>
            <span style={{ textAlign: 'right' }}>earned {taka(m.earnedBdt)}</span>
            <span style={{ textAlign: 'right' }}>tax {taka(m.taxBdt)}</span>
          </div>
        ))}
        {d && d.months.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 140px 140px', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 4 }}>
            <strong>Total</strong>
            <span />
            <strong style={{ textAlign: 'right' }}>{taka(d.totals.earnedBdt)}</strong>
            <strong style={{ textAlign: 'right' }}>{taka(d.totals.taxBdt)}</strong>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function TaxTab({ canAdminister, canApprove }: { canAdminister: boolean; canApprove: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [year, setYear] = useState(thisTaxYear);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [certFor, setCertFor] = useState<string | null>(null);
  const comp = useQuery({ queryKey: ['hr', 'tax', year], queryFn: () => apiFetch<{ taxYear: string; customRules: boolean; employees: TaxRow[] }>(`/hr/tax/computation?year=${year}`) });
  const policy = useQuery({ queryKey: ['hr', 'tax-policy'], queryFn: () => apiFetch<{ policy: TaxRules; defaults: TaxRules }>('/hr/tax-policy') });
  const apply = useMutation({
    mutationFn: () => apiFetch<{ updated: Array<{ employeeId: string }> }>('/hr/tax/apply', { method: 'POST', body: JSON.stringify({ year, employeeIds: [...picked] }) }),
    onSuccess: (r) => {
      showToast(`Monthly tax set for ${r.updated.length} employee(s); the next payroll withholds it`);
      setPicked(new Set());
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not set the tax')),
  });
  const rows = comp.data?.employees ?? [];
  const p = policy.data?.policy;
  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>Income tax {comp.data ? comp.data.taxYear : ''}</h3>
          <select className="input" style={{ width: 130 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[thisTaxYear() + 1, thisTaxYear(), thisTaxYear() - 1].map((y) => (
              <option key={y} value={y}>
                {y}-{String((y + 1) % 100).padStart(2, '0')}
              </option>
            ))}
          </select>
        </div>
        <div style={{ padding: 12, overflowX: 'auto' }}>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
            Approved salary so far plus today's pay for the months left, taxed under {comp.data?.customRules ? "the clinic's own rules" : 'the Finance Act 2024 defaults'}. A suggestion for
            withholding, not a return: have an accountant check it.
          </p>
          <table className="cc-table" style={{ fontSize: 13 }}>
            <thead>
              <tr>
                {canAdminister ? <th /> : null}
                <th>Employee</th>
                <th>Projected salary</th>
                <th>Taxable</th>
                <th>Tax for the year</th>
                <th>Withheld</th>
                <th>Months left</th>
                <th>Suggested / month</th>
                <th>Now / month</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee.id}>
                  {canAdminister ? (
                    <td>
                      <input
                        type="checkbox"
                        checked={picked.has(r.employee.id)}
                        onChange={(e) =>
                          setPicked((s) => {
                            const n = new Set(s);
                            if (e.target.checked) n.add(r.employee.id);
                            else n.delete(r.employee.id);
                            return n;
                          })
                        }
                      />
                    </td>
                  ) : null}
                  <td>
                    {r.employee.name} <span className="muted">{TAX_CATEGORY_LABEL[r.employee.taxCategory]}</span>
                  </td>
                  <td>{taka(r.projectedBdt)}</td>
                  <td>{taka(r.working.taxableBdt)}</td>
                  <td>
                    {taka(r.working.taxBdt)}
                    {r.working.minimumApplied ? <span className="muted"> (minimum)</span> : null}
                    {r.working.rebateBdt ? <span className="muted"> after {taka(r.working.rebateBdt)} rebate</span> : null}
                  </td>
                  <td>{taka(r.withheldBdt)}</td>
                  <td>{r.remainingMonths}</td>
                  <td>
                    <strong>{taka(r.suggestedMonthlyBdt)}</strong>
                  </td>
                  <td style={r.currentMonthlyBdt !== r.suggestedMonthlyBdt ? { color: 'var(--color-warning, #b54708)' } : undefined}>{taka(r.currentMonthlyBdt)}</td>
                  <td>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCertFor((v) => (v === r.employee.id ? null : r.employee.id))}>
                      Certificate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {canAdminister ? (
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setPicked(new Set(rows.filter((r) => r.currentMonthlyBdt !== r.suggestedMonthlyBdt).map((r) => r.employee.id)))}>
                Pick those that differ
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={picked.size === 0 || apply.isPending} onClick={() => apply.mutate()}>
                Set suggested monthly tax ({picked.size})
              </button>
            </div>
          ) : null}
        </div>
      </Card>
      {canApprove ? <Withholding year={year} /> : null}
      {certFor ? (
        <div style={{ marginBottom: 16 }}>
          <TaxCertificate key={certFor} path={`/hr/employees/${certFor}/tax-certificate`} />
        </div>
      ) : null}
      {p ? (
        <Card>
          <div className="card-h">
            <h3>Tax rules {p.custom ? '(set by the clinic)' : '(Finance Act 2024 defaults)'}</h3>
          </div>
          <div style={{ padding: 12, fontSize: 13, display: 'grid', gap: 4 }}>
            <div>
              Exempt: {p.exemptDivisor ? `one ${p.exemptDivisor === 3 ? 'third' : `part in ${p.exemptDivisor}`} of salary, up to ${taka(p.exemptCapBdt)}` : 'none'} · minimum tax {taka(p.minimumTaxBdt)}
            </div>
            <div>
              Tax-free: {(Object.keys(TAX_CATEGORY_LABEL) as TaxCategory[]).map((c) => `${TAX_CATEGORY_LABEL[c]} ${taka(p.thresholds[c])}`).join(' · ')}
            </div>
            <div>Then: {p.bands.map((b) => `${b.widthBdt === null ? 'the rest' : `next ${taka(b.widthBdt)}`} at ${b.ratePercent}%`).join(', ')}</div>
            {canAdminister ? <TaxPolicyEditor current={p} /> : null}
          </div>
        </Card>
      ) : null}
    </>
  );
}

/** The rules as JSON: they change with each budget and are set rarely, by someone who has the Finance Act open. */
function TaxPolicyEditor({ current }: { current: TaxRules }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { custom: _custom, ...rules } = current;
  const [text, setText] = useState(() => JSON.stringify(rules, null, 2));
  const save = useMutation({
    mutationFn: () => apiFetch('/hr/tax-policy', { method: 'PUT', body: text }),
    onSuccess: () => {
      showToast('Tax rules saved');
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not save the rules')),
  });
  return open ? (
    <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
      <textarea className="input" style={{ fontFamily: 'monospace', minHeight: 260 }} value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={save.isPending}
          onClick={() => {
            try {
              JSON.parse(text);
              save.mutate();
            } catch {
              showToast('That is not valid JSON');
            }
          }}
        >
          Save rules
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  ) : (
    <div>
      <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen(true)}>
        Change the rules
      </button>
    </div>
  );
}

function PayrollTab({ canRun, canApprove }: { canRun: boolean; canApprove: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [period, setPeriod] = useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth() - 1, 1)).toISOString().slice(0, 7);
  });
  const [open, setOpen] = useState<string | null>(null);
  const [bankFor, setBankFor] = useState<string | null>(null);
  const runs = useQuery({ queryKey: ['hr', 'runs'], queryFn: async () => (await apiFetch<{ runs: Run[] }>('/hr/payroll/runs')).runs });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => apiFetch(`/hr/payroll/runs${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      showToast(v.path === '' ? 'Payroll prepared' : v.path.endsWith('approve') ? 'Payroll approved and posted to the ledger' : 'Payroll recalculated');
      void qc.invalidateQueries({ queryKey: ['hr'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not update payroll')),
  });
  return (
    <>
      {canRun ? (
        <Card style={{ marginBottom: 16 }}>
          <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ width: 170 }}>
              <label>Month</label>
              <input className="input" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary" disabled={!period || act.isPending} onClick={() => act.mutate({ path: '', body: { period } })}>
              Prepare payroll
            </button>
            <span className="muted" style={{ fontSize: 13 }}>
              Worked out from salaries, absences, unpaid leave and joining dates. Someone else approves it.
            </span>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {runs.data && runs.data.length === 0 ? <span className="muted">No payroll prepared yet</span> : null}
          {(runs.data ?? []).map((r) => (
            <div key={r.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
              <div>
                <strong>{r.period}</strong> <Badge variant={r.status === 'approved' ? 'success' : 'yellow'}>{r.status === 'approved' ? `Approved by ${r.approvedByName}` : 'Draft'}</Badge>
                <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                  Gross {taka(r.grossBdt)} · unpaid {taka(r.deductionsBdt)} · PF {taka(r.pfBdt)} · tax {taka(r.taxBdt)} · <strong>net {taka(r.netBdt)}</strong> · prepared by {r.preparedByName}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === r.id ? null : r.id))}>
                  {open === r.id ? 'Hide' : 'Payslips'}
                </button>
                {r.status === 'approved' && canApprove ? (
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setBankFor((v) => (v === r.id ? null : r.id))}>
                    {bankFor === r.id ? 'Hide transfer' : 'Pay salaries'}
                  </button>
                ) : null}
                {r.status === 'draft' && canRun ? (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: `/${r.id}/recalculate` })}>
                    Recalculate
                  </button>
                ) : null}
                {r.status === 'draft' && canApprove ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={act.isPending}
                    onClick={() => {
                      if (window.confirm(`Approve payroll for ${r.period}? Its attendance and leave become final and the salary cost is posted to the ledger.`)) act.mutate({ path: `/${r.id}/approve` });
                    }}
                  >
                    Approve
                  </button>
                ) : null}
              </div>
              {open === r.id ? <RunDetailView key={`${r.id}-${r.netBdt}`} id={r.id} /> : null}
              {bankFor === r.id ? <BankFileView run={r} /> : null}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

export default function HrPage({ portal }: { portal: Portal }) {
  const { can, isLoading } = useMyPermissions();
  const tabs = (
    [
      ['employees', 'Employees', can('employee:read')],
      ['attendance', 'Attendance', can('attendance:read')],
      ['leave', 'Leave', can('leave:approve') || can('employee:read')],
      ['payroll', 'Payroll', can('payroll:run') || can('payroll:approve')],
      ['tax', 'Income tax', can('payroll:run') || can('payroll:approve') || can('employee:administer')],
      ['loans', 'Loans', can('employee:read') || can('payroll:approve')],
      ['gratuity', 'Gratuity', can('employee:read') || can('payroll:approve')],
      ['roster', 'Roster', can('employee:read') || can('ward:read') || can('ward:administer')],
    ] as const
  ).filter(([, , allowed]) => allowed);
  const [chosen, setTab] = useState<string | null>(null);
  const tab = chosen ?? tabs[0]?.[0] ?? null;

  return (
    <Frame portal={portal}>
      <PageHeader
        title="People"
        subtitle="Employees, attendance, leave and payroll"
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
            People records are kept by HR. Your own leave and payslips are under Leave &amp; pay.
          </p>
        </Card>
      ) : tab === 'employees' ? (
        <EmployeesTab canAdminister={can('employee:administer')} />
      ) : tab === 'attendance' ? (
        <AttendanceTab canUpdate={can('attendance:update')} />
      ) : tab === 'leave' ? (
        <>
          <LeavePolicy canEdit={can('employee:administer')} />
          <LeaveTab canDecide={can('leave:approve')} />
        </>
      ) : tab === 'loans' ? (
        <LoansTab canRecord={can('employee:administer')} canApprove={can('payroll:approve')} />
      ) : tab === 'gratuity' ? (
        <GratuityTab canAdminister={can('employee:administer')} canSettle={can('payroll:approve')} />
      ) : tab === 'roster' ? (
        <RosterTab canWrite={can('ward:administer') || can('employee:administer')} />
      ) : tab === 'tax' ? (
        <TaxTab canAdminister={can('employee:administer')} canApprove={can('payroll:approve')} />
      ) : (
        <PayrollTab canRun={can('payroll:run')} canApprove={can('payroll:approve')} />
      )}
    </Frame>
  );
}
