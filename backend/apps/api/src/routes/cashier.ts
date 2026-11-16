import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { branchForCreate, branchWhere } from '../lib/branch-scope.js';

/**
 * Cashier shifts: a float counted in, the payments taken during the shift,
 * and the cash counted out at the close.
 *
 * A cashier has at most one open shift (a partial unique index, not a check
 * here). Every payment the cashier takes while it is open is attached to it
 * (POST /invoices/:id/payments, which takes the open shift FOR SHARE). The
 * close takes the shift FOR UPDATE, so a payment and a close cannot interleave:
 * a payment either lands in the shift before it is counted or finds it closed.
 *
 * The expected cash is the float plus the cash taken, refunds included, and
 * the variance against the counted cash is recorded and shown -- never
 * adjusted away. Only the cashier closes their own shift; the reconciliation
 * view across cashiers is cashiershift:reconcile.
 */

const OPERATE = [requirePermission('cashiershift:operate'), requireActiveSubscription];
const RECONCILE = [requirePermission('cashiershift:reconcile'), requireActiveSubscription];

type Shift = Prisma.CashierShiftGetPayload<object>;
const serialize = (s: Shift, takings?: { cashBdt: number; otherBdt: number; count: number }) => ({
  id: s.id,
  cashierId: s.cashierId,
  cashierName: s.cashierName,
  openedAt: s.openedAt.toISOString(),
  openingFloatBdt: s.openingFloatBdt,
  closedAt: s.closedAt?.toISOString() ?? null,
  expectedCashBdt: s.expectedCashBdt,
  countedCashBdt: s.countedCashBdt,
  varianceBdt: s.countedCashBdt != null && s.expectedCashBdt != null ? s.countedCashBdt - s.expectedCashBdt : null,
  closeNote: s.closeNote,
  ...(takings && { takings }),
});

/** What a shift has taken, split into cash (which must be in the drawer) and the rest. */
async function takingsOf(shiftId: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const rows = await db.invoicePayment.groupBy({ by: ['method'], where: { shiftId }, _sum: { amountBdt: true }, _count: true });
  let cashBdt = 0;
  let otherBdt = 0;
  let count = 0;
  for (const r of rows) {
    if (r.method === 'cash') cashBdt += r._sum.amountBdt ?? 0;
    else otherBdt += r._sum.amountBdt ?? 0;
    count += r._count;
  }
  return { cashBdt, otherBdt, count };
}

export async function cashierRoutes(app: FastifyInstance) {
  app.post('/cashier/shifts', { preHandler: OPERATE }, async (request, reply) => {
    const body = z.object({ openingFloatBdt: z.number().int().min(0).max(10_000_000), branchId: z.string().trim().min(1).optional() }).parse(request.body);
    // The till is at a branch: the one asked for, the switcher's, or the cashier's own.
    const branchId = await branchForCreate(request, body.branchId);
    try {
      const s = await prisma.cashierShift.create({
        data: { organizationId: request.user.orgId, branchId, cashierId: request.user.sub, cashierName: request.user.name ?? 'Cashier', openingFloatBdt: body.openingFloatBdt },
      });
      return reply.status(201).send(serialize(s, { cashBdt: 0, otherBdt: 0, count: 0 }));
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') return reply.status(409).send({ error: { message: 'You already have an open shift; close it first' } });
      throw e;
    }
  });

  app.get('/cashier/shifts/current', { preHandler: OPERATE }, async (request) => {
    const s = await prisma.cashierShift.findFirst({ where: { organizationId: request.user.orgId, cashierId: request.user.sub, closedAt: null } });
    return { shift: s ? serialize(s, await takingsOf(s.id)) : null };
  });

  app.post('/cashier/shifts/:id/close', { preHandler: OPERATE }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ countedCashBdt: z.number().int().min(0).max(100_000_000), note: z.string().trim().max(500).optional() }).parse(request.body);
    const orgId = request.user.orgId;
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "CashierShift"
        WHERE id = ${id} AND "organizationId" = ${orgId} AND "cashierId" = ${request.user.sub} AND "closedAt" IS NULL
        FOR UPDATE`;
      if (locked.length !== 1) return null;
      const s = await tx.cashierShift.findUniqueOrThrow({ where: { id } });
      const takings = await takingsOf(id, tx);
      const expected = s.openingFloatBdt + takings.cashBdt;
      const closed = await tx.cashierShift.update({
        where: { id },
        data: { closedAt: new Date(), expectedCashBdt: expected, countedCashBdt: body.countedCashBdt, closeNote: body.note ?? null },
      });
      return serialize(closed, takings);
    });
    if (result) return result;
    const s = await prisma.cashierShift.findFirst({ where: { id, organizationId: orgId }, select: { cashierId: true, closedAt: true } });
    if (!s || s.cashierId !== request.user.sub) return reply.status(404).send({ error: { message: 'Shift not found' } });
    return reply.status(409).send({ error: { message: 'This shift is already closed' } });
  });

  /** Every cashier's shifts over a period, with what each took and how it balanced. */
  app.get('/cashier/shifts', { preHandler: RECONCILE }, async (request) => {
    const q = z.object({ from: z.string().date().optional(), to: z.string().date().optional() }).parse(request.query);
    const to = q.to ? new Date(`${q.to}T23:59:59.999+06:00`) : new Date();
    const from = q.from ? new Date(`${q.from}T00:00:00+06:00`) : new Date(to.getTime() - 7 * 86_400_000);
    const rows = await prisma.cashierShift.findMany({ where: { organizationId: request.user.orgId, ...(await branchWhere(request)), openedAt: { gte: from, lte: to } }, orderBy: { openedAt: 'desc' }, take: 500 });
    const shifts = [];
    for (const s of rows) shifts.push(serialize(s, await takingsOf(s.id)));
    return { shifts };
  });
}
