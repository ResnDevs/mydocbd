import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { ACCOUNT_TYPES as TYPES, ensureChart, lockLedger, postEntry, ymd, type AccountType } from '../lib/ledger.js';

/**
 * The general ledger: a chart of accounts and double-entry journals.
 *
 * An entry balances or it is refused, and once posted it is never edited or
 * deleted: a mistake is undone by a reversal, which is an entry of its own and
 * can happen once. Closing a period (fiscalperiod:close) freezes everything
 * dated on or before it. Posting and closing take the same per-clinic lock, so
 * an entry cannot slip into a period while it is being closed.
 *
 * Invoice payments are brought in by an explicit, repeatable import rather
 * than posted from inside billing: each payment's entry carries its id, unique
 * per source, so a second import -- or two at once -- posts nothing twice.
 *
 * Income and expense lines can carry a cost centre (a ward, a department) for
 * a profit and loss by centre. It is analytic -- no balance depends on it -- so
 * a line can be put under a centre after posting, until its period closes.
 * A bank statement is imported line by line and each line matched to one book
 * line on that account for the same amount; what is left unmatched on either
 * side is the reconciliation.
 */

const PAYMENT_ACCOUNT: Record<string, string> = { cash: '1000', bkash: '1020', nagad: '1020', rocket: '1020', card: '1010' };
const INCOME_ACCOUNT = '4000';

const READ = [requirePermission('ledger:read'), requireActiveSubscription];
const POST = [requirePermission('ledger:post'), requireActiveSubscription];

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const toDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
/** The calendar date of an instant in the clinic's own timezone. */
const dateIn = (instant: Date, timeZone: string) => toDate(new Intl.DateTimeFormat('en-CA', { timeZone }).format(instant));
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

async function timezoneOf(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return org?.timezone || 'Asia/Dhaka';
}

/** Debit-normal accounts grow with debits; the rest with credits. */
const normalBalance = (type: string, debit: number, credit: number) => (type === 'asset' || type === 'expense' ? debit - credit : credit - debit);

async function balances(orgId: string, asOf?: Date) {
  const [accounts, sums] = await Promise.all([
    prisma.ledgerAccount.findMany({ where: { organizationId: orgId }, orderBy: { code: 'asc' } }),
    prisma.journalLine.groupBy({
      by: ['accountId'],
      where: { entry: { organizationId: orgId, ...(asOf ? { entryDate: { lte: asOf } } : {}) } },
      _sum: { debitBdt: true, creditBdt: true },
    }),
  ]);
  const byAccount = new Map(sums.map((s) => [s.accountId, s._sum]));
  return accounts.map((a) => {
    const debit = byAccount.get(a.id)?.debitBdt ?? 0;
    const credit = byAccount.get(a.id)?.creditBdt ?? 0;
    return { id: a.id, code: a.code, name: a.name, type: a.type, system: a.system, active: a.active, debit, credit, balance: normalBalance(a.type, debit, credit) };
  });
}

const entryInclude = {
  lines: { include: { account: { select: { code: true, name: true } }, costCentre: { select: { id: true, code: true, name: true } } } },
  reversedBy: { select: { id: true, seq: true } },
  reverses: { select: { id: true, seq: true } },
} satisfies Prisma.JournalEntryInclude;

function serializeEntry(e: Prisma.JournalEntryGetPayload<{ include: typeof entryInclude }>) {
  return {
    id: e.id,
    number: e.seq,
    entryDate: ymd(e.entryDate),
    memo: e.memo,
    source: e.source,
    postedByName: e.postedByName,
    createdAt: e.createdAt.toISOString(),
    reverses: e.reverses ? { id: e.reverses.id, number: e.reverses.seq } : null,
    reversedBy: e.reversedBy ? { id: e.reversedBy.id, number: e.reversedBy.seq } : null,
    lines: e.lines.map((l) => ({ id: l.id, accountId: l.accountId, code: l.account.code, name: l.account.name, debit: l.debitBdt, credit: l.creditBdt, memo: l.memo, costCentre: l.costCentre })),
    total: e.lines.reduce((s, l) => s + l.debitBdt, 0),
  };
}

/** Every cost centre named is an active one of this clinic's. */
async function assertCostCentres(orgId: string, ids: Array<string | null | undefined>) {
  const named = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (named.length && (await prisma.costCentre.count({ where: { id: { in: named }, organizationId: orgId, active: true } })) !== named.length) {
    throw badRequest("A cost centre on this entry is not one of this clinic's, or is retired");
  }
}

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export async function ledgerRoutes(app: FastifyInstance) {
  /** The chart, with each account's balance. The default chart is created on first use. */
  app.get('/ledger/accounts', { preHandler: READ }, async (request) => {
    await ensureChart(request.user.orgId);
    return { accounts: await balances(request.user.orgId) };
  });

  app.post('/ledger/accounts', { preHandler: POST }, async (request, reply) => {
    const body = z
      .object({
        code: z.string().trim().regex(/^[0-9A-Za-z.-]{1,12}$/, 'Up to 12 letters, digits, dots or dashes'),
        name: z.string().trim().min(2).max(80),
        type: z.enum(TYPES),
      })
      .parse(request.body);
    await ensureChart(request.user.orgId);
    try {
      const a = await prisma.ledgerAccount.create({ data: { organizationId: request.user.orgId, ...body } });
      return reply.status(201).send({ id: a.id, code: a.code, name: a.name, type: a.type, system: false, active: true });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`Account ${body.code} already exists`);
      throw err;
    }
  });

  /** Rename or retire. A default account cannot be retired: payment import posts to it. */
  app.patch('/ledger/accounts/:id', { preHandler: POST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ name: z.string().trim().min(2).max(80).optional(), active: z.boolean().optional() }).parse(request.body);
    const account = await prisma.ledgerAccount.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!account) throw notFound('Account');
    if (body.active === false && account.system) throw conflict('A default account cannot be retired');
    const a = await prisma.ledgerAccount.update({
      where: { id: account.id },
      data: { ...(body.name !== undefined && { name: body.name }), ...(body.active !== undefined && { active: body.active }) },
    });
    return { id: a.id, code: a.code, name: a.name, type: a.type, system: a.system, active: a.active };
  });

  /** One account's postings with a running balance, from an opening balance at `from`. */
  app.get('/ledger/accounts/:id/ledger', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const q = z.object({ from: day.optional(), to: day.optional() }).parse(request.query);
    const account = await prisma.ledgerAccount.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!account) throw notFound('Account');
    const from = q.from ? toDate(q.from) : undefined;
    const to = q.to ? toDate(q.to) : undefined;
    const opening = from
      ? await prisma.journalLine.aggregate({ where: { accountId: account.id, entry: { entryDate: { lt: from } } }, _sum: { debitBdt: true, creditBdt: true } })
      : null;
    const lines = await prisma.journalLine.findMany({
      where: { accountId: account.id, entry: { entryDate: { ...(from && { gte: from }), ...(to && { lte: to }) } } },
      include: { entry: { select: { id: true, seq: true, entryDate: true, memo: true } } },
      orderBy: [{ entry: { entryDate: 'asc' } }, { entry: { seq: 'asc' } }],
      take: 2000,
    });
    let running = normalBalance(account.type, opening?._sum.debitBdt ?? 0, opening?._sum.creditBdt ?? 0);
    const openingBalance = running;
    return {
      account: { id: account.id, code: account.code, name: account.name, type: account.type },
      openingBalance,
      lines: lines.map((l) => {
        running += normalBalance(account.type, l.debitBdt, l.creditBdt);
        return { entryId: l.entry.id, number: l.entry.seq, entryDate: ymd(l.entry.entryDate), memo: l.memo ?? l.entry.memo, debit: l.debitBdt, credit: l.creditBdt, balance: running };
      }),
      closingBalance: running,
    };
  });

  app.get('/ledger/entries', { preHandler: READ }, async (request) => {
    const q = z.object({ from: day.optional(), to: day.optional() }).parse(request.query);
    const rows = await prisma.journalEntry.findMany({
      where: {
        organizationId: request.user.orgId,
        ...((q.from || q.to) && { entryDate: { ...(q.from && { gte: toDate(q.from) }), ...(q.to && { lte: toDate(q.to) }) } }),
      },
      include: entryInclude,
      orderBy: [{ entryDate: 'desc' }, { seq: 'desc' }],
      take: 200,
    });
    return { entries: rows.map(serializeEntry) };
  });

  app.get('/ledger/entries/:id', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const e = await prisma.journalEntry.findFirst({ where: { id, organizationId: request.user.orgId }, include: entryInclude });
    if (!e) throw notFound('Entry');
    return serializeEntry(e);
  });

  /** A manual journal entry. It must balance, and every account must be this clinic's and in use. */
  app.post('/ledger/entries', { preHandler: POST }, async (request, reply) => {
    const amount = z.number().int().min(0).max(1_000_000_000).default(0);
    const body = z
      .object({
        entryDate: day.optional(),
        memo: z.string().trim().min(3).max(300),
        lines: z
          .array(z.object({ accountId: z.string().min(1), debitBdt: amount, creditBdt: amount, memo: z.string().trim().max(200).optional().nullable(), costCentreId: z.string().min(1).optional().nullable() }))
          .min(2)
          .max(50),
      })
      .parse(request.body);
    if (body.lines.some((l) => (l.debitBdt > 0) === (l.creditBdt > 0))) throw badRequest('Each line is a debit or a credit, not both and not neither');
    const debits = body.lines.reduce((s, l) => s + l.debitBdt, 0);
    const credits = body.lines.reduce((s, l) => s + l.creditBdt, 0);
    if (debits !== credits) throw badRequest(`The entry does not balance: debits ${debits}, credits ${credits}`);

    const ids = [...new Set(body.lines.map((l) => l.accountId))];
    const usable = await prisma.ledgerAccount.count({ where: { id: { in: ids }, organizationId: request.user.orgId, active: true } });
    if (usable !== ids.length) throw badRequest("An account on this entry is not in this clinic's chart, or is retired");
    await assertCostCentres(request.user.orgId, body.lines.map((l) => l.costCentreId));

    const entryDate = body.entryDate ? toDate(body.entryDate) : dateIn(new Date(), await timezoneOf(request.user.orgId));
    const created = await prisma.$transaction((tx) => postEntry(tx, request.user.orgId, { entryDate, memo: body.memo, source: 'manual', lines: body.lines }, actor(request)));
    const e = await prisma.journalEntry.findUniqueOrThrow({ where: { id: created.id }, include: entryInclude });
    return reply.status(201).send(serializeEntry(e));
  });

  /** Undo an entry with its mirror image. Once only, and never a reversal itself. */
  app.post('/ledger/entries/:id/reverse', { preHandler: POST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ entryDate: day.optional(), memo: z.string().trim().min(3).max(300).optional() }).parse(request.body ?? {});
    const original = await prisma.journalEntry.findFirst({ where: { id, organizationId: request.user.orgId }, include: { lines: true } });
    if (!original) throw notFound('Entry');
    if (original.reversesId) throw conflict('A reversal cannot itself be reversed; post a new entry instead');

    const entryDate = body.entryDate ? toDate(body.entryDate) : dateIn(new Date(), await timezoneOf(request.user.orgId));
    try {
      const created = await prisma.$transaction((tx) =>
        postEntry(
          tx,
          request.user.orgId,
          {
            entryDate,
            memo: body.memo ?? `Reversal of entry ${original.seq}: ${original.memo}`.slice(0, 300),
            source: 'reversal',
            reversesId: original.id,
            lines: original.lines.map((l) => ({ accountId: l.accountId, debitBdt: l.creditBdt, creditBdt: l.debitBdt, memo: l.memo, costCentreId: l.costCentreId })),
          },
          actor(request),
        ),
      );
      const e = await prisma.journalEntry.findUniqueOrThrow({ where: { id: created.id }, include: entryInclude });
      return reply.status(201).send(serializeEntry(e));
    } catch (err) {
      // reversesId is unique: the second of two reversals fails here.
      if (isUniqueViolation(err)) throw conflict('This entry has already been reversed');
      throw err;
    }
  });

  /** Debits and credits by account. They are equal by construction; the totals show it. */
  app.get('/ledger/trial-balance', { preHandler: READ }, async (request) => {
    const q = z.object({ asOf: day.optional() }).parse(request.query);
    await ensureChart(request.user.orgId);
    const rows = (await balances(request.user.orgId, q.asOf ? toDate(q.asOf) : undefined)).filter((r) => r.active || r.debit || r.credit);
    const debit = rows.reduce((s, r) => s + r.debit, 0);
    const credit = rows.reduce((s, r) => s + r.credit, 0);
    const sum = (type: AccountType) => rows.filter((r) => r.type === type).reduce((s, r) => s + r.balance, 0);
    return {
      asOf: q.asOf ?? null,
      accounts: rows,
      totals: { debit, credit, balanced: debit === credit },
      income: sum('income'),
      expenses: sum('expense'),
      netIncome: sum('income') - sum('expense'),
    };
  });

  /**
   * The income statement for a period and the balance sheet at its end.
   * Earnings not yet closed to retained earnings are shown on the balance
   * sheet as the year's result, so assets equal liabilities plus equity.
   */
  app.get('/ledger/statements', { preHandler: READ }, async (request) => {
    const q = z.object({ from: day, to: day }).parse(request.query);
    const from = toDate(q.from);
    const to = toDate(q.to);
    if (to < from) throw badRequest('The period ends before it starts');
    const orgId = request.user.orgId;
    await ensureChart(orgId);
    const [period, closing] = await Promise.all([
      prisma.journalLine.groupBy({ by: ['accountId'], where: { entry: { organizationId: orgId, entryDate: { gte: from, lte: to } } }, _sum: { debitBdt: true, creditBdt: true } }),
      balances(orgId, to),
    ]);
    const byAccount = new Map(period.map((r) => [r.accountId, r._sum]));
    const accounts = closing.map((a) => ({ id: a.id, code: a.code, name: a.name, type: a.type }));
    const movement = (type: AccountType) =>
      accounts
        .filter((a) => a.type === type)
        .map((a) => ({ ...a, amount: normalBalance(type, byAccount.get(a.id)?.debitBdt ?? 0, byAccount.get(a.id)?.creditBdt ?? 0) }))
        .filter((a) => a.amount !== 0);
    const income = movement('income');
    const expenses = movement('expense');
    const totalIncome = income.reduce((t, a) => t + a.amount, 0);
    const totalExpenses = expenses.reduce((t, a) => t + a.amount, 0);

    const at = (type: AccountType) => closing.filter((a) => a.type === type && a.balance !== 0).map((a) => ({ id: a.id, code: a.code, name: a.name, amount: a.balance }));
    const sum = (rows: Array<{ amount: number }>) => rows.reduce((t, r) => t + r.amount, 0);
    const assets = at('asset');
    const liabilities = at('liability');
    const equity = at('equity');
    const earnings = sum(at('income')) - sum(at('expense'));
    return {
      from: q.from,
      to: q.to,
      incomeStatement: { income, expenses, totalIncome, totalExpenses, netProfit: totalIncome - totalExpenses },
      balanceSheet: {
        assets,
        liabilities,
        equity,
        totalAssets: sum(assets),
        totalLiabilities: sum(liabilities),
        totalEquity: sum(equity),
        earnings,
        balanced: sum(assets) === sum(liabilities) + sum(equity) + earnings,
      },
    };
  });

  // ---- Cost centres ----------------------------------------------------------

  app.get('/ledger/cost-centres', { preHandler: READ }, async (request) => ({
    costCentres: await prisma.costCentre.findMany({ where: { organizationId: request.user.orgId }, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true, active: true } }),
  }));

  app.post('/ledger/cost-centres', { preHandler: POST }, async (request, reply) => {
    const body = z.object({ code: z.string().trim().min(1).max(20), name: z.string().trim().min(2).max(80) }).parse(request.body);
    try {
      const c = await prisma.costCentre.create({ data: { organizationId: request.user.orgId, code: body.code, name: body.name }, select: { id: true, code: true, name: true, active: true } });
      return reply.status(201).send(c);
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`Cost centre ${body.code} already exists`);
      throw err;
    }
  });

  app.patch('/ledger/cost-centres/:id', { preHandler: POST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ name: z.string().trim().min(2).max(80).optional(), active: z.boolean().optional() }).parse(request.body);
    const moved = await prisma.costCentre.updateMany({ where: { id, organizationId: request.user.orgId }, data: body });
    if (moved.count !== 1) throw notFound('Cost centre');
    return prisma.costCentre.findUniqueOrThrow({ where: { id }, select: { id: true, code: true, name: true, active: true } });
  });

  /**
   * Put an income or expense line under a cost centre after it was posted:
   * payments, receipts and payroll post untagged. Analytic only, so the
   * amounts stay as they are; refused once the line's period is closed, and
   * written to the audit log.
   */
  app.put('/ledger/lines/:id/cost-centre', { preHandler: POST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { costCentreId } = z.object({ costCentreId: z.string().min(1).nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    await assertCostCentres(orgId, [costCentreId]);
    return prisma.$transaction(async (tx) => {
      // The ledger lock: a close cannot slip in between the period check and the change.
      await lockLedger(tx, orgId);
      const l = await tx.journalLine.findFirst({ where: { id, entry: { organizationId: orgId } }, include: { entry: { select: { entryDate: true, seq: true } }, account: { select: { type: true } } } });
      if (!l) throw notFound('Journal line');
      if (l.account.type !== 'income' && l.account.type !== 'expense') throw badRequest('Only income and expense lines are reported by cost centre');
      const period = await tx.ledgerPeriod.findUnique({ where: { organizationId: orgId } });
      if (period && l.entry.entryDate <= period.closedThrough) throw conflict(`The books are closed through ${ymd(period.closedThrough)}`);
      await tx.journalLine.update({ where: { id: l.id }, data: { costCentreId } });
      await tx.auditLog.create({
        data: { organizationId: orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Staff', actorRole: request.user.role, action: 'ledger.line_cost_centre', target: l.id, detail: `entry ${l.entry.seq}: ${l.costCentreId ?? 'none'} -> ${costCentreId ?? 'none'}` },
      });
      return tx.journalLine.findUniqueOrThrow({ where: { id: l.id }, select: { id: true, costCentre: { select: { id: true, code: true, name: true } } } });
    });
  });

  /** Income and expenses by cost centre over a period, with what is not yet assigned to one. */
  app.get('/ledger/cost-centres/report', { preHandler: READ }, async (request) => {
    const q = z.object({ from: day, to: day }).parse(request.query);
    const from = toDate(q.from);
    const to = toDate(q.to);
    if (to < from) throw badRequest('The period ends before it starts');
    const orgId = request.user.orgId;
    const [sums, accounts, centres] = await Promise.all([
      prisma.journalLine.groupBy({
        by: ['costCentreId', 'accountId'],
        where: { entry: { organizationId: orgId, entryDate: { gte: from, lte: to } }, account: { type: { in: ['income', 'expense'] } } },
        _sum: { debitBdt: true, creditBdt: true },
      }),
      prisma.ledgerAccount.findMany({ where: { organizationId: orgId, type: { in: ['income', 'expense'] } }, select: { id: true, code: true, name: true, type: true } }),
      prisma.costCentre.findMany({ where: { organizationId: orgId }, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true, active: true } }),
    ]);
    const account = new Map(accounts.map((a) => [a.id, a]));
    const report = (costCentre: (typeof centres)[number] | null) => {
      const lines = sums
        .filter((x) => x.costCentreId === (costCentre?.id ?? null))
        .map((x) => {
          const a = account.get(x.accountId)!;
          return { code: a.code, name: a.name, type: a.type, amount: normalBalance(a.type, x._sum.debitBdt ?? 0, x._sum.creditBdt ?? 0) };
        })
        .filter((l) => l.amount !== 0)
        .sort((a, b) => a.code.localeCompare(b.code));
      const income = lines.filter((l) => l.type === 'income').reduce((t, l) => t + l.amount, 0);
      const expenses = lines.filter((l) => l.type === 'expense').reduce((t, l) => t + l.amount, 0);
      return { costCentre, income, expenses, net: income - expenses, lines };
    };
    const unassigned = report(null);
    return { from: q.from, to: q.to, centres: [...centres.map(report), ...(unassigned.lines.length ? [unassigned] : [])] };
  });

  // ---- Budgets ---------------------------------------------------------------

  const yyyymm = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
  const monthStart = (p: string) => new Date(`${p}-01T00:00:00.000Z`);
  const monthEnd = (p: string) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0));
  const periodsBetween = (from: string, to: string) => {
    const out: string[] = [];
    for (let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7)); `${y}-${String(m).padStart(2, '0')}` <= to; m === 12 ? ((m = 1), y++) : m++) out.push(`${y}-${String(m).padStart(2, '0')}`);
    return out;
  };

  /**
   * Set the budget of one income or expense account (for the whole clinic, or
   * one cost centre) month by month. The months given replace what was there;
   * months not given are left alone.
   */
  app.put('/ledger/budgets', { preHandler: POST }, async (request) => {
    const body = z
      .object({
        accountId: z.string().min(1),
        costCentreId: z.string().min(1).optional().nullable(),
        months: z.array(z.object({ period: yyyymm, amountBdt: z.number().int().min(0).max(1_000_000_000) })).min(1).max(36),
      })
      .refine((x) => new Set(x.months.map((m) => m.period)).size === x.months.length, 'A month is given twice')
      .parse(request.body);
    const orgId = request.user.orgId;
    const account = await prisma.ledgerAccount.findFirst({ where: { id: body.accountId, organizationId: orgId }, select: { id: true, type: true } });
    if (!account) throw notFound('Account');
    if (account.type !== 'income' && account.type !== 'expense') throw badRequest('Budgets are set for income and expense accounts');
    const centre = body.costCentreId ?? null;
    await assertCostCentres(orgId, [centre]);
    try {
      await prisma.$transaction(async (tx) => {
        for (const m of body.months) {
          const [year, month] = [Number(m.period.slice(0, 4)), Number(m.period.slice(5, 7))];
          await tx.budget.deleteMany({ where: { organizationId: orgId, accountId: account.id, costCentreId: centre, year, month } });
          await tx.budget.create({ data: { organizationId: orgId, accountId: account.id, costCentreId: centre, year, month, amountBdt: m.amountBdt, updatedById: request.user.sub } });
        }
      });
    } catch (err) {
      // Two writers of the same line at once: the unique index keeps one.
      if (isUniqueViolation(err)) throw conflict('Someone else is setting this budget; try again');
      throw err;
    }
    return { saved: body.months.length };
  });

  /** The budget lines of a span of months, as set, month by month. */
  app.get('/ledger/budgets', { preHandler: READ }, async (request) => {
    const q = z.object({ from: yyyymm, to: yyyymm }).parse(request.query);
    const periods = periodsBetween(q.from, q.to);
    if (periods.length > 36) throw badRequest('At most 36 months at a time');
    const rows = await prisma.budget.findMany({
      where: { organizationId: request.user.orgId, OR: periods.map((p) => ({ year: Number(p.slice(0, 4)), month: Number(p.slice(5, 7)) })) },
      include: { account: { select: { id: true, code: true, name: true } }, costCentre: { select: { id: true, code: true, name: true } } },
      orderBy: [{ year: 'asc' }, { month: 'asc' }],
    });
    return { budgets: rows.map((b) => ({ period: `${b.year}-${String(b.month).padStart(2, '0')}`, account: b.account, costCentre: b.costCentre, amountBdt: b.amountBdt })) };
  });

  /**
   * Budget against actual over a span of months: each budgeted line, and any
   * income or expense account with activity but no budget. A whole-clinic line
   * is measured against all of the account's postings; a cost centre's against
   * that centre's.
   */
  app.get('/ledger/budgets/report', { preHandler: READ }, async (request) => {
    const q = z.object({ from: yyyymm, to: yyyymm }).parse(request.query);
    if (q.to < q.from) throw badRequest('The span ends before it starts');
    const periods = periodsBetween(q.from, q.to);
    if (periods.length > 36) throw badRequest('At most 36 months at a time');
    const orgId = request.user.orgId;
    const inSpan = periods.map((p) => ({ year: Number(p.slice(0, 4)), month: Number(p.slice(5, 7)) }));
    const [budgets, accounts, centres, sums, byCentre] = await Promise.all([
      prisma.budget.findMany({ where: { organizationId: orgId, OR: inSpan } }),
      prisma.ledgerAccount.findMany({ where: { organizationId: orgId, type: { in: ['income', 'expense'] } }, select: { id: true, code: true, name: true, type: true } }),
      prisma.costCentre.findMany({ where: { organizationId: orgId }, select: { id: true, code: true, name: true } }),
      prisma.journalLine.groupBy({ by: ['accountId'], where: { entry: { organizationId: orgId, entryDate: { gte: monthStart(q.from), lte: monthEnd(q.to) } } }, _sum: { debitBdt: true, creditBdt: true } }),
      prisma.journalLine.groupBy({ by: ['accountId', 'costCentreId'], where: { costCentreId: { not: null }, entry: { organizationId: orgId, entryDate: { gte: monthStart(q.from), lte: monthEnd(q.to) } } }, _sum: { debitBdt: true, creditBdt: true } }),
    ]);
    const account = new Map(accounts.map((a) => [a.id, a]));
    const centre = new Map(centres.map((c) => [c.id, c]));
    const actual = (accountId: string, costCentreId: string | null) => {
      const a = account.get(accountId)!;
      const row = costCentreId === null ? sums.find((x) => x.accountId === accountId) : byCentre.find((x) => x.accountId === accountId && x.costCentreId === costCentreId);
      return normalBalance(a.type, row?._sum.debitBdt ?? 0, row?._sum.creditBdt ?? 0);
    };
    const lines = new Map<string, { accountId: string; costCentreId: string | null; budgetBdt: number }>();
    for (const b of budgets) {
      if (!account.has(b.accountId)) continue;
      const key = `${b.accountId}:${b.costCentreId ?? ''}`;
      const l = lines.get(key) ?? { accountId: b.accountId, costCentreId: b.costCentreId, budgetBdt: 0 };
      l.budgetBdt += b.amountBdt;
      lines.set(key, l);
    }
    for (const s of sums) if (account.has(s.accountId) && !lines.has(`${s.accountId}:`) && actual(s.accountId, null) !== 0) lines.set(`${s.accountId}:`, { accountId: s.accountId, costCentreId: null, budgetBdt: 0 });
    const rows = [...lines.values()].map((l) => {
      const a = account.get(l.accountId)!;
      const actualBdt = actual(l.accountId, l.costCentreId);
      const varianceBdt = actualBdt - l.budgetBdt;
      // Over budget is bad for a cost and good for income.
      const favourable = a.type === 'income' ? varianceBdt >= 0 : varianceBdt <= 0;
      return {
        account: { id: a.id, code: a.code, name: a.name, type: a.type },
        costCentre: l.costCentreId ? (centre.get(l.costCentreId) ?? null) : null,
        budgetBdt: l.budgetBdt,
        actualBdt,
        varianceBdt,
        usedPercent: l.budgetBdt > 0 ? Math.round((actualBdt / l.budgetBdt) * 1000) / 10 : null,
        favourable,
      };
    });
    rows.sort((x, y) => x.account.code.localeCompare(y.account.code) || (x.costCentre?.code ?? '').localeCompare(y.costCentre?.code ?? ''));
    return { from: q.from, to: q.to, lines: rows };
  });

  // ---- Bank reconciliation ---------------------------------------------------

  /** The clinic's asset account named, or a 404. Statements are kept for bank and wallet accounts. */
  const bankAccount = async (orgId: string, accountId: string) => {
    const a = await prisma.ledgerAccount.findFirst({ where: { id: accountId, organizationId: orgId }, select: { id: true, code: true, name: true, type: true } });
    if (!a) throw notFound('Account');
    if (a.type !== 'asset') throw badRequest('A bank statement belongs to an asset account');
    return a;
  };
  const statementLine = (l: { id: string; date: Date; description: string; reference: string | null; amountBdt: number; matchedLineId: string | null; matchedByName: string | null }) => ({
    id: l.id,
    date: ymd(l.date),
    description: l.description,
    reference: l.reference,
    amountBdt: l.amountBdt,
    matchedLineId: l.matchedLineId,
    matchedByName: l.matchedByName,
  });

  /** Import the lines of a bank statement, as the bank shows them: money in positive, money out negative. */
  app.post('/ledger/bank/statement', { preHandler: POST }, async (request, reply) => {
    const body = z
      .object({
        accountId: z.string().min(1),
        lines: z
          .array(
            z.object({
              date: day,
              description: z.string().trim().min(1).max(200),
              reference: z.string().trim().max(80).optional().nullable(),
              amountBdt: z.number().int().min(-1_000_000_000).max(1_000_000_000).refine((n) => n !== 0, 'An amount of nothing'),
            }),
          )
          .min(1)
          .max(1000),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const account = await bankAccount(orgId, body.accountId);
    const who = actor(request);
    const created = await prisma.bankStatementLine.createMany({
      data: body.lines.map((l) => ({ organizationId: orgId, accountId: account.id, date: toDate(l.date), description: l.description, reference: l.reference ?? null, amountBdt: l.amountBdt, importedById: who.id, importedByName: who.name })),
    });
    return reply.status(201).send({ imported: created.count });
  });

  /**
   * The reconciliation of one account through a date: the book balance, the
   * statement lines not yet in the books, the book lines not yet through the
   * bank, and -- given the statement's closing balance -- whether they agree.
   */
  app.get('/ledger/bank/reconciliation', { preHandler: READ }, async (request) => {
    const q = z.object({ accountId: z.string().min(1), through: day, statementBalanceBdt: z.coerce.number().int().optional() }).parse(request.query);
    const orgId = request.user.orgId;
    const account = await bankAccount(orgId, q.accountId);
    const through = toDate(q.through);
    const [book, statement, bookLines] = await Promise.all([
      prisma.journalLine.aggregate({ where: { accountId: account.id, entry: { organizationId: orgId, entryDate: { lte: through } } }, _sum: { debitBdt: true, creditBdt: true } }),
      prisma.bankStatementLine.findMany({ where: { organizationId: orgId, accountId: account.id, date: { lte: through } }, orderBy: [{ date: 'asc' }, { importedAt: 'asc' }] }),
      prisma.journalLine.findMany({
        where: { accountId: account.id, entry: { organizationId: orgId, entryDate: { lte: through } }, statementLine: null },
        include: { entry: { select: { seq: true, entryDate: true, memo: true } } },
        orderBy: { entry: { entryDate: 'asc' } },
        take: 1000,
      }),
    ]);
    const bookBalanceBdt = (book._sum.debitBdt ?? 0) - (book._sum.creditBdt ?? 0);
    const notInBooks = statement.filter((l) => !l.matchedLineId);
    const notThroughBank = bookLines.map((l) => ({ id: l.id, entryNumber: l.entry.seq, date: ymd(l.entry.entryDate), memo: l.memo ?? l.entry.memo, amountBdt: l.debitBdt - l.creditBdt }));
    const unrecordedBdt = notInBooks.reduce((t, l) => t + l.amountBdt, 0);
    const unclearedBdt = notThroughBank.reduce((t, l) => t + l.amountBdt, 0);
    // The statement plus what the bank has yet to clear equals the books plus what they have yet to record.
    const differenceBdt = q.statementBalanceBdt === undefined ? null : q.statementBalanceBdt + unclearedBdt - (bookBalanceBdt + unrecordedBdt);
    return {
      account,
      through: q.through,
      bookBalanceBdt,
      statementBalanceBdt: q.statementBalanceBdt ?? null,
      matched: statement.filter((l) => l.matchedLineId).map(statementLine),
      notInBooks: notInBooks.map(statementLine),
      notThroughBank,
      unrecordedBdt,
      unclearedBdt,
      differenceBdt,
      reconciled: differenceBdt === 0,
    };
  });

  /** Match one statement line to one book line on the same account, for the same amount. */
  app.post('/ledger/bank/statement-lines/:id/match', { preHandler: POST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { journalLineId } = z.object({ journalLineId: z.string().min(1) }).parse(request.body);
    const orgId = request.user.orgId;
    const s = await prisma.bankStatementLine.findFirst({ where: { id, organizationId: orgId } });
    if (!s) throw notFound('Statement line');
    const l = await prisma.journalLine.findFirst({ where: { id: journalLineId, entry: { organizationId: orgId } }, select: { id: true, accountId: true, debitBdt: true, creditBdt: true } });
    if (!l) throw notFound('Journal line');
    if (l.accountId !== s.accountId) throw badRequest('That line is on another account');
    if (l.debitBdt - l.creditBdt !== s.amountBdt) throw conflict(`The amounts differ: ${l.debitBdt - l.creditBdt} in the books, ${s.amountBdt} on the statement`);
    try {
      const moved = await prisma.bankStatementLine.updateMany({ where: { id: s.id, matchedLineId: null }, data: { matchedLineId: l.id, matchedByName: request.user.name ?? 'Staff', matchedAt: new Date() } });
      if (moved.count !== 1) throw conflict('This statement line is already matched');
    } catch (err) {
      // matchedLineId is unique: the book line is already matched to another statement line.
      if (isUniqueViolation(err)) throw conflict('That book line is already matched to another statement line');
      throw err;
    }
    return statementLine(await prisma.bankStatementLine.findUniqueOrThrow({ where: { id: s.id } }));
  });

  app.post('/ledger/bank/statement-lines/:id/unmatch', { preHandler: POST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const moved = await prisma.bankStatementLine.updateMany({ where: { id, organizationId: request.user.orgId, matchedLineId: { not: null } }, data: { matchedLineId: null, matchedByName: null, matchedAt: null } });
    if (moved.count !== 1) {
      if (!(await prisma.bankStatementLine.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } }))) throw notFound('Statement line');
      throw conflict('This statement line is not matched');
    }
    return statementLine(await prisma.bankStatementLine.findUniqueOrThrow({ where: { id } }));
  });

  /**
   * Match what is unambiguous: a statement line and a book line on the account
   * for the same amount within five days of each other, where neither has any
   * other candidate. Anything less certain is left for a person.
   */
  app.post('/ledger/bank/auto-match', { preHandler: POST }, async (request) => {
    const { accountId } = z.object({ accountId: z.string().min(1) }).parse(request.body);
    const orgId = request.user.orgId;
    const account = await bankAccount(orgId, accountId);
    const who = request.user.name ?? 'Staff';
    const matched = await prisma.$transaction(async (tx) => {
      // One auto-match per account at a time; the unique index guards a manual match racing it.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`bankrec:${account.id}`}))`;
      const statement = await tx.bankStatementLine.findMany({ where: { organizationId: orgId, accountId: account.id, matchedLineId: null } });
      const book = await tx.journalLine.findMany({ where: { accountId: account.id, entry: { organizationId: orgId }, statementLine: null }, select: { id: true, debitBdt: true, creditBdt: true, entry: { select: { entryDate: true } } } });
      const near = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) <= 5 * 86_400_000;
      let n = 0;
      for (const s of statement) {
        const candidates = book.filter((b) => b.debitBdt - b.creditBdt === s.amountBdt && near(b.entry.entryDate, s.date));
        if (candidates.length !== 1) continue;
        const b = candidates[0]!;
        // Nor may another statement line be able to claim that book line.
        if (statement.some((o) => o.id !== s.id && o.amountBdt === s.amountBdt && near(b.entry.entryDate, o.date))) continue;
        await tx.bankStatementLine.update({ where: { id: s.id }, data: { matchedLineId: b.id, matchedByName: `${who} (auto)`, matchedAt: new Date() } });
        n++;
      }
      return n;
    });
    return { matched };
  });

  /**
   * What patients owe, from billing: issued invoices not fully paid, aged from
   * the date they were issued. Billing does not post invoices to the ledger --
   * payments are imported as they arrive -- so this reads the invoices.
   */
  app.get('/ledger/receivables', { preHandler: [requireAnyPermission('ledger:read', 'invoice:read'), requireActiveSubscription] }, async (request) => {
    const rows = await prisma.invoice.findMany({
      where: { organizationId: request.user.orgId, status: { in: ['issued', 'partly_paid'] } },
      select: { id: true, number: true, totalBdt: true, paidBdt: true, issuedAt: true, createdAt: true, patient: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
      take: 2000,
    });
    const now = Date.now();
    const BUCKETS = [
      ['0-30', 30],
      ['31-60', 60],
      ['61-90', 90],
      ['90+', Infinity],
    ] as const;
    const buckets = Object.fromEntries(BUCKETS.map(([k]) => [k, 0])) as Record<(typeof BUCKETS)[number][0], number>;
    const invoices = rows
      .map((r) => {
        const since = r.issuedAt ?? r.createdAt;
        const days = Math.floor((now - since.getTime()) / 86_400_000);
        const due = r.totalBdt - r.paidBdt;
        const bucket = BUCKETS.find(([, upTo]) => days <= upTo)![0];
        return { id: r.id, number: r.number, patient: r.patient, totalBdt: r.totalBdt, paidBdt: r.paidBdt, dueBdt: due, days, bucket };
      })
      .filter((r) => r.dueBdt > 0);
    for (const r of invoices) buckets[r.bucket] += r.dueBdt;
    return { buckets, totalDueBdt: invoices.reduce((t, r) => t + r.dueBdt, 0), invoices: invoices.sort((a, b) => b.days - a.days).slice(0, 300) };
  });

  app.get('/ledger/period', { preHandler: READ }, async (request) => {
    const p = await prisma.ledgerPeriod.findUnique({ where: { organizationId: request.user.orgId } });
    return { closedThrough: p ? ymd(p.closedThrough) : null, closedAt: p?.closedAt.toISOString() ?? null };
  });

  /** Close the books through a date. Forward only: a closed period is not reopened here. */
  app.post('/ledger/period/close', { preHandler: [requirePermission('fiscalperiod:close'), requireActiveSubscription] }, async (request) => {
    const { through } = z.object({ through: day }).parse(request.body);
    const orgId = request.user.orgId;
    const closedThrough = toDate(through);
    if (closedThrough >= dateIn(new Date(), await timezoneOf(orgId))) throw badRequest('Only a period that has ended can be closed');
    const p = await prisma.$transaction(async (tx) => {
      await lockLedger(tx, orgId);
      const existing = await tx.ledgerPeriod.findUnique({ where: { organizationId: orgId } });
      if (existing && closedThrough <= existing.closedThrough) throw conflict(`The books are already closed through ${ymd(existing.closedThrough)}`);
      // The database's clock, read after the lock: every entry committed before
      // the close started its transaction earlier than this, which is what the
      // integrity checker compares against. now() would be this transaction's
      // start, before the wait for the lock.
      const [{ at }] = await tx.$queryRaw<Array<{ at: Date }>>`SELECT clock_timestamp() AS at`;
      const data = { closedThrough, closedById: request.user.sub, closedAt: at };
      return tx.ledgerPeriod.upsert({ where: { organizationId: orgId }, create: { organizationId: orgId, ...data }, update: data });
    });
    return { closedThrough: ymd(p.closedThrough), closedAt: p.closedAt.toISOString() };
  });

  /**
   * Post every invoice payment not yet in the ledger: debit the cash, bank or
   * mobile-money account its method names, credit patient service income.
   * Payments dated in a closed period are counted and left for the accountant.
   */
  app.post('/ledger/import-payments', { preHandler: POST }, async (request) => {
    const orgId = request.user.orgId;
    await ensureChart(orgId);
    const tz = await timezoneOf(orgId);
    const chart = await prisma.ledgerAccount.findMany({
      where: { organizationId: orgId, code: { in: [...new Set([...Object.values(PAYMENT_ACCOUNT), '1000', INCOME_ACCOUNT])] } },
      select: { id: true, code: true },
    });
    const account = Object.fromEntries(chart.map((a) => [a.code, a.id]));
    const who = actor(request);

    return prisma.$transaction(
      async (tx) => {
        await lockLedger(tx, orgId);
        const period = await tx.ledgerPeriod.findUnique({ where: { organizationId: orgId } });
        const done = new Set(
          (await tx.journalEntry.findMany({ where: { organizationId: orgId, source: 'invoicePayment' }, select: { sourceRef: true } })).map((e) => e.sourceRef),
        );
        const payments = await tx.invoicePayment.findMany({
          where: { invoice: { organizationId: orgId, status: { not: 'void' } }, amountBdt: { not: 0 } },
          include: { invoice: { select: { number: true } } },
          orderBy: { receivedAt: 'asc' },
        });
        let posted = 0;
        let skippedClosed = 0;
        for (const p of payments) {
          if (done.has(p.id)) continue;
          const entryDate = dateIn(p.receivedAt, tz);
          if (period && entryDate <= period.closedThrough) {
            skippedClosed++;
            continue;
          }
          const cash = account[PAYMENT_ACCOUNT[p.method] ?? '1000'];
          const amount = Math.abs(p.amountBdt);
          // A negative payment is money going back: the same entry, sides swapped.
          const [debit, credit] = p.amountBdt > 0 ? [cash, account[INCOME_ACCOUNT]] : [account[INCOME_ACCOUNT], cash];
          await tx.journalEntry.create({
            data: {
              organizationId: orgId,
              entryDate,
              memo: `Invoice ${p.invoice.number} payment (${p.method})`,
              source: 'invoicePayment',
              sourceRef: p.id,
              postedById: who.id,
              postedByName: who.name,
              lines: { create: [{ accountId: debit, debitBdt: amount }, { accountId: credit, creditBdt: amount }] },
            },
          });
          posted++;
        }
        return { posted, skippedClosed };
      },
      { timeout: 60_000 },
    );
  });
}
