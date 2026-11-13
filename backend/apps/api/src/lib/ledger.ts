import { prisma, type Prisma } from '@connected-care/db';

/**
 * Posting to the general ledger, shared by the ledger's own routes and by the
 * modules that post into it (payroll, procurement).
 */

export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'income', 'expense'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** The chart every clinic starts with. Imports, payroll and procurement post to these codes. */
export const DEFAULT_CHART: Array<[string, string, AccountType]> = [
  ['1000', 'Cash in hand', 'asset'],
  ['1010', 'Bank', 'asset'],
  ['1020', 'Mobile money (bKash, Nagad, Rocket)', 'asset'],
  ['1100', 'Patient receivables', 'asset'],
  ['1200', 'Medicine and supplies stock', 'asset'],
  ['1300', 'Staff loans and advances', 'asset'],
  ['1500', 'Equipment', 'asset'],
  ['2000', 'Supplier payables', 'liability'],
  ['2100', 'Salaries payable', 'liability'],
  ['2200', 'Provident fund payable', 'liability'],
  ['2300', 'Tax withheld payable', 'liability'],
  ['2400', 'Gratuity payable', 'liability'],
  ['3000', 'Owner capital', 'equity'],
  ['3100', 'Retained earnings', 'equity'],
  ['4000', 'Patient service income', 'income'],
  ['4100', 'Pharmacy sales', 'income'],
  ['5000', 'Salaries', 'expense'],
  ['5010', 'Gratuity', 'expense'],
  ['5100', 'Rent', 'expense'],
  ['5200', 'Utilities', 'expense'],
  ['5300', 'Medical supplies', 'expense'],
  ['5400', 'Equipment maintenance', 'expense'],
];

export const ymd = (d: Date) => d.toISOString().slice(0, 10);

export async function ensureChart(orgId: string, db: Prisma.TransactionClient = prisma) {
  await db.ledgerAccount.createMany({
    data: DEFAULT_CHART.map(([code, name, type]) => ({ organizationId: orgId, code, name, type, system: true })),
    skipDuplicates: true,
  });
}

/** The default accounts' ids by code. */
export async function accountsByCode(db: Prisma.TransactionClient, orgId: string, codes: string[]) {
  const rows = await db.ledgerAccount.findMany({ where: { organizationId: orgId, code: { in: codes } }, select: { id: true, code: true } });
  return Object.fromEntries(rows.map((a) => [a.code, a.id])) as Record<string, string>;
}

/** Serialises posting and closing for one clinic. Transaction-scoped, so it works through the pooler. */
export const lockLedger = (tx: Prisma.TransactionClient, orgId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ledger:${orgId}`}))`;

export type LedgerLine = { accountId: string; debitBdt: number; creditBdt: number; memo?: string | null; costCentreId?: string | null };

/**
 * Posts one entry. The caller has checked that it balances and that its
 * accounts are this clinic's; this refuses a date the books are closed for,
 * under the lock a close also takes.
 */
export async function postEntry(
  tx: Prisma.TransactionClient,
  orgId: string,
  entry: { entryDate: Date; memo: string; source: string; sourceRef?: string; reversesId?: string; lines: LedgerLine[] },
  who: { id: string; name: string },
) {
  await lockLedger(tx, orgId);
  const period = await tx.ledgerPeriod.findUnique({ where: { organizationId: orgId } });
  if (period && entry.entryDate <= period.closedThrough) {
    throw Object.assign(new Error(`The books are closed through ${ymd(period.closedThrough)}`), { statusCode: 409 });
  }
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
      lines: { create: entry.lines.map((l) => ({ accountId: l.accountId, debitBdt: l.debitBdt, creditBdt: l.creditBdt, memo: l.memo ?? null, costCentreId: l.costCentreId ?? null })) },
    },
  });
}
