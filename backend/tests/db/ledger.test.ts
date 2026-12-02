import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { ledgerRoutes } from '../../apps/api/src/routes/ledger.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * The general ledger: entries balance or are refused, are undone only by a
 * single reversal, cannot land in a closed period, and invoice payments are
 * imported once however often the import runs.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let otherOrgId: string;
let patientId: string;
const tokens: Record<'accountant' | 'cfo' | 'admin' | 'owner', string> = {} as never;
const stamp = `${Date.now()}`;
let seq = 0;

// Dates as the clinic sees them (Asia/Dhaka), which is how the ledger dates an
// entry and judges "today". By UTC the day turns six hours late, and for those
// hours a close "through today" was really through yesterday and was accepted.
const clinicDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' });
const daysAgo = (n: number) => clinicDay.format(new Date(Date.now() - n * 86_400_000));

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(async (api) => ledgerRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `ledger-${stamp}`, name: 'Ledger Clinic', timezone: 'Asia/Dhaka' } })).id;
  const user = async (key: keyof typeof tokens, role: string, preset?: string) => {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `016${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  };
  await user('accountant', 'admin', 'accountant');
  await user('cfo', 'admin', 'cfo');
  await user('admin', 'admin');
  await user('owner', 'org_owner');
  patientId = (
    await prisma.patient.create({
      data: { id: `P-GL-${stamp}`, organizationId: orgId, name: 'Ledger Patient', init: 'LP', age: 40, sex: 'F', blood: 'O+', phone: `0139${stamp.slice(-7)}` },
    })
  ).id;

  // Another clinic's takings, which no import of this clinic's may touch.
  otherOrgId = (await prisma.organization.create({ data: { slug: `ledger-other-${stamp}`, name: 'Other Clinic', timezone: 'Asia/Dhaka' } })).id;
  const other = await prisma.patient.create({
    data: { id: `P-GL-O-${stamp}`, organizationId: otherOrgId, name: 'Other Patient', init: 'OP', age: 30, sex: 'M', blood: 'A+', phone: `0138${stamp.slice(-7)}` },
  });
  await prisma.invoice.create({
    data: { organizationId: otherOrgId, patientId: other.id, number: `GL-O-${stamp}`, status: 'paid', totalBdt: 4321, paidBdt: 4321, payments: { create: [{ amountBdt: 4321, method: 'cash' }] } },
  });
});

afterAll(async () => {
  await app?.close();
  // Postings, reversals and their account keys must not stop the clinic being deleted.
  if (orgId) await deleteOrganization(orgId);
  if (otherOrgId) await deleteOrganization(otherOrgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, who: keyof typeof tokens, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[who]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
type Account = { id: string; code: string; balance: number; debit: number; credit: number };
const accounts = async () => {
  const res = await call('GET', '/ledger/accounts', 'accountant');
  expect(res.statusCode, res.body).toBe(200);
  return Object.fromEntries((res.json().accounts as Account[]).map((a) => [a.code, a])) as Record<string, Account>;
};
const post = (who: keyof typeof tokens, entryDate: string, memo: string, lines: Array<[string, number, number]>) =>
  call('POST', '/ledger/entries', who, { entryDate, memo, lines: lines.map(([accountId, debitBdt, creditBdt]) => ({ accountId, debitBdt, creditBdt })) });
const invoice = async (status: string, payments: Array<{ amountBdt: number; method: string; receivedAt?: Date }>) =>
  prisma.invoice.create({
    data: {
      organizationId: orgId,
      patientId,
      number: `GL-${stamp}-${++seq}`,
      status,
      totalBdt: 2000,
      paidBdt: payments.reduce((s, p) => s + p.amountBdt, 0),
      payments: { create: payments },
    },
  });

describe('the general ledger', () => {
  let chart: Record<string, Account>;
  let capital: string;
  let rent: string;

  it('starts every clinic on the default chart, which the accountant can add to', async () => {
    chart = await accounts();
    for (const code of ['1000', '1010', '1020', '3000', '4000', '5100']) expect(chart[code]).toBeDefined();
    const added = await call('POST', '/ledger/accounts', 'accountant', { code: '5500', name: 'Cleaning', type: 'expense' });
    expect(added.statusCode, added.body).toBe(201);
    expect((await call('POST', '/ledger/accounts', 'accountant', { code: '5500', name: 'Again', type: 'expense' })).statusCode).toBe(409);
    // A clinic administrator without a finance role sees none of it.
    expect((await call('GET', '/ledger/accounts', 'admin')).statusCode).toBe(403);
  });

  it('posts an entry only if it balances and every account is this clinic\'s and in use', async () => {
    const [bank, owner, rentAcc] = [chart['1010'].id, chart['3000'].id, chart['5100'].id];
    expect((await post('accountant', daysAgo(40), 'Unbalanced', [[bank, 1000, 0], [owner, 0, 999]])).statusCode).toBe(400);
    expect((await post('accountant', daysAgo(40), 'Both sides', [[bank, 1000, 1000], [owner, 1000, 1000]])).statusCode).toBe(400);
    expect((await post('accountant', daysAgo(40), 'One line', [[bank, 0, 0]])).statusCode).toBe(400);
    expect((await post('accountant', daysAgo(40), 'Unknown', [[bank, 10, 0], ['no-such-account', 0, 10]])).statusCode).toBe(400);

    const spare = (await call('POST', '/ledger/accounts', 'accountant', { code: '5600', name: 'Spare', type: 'expense' })).json().id as string;
    expect((await call('PATCH', `/ledger/accounts/${spare}`, 'accountant', { active: false })).statusCode).toBe(200);
    expect((await post('accountant', daysAgo(40), 'Retired account', [[spare, 10, 0], [bank, 0, 10]])).statusCode).toBe(400);
    expect((await call('PATCH', `/ledger/accounts/${bank}`, 'accountant', { active: false })).statusCode).toBe(409);

    // A clinic administrator without a finance role cannot write the books.
    expect((await post('admin', daysAgo(40), 'Admin entry', [[bank, 10, 0], [owner, 0, 10]])).statusCode).toBe(403);

    const c = await post('accountant', daysAgo(40), 'Owner puts in capital', [[bank, 100_000, 0], [owner, 0, 100_000]]);
    expect(c.statusCode, c.body).toBe(201);
    capital = c.json().id;
    const r = await post('accountant', daysAgo(35), 'October rent', [[rentAcc, 20_000, 0], [bank, 0, 20_000]]);
    expect(r.statusCode, r.body).toBe(201);
    rent = r.json().id;
    expect(r.json()).toMatchObject({ total: 20_000, source: 'manual', postedByName: 'accountant' });
    expect(await prisma.journalLine.count({ where: { entry: { organizationId: orgId } } })).toBe(4);
  });

  it('balances the trial balance and runs each account from its opening balance', async () => {
    const tb = (await call('GET', '/ledger/trial-balance', 'owner')).json();
    expect(tb.totals).toEqual({ debit: 120_000, credit: 120_000, balanced: true });
    expect(tb.netIncome).toBe(-20_000);

    const bank = (await call('GET', `/ledger/accounts/${chart['1010'].id}/ledger?from=${daysAgo(38)}`, 'accountant')).json();
    expect(bank.openingBalance).toBe(100_000);
    expect(bank.lines.map((l: { balance: number }) => l.balance)).toEqual([80_000]);
    expect(bank.closingBalance).toBe(80_000);
  });

  it('undoes an entry with one reversal, and never reverses a reversal', async () => {
    const both = await Promise.all([call('POST', `/ledger/entries/${rent}/reverse`, 'accountant', {}), call('POST', `/ledger/entries/${rent}/reverse`, 'accountant', {})]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const reversal = both.find((r) => r.statusCode === 201)!.json();
    expect(reversal.lines.find((l: { code: string }) => l.code === '5100')).toMatchObject({ debit: 0, credit: 20_000 });
    expect(reversal.reverses.id).toBe(rent);
    expect((await call('POST', `/ledger/entries/${reversal.id}/reverse`, 'accountant', {})).statusCode).toBe(409);

    expect((await call('GET', `/ledger/entries/${rent}`, 'accountant')).json().reversedBy.id).toBe(reversal.id);
    expect((await accounts())['5100'].balance).toBe(0);
  });

  it('imports each invoice payment once, however often and however concurrently it runs', async () => {
    await invoice('partly_paid', [
      { amountBdt: 500, method: 'cash' },
      { amountBdt: 300, method: 'bkash' },
    ]);
    // A voided invoice's money is not income.
    await invoice('void', [{ amountBdt: 999, method: 'cash' }]);

    const first = await call('POST', '/ledger/import-payments', 'accountant');
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ posted: 2, skippedClosed: 0 });
    expect(await prisma.journalEntry.count({ where: { source: 'invoicePayment', lines: { some: { debitBdt: 4321 } } } })).toBe(0);
    expect((await call('POST', '/ledger/import-payments', 'accountant')).json()).toEqual({ posted: 0, skippedClosed: 0 });

    await invoice('paid', [{ amountBdt: 1200, method: 'card' }]);
    const twice = await Promise.all([call('POST', '/ledger/import-payments', 'accountant'), call('POST', '/ledger/import-payments', 'accountant')]);
    expect(twice.map((r) => r.json().posted).sort()).toEqual([0, 1]);

    const after = await accounts();
    expect([after['1000'].balance, after['1020'].balance, after['1010'].balance, after['4000'].balance]).toEqual([500, 300, 101_200, 2000]);
  });

  it('closes the books forward only, and nothing lands in a closed period', async () => {
    expect((await call('POST', '/ledger/period/close', 'accountant', { through: daysAgo(30) })).statusCode).toBe(403);
    expect((await call('POST', '/ledger/period/close', 'cfo', { through: daysAgo(0) })).statusCode).toBe(400);
    const closed = await call('POST', '/ledger/period/close', 'cfo', { through: daysAgo(30) });
    expect(closed.statusCode, closed.body).toBe(200);
    expect((await call('POST', '/ledger/period/close', 'cfo', { through: daysAgo(35) })).statusCode).toBe(409);

    const [bank, owner] = [chart['1010'].id, chart['3000'].id];
    expect((await post('accountant', daysAgo(31), 'Backdated', [[bank, 10, 0], [owner, 0, 10]])).statusCode).toBe(409);
    expect((await call('POST', `/ledger/entries/${capital}/reverse`, 'accountant', { entryDate: daysAgo(31) })).statusCode).toBe(409);

    await invoice('paid', [{ amountBdt: 700, method: 'cash', receivedAt: new Date(Date.now() - 32 * 86_400_000) }]);
    expect((await call('POST', '/ledger/import-payments', 'accountant')).json()).toEqual({ posted: 0, skippedClosed: 1 });
    expect((await call('GET', '/ledger/period', 'owner')).json().closedThrough).toBe(daysAgo(30));
  });

  it('draws an income statement and a balance sheet that balances', async () => {
    const st = (await call('GET', `/ledger/statements?from=${daysAgo(45)}&to=${daysAgo(0)}`, 'owner')).json();
    // Income is the three imported payments; the rent was reversed, so no expense remains.
    expect(st.incomeStatement).toMatchObject({ totalIncome: 2000, totalExpenses: 0, netProfit: 2000 });
    expect(st.incomeStatement.expenses).toEqual([]);
    expect(st.balanceSheet).toMatchObject({ totalAssets: 102_000, totalLiabilities: 0, totalEquity: 100_000, earnings: 2000, balanced: true });

    // As at the day the capital went in, only the capital is on the books.
    const early = (await call('GET', `/ledger/statements?from=${daysAgo(45)}&to=${daysAgo(38)}`, 'owner')).json();
    expect(early.balanceSheet).toMatchObject({ totalAssets: 100_000, totalEquity: 100_000, earnings: 0, balanced: true });
    expect((await call('GET', `/ledger/statements?from=${daysAgo(0)}&to=${daysAgo(5)}`, 'owner')).statusCode).toBe(400);

    // A period that starts after the rent: the income statement leaves it out,
    // while the balance sheet at the period's end still carries its cost.
    const later = (await call('GET', `/ledger/statements?from=${daysAgo(34)}&to=${daysAgo(1)}`, 'owner')).json();
    expect(later.incomeStatement).toMatchObject({ totalIncome: 0, totalExpenses: 0, netProfit: 0 });
    expect(later.balanceSheet).toMatchObject({ totalAssets: 80_000, totalEquity: 100_000, earnings: -20_000, balanced: true });
  });

  it('ages what patients still owe, from billing', async () => {
    await invoice('issued', []).then((i) => prisma.invoice.update({ where: { id: i.id }, data: { totalBdt: 500, issuedAt: new Date(Date.now() - 70 * 86_400_000) } }));
    const r = (await call('GET', '/ledger/receivables', 'accountant')).json();
    // The part-paid invoice owes 1200 this month; the old one 500 at 61-90 days. Paid and void invoices owe nothing.
    expect(r.totalDueBdt).toBe(1700);
    expect(r.buckets).toEqual({ '0-30': 1200, '31-60': 0, '61-90': 500, '90+': 0 });
    expect(r.invoices[0]).toMatchObject({ dueBdt: 500, bucket: '61-90' });
    // Receivables follow invoice:read as well as ledger:read: whoever can see the invoices can see what they add up to.
    expect((await call('GET', '/ledger/receivables', 'admin')).json().totalDueBdt).toBe(1700);
  });

  it('makes an entry wait for a close in progress, then refuses it', async () => {
    // Hold the ledger lock while moving the close forward to cover the entry's
    // date. A post that reads the period without the lock sees the old close
    // and goes through.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const closing = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ledger:${orgId}`}))`;
      await tx.ledgerPeriod.update({ where: { organizationId: orgId }, data: { closedThrough: new Date(`${daysAgo(20)}T00:00:00.000Z`) } });
      locked();
      await held;
    });
    await lockTaken;
    const pending = post('accountant', daysAgo(25), 'Racing the close', [[chart['1010'].id, 10, 0], [chart['3000'].id, 0, 10]]);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await closing;
    expect((await pending).statusCode).toBe(409);
  });
});

describe('cost centres', () => {
  let chart: Record<string, Account>;
  const centre: Record<string, string> = {};
  type Line = { id: string; accountId: string; costCentre: { id: string } | null };
  const postTagged = (lines: Array<[string, number, number, string | null]>) =>
    call('POST', '/ledger/entries', 'accountant', { entryDate: daysAgo(0), memo: 'Tagged', lines: lines.map(([accountId, debitBdt, creditBdt, costCentreId]) => ({ accountId, debitBdt, creditBdt, costCentreId })) });
  const report = async () =>
    Object.fromEntries(
      ((await call('GET', `/ledger/cost-centres/report?from=${daysAgo(0)}&to=${daysAgo(0)}`, 'accountant')).json().centres as Array<{ costCentre: { code: string } | null; income: number; expenses: number; net: number }>).map((c) => [
        c.costCentre?.code ?? 'none',
        c,
      ]),
    );

  beforeAll(async () => {
    chart = await accounts();
  });

  it('keeps cost centres with the accountant', async () => {
    for (const [code, name] of [['OPD', 'Outpatients'], ['IPD', 'Wards'], ['OLD', 'Closed ward']]) {
      const res = await call('POST', '/ledger/cost-centres', 'accountant', { code, name });
      expect(res.statusCode, res.body).toBe(201);
      centre[code] = res.json().id;
    }
    expect((await call('POST', '/ledger/cost-centres', 'accountant', { code: 'OPD', name: 'Again' })).statusCode).toBe(409);
    expect((await call('POST', '/ledger/cost-centres', 'admin', { code: 'X', name: 'Not mine' })).statusCode).toBe(403);
    expect((await call('PATCH', `/ledger/cost-centres/${centre.OLD}`, 'accountant', { active: false })).json()).toMatchObject({ active: false });
  });

  it("tags income and costs to a centre at posting, never another clinic's or a retired one", async () => {
    const [cash, income, rent] = [chart['1000'].id, chart['4000'].id, chart['5100'].id];
    const foreign = (await prisma.costCentre.create({ data: { organizationId: otherOrgId, code: 'THEIRS', name: 'Theirs' } })).id;
    expect((await postTagged([[cash, 100, 0, null], [income, 0, 100, foreign]])).statusCode).toBe(400);
    expect((await postTagged([[cash, 100, 0, null], [income, 0, 100, centre.OLD!]])).statusCode).toBe(400);
    expect((await postTagged([[cash, 1000, 0, null], [income, 0, 1000, centre.OPD!]])).statusCode).toBe(201);
    expect((await postTagged([[rent, 300, 0, centre.IPD!], [cash, 0, 300, null]])).statusCode).toBe(201);
    const r = await report();
    expect(r.OPD).toMatchObject({ income: 1000, expenses: 0, net: 1000 });
    expect(r.IPD).toMatchObject({ income: 0, expenses: 300, net: -300 });
  });

  it('moves a posted income or expense line to another centre until its period closes, and logs it', async () => {
    const entries = (await call('GET', '/ledger/entries', 'accountant')).json().entries as Array<{ id: string; memo: string; lines: Line[] }>;
    const tagged = entries.find((e) => e.memo === 'Tagged' && e.lines.some((l) => l.costCentre?.id === centre.OPD))!;
    const incomeLine = tagged.lines.find((l) => l.costCentre)!;
    const cashLine = tagged.lines.find((l) => !l.costCentre)!;
    expect((await call('PUT', `/ledger/lines/${cashLine.id}/cost-centre`, 'accountant', { costCentreId: centre.IPD })).statusCode).toBe(400);
    expect((await call('PUT', `/ledger/lines/${incomeLine.id}/cost-centre`, 'admin', { costCentreId: centre.IPD })).statusCode).toBe(403);
    expect((await call('PUT', `/ledger/lines/${incomeLine.id}/cost-centre`, 'accountant', { costCentreId: centre.IPD })).json()).toMatchObject({ costCentre: { id: centre.IPD } });
    const r = await report();
    expect(r.OPD).toMatchObject({ income: 0 });
    expect(r.IPD).toMatchObject({ income: 1000, expenses: 300, net: 700 });
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'ledger.line_cost_centre', target: incomeLine.id } })).toBe(1);

    // A line in the closed period stays where it is.
    const old = await prisma.journalEntry.create({
      data: { organizationId: orgId, entryDate: new Date(`${daysAgo(40)}T00:00:00Z`), memo: 'Old', postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: chart['1000'].id, debitBdt: 5 }, { accountId: chart['4000'].id, creditBdt: 5 }] } },
      include: { lines: true },
    });
    const oldIncome = old.lines.find((l) => l.accountId === chart['4000'].id)!;
    expect((await call('PUT', `/ledger/lines/${oldIncome.id}/cost-centre`, 'accountant', { costCentreId: centre.OPD })).statusCode).toBe(409);
  });

  it("reverses an entry under the same centres, so the centre's figures undo too", async () => {
    const entries = (await call('GET', '/ledger/entries', 'accountant')).json().entries as Array<{ id: string; memo: string; lines: Line[] }>;
    const rentEntry = entries.find((e) => e.memo === 'Tagged' && e.lines.some((l) => l.costCentre?.id === centre.IPD && l.accountId === chart['5100']!.id))!;
    expect((await call('POST', `/ledger/entries/${rentEntry.id}/reverse`, 'accountant', { entryDate: daysAgo(0) })).statusCode).toBe(201);
    expect((await report()).IPD).toMatchObject({ income: 1000, expenses: 0, net: 1000 });
  });
});

describe('bank reconciliation', () => {
  let bank: string;
  let income: string;
  let rent: string;
  type Rec = { bookBalanceBdt: number; notInBooks: Array<{ id: string; amountBdt: number }>; notThroughBank: Array<{ id: string; amountBdt: number }>; matched: unknown[]; differenceBdt: number | null; reconciled: boolean };
  const rec = async (statementBalanceBdt?: number) =>
    (await call('GET', `/ledger/bank/reconciliation?accountId=${bank}&through=${daysAgo(0)}${statementBalanceBdt === undefined ? '' : `&statementBalanceBdt=${statementBalanceBdt}`}`, 'accountant')).json() as Rec;
  const importLines = (lines: Array<[string, string, number]>) =>
    call('POST', '/ledger/bank/statement', 'accountant', { accountId: bank, lines: lines.map(([date, description, amountBdt]) => ({ date, description, amountBdt })) });
  const bankLineOf = async (entry: { json: () => { lines: Array<{ id: string; accountId: string }> } }) => entry.json().lines.find((l) => l.accountId === bank)!.id;

  beforeAll(async () => {
    const chart = await accounts();
    bank = (await call('POST', '/ledger/accounts', 'accountant', { code: '1015', name: 'City Bank current', type: 'asset' })).json().id;
    [income, rent] = [chart['4000'].id, chart['5100'].id];
    expect((await post('accountant', daysAgo(1), 'Takings banked', [[bank, 5000, 0], [income, 0, 5000]])).statusCode).toBe(201);
    expect((await post('accountant', daysAgo(1), 'Cheque 101', [[rent, 1200, 0], [bank, 0, 1200]])).statusCode).toBe(201);
    expect((await post('accountant', daysAgo(0), 'Cheque 102', [[rent, 800, 0], [bank, 0, 800]])).statusCode).toBe(201);
  });

  it('imports a statement for an asset account only, by whoever posts', async () => {
    expect((await call('POST', '/ledger/bank/statement', 'accountant', { accountId: income, lines: [{ date: daysAgo(0), description: 'x', amountBdt: 1 }] })).statusCode).toBe(400);
    expect((await call('POST', '/ledger/bank/statement', 'admin', { accountId: bank, lines: [{ date: daysAgo(0), description: 'x', amountBdt: 1 }] })).statusCode).toBe(403);
    expect((await importLines([[daysAgo(0), 'Zero', 0]])).statusCode).toBe(400);
    const res = await importLines([
      [daysAgo(0), 'Deposit', 5000],
      [daysAgo(0), 'Chq 101', -1200],
      [daysAgo(0), 'Service charge', -50],
    ]);
    expect(res.json()).toEqual({ imported: 3 });
  });

  it('matches what is unambiguous, and reconciles the rest to the statement balance', async () => {
    expect((await call('POST', '/ledger/bank/auto-match', 'accountant', { accountId: bank })).json()).toEqual({ matched: 2 });
    // Book 3,000; the bank has not yet paid cheque 102 (-800) and the books lack its charge (-50).
    const r = await rec(3750);
    expect(r).toMatchObject({ bookBalanceBdt: 3000, differenceBdt: 0, reconciled: true });
    expect(r.notInBooks.map((l) => l.amountBdt)).toEqual([-50]);
    expect(r.notThroughBank.map((l) => l.amountBdt)).toEqual([-800]);
    expect(await rec(3700)).toMatchObject({ differenceBdt: -50, reconciled: false });
    expect((await rec()).differenceBdt).toBeNull();
  });

  it('matches by hand one statement line to one book line of the same amount, and unmatches', async () => {
    const r = await rec();
    const charge = r.notInBooks[0]!.id;
    const cheque102 = r.notThroughBank[0]!.id;
    expect((await call('POST', `/ledger/bank/statement-lines/${charge}/match`, 'accountant', { journalLineId: cheque102 })).statusCode).toBe(409);
    const posted = await post('accountant', daysAgo(0), 'Bank charges', [[rent, 50, 0], [bank, 0, 50]]);
    const chargeLine = await bankLineOf(posted);
    const rentLine = posted.json().lines.find((l: { accountId: string }) => l.accountId === rent).id;
    expect((await call('POST', `/ledger/bank/statement-lines/${charge}/match`, 'accountant', { journalLineId: rentLine })).statusCode).toBe(400);

    // A second statement line for the same charge: two matches at once, one book line, one winner.
    await importLines([[daysAgo(0), 'Service charge (duplicate)', -50]]);
    const dup = (await rec()).notInBooks.find((l) => l.id !== charge)!.id;
    const both = await Promise.all([
      call('POST', `/ledger/bank/statement-lines/${charge}/match`, 'accountant', { journalLineId: chargeLine }),
      call('POST', `/ledger/bank/statement-lines/${dup}/match`, 'accountant', { journalLineId: chargeLine }),
    ]);
    expect(both.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    const winner = both[0]!.statusCode === 200 ? charge : dup;
    expect((await call('POST', `/ledger/bank/statement-lines/${winner}/match`, 'accountant', { journalLineId: chargeLine })).statusCode).toBe(409);
    expect((await call('POST', `/ledger/bank/statement-lines/${winner}/unmatch`, 'accountant')).json()).toMatchObject({ matchedLineId: null });
    expect((await call('POST', `/ledger/bank/statement-lines/${winner}/unmatch`, 'accountant')).statusCode).toBe(409);
  });

  it('leaves to a person what two statement lines could both claim', async () => {
    await importLines([
      [daysAgo(0), 'Deposit A', 777],
      [daysAgo(0), 'Deposit B', 777],
    ]);
    await post('accountant', daysAgo(0), 'One deposit of 777', [[bank, 777, 0], [income, 0, 777]]);
    expect((await call('POST', '/ledger/bank/auto-match', 'accountant', { accountId: bank })).json()).toEqual({ matched: 0 });
  });
});

describe('budgets', () => {
  let chart: Record<string, Account>;
  let ward: string;
  const thisMonth = daysAgo(0).slice(0, 7);
  const nextMonth = (() => {
    const [y, m] = thisMonth.split('-').map(Number) as [number, number];
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  })();
  type Line = { account: { code: string }; costCentre: { code: string } | null; budgetBdt: number; actualBdt: number; varianceBdt: number; usedPercent: number | null; favourable: boolean };
  const report = async () => (await call('GET', `/ledger/budgets/report?from=${thisMonth}&to=${nextMonth}`, 'accountant')).json().lines as Line[];
  const line = (rows: Line[], code: string, centre: string | null = null) => rows.find((r) => r.account.code === code && (r.costCentre?.code ?? null) === centre);
  const rentActual = async (costCentreId?: string) => {
    const s = await prisma.journalLine.aggregate({
      where: { accountId: chart['5100']!.id, ...(costCentreId && { costCentreId }), entry: { organizationId: orgId, entryDate: { gte: new Date(`${thisMonth}-01T00:00:00Z`) } } },
      _sum: { debitBdt: true, creditBdt: true },
    });
    return (s._sum.debitBdt ?? 0) - (s._sum.creditBdt ?? 0);
  };

  beforeAll(async () => {
    chart = await accounts();
    ward = (await call('POST', '/ledger/cost-centres', 'accountant', { code: `BW${stamp.slice(-4)}`, name: 'Budget ward' })).json().id;
  });

  it('sets a budget month by month on income and expense accounts only', async () => {
    const months = [{ period: thisMonth, amountBdt: 1000 }, { period: nextMonth, amountBdt: 1000 }];
    expect((await call('PUT', '/ledger/budgets', 'admin', { accountId: chart['5100'].id, months })).statusCode).toBe(403);
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['1000'].id, months })).statusCode).toBe(400);
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['5100'].id, months: [months[0], months[0]] })).statusCode).toBe(400);
    const foreign = (await prisma.costCentre.create({ data: { organizationId: otherOrgId, code: `F${stamp.slice(-4)}`, name: 'Foreign' } })).id;
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['5100'].id, costCentreId: foreign, months })).statusCode).toBe(400);
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['5100'].id, months })).json()).toEqual({ saved: 2 });
    // Setting a month again replaces it.
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['5100'].id, months: [{ period: nextMonth, amountBdt: 1500 }] })).statusCode).toBe(200);
    expect((await call('PUT', '/ledger/budgets', 'accountant', { accountId: chart['5100'].id, costCentreId: ward, months: [{ period: thisMonth, amountBdt: 300 }] })).statusCode).toBe(200);
    const set = (await call('GET', `/ledger/budgets?from=${thisMonth}&to=${nextMonth}`, 'accountant')).json().budgets as Array<{ period: string; costCentre: unknown; amountBdt: number }>;
    expect(set.filter((b) => !b.costCentre).map((b) => [b.period, b.amountBdt])).toEqual([[thisMonth, 1000], [nextMonth, 1500]]);
    expect(await prisma.budget.count({ where: { organizationId: orgId } })).toBe(3);
  });

  it('measures each line against its postings: the whole clinic against all of them, a centre against its own', async () => {
    expect((await post('accountant', daysAgo(0), 'Ward rent', [[chart['5100'].id, 0, 0], [chart['1000'].id, 0, 0]])).statusCode).toBe(400);
    const tagged = await call('POST', '/ledger/entries', 'accountant', { entryDate: daysAgo(0), memo: 'Ward rent', lines: [{ accountId: chart['5100'].id, debitBdt: 400, costCentreId: ward }, { accountId: chart['1000'].id, creditBdt: 400 }] });
    expect(tagged.statusCode, tagged.body).toBe(201);
    const rows = await report();
    const whole = line(rows, '5100')!;
    expect(whole).toMatchObject({ budgetBdt: 2500, actualBdt: await rentActual() });
    expect(whole.varianceBdt).toBe(whole.actualBdt - 2500);
    expect(whole.favourable).toBe(whole.actualBdt <= 2500);
    expect(line(rows, '5100', `BW${stamp.slice(-4)}`)).toMatchObject({ budgetBdt: 300, actualBdt: 400, varianceBdt: 100, usedPercent: 133.3, favourable: false });
    // Income with postings and no budget still shows, against nothing.
    expect(line(rows, '4000')).toMatchObject({ budgetBdt: 0, usedPercent: null });
  });
});
