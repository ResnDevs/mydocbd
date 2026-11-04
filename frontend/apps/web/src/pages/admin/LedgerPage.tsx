import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
type Account = { id: string; code: string; name: string; type: AccountType; system: boolean; active: boolean; debit: number; credit: number; balance: number };
type Entry = {
  id: string;
  number: number;
  entryDate: string;
  memo: string;
  source: string;
  postedByName: string;
  reverses: { id: string; number: number } | null;
  reversedBy: { id: string; number: number } | null;
  lines: Array<{ accountId: string; code: string; name: string; debit: number; credit: number; memo: string | null }>;
  total: number;
};
type TrialBalance = { accounts: Account[]; totals: { debit: number; credit: number; balanced: boolean }; income: number; expenses: number; netIncome: number };

const TYPE_LABEL: Record<AccountType, string> = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Expenses' };
const TYPES = Object.keys(TYPE_LABEL) as AccountType[];
const taka = (n: number) => `${n < 0 ? '−' : ''}৳${Math.abs(n).toLocaleString('en-BD')}`;
const today = () => new Date().toLocaleDateString('en-CA');
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function useAccounts() {
  return useQuery({ queryKey: ['ledger', 'accounts'], queryFn: async () => (await apiFetch<{ accounts: Account[] }>('/ledger/accounts')).accounts });
}

/** One account's postings, from an opening balance, with a running balance. */
function AccountLedger({ account }: { account: Account }) {
  const [from, setFrom] = useState('');
  const q = useQuery({
    queryKey: ['ledger', 'account', account.id, from],
    queryFn: () =>
      apiFetch<{ openingBalance: number; closingBalance: number; lines: Array<{ entryId: string; number: number; entryDate: string; memo: string; debit: number; credit: number; balance: number }> }>(
        `/ledger/accounts/${account.id}/ledger${from ? `?from=${from}` : ''}`,
      ),
  });
  return (
    <div style={{ flexBasis: '100%', paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <span className="muted">From</span>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 160 }} />
        {q.data ? <span className="muted">Opening {taka(q.data.openingBalance)} · closing {taka(q.data.closingBalance)}</span> : null}
      </div>
      {q.data && q.data.lines.length === 0 ? <span className="muted">No postings</span> : null}
      <div style={{ display: 'grid', gap: 4 }}>
        {(q.data?.lines ?? []).map((l, i) => (
          <div key={`${l.entryId}-${i}`} style={{ display: 'grid', gridTemplateColumns: '90px 50px 1fr 90px 90px 100px', gap: 8 }}>
            <span className="muted">{l.entryDate}</span>
            <span className="muted">#{l.number}</span>
            <span>{l.memo}</span>
            <span style={{ textAlign: 'right' }}>{l.debit ? taka(l.debit) : ''}</span>
            <span style={{ textAlign: 'right' }}>{l.credit ? taka(l.credit) : ''}</span>
            <strong style={{ textAlign: 'right' }}>{taka(l.balance)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function AccountsTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const [open, setOpen] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('expense');

  const add = useMutation({
    mutationFn: () => apiFetch('/ledger/accounts', { method: 'POST', body: JSON.stringify({ code: code.trim(), name: name.trim(), type }) }),
    onSuccess: () => {
      showToast('Account added');
      setCode('');
      setName('');
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the account')),
  });
  const toggle = useMutation({
    mutationFn: (a: Account) => apiFetch(`/ledger/accounts/${a.id}`, { method: 'PATCH', body: JSON.stringify({ active: !a.active }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ledger'] }),
    onError: (e) => showToast(errorText(e, 'Could not change the account')),
  });

  return (
    <>
      {canPost ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Add an account</h3>
          </div>
          <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ width: 100 }}>
              <label>Code</label>
              <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="5500" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 200px' }}>
              <label>Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Cleaning" />
            </div>
            <div className="auth-field" style={{ width: 140 }}>
              <label>Type</label>
              <select className="input" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="btn btn-primary" disabled={!code.trim() || name.trim().length < 2 || add.isPending} onClick={() => add.mutate()}>
              Add
            </button>
          </div>
        </Card>
      ) : null}
      {TYPES.map((t) => {
        const rows = (accounts.data ?? []).filter((a) => a.type === t);
        if (rows.length === 0) return null;
        return (
          <Card key={t} style={{ marginBottom: 12 }}>
            <div className="card-h">
              <h3>{TYPE_LABEL[t]}</h3>
              <span className="muted">{taka(rows.reduce((s, a) => s + a.balance, 0))}</span>
            </div>
            <div style={{ padding: 12, display: 'grid', gap: 6 }}>
              {rows.map((a) => (
                <div key={a.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderBottom: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <span className="muted" style={{ minWidth: 48 }}>{a.code}</span>
                    <span style={a.active ? undefined : { textDecoration: 'line-through' }}>{a.name}</span>
                    {!a.active ? <Badge variant="muted">Retired</Badge> : null}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <strong>{taka(a.balance)}</strong>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === a.id ? null : a.id))}>
                      {open === a.id ? 'Hide' : 'Ledger'}
                    </button>
                    {canPost && !a.system ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(a)}>
                        {a.active ? 'Retire' : 'Reinstate'}
                      </button>
                    ) : null}
                  </div>
                  {open === a.id ? <AccountLedger account={a} /> : null}
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </>
  );
}

type DraftLine = { accountId: string; debit: string; credit: string };
const blank = (): DraftLine => ({ accountId: '', debit: '', credit: '' });

function JournalTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const entries = useQuery({ queryKey: ['ledger', 'entries'], queryFn: async () => (await apiFetch<{ entries: Entry[] }>('/ledger/entries')).entries });
  const [entryDate, setEntryDate] = useState(today());
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([blank(), blank()]);

  const debits = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const credits = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const complete = lines.every((l) => l.accountId && (Number(l.debit) > 0) !== (Number(l.credit) > 0));
  const balanced = debits > 0 && debits === credits;

  const post = useMutation({
    mutationFn: () =>
      apiFetch('/ledger/entries', {
        method: 'POST',
        body: JSON.stringify({
          entryDate,
          memo: memo.trim(),
          lines: lines.map((l) => ({ accountId: l.accountId, debitBdt: Number(l.debit) || 0, creditBdt: Number(l.credit) || 0 })),
        }),
      }),
    onSuccess: () => {
      showToast('Entry posted');
      setMemo('');
      setLines([blank(), blank()]);
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not post the entry')),
  });
  const reverse = useMutation({
    mutationFn: (id: string) => apiFetch(`/ledger/entries/${id}/reverse`, { method: 'POST', body: '{}' }),
    onSuccess: () => {
      showToast('Entry reversed');
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not reverse the entry')),
  });
  const importPayments = useMutation({
    mutationFn: () => apiFetch<{ posted: number; skippedClosed: number }>('/ledger/import-payments', { method: 'POST', body: '{}' }),
    onSuccess: (r) => {
      showToast(`${r.posted} payment${r.posted === 1 ? '' : 's'} posted${r.skippedClosed ? ` · ${r.skippedClosed} dated in a closed period left out` : ''}`);
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not import payments')),
  });

  const usable = (accounts.data ?? []).filter((a) => a.active);
  const setLine = (i: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <>
      {canPost ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Post an entry</h3>
            <button type="button" className="btn btn-soft btn-sm" disabled={importPayments.isPending} onClick={() => importPayments.mutate()}>
              Import invoice payments
            </button>
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <div className="auth-field" style={{ width: 170 }}>
                <label>Date</label>
                <input className="input" type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
              </div>
              <div className="auth-field" style={{ flex: '1 1 260px' }}>
                <label>Description</label>
                <input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="November rent" />
              </div>
            </div>
            {lines.map((l, i) => (
              <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <select className="input" style={{ flex: '1 1 220px' }} value={l.accountId} onChange={(e) => setLine(i, { accountId: e.target.value })}>
                  <option value="">Account…</option>
                  {usable.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
                <input className="input" style={{ width: 120 }} type="number" min={0} placeholder="Debit" value={l.debit} onChange={(e) => setLine(i, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} />
                <input className="input" style={{ width: 120 }} type="number" min={0} placeholder="Credit" value={l.credit} onChange={(e) => setLine(i, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} />
                {lines.length > 2 ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, blank()])}>
                Add a line
              </button>
              <span className={balanced || !(debits || credits) ? 'muted' : undefined} style={balanced || !(debits || credits) ? undefined : { color: 'var(--color-danger, #c44)' }}>
                Debits {taka(debits)} · credits {taka(credits)}
                {balanced ? ' · balanced' : debits || credits ? ` · out by ${taka(Math.abs(debits - credits))}` : ''}
              </span>
              <button type="button" className="btn btn-primary" disabled={!balanced || !complete || memo.trim().length < 3 || post.isPending} onClick={() => post.mutate()}>
                Post
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      <Card>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {entries.data && entries.data.length === 0 ? <p className="muted" style={{ textAlign: 'center', padding: 24 }}>Nothing posted yet</p> : null}
          {(entries.data ?? []).map((e) => (
            <div key={e.id} style={{ padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10, fontSize: 13 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <strong>#{e.number}</strong>
                  <span className="muted">{e.entryDate}</span>
                  <span>{e.memo}</span>
                  {e.source === 'invoicePayment' ? <Badge variant="blue">Payment</Badge> : null}
                  {e.reverses ? <Badge variant="muted">Reverses #{e.reverses.number}</Badge> : null}
                  {e.reversedBy ? <Badge variant="orange">Reversed by #{e.reversedBy.number}</Badge> : null}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="muted">by {e.postedByName}</span>
                  {canPost && !e.reverses && !e.reversedBy ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={reverse.isPending}
                      onClick={() => {
                        if (window.confirm(`Reverse entry #${e.number}? A mirror entry is posted today; the original stays on the books.`)) reverse.mutate(e.id);
                      }}
                    >
                      Reverse
                    </button>
                  ) : null}
                </div>
              </div>
              <div style={{ display: 'grid', gap: 2, marginTop: 6 }}>
                {e.lines.map((l, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 100px 100px', gap: 8, paddingLeft: l.credit ? 24 : 0 }}>
                    <span>
                      {l.code} · {l.name}
                    </span>
                    <span style={{ textAlign: 'right' }}>{l.debit ? taka(l.debit) : ''}</span>
                    <span style={{ textAlign: 'right' }}>{l.credit ? taka(l.credit) : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function TrialBalanceTab() {
  const [asOf, setAsOf] = useState('');
  const tb = useQuery({ queryKey: ['ledger', 'trial', asOf], queryFn: () => apiFetch<TrialBalance>(`/ledger/trial-balance${asOf ? `?asOf=${asOf}` : ''}`) });
  const rows = (tb.data?.accounts ?? []).filter((a) => a.debit || a.credit);
  return (
    <Card>
      <div className="card-h">
        <h3>Trial balance</h3>
        <input className="input" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} style={{ width: 170 }} title="As of" />
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 4, fontSize: 13 }}>
        <div className="muted" style={{ display: 'grid', gridTemplateColumns: '60px 1fr 110px 110px', gap: 8 }}>
          <span>Code</span>
          <span>Account</span>
          <span style={{ textAlign: 'right' }}>Debit</span>
          <span style={{ textAlign: 'right' }}>Credit</span>
        </div>
        {rows.length === 0 ? <span className="muted">Nothing posted{asOf ? ` by ${asOf}` : ''}</span> : null}
        {rows.map((a) => {
          const net = a.debit - a.credit;
          return (
            <div key={a.id} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 110px 110px', gap: 8 }}>
              <span className="muted">{a.code}</span>
              <span>{a.name}</span>
              <span style={{ textAlign: 'right' }}>{net > 0 ? taka(net) : ''}</span>
              <span style={{ textAlign: 'right' }}>{net < 0 ? taka(-net) : ''}</span>
            </div>
          );
        })}
        {tb.data ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 110px 110px', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 6, fontWeight: 600 }}>
              <span />
              <span>
                Totals {tb.data.totals.balanced ? <Badge variant="success">Balanced</Badge> : <Badge variant="danger">Out of balance</Badge>}
              </span>
              <span style={{ textAlign: 'right' }}>{taka(tb.data.totals.debit)}</span>
              <span style={{ textAlign: 'right' }}>{taka(tb.data.totals.credit)}</span>
            </div>
            <div className="muted" style={{ marginTop: 8 }}>
              Income {taka(tb.data.income)} · expenses {taka(tb.data.expenses)} · <strong>net {taka(tb.data.netIncome)}</strong>
            </div>
          </>
        ) : null}
      </div>
    </Card>
  );
}

type Statement = {
  incomeStatement: { income: Array<{ id: string; code: string; name: string; amount: number }>; expenses: Array<{ id: string; code: string; name: string; amount: number }>; totalIncome: number; totalExpenses: number; netProfit: number };
  balanceSheet: {
    assets: Array<{ id: string; code: string; name: string; amount: number }>;
    liabilities: Array<{ id: string; code: string; name: string; amount: number }>;
    equity: Array<{ id: string; code: string; name: string; amount: number }>;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
    earnings: number;
    balanced: boolean;
  };
};

function Section({ title, rows, total }: { title: string; rows: Array<{ id: string; code: string; name: string; amount: number }>; total: number }) {
  return (
    <div style={{ display: 'grid', gap: 2 }}>
      <strong>{title}</strong>
      {rows.map((r) => (
        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 120px', gap: 8 }}>
          <span className="muted">{r.code}</span>
          <span>{r.name}</span>
          <span style={{ textAlign: 'right' }}>{taka(r.amount)}</span>
        </div>
      ))}
      <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 120px', gap: 8, borderTop: '1px solid var(--color-border)', fontWeight: 600 }}>
        <span />
        <span>Total</span>
        <span style={{ textAlign: 'right' }}>{taka(total)}</span>
      </div>
    </div>
  );
}

/** The income statement for a period and the balance sheet at its end. */
function StatementsTab() {
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(today());
  const st = useQuery({ queryKey: ['ledger', 'statements', from, to], queryFn: () => apiFetch<Statement>(`/ledger/statements?from=${from}&to=${to}`), enabled: Boolean(from && to && to >= from) });
  const d = st.data;
  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        <span className="muted">From</span>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 170 }} />
        <span className="muted">to</span>
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 170 }} />
      </div>
      {d ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <Card>
            <div className="card-h">
              <h3>Income statement</h3>
            </div>
            <div style={{ padding: 16, display: 'grid', gap: 12, fontSize: 13 }}>
              <Section title="Income" rows={d.incomeStatement.income} total={d.incomeStatement.totalIncome} />
              <Section title="Expenses" rows={d.incomeStatement.expenses} total={d.incomeStatement.totalExpenses} />
              <strong style={{ fontSize: 15 }}>
                {d.incomeStatement.netProfit >= 0 ? 'Net profit' : 'Net loss'} {taka(Math.abs(d.incomeStatement.netProfit))}
              </strong>
            </div>
          </Card>
          <Card>
            <div className="card-h">
              <h3>Balance sheet at {to}</h3>
              {d.balanceSheet.balanced ? <Badge variant="success">Balances</Badge> : <Badge variant="danger">Does not balance</Badge>}
            </div>
            <div style={{ padding: 16, display: 'grid', gap: 12, fontSize: 13 }}>
              <Section title="Assets" rows={d.balanceSheet.assets} total={d.balanceSheet.totalAssets} />
              <Section title="Liabilities" rows={d.balanceSheet.liabilities} total={d.balanceSheet.totalLiabilities} />
              <Section
                title="Equity"
                rows={[...d.balanceSheet.equity, { id: 'earnings', code: '', name: 'Earnings not yet closed', amount: d.balanceSheet.earnings }]}
                total={d.balanceSheet.totalEquity + d.balanceSheet.earnings}
              />
            </div>
          </Card>
        </div>
      ) : null}
    </>
  );
}

type Receivables = {
  buckets: Record<'0-30' | '31-60' | '61-90' | '90+', number>;
  totalDueBdt: number;
  invoices: Array<{ id: string; number: string; patient: { id: string; name: string }; totalBdt: number; paidBdt: number; dueBdt: number; days: number; bucket: string }>;
};

/** What patients owe, aged from billing. */
function ReceivablesTab() {
  const r = useQuery({ queryKey: ['ledger', 'receivables'], queryFn: () => apiFetch<Receivables>('/ledger/receivables') });
  return (
    <Card>
      <div className="card-h">
        <h3>Patients owe</h3>
        <strong>{r.data ? taka(r.data.totalDueBdt) : ''}</strong>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 10, fontSize: 13 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {r.data
            ? (Object.entries(r.data.buckets) as Array<[string, number]>).map(([k, v]) => (
                <div key={k} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, minWidth: 110 }}>
                  <div className="muted">{k} days</div>
                  <strong>{taka(v)}</strong>
                </div>
              ))
            : null}
        </div>
        {(r.data?.invoices ?? []).map((i) => (
          <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 90px 110px', gap: 8 }}>
            <span className="muted">{i.number}</span>
            <span>{i.patient.name}</span>
            <span className="muted">{i.days} days</span>
            <strong style={{ textAlign: 'right' }}>{taka(i.dueBdt)}</strong>
          </div>
        ))}
        {r.data && r.data.invoices.length === 0 ? <span className="muted">Nothing outstanding</span> : null}
      </div>
    </Card>
  );
}

function PeriodTab({ canClose }: { canClose: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const period = useQuery({ queryKey: ['ledger', 'period'], queryFn: () => apiFetch<{ closedThrough: string | null; closedAt: string | null }>('/ledger/period') });
  const [through, setThrough] = useState('');
  const close = useMutation({
    mutationFn: () => apiFetch('/ledger/period/close', { method: 'POST', body: JSON.stringify({ through }) }),
    onSuccess: () => {
      showToast(`Books closed through ${through}`);
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not close the period')),
  });
  return (
    <Card>
      <div className="card-h">
        <h3>Closing the books</h3>
      </div>
      <div style={{ padding: 16, display: 'grid', gap: 12, fontSize: 14 }}>
        <div>
          {period.data?.closedThrough ? (
            <>
              Closed through <strong>{period.data.closedThrough}</strong>. Nothing can be posted or reversed on or before that date.
            </>
          ) : (
            'No period has been closed.'
          )}
        </div>
        {canClose ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ width: 180 }}>
              <label>Close through</label>
              <input className="input" type="date" value={through} max={today()} onChange={(e) => setThrough(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!through || close.isPending}
              onClick={() => {
                if (window.confirm(`Close the books through ${through}? This cannot be undone here.`)) close.mutate();
              }}
            >
              Close period
            </button>
          </div>
        ) : (
          <span className="muted">Closing a period needs the CFO&rsquo;s permission.</span>
        )}
      </div>
    </Card>
  );
}

export default function LedgerPage() {
  const { can, isLoading } = useMyPermissions();
  const [tab, setTab] = useState<'accounts' | 'journal' | 'trial' | 'statements' | 'receivables' | 'period'>('journal');
  const tabs = [
    ['journal', 'Journal'],
    ['accounts', 'Chart of accounts'],
    ['trial', 'Trial balance'],
    ['statements', 'Statements'],
    ['receivables', 'Receivables'],
    ['period', 'Period'],
  ] as const;

  return (
    <AdminPortal activePage="ledger" title="Accounts">
      <PageHeader
        title="Accounts"
        subtitle="General ledger: double-entry journals, the chart of accounts and the trial balance"
        actions={
          can('ledger:read') ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {tabs.map(([id, label]) => (
                <button key={id} type="button" className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-soft'}`} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
          ) : null
        }
      />
      {isLoading ? null : !can('ledger:read') ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            The ledger is kept by the accountant and the CFO. Ask your administrator for an accounting role.
          </p>
        </Card>
      ) : tab === 'accounts' ? (
        <AccountsTab canPost={can('ledger:post')} />
      ) : tab === 'journal' ? (
        <JournalTab canPost={can('ledger:post')} />
      ) : tab === 'trial' ? (
        <TrialBalanceTab />
      ) : tab === 'statements' ? (
        <StatementsTab />
      ) : tab === 'receivables' ? (
        <ReceivablesTab />
      ) : (
        <PeriodTab canClose={can('fiscalperiod:close')} />
      )}
    </AdminPortal>
  );
}
