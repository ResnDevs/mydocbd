import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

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
 */

const TYPES = ['asset', 'liability', 'equity', 'income', 'expense'] as const;
type AccountType = (typeof TYPES)[number];

/** The chart every clinic starts with. Payment import posts to these codes. */
const DEFAULT_CHART: Array<[string, string, AccountType]> = [
  ['1000', 'Cash in hand', 'asset'],
  ['1010', 'Bank', 'asset'],
  ['1020', 'Mobile money (bKash, Nagad, Rocket)', 'asset'],
  ['1100', 'Patient receivables', 'asset'],
  ['1200', 'Medicine and supplies stock', 'asset'],
  ['1500', 'Equipment', 'asset'],
  ['2000', 'Supplier payables', 'liability'],
  ['2100', 'Salaries payable', 'liability'],
  ['3000', 'Owner capital', 'equity'],
  ['3100', 'Retained earnings', 'equity'],
  ['4000', 'Patient service income', 'income'],
  ['4100', 'Pharmacy sales', 'income'],
  ['5000', 'Salaries', 'expense'],
  ['5100', 'Rent', 'expense'],
  ['5200', 'Utilities', 'expense'],
  ['5300', 'Medical supplies', 'expense'],
  ['5400', 'Equipment maintenance', 'expense'],
];
const PAYMENT_ACCOUNT: Record<string, string> = { cash: '1000', bkash: '1020', nagad: '1020', rocket: '1020', card: '1010' };
const INCOME_ACCOUNT = '4000';

const READ = [requirePermission('ledger:read'), requireActiveSubscription];
const POST = [requirePermission('ledger:post'), requireActiveSubscription];

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const toDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** The calendar date of an instant in the clinic's own timezone. */
const dateIn = (instant: Date, timeZone: string) => toDate(new Intl.DateTimeFormat('en-CA', { timeZone }).format(instant));
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

async function timezoneOf(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return org?.timezone || 'Asia/Dhaka';
}

async function ensureChart(orgId: string) {
  await prisma.ledgerAccount.createMany({
    data: DEFAULT_CHART.map(([code, name, type]) => ({ organizationId: orgId, code, name, type, system: true })),
    skipDuplicates: true,
  });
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

/** Serialises posting and closing for one clinic. Transaction-scoped, so it works through the pooler. */
const lockLedger = (tx: Prisma.TransactionClient, orgId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ledger:${orgId}`}))`;

type Line = { accountId: string; debitBdt: number; creditBdt: number; memo?: string | null };

/**
 * Posts one entry. The caller has checked that it balances and that its
 * accounts are this clinic's; this refuses a date the books are closed for,
 * under the lock a close also takes.
 */
async function postEntry(
  tx: Prisma.TransactionClient,
  orgId: string,
  entry: { entryDate: Date; memo: string; source: string; sourceRef?: string; reversesId?: string; lines: Line[] },
  who: { id: string; name: string },
) {
  await lockLedger(tx, orgId);
  const period = await tx.ledgerPeriod.findUnique({ where: { organizationId: orgId } });
  if (period && entry.entryDate <= period.closedThrough) throw conflict(`The books are closed through ${ymd(period.closedThrough)}`);
  return tx.journalEntry.create({
    data: {
      organizationId: orgId,
      entryDate: entry.entryDate,
      memo: entry.memo,
      source: entry.source,
      sourceRef: entry.sourceRef ?? null,
      reversesId: entry.reversesId ?? null,
      postedById: who.id,
      postedByName: who.name,
      lines: { create: entry.lines.map((l) => ({ accountId: l.accountId, debitBdt: l.debitBdt, creditBdt: l.creditBdt, memo: l.memo ?? null })) },
    },
  });
}

const entryInclude = {
  lines: { include: { account: { select: { code: true, name: true } } } },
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
    lines: e.lines.map((l) => ({ accountId: l.accountId, code: l.account.code, name: l.account.name, debit: l.debitBdt, credit: l.creditBdt, memo: l.memo })),
    total: e.lines.reduce((s, l) => s + l.debitBdt, 0),
  };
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
          .array(z.object({ accountId: z.string().min(1), debitBdt: amount, creditBdt: amount, memo: z.string().trim().max(200).optional().nullable() }))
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
            lines: original.lines.map((l) => ({ accountId: l.accountId, debitBdt: l.creditBdt, creditBdt: l.debitBdt, memo: l.memo })),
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
