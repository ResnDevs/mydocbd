import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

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
  active: boolean;
  account: { id: string; name: string; role: string } | null;
};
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

function Frame({ portal, children }: { portal: 'admin' | 'desk'; children: ReactNode }) {
  return portal === 'admin' ? (
    <AdminPortal activePage="hr" title="People">
      {children}
    </AdminPortal>
  ) : (
    <AssistantPortal activePage="hr" title="People">
      {children}
    </AssistantPortal>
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
        }),
      }),
    onSuccess: () => {
      showToast('Employee added');
      setForm({ name: '', designation: '', department: '', joinedAt: todayIso(), basic: '', allowances: '', pf: '', tax: '', userId: '' });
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
                  </span>
                  {e.account ? <Badge variant="blue">Signs in as {e.account.name}</Badge> : null}
                  {!e.active ? <Badge variant="muted">Left</Badge> : null}
                </div>
              </div>
              {canAdminister ? (
                <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(e)}>
                  {e.active ? 'Mark as left' : 'Reinstate'}
                </button>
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

function PayrollTab({ canRun, canApprove }: { canRun: boolean; canApprove: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [period, setPeriod] = useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth() - 1, 1)).toISOString().slice(0, 7);
  });
  const [open, setOpen] = useState<string | null>(null);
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
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

export default function HrPage({ portal }: { portal: 'admin' | 'desk' }) {
  const { can, isLoading } = useMyPermissions();
  const tabs = (
    [
      ['employees', 'Employees', can('employee:read')],
      ['attendance', 'Attendance', can('attendance:read')],
      ['leave', 'Leave', can('leave:approve') || can('employee:read')],
      ['payroll', 'Payroll', can('payroll:run') || can('payroll:approve')],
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
      ) : (
        <PayrollTab canRun={can('payroll:run')} canApprove={can('payroll:approve')} />
      )}
    </Frame>
  );
}
