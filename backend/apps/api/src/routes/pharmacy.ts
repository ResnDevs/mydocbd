import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission, hasPermission } from '../plugins/permissions.js';
import { notifyUser } from '../services/push.js';
import { returnFromPatientIn, takeStockIn } from '../lib/stock.js';
import { branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';

/**
 * The pharmacy's queue: prescriptions waiting to be made up, handed over, and
 * sometimes brought back.
 *
 * Handing medicine over and writing stock levels are two authorities
 * (pharmacy:dispense, inventory:adjust). Someone who holds only the first
 * marks an order dispensed and the shelves are not touched; someone who holds
 * both says what was actually given and it comes off the shelf, first expiry
 * first, in the same transaction that marks the order -- so a shelf that is
 * short refuses the dispense rather than recording one that did not happen.
 *
 * What was given is kept line by line, by item and batch, because that is
 * what a return is made against: a patient brings back units of a medicine,
 * and they go back into the batch they left from or not at all.
 */

const STATUSES = ['pending', 'preparing', 'ready', 'dispensed', 'cancelled'] as const;
/** Nothing leaves these: the medicine has been handed over, or the order withdrawn. */
const FINAL = ['dispensed', 'cancelled'] as const;

const conflict = (message: string, code = 'CONFLICT') => Object.assign(new Error(message), { statusCode: 409, code });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });
const forbidden = (message: string) => Object.assign(new Error(message), { statusCode: 403 });

function asLines(rx: { lines: Array<{ name: string; dose: string; duration: string; generic: string | null }> }) {
  return rx.lines.map((l) => ({
    name: l.name,
    generic: l.generic,
    dose: l.dose,
    duration: l.duration,
  }));
}

const dispenseInclude = { item: { select: { id: true, name: true, unit: true, controlled: true } }, batch: { select: { batchNo: true, expiresAt: true } } } as const;
type DispenseRow = Prisma.PharmacyDispenseLineGetPayload<{ include: typeof dispenseInclude }>;
const serializeDispensed = (l: DispenseRow) => ({
  id: l.id,
  itemId: l.itemId,
  item: l.item.name,
  unit: l.item.unit,
  controlled: l.item.controlled,
  batchNo: l.batch?.batchNo ?? null,
  expiresAt: l.batch?.expiresAt?.toISOString() ?? null,
  quantity: l.quantity,
  returnedQty: l.returnedQty,
});

async function tellPatient(patientId: string, orderId: string, status: string) {
  const profile = await prisma.patientProfile.findFirst({ where: { patientId }, select: { userId: true } });
  if (!profile?.userId) return;
  await notifyUser(
    profile.userId,
    'pharmacy',
    status === 'ready' ? 'Your medicines are ready for pickup' : 'Medicines dispensed',
    JSON.stringify({ pharmacyOrderId: orderId, status }),
  ).catch(() => undefined);
}

/** Writing stock is its own authority; checked before anything is touched. */
async function assertMayMoveStock(request: FastifyRequest) {
  if (!(await hasPermission(request, 'inventory:adjust'))) {
    throw Object.assign(forbidden('You do not have permission to adjust stock.'), { required: ['inventory:adjust'] });
  }
}

export async function pharmacyRoutes(app: FastifyInstance) {
  app.get('/pharmacy/orders', { preHandler: [requirePermission('pharmacy:read'), requireActiveSubscription] }, async (request) => {
    const q = z
      .object({
        status: z.enum(STATUSES).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const orgId = request.user.orgId;

    const rows = await prisma.pharmacyOrder.findMany({
      where: {
        organizationId: orgId,
        ...(q.status ? { status: q.status } : { status: { not: 'cancelled' } }),
      },
      include: {
        patient: { select: { id: true, name: true, phone: true } },
        dispenseLines: { include: dispenseInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
      orderBy: { createdAt: 'desc' },
      take: q.limit ?? 100,
    });

    const rxIds = rows.map((r) => r.prescriptionId);
    const rxs = await prisma.prescription.findMany({
      where: { id: { in: rxIds } },
      include: { lines: true },
    });
    const rxMap = new Map(rxs.map((r) => [r.id, r]));

    // For orders still open, the clinic's stock item each prescribed medicine
    // most likely is, by name or generic. A suggestion: the pharmacist says
    // what was actually handed over, and how many.
    const open = rows.some((r) => !FINAL.includes(r.status as (typeof FINAL)[number]));
    const stock = open ? await prisma.inventoryItem.findMany({ where: { organizationId: orgId, ...(await branchWhere(request)) }, select: { id: true, name: true, generic: true, quantity: true, unit: true }, take: 2000 }) : [];
    const key = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();
    const byName = new Map(stock.map((s) => [key(s.name), s]));
    const byGeneric = new Map(stock.filter((s) => s.generic).map((s) => [key(s.generic), s]));

    return {
      items: rows.map((o) => {
        const rx = rxMap.get(o.prescriptionId);
        const isOpen = !FINAL.includes(o.status as (typeof FINAL)[number]);
        return {
          id: o.id,
          prescriptionId: o.prescriptionId,
          patientId: o.patientId,
          patientName: o.patient.name,
          patientPhone: o.patient.phone,
          status: o.status,
          note: o.note,
          dx: rx?.dx ?? null,
          lines: rx ? asLines(rx) : [],
          suggested:
            isOpen && rx
              ? rx.lines.map((l) => {
                  const match = byName.get(key(l.name)) ?? (l.generic ? byGeneric.get(key(l.generic)) : undefined);
                  return { medicine: l.name, itemId: match?.id ?? null, item: match?.name ?? null, onHand: match?.quantity ?? null, unit: match?.unit ?? null };
                })
              : [],
          dispensed: o.dispenseLines.map(serializeDispensed),
          createdAt: o.createdAt.toISOString(),
          fulfilledAt: o.fulfilledAt?.toISOString() ?? null,
        };
      }),
    };
  });

  /**
   * Hand the medicine over. The body says what was given -- the clinic's stock
   * items and how many of each -- and it comes off the shelf in the transaction
   * that marks the order dispensed. If any item is short the whole dispense is
   * refused and the order stays open: nothing is recorded that did not happen.
   *
   * With no lines the order is marked dispensed and no stock moves, which is
   * what a dispenser without stock authority, or a clinic that keeps no stock
   * on the system, does.
   */
  app.post('/pharmacy/orders/:id/dispense', { preHandler: [requirePermission('pharmacy:dispense'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        note: z.string().trim().max(500).optional().nullable(),
        lines: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(100_000) })).max(60).default([]),
      })
      .parse(request.body ?? {});
    const orgId = request.user.orgId;
    if (body.lines.length > 0) await assertMayMoveStock(request);
    // The same item named twice is one quantity of it.
    const wanted = new Map<string, number>();
    for (const l of body.lines) wanted.set(l.itemId, (wanted.get(l.itemId) ?? 0) + l.quantity);
    // A branch-restricted dispenser hands over stock from their own branches'
    // shelves only. Checked before the transaction, which holds the connection.
    if (wanted.size > 0) {
      const own = await ownBranchesWhere(request);
      if (own.branchId) {
        const mine = await prisma.inventoryItem.count({ where: { id: { in: [...wanted.keys()] }, organizationId: orgId, ...own } });
        if (mine !== wanted.size) throw Object.assign(new Error('Stock item not found'), { statusCode: 404 });
      }
    }

    const order = await prisma.$transaction(
      async (tx) => {
        // The claim, in the same transaction as the stock: an order that could
        // not be supplied is not left dispensed.
        const claimed = await tx.pharmacyOrder.updateMany({
          where: { id, organizationId: orgId, status: { notIn: [...FINAL] } },
          data: { status: 'dispensed', fulfilledById: request.user.sub, fulfilledAt: new Date(), ...(body.note !== undefined ? { note: body.note } : {}) },
        });
        if (claimed.count !== 1) {
          const now = await tx.pharmacyOrder.findFirst({ where: { id, organizationId: orgId }, select: { status: true } });
          if (!now) throw notFound('Order');
          throw conflict(`This order is ${now.status} and cannot be dispensed`, 'ORDER_FINAL');
        }
        for (const [itemId, quantity] of wanted) {
          const taken = await takeStockIn(tx, orgId, itemId, quantity, 'dispense', { refType: 'pharmacyOrder', refId: id, actorId: request.user.sub });
          if (taken.shortfall > 0) {
            const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: itemId }, select: { name: true } });
            throw conflict(`${item.name}: only ${taken.taken} usable on the shelf, ${quantity} asked for. Nothing was dispensed.`, 'STOCK_SHORT');
          }
          await tx.pharmacyDispenseLine.createMany({
            data: taken.parts.map((p) => ({ organizationId: orgId, orderId: id, itemId, batchId: p.batchId, quantity: p.quantity })),
          });
        }
        return tx.pharmacyOrder.findUniqueOrThrow({ where: { id }, include: { dispenseLines: { include: dispenseInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } } });
      },
      { timeout: 30_000 },
    );
    await tellPatient(order.patientId, order.id, 'dispensed');
    return { id: order.id, status: order.status, dispensed: order.dispenseLines.map(serializeDispensed) };
  });

  /**
   * Medicine brought back. Against what was dispensed on this order, never
   * more of a line than was handed over less what already came back, and into
   * the batch it left from. The order's row is locked for the whole of it, so
   * two returns at once cannot both bring back the last of a line.
   *
   * Not for a controlled drug. Its count is never changed by one person: what
   * comes back is destroyed, or re-entered by a stock count someone else
   * approves, and the register shows it either way.
   */
  app.post('/pharmacy/orders/:id/returns', { preHandler: [requirePermission('pharmacy:dispense'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        reason: z.string().trim().min(3).max(300),
        lines: z.array(z.object({ dispenseLineId: z.string().min(1), quantity: z.number().int().min(1).max(100_000) })).min(1).max(60),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    await assertMayMoveStock(request);
    const wanted = new Map<string, number>();
    for (const l of body.lines) wanted.set(l.dispenseLineId, (wanted.get(l.dispenseLineId) ?? 0) + l.quantity);
    const who = request.user.name ?? 'Staff';

    const outcome = await prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<Array<{ status: string }>>`SELECT "status" FROM "PharmacyOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
        if (!locked[0]) throw notFound('Order');
        if (locked[0].status !== 'dispensed') throw conflict('Only a dispensed order has anything to return');
        const lines = await tx.pharmacyDispenseLine.findMany({ where: { orderId: id, organizationId: orgId, id: { in: [...wanted.keys()] } }, include: { item: { select: { name: true, controlled: true } } } });
        const byId = new Map(lines.map((l) => [l.id, l]));
        const ret = await tx.pharmacyReturn.create({ data: { organizationId: orgId, orderId: id, reason: body.reason, returnedById: request.user.sub, returnedByName: who } });
        let units = 0;
        for (const [lineId, quantity] of wanted) {
          const line = byId.get(lineId);
          if (!line) throw Object.assign(new Error('A return line was not dispensed on this order'), { statusCode: 400 });
          if (line.item.controlled) throw conflict(`${line.item.name} is a controlled drug: it is not returned to stock here. Destroy it, or re-enter it through a stock count someone else approves.`, 'CONTROLLED');
          const left = line.quantity - line.returnedQty;
          if (quantity > left) throw conflict(`${line.item.name}: ${left} of this line can still be returned, not ${quantity}`);
          await returnFromPatientIn(tx, orgId, line.itemId, line.batchId, quantity, { refType: 'pharmacyReturn', refId: ret.id, actorId: request.user.sub, note: body.reason });
          await tx.pharmacyDispenseLine.update({ where: { id: line.id }, data: { returnedQty: { increment: quantity } } });
          await tx.pharmacyReturnLine.create({ data: { returnId: ret.id, dispenseLineId: line.id, quantity } });
          units += quantity;
        }
        await tx.auditLog.create({
          data: { organizationId: orgId, actorId: request.user.sub, actorName: who, actorRole: request.user.role, action: 'pharmacy.returned', target: id, detail: `${units} unit${units === 1 ? '' : 's'} returned: ${body.reason}` },
        });
        return { returnId: ret.id, units, dispensed: await tx.pharmacyDispenseLine.findMany({ where: { orderId: id }, include: dispenseInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }) };
      },
      { timeout: 30_000 },
    );
    return reply.status(201).send({ returnId: outcome.returnId, units: outcome.units, dispensed: outcome.dispensed.map(serializeDispensed) });
  });

  app.patch('/pharmacy/orders/:id', { preHandler: [requirePermission('pharmacy:dispense'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        status: z.enum(STATUSES),
        note: z.string().max(500).optional().nullable(),
        deductInventory: z.boolean().optional(),
      })
      .parse(request.body);

    const existing = await prisma.pharmacyOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { patient: { select: { id: true, name: true } } },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Order not found' } });

    // Deducting stock is an inventory movement, not part of dispensing: a
    // pharmacist may be cleared to hand medicine over without being cleared
    // to write stock levels. Checked before the order is touched, so a
    // refusal cannot leave the order dispensed and the shelves unchanged.
    if (body.deductInventory && !(await hasPermission(request, 'inventory:adjust'))) {
      return reply.code(403).send({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to adjust stock.',
          required: ['inventory:adjust'],
        },
      });
    }

    // One claim moves the order, and only out of a state that is still open.
    // Dispensed and cancelled are final: "dispensed before" used to be judged
    // by the current status alone, so an order set back to pending and
    // dispensed again took the medicine off the shelf a second time, and a
    // cancelled order could be dispensed. Only the request whose claim moves
    // the order into 'dispensed' deducts stock, so a second click, or two
    // pharmacists at once, deduct once.
    const moved = await prisma.pharmacyOrder.updateMany({
      where: { id, organizationId: request.user.orgId, status: { notIn: [...FINAL] } },
      data: {
        status: body.status,
        ...(body.note !== undefined ? { note: body.note } : {}),
        ...(body.status === 'dispensed' ? { fulfilledById: request.user.sub, fulfilledAt: new Date() } : {}),
      },
    });
    if (moved.count !== 1) {
      const now = await prisma.pharmacyOrder.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, status: true } });
      if (!now) return reply.code(404).send({ error: { message: 'Order not found' } });
      // Saying again what is already so is a second click, not a change.
      if (now.status === body.status) return { id: now.id, status: now.status };
      return reply.code(409).send({ error: { code: 'ORDER_FINAL', message: `This order is ${now.status} and cannot be changed` } });
    }
    const firstDispense = body.status === 'dispensed';
    const updated = { id, status: body.status };

    // The older way to deduct, kept for clients that do not yet say what was
    // handed over: one unit of each prescribed medicine the clinic stocks under
    // that name. POST /pharmacy/orders/:id/dispense takes the real quantities
    // and refuses a short shelf; this takes what it can. Each deduction is
    // recorded as a dispense line all the same, so it can be returned.
    if (body.deductInventory && firstDispense) {
      const rx = await prisma.prescription.findFirst({
        where: { id: existing.prescriptionId },
        include: { lines: true },
      });
      if (rx) {
        for (const line of rx.lines) {
          const item = await prisma.inventoryItem.findFirst({
            where: {
              organizationId: request.user.orgId,
              ...(await branchWhere(request)),
              OR: [
                { name: { equals: line.name, mode: 'insensitive' as const } },
                ...(line.generic ? [{ generic: { equals: line.generic, mode: 'insensitive' as const } }] : []),
              ],
            },
          });
          if (item) {
            // Through the stock ledger: first-expiry-first-out across the
            // item's batches, never an expired one, under the item's lock.
            await prisma.$transaction(async (tx) => {
              const taken = await takeStockIn(tx, request.user.orgId, item.id, 1, 'dispense', {
                refType: 'pharmacyOrder',
                refId: id,
                actorId: request.user.sub,
                note: line.name,
              });
              if (taken.parts.length) {
                await tx.pharmacyDispenseLine.createMany({
                  data: taken.parts.map((p) => ({ organizationId: request.user.orgId, orderId: id, itemId: item.id, batchId: p.batchId, quantity: p.quantity })),
                });
              }
            });
          }
        }
      }
    }

    if (body.status === 'ready' || body.status === 'dispensed') await tellPatient(existing.patientId, updated.id, body.status);

    return { id: updated.id, status: updated.status };
  });
}

/** Best-effort create pharmacy queue row when Rx is issued. */
export async function enqueuePharmacyOrder(opts: {
  organizationId: string;
  patientId: string;
  prescriptionId: string;
}) {
  try {
    await prisma.pharmacyOrder.upsert({
      where: { prescriptionId: opts.prescriptionId },
      create: {
        organizationId: opts.organizationId,
        patientId: opts.patientId,
        prescriptionId: opts.prescriptionId,
        status: 'pending',
      },
      update: {},
    });
  } catch (e) {
    console.warn('[pharmacy] enqueue failed', e);
  }
}
