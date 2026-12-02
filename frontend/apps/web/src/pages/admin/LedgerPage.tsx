import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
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
  lines: Array<{ id: string; accountId: string; code: string; name: string; debit: number; credit: number; memo: string | null; costCentre: CostCentre | null }>;
  total: number;
};
type CostCentre = { id: string; code: string; name: string; active?: boolean };
type TrialBalance = { accounts: Account[]; totals: { debit: number; credit: number; balanced: boolean }; income: number; expenses: number; netIncome: number };

const TYPE_LABEL: Record<AccountType, string> = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Expenses' };
const TYPES = Object.keys(TYPE_LABEL) as AccountType[];
const taka = (n: number) => `${n < 0 ? '−' : ''}৳${Math.abs(n).toLocaleString('en-BD')}`;
const today = () => new Date().toLocaleDateString('en-CA');
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function useCostCentres() {
  return useQuery({ queryKey: ['ledger', 'cost-centres'], queryFn: async () => (await apiFetch<{ costCentres: CostCentre[] }>('/ledger/cost-centres')).costCentres });
}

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

type DraftLine = { accountId: string; debit: string; credit: string; costCentreId: string };
const blank = (): DraftLine => ({ accountId: '', debit: '', credit: '', costCentreId: '' });

function JournalTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const centres = useCostCentres();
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
          lines: lines.map((l) => ({ accountId: l.accountId, debitBdt: Number(l.debit) || 0, creditBdt: Number(l.credit) || 0, costCentreId: l.costCentreId || null })),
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
  const typeOf = (id: string) => (accounts.data ?? []).find((a) => a.id === id)?.type;
  const liveCentres = (centres.data ?? []).filter((c) => c.active);
  const retag = useMutation({
    mutationFn: ({ lineId, costCentreId }: { lineId: string; costCentreId: string | null }) => apiFetch(`/ledger/lines/${lineId}/cost-centre`, { method: 'PUT', body: JSON.stringify({ costCentreId }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ledger'] }),
    onError: (e) => showToast(errorText(e, 'Could not change the cost centre')),
  });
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
                {liveCentres.length && (typeOf(l.accountId) === 'income' || typeOf(l.accountId) === 'expense') ? (
                  <select className="input" style={{ width: 160 }} value={l.costCentreId} onChange={(e) => setLine(i, { costCentreId: e.target.value })}>
                    <option value="">No cost centre</option>
                    {liveCentres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                ) : null}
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
                    <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {l.code} · {l.name}
                      {canPost && liveCentres.length && (typeOf(l.accountId) === 'income' || typeOf(l.accountId) === 'expense') ? (
                        <select
                          className="input"
                          style={{ width: 150, padding: '2px 6px', fontSize: 12 }}
                          value={l.costCentre?.id ?? ''}
                          disabled={retag.isPending}
                          onChange={(ev) => retag.mutate({ lineId: l.id, costCentreId: ev.target.value || null })}
                          title="Cost centre"
                        >
                          <option value="">No cost centre</option>
                          {liveCentres.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                      ) : l.costCentre ? (
                        <Badge variant="muted">{l.costCentre.code}</Badge>
                      ) : null}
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

type CentreReport = { centres: Array<{ costCentre: CostCentre | null; income: number; expenses: number; net: number; lines: Array<{ code: string; name: string; type: string; amount: number }> }> };

function CostCentresTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const centres = useCostCentres();
  const [form, setForm] = useState({ code: '', name: '' });
  const [range, setRange] = useState(() => ({ from: `${today().slice(0, 8)}01`, to: today() }));
  const report = useQuery({ queryKey: ['ledger', 'centre-report', range], queryFn: () => apiFetch<CentreReport>(`/ledger/cost-centres/report?from=${range.from}&to=${range.to}`) });
  const add = useMutation({
    mutationFn: () => apiFetch('/ledger/cost-centres', { method: 'POST', body: JSON.stringify({ code: form.code.trim(), name: form.name.trim() }) }),
    onSuccess: () => {
      setForm({ code: '', name: '' });
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the cost centre')),
  });
  const toggle = useMutation({
    mutationFn: (c: CostCentre) => apiFetch(`/ledger/cost-centres/${c.id}`, { method: 'PATCH', body: JSON.stringify({ active: !c.active }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ledger'] }),
    onError: (e) => showToast(errorText(e, 'Could not change the cost centre')),
  });
  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>Cost centres</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(centres.data ?? []).map((c) => (
              <span key={c.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <Badge variant={c.active ? 'blue' : 'muted'}>
                  {c.code} · {c.name}
                </Badge>
                {canPost ? (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(c)}>
                    {c.active ? 'Retire' : 'Restore'}
                  </button>
                ) : null}
              </span>
            ))}
            {centres.data && centres.data.length === 0 ? <span className="muted">None yet: add a ward, a department or a service.</span> : null}
          </div>
          {canPost ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input className="input" style={{ width: 100 }} placeholder="Code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
              <input className="input" style={{ width: 220 }} placeholder="Name, e.g. Outpatients" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              <button type="button" className="btn btn-soft btn-sm" disabled={!form.code.trim() || form.name.trim().length < 2 || add.isPending} onClick={() => add.mutate()}>
                Add
              </button>
            </div>
          ) : null}
        </div>
      </Card>
      <Card>
        <div className="card-h">
          <h3>Profit and loss by cost centre</h3>
          <span style={{ display: 'flex', gap: 6 }}>
            <input className="input" style={{ width: 160 }} type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
            <input className="input" style={{ width: 160 }} type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </span>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 10, fontSize: 13 }}>
          {(report.data?.centres ?? []).map((c) => (
            <div key={c.costCentre?.id ?? 'none'}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong>{c.costCentre ? `${c.costCentre.code} · ${c.costCentre.name}` : 'Not assigned to a centre'}</strong>
                <span>
                  income {taka(c.income)} · costs {taka(c.expenses)} · <strong>{taka(c.net)}</strong>
                </span>
              </div>
              {c.lines.map((l) => (
                <div key={l.code} className="muted" style={{ display: 'flex', justifyContent: 'space-between', paddingLeft: 12 }}>
                  <span>
                    {l.code} · {l.name}
                  </span>
                  <span>{taka(l.amount)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

type BudgetLine = { account: { id: string; code: string; name: string; type: string }; costCentre: CostCentre | null; budgetBdt: number; actualBdt: number; varianceBdt: number; usedPercent: number | null; favourable: boolean };
const addMonths = (period: string, n: number) => {
  const d = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/** Monthly budgets per income or expense account (optionally per cost centre), and budget against actual. */
function BudgetsTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const centres = useCostCentres();
  const [start, setStart] = useState(() => `${today().slice(0, 4)}-01`);
  const end = addMonths(start, 11);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(start, i));
  const [accountId, setAccountId] = useState('');
  const [centreId, setCentreId] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [through, setThrough] = useState(() => today().slice(0, 7));
  const budgets = useQuery({
    queryKey: ['ledger', 'budgets', start],
    queryFn: async () => (await apiFetch<{ budgets: Array<{ period: string; account: { id: string }; costCentre: { id: string } | null; amountBdt: number }> }>(`/ledger/budgets?from=${start}&to=${end}`)).budgets,
  });
  const report = useQuery({
    queryKey: ['ledger', 'budget-report', start, through],
    queryFn: async () => (await apiFetch<{ lines: BudgetLine[] }>(`/ledger/budgets/report?from=${start}&to=${through < start ? start : through > end ? end : through}`)).lines,
  });
  const pick = (a: string, c: string) => {
    setAccountId(a);
    setCentreId(c);
    const mine = (budgets.data ?? []).filter((b) => b.account.id === a && (b.costCentre?.id ?? '') === c);
    setAmounts(Object.fromEntries(mine.map((b) => [b.period, String(b.amountBdt)])));
  };
  const save = useMutation({
    mutationFn: () =>
      apiFetch('/ledger/budgets', {
        method: 'PUT',
        body: JSON.stringify({ accountId, costCentreId: centreId || null, months: months.filter((m) => amounts[m] !== undefined && amounts[m] !== '').map((m) => ({ period: m, amountBdt: Math.round(Number(amounts[m])) })) }),
      }),
    onSuccess: () => {
      showToast('Budget saved');
      void qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not save the budget')),
  });
  const pl = (accounts.data ?? []).filter((a) => a.active && (a.type === 'income' || a.type === 'expense'));
  const filled = months.filter((m) => amounts[m] !== undefined && amounts[m] !== '');
  return (
    <>
      {canPost ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Set a budget</h3>
            <input className="input" style={{ width: 180 }} type="month" value={start} onChange={(e) => setStart(e.target.value)} title="First month" />
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select className="input" style={{ width: 260 }} value={accountId} onChange={(e) => pick(e.target.value, centreId)}>
                <option value="">Income or expense account…</option>
                {pl.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.name}
                  </option>
                ))}
              </select>
              <select className="input" style={{ width: 220 }} value={centreId} onChange={(e) => pick(accountId, e.target.value)}>
                <option value="">The whole clinic</option>
                {(centres.data ?? []).filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 6 }}>
              {months.map((m) => (
                <div key={m} className="auth-field">
                  <label>{m}</label>
                  <input className="input" type="number" min={0} value={amounts[m] ?? ''} onChange={(e) => setAmounts((a) => ({ ...a, [m]: e.target.value }))} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-soft btn-sm" disabled={!amounts[months[0]!]} onClick={() => setAmounts((a) => Object.fromEntries(months.map((m) => [m, a[months[0]!] ?? ''])))}>
                Same every month
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={!accountId || filled.length === 0 || save.isPending} onClick={() => save.mutate()}>
                Save {filled.length} month(s)
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      <Card>
        <div className="card-h">
          <h3>
            Budget against actual, {start} to {through < start ? start : through > end ? end : through}
          </h3>
          <input className="input" style={{ width: 180 }} type="month" value={through} onChange={(e) => setThrough(e.target.value)} title="Through month" />
        </div>
        <div style={{ padding: 12, overflowX: 'auto' }}>
          {report.data && report.data.length === 0 ? <span className="muted">No budget set and nothing posted in this span</span> : null}
          {report.data && report.data.length ? (
            <table className="cc-table" style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Cost centre</th>
                  <th>Budget</th>
                  <th>Actual</th>
                  <th>Variance</th>
                  <th>Used</th>
                </tr>
              </thead>
              <tbody>
                {report.data.map((l) => (
                  <tr key={`${l.account.id}:${l.costCentre?.id ?? ''}`}>
                    <td>
                      {l.account.code} · {l.account.name}
                    </td>
                    <td>{l.costCentre ? `${l.costCentre.code} · ${l.costCentre.name}` : 'Whole clinic'}</td>
                    <td>{taka(l.budgetBdt)}</td>
                    <td>{taka(l.actualBdt)}</td>
                    <td style={{ color: l.budgetBdt === 0 ? undefined : l.favourable ? 'var(--color-success, #067647)' : 'var(--color-danger, #c44)' }}>{taka(l.varianceBdt)}</td>
                    <td>{l.usedPercent === null ? '—' : `${l.usedPercent}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      </Card>
    </>
  );
}

type Reconciliation = {
  bookBalanceBdt: number;
  statementBalanceBdt: number | null;
  matched: Array<{ id: string; date: string; description: string; amountBdt: number; matchedByName: string | null }>;
  notInBooks: Array<{ id: string; date: string; description: string; reference: string | null; amountBdt: number }>;
  notThroughBank: Array<{ id: string; entryNumber: number; date: string; memo: string; amountBdt: number }>;
  unrecordedBdt: number;
  unclearedBdt: number;
  differenceBdt: number | null;
  reconciled: boolean;
};

/** Paste a statement as `date, description, amount` lines (amount negative for money out). */
const parseStatement = (text: string) =>
  text
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const parts = row.split(',').map((x) => x.trim());
      const amount = Number((parts[parts.length - 1] ?? '').replace(/[^0-9.-]/g, ''));
      return { date: parts[0] ?? '', description: parts.slice(1, -1).join(', ') || 'Statement line', amountBdt: Math.round(amount) };
    });

function BankTab({ canPost }: { canPost: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const banks = (accounts.data ?? []).filter((a) => a.type === 'asset' && a.active);
  const [accountId, setAccountId] = useState('');
  const account = accountId || banks.find((a) => a.code === '1010')?.id || banks[0]?.id || '';
  const [through, setThrough] = useState(today());
  const [statementBalance, setStatementBalance] = useState('');
  const [paste, setPaste] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const rec = useQuery({
    queryKey: ['ledger', 'rec', account, through, statementBalance],
    queryFn: () => apiFetch<Reconciliation>(`/ledger/bank/reconciliation?accountId=${account}&through=${through}${statementBalance.trim() ? `&statementBalanceBdt=${Math.round(Number(statementBalance))}` : ''}`),
    enabled: Boolean(account),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['ledger', 'rec'] });
  const fail = (fallback: string) => (e: unknown) => showToast(errorText(e, fallback));
  const lines = parseStatement(paste);
  const bad = lines.filter((l) => !/^\d{4}-\d{2}-\d{2}$/.test(l.date) || !Number.isFinite(l.amountBdt) || l.amountBdt === 0);
  const importIt = useMutation({
    mutationFn: () => apiFetch<{ imported: number }>('/ledger/bank/statement', { method: 'POST', body: JSON.stringify({ accountId: account, lines }) }),
    onSuccess: (r) => {
      showToast(`${r.imported} statement line(s) imported`);
      setPaste('');
      refresh();
    },
    onError: fail('Could not import the statement'),
  });
  const auto = useMutation({
    mutationFn: () => apiFetch<{ matched: number }>('/ledger/bank/auto-match', { method: 'POST', body: JSON.stringify({ accountId: account }) }),
    onSuccess: (r) => {
      showToast(`${r.matched} matched; anything less certain is left for you`);
      refresh();
    },
    onError: fail('Could not match'),
  });
  const match = useMutation({
    mutationFn: ({ id, journalLineId }: { id: string; journalLineId: string }) => apiFetch(`/ledger/bank/statement-lines/${id}/match`, { method: 'POST', body: JSON.stringify({ journalLineId }) }),
    onSuccess: () => {
      setPicking(null);
      refresh();
    },
    onError: fail('Could not match'),
  });
  const unmatch = useMutation({
    mutationFn: (id: string) => apiFetch(`/ledger/bank/statement-lines/${id}/unmatch`, { method: 'POST', body: '{}' }),
    onSuccess: refresh,
    onError: fail('Could not unmatch'),
  });
  const r = rec.data;
  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <div style={{ padding: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ width: 220 }}>
            <label>Account</label>
            <select className="input" value={account} onChange={(e) => setAccountId(e.target.value)}>
              {banks.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ width: 160 }}>
            <label>Statement date</label>
            <input className="input" type="date" value={through} onChange={(e) => setThrough(e.target.value)} />
          </div>
          <div className="auth-field" style={{ width: 170 }}>
            <label>Statement closing balance</label>
            <input className="input" type="number" value={statementBalance} onChange={(e) => setStatementBalance(e.target.value)} />
          </div>
          {canPost ? (
            <button type="button" className="btn btn-soft btn-sm" disabled={!account || auto.isPending} onClick={() => auto.mutate()}>
              Match automatically
            </button>
          ) : null}
        </div>
      </Card>
      {r ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Reconciliation</h3>
            {r.differenceBdt === null ? <Badge variant="muted">Enter the statement balance</Badge> : r.reconciled ? <Badge variant="success">Reconciled</Badge> : <Badge variant="orange">Out by {taka(r.differenceBdt)}</Badge>}
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 10, fontSize: 13 }}>
            <div>
              Books {taka(r.bookBalanceBdt)} · plus on the statement, not in the books {taka(r.unrecordedBdt)} · = {taka(r.bookBalanceBdt + r.unrecordedBdt)}
              {r.statementBalanceBdt !== null ? (
                <>
                  {' '}
                  · statement {taka(r.statementBalanceBdt)} · plus in the books, not yet through the bank {taka(r.unclearedBdt)} · = {taka(r.statementBalanceBdt + r.unclearedBdt)}
                </>
              ) : null}
            </div>
            <div>
              <strong>On the statement, not in the books</strong>
              {r.notInBooks.length === 0 ? <div className="muted">Nothing</div> : null}
              {r.notInBooks.map((l) => (
                <div key={l.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>
                    {l.date} · {l.description} · {taka(l.amountBdt)}
                  </span>
                  {canPost ? (
                    picking === l.id ? (
                      <select className="input" style={{ width: 280 }} defaultValue="" onChange={(e) => e.target.value && match.mutate({ id: l.id, journalLineId: e.target.value })}>
                        <option value="">Book line of {taka(l.amountBdt)}…</option>
                        {r.notThroughBank
                          .filter((b) => b.amountBdt === l.amountBdt)
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              #{b.entryNumber} {b.date} {b.memo}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicking(l.id)}>
                        Match
                      </button>
                    )
                  ) : null}
                </div>
              ))}
            </div>
            <div>
              <strong>In the books, not yet through the bank</strong>
              {r.notThroughBank.length === 0 ? <div className="muted">Nothing</div> : null}
              {r.notThroughBank.map((b) => (
                <div key={b.id}>
                  #{b.entryNumber} · {b.date} · {b.memo} · {taka(b.amountBdt)}
                </div>
              ))}
            </div>
            {r.matched.length ? (
              <details>
                <summary>{r.matched.length} matched</summary>
                {r.matched.map((l) => (
                  <div key={l.id} className="muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {l.date} · {l.description} · {taka(l.amountBdt)} · by {l.matchedByName}
                    {canPost ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={unmatch.isPending} onClick={() => unmatch.mutate(l.id)}>
                        Unmatch
                      </button>
                    ) : null}
                  </div>
                ))}
              </details>
            ) : null}
          </div>
        </Card>
      ) : null}
      {canPost ? (
        <Card>
          <div className="card-h">
            <h3>Import a statement</h3>
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 8 }}>
            <textarea
              className="input"
              style={{ minHeight: 120, fontFamily: 'monospace' }}
              placeholder={'2026-11-01, Cash deposit, 25000\n2026-11-02, Cheque 1041, -12000\n2026-11-03, Service charge, -115'}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={!account || lines.length === 0 || bad.length > 0 || importIt.isPending} onClick={() => importIt.mutate()}>
                Import {lines.length || ''} line(s)
              </button>
              {bad.length ? <span style={{ color: 'var(--color-danger, #c44)', fontSize: 13 }}>{bad.length} line(s) need a YYYY-MM-DD date and a non-zero amount</span> : null}
            </div>
          </div>
        </Card>
      ) : null}
    </>
  );
}

export default function LedgerPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const { can, isLoading } = useMyPermissions();
  const [tab, setTab] = useState<'accounts' | 'journal' | 'trial' | 'statements' | 'centres' | 'budgets' | 'bank' | 'receivables' | 'period'>('journal');
  const tabs = [
    ['journal', 'Journal'],
    ['accounts', 'Chart of accounts'],
    ['trial', 'Trial balance'],
    ['statements', 'Statements'],
    ['centres', 'Cost centres'],
    ['budgets', 'Budgets'],
    ['bank', 'Bank'],
    ['receivables', 'Receivables'],
    ['period', 'Period'],
  ] as const;

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="ledger" title="Accounts">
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
      ) : tab === 'centres' ? (
        <CostCentresTab canPost={can('ledger:post')} />
      ) : tab === 'budgets' ? (
        <BudgetsTab canPost={can('ledger:post')} />
      ) : tab === 'bank' ? (
        <BankTab canPost={can('ledger:post')} />
      ) : tab === 'receivables' ? (
        <ReceivablesTab />
      ) : (
        <PeriodTab canClose={can('fiscalperiod:close')} />
      )}
    </Shell>
  );
}
