import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';
import { changeStock, countStock, openStock, receiveStock, writeOffExpired } from '../lib/stock.js';

export async function inventoryRoutes(app: FastifyInstance) {
  app.get('/inventory', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request) => {
    const q = z
      .object({
        lowOnly: z
          .enum(['1', 'true', '0', 'false'])
          .optional()
          .transform((v) => v === '1' || v === 'true'),
        chamberId: z.string().optional(),
      })
      .parse(request.query);

    const rows = await prisma.inventoryItem.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.chamberId ? { chamberId: q.chamberId } : {}),
      },
      orderBy: [{ name: 'asc' }],
      take: 500,
    });

    const items = rows
      .map((r) => ({
        id: r.id,
        name: r.name,
        generic: r.generic,
        quantity: r.quantity,
        unit: r.unit,
        reorderAt: r.reorderAt,
        sku: r.sku,
        chamberId: r.chamberId,
        low: r.quantity <= r.reorderAt,
        updatedAt: r.updatedAt.toISOString(),
      }))
      .filter((r) => (q.lowOnly ? r.low : true));

    return {
      items,
      lowCount: items.filter((i) => i.low).length,
    };
  });

  app.post('/inventory', { preHandler: [requirePermission('inventory:administer'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(120),
        generic: z.string().trim().max(120).optional().nullable(),
        quantity: z.number().int().min(0).max(1_000_000).optional(),
        unit: z.string().trim().max(20).optional(),
        reorderAt: z.number().int().min(0).max(100_000).optional(),
        sku: z.string().trim().max(60).optional().nullable(),
        chamberId: z.string().optional().nullable(),
      })
      .parse(request.body);
    await assertRefsInOrg(request.user.orgId, { chamberId: body.chamberId });

    // Created with its opening balance on the ledger, so the ledger accounts
    // for every unit from the first.
    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.inventoryItem.create({
        data: {
          organizationId: request.user.orgId,
          name: body.name,
          generic: body.generic ?? null,
          quantity: body.quantity ?? 0,
          unit: body.unit ?? 'pcs',
          reorderAt: body.reorderAt ?? 10,
          sku: body.sku ?? null,
          chamberId: body.chamberId ?? null,
        },
      });
      await openStock(tx, created, { actorId: request.user.sub, note: 'Item created' });
      return created;
    });

    return {
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      reorderAt: item.reorderAt,
      low: item.quantity <= item.reorderAt,
    };
  });

  // One body carries both a stock movement (quantity, delta) and catalogue
  // fields (name, sku, unit, reorderAt). It is gated on the movement, the
  // reason the route exists; splitting the body by permission is pending
  // work, not something this guard pretends to do.
  app.patch('/inventory/:id', { preHandler: [requirePermission('inventory:adjust'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        name: z.string().trim().min(1).max(120).optional(),
        generic: z.string().trim().max(120).optional().nullable(),
        quantity: z.number().int().min(0).max(1_000_000).optional(),
        delta: z.number().int().min(-100_000).max(100_000).optional(),
        unit: z.string().trim().max(20).optional(),
        reorderAt: z.number().int().min(0).max(100_000).optional(),
        sku: z.string().trim().max(60).optional().nullable(),
      })
      .parse(request.body);

    const existing = await prisma.inventoryItem.findFirst({
      where: { id, organizationId: request.user.orgId },
      select: { id: true },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Item not found' } });

    // The count goes through the stock ledger, under the item's lock: a delta
    // applied to a quantity read earlier let movements arriving together
    // overwrite one another, and a count written straight to the row left no
    // record of what changed or who changed it.
    const ref = { actorId: request.user.sub };
    if (body.quantity !== undefined) await countStock(request.user.orgId, id, body.quantity, { ...ref, note: 'Physical count' });
    else if (body.delta !== undefined) await changeStock(request.user.orgId, id, body.delta, { ...ref, note: 'Adjustment' });

    const updated = await prisma.inventoryItem.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.generic !== undefined ? { generic: body.generic } : {}),
        ...(body.unit ? { unit: body.unit } : {}),
        ...(body.reorderAt !== undefined ? { reorderAt: body.reorderAt } : {}),
        ...(body.sku !== undefined ? { sku: body.sku } : {}),
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      quantity: updated.quantity,
      unit: updated.unit,
      reorderAt: updated.reorderAt,
      low: updated.quantity <= updated.reorderAt,
    };
  });

  /** The deliveries an item's stock came from, soonest-expiring first. */
  app.get('/inventory/:id/batches', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, quantity: true } });
    if (!item) return reply.code(404).send({ error: { message: 'Item not found' } });
    const batches = await prisma.stockBatch.findMany({
      where: { itemId: id },
      orderBy: [{ expiresAt: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }],
    });
    const now = new Date();
    const batched = batches.reduce((s, b) => s + b.quantity, 0);
    return {
      batches: batches.map((b) => ({
        id: b.id,
        batchNo: b.batchNo,
        expiresAt: b.expiresAt?.toISOString() ?? null,
        expired: b.expiresAt !== null && b.expiresAt <= now,
        quantity: b.quantity,
        receivedQty: b.receivedQty,
        receivedAt: b.receivedAt.toISOString(),
        supplier: b.supplier,
        unitCostBdt: b.unitCostBdt,
      })),
      unbatched: Math.max(0, item.quantity - batched),
    };
  });

  /** A delivery. Receiving stock is a movement, so it needs inventory:adjust, not catalogue authority. */
  app.post('/inventory/:id/batches', { preHandler: [requirePermission('inventory:adjust'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        batchNo: z.string().trim().min(1).max(60),
        expiresAt: z.string().datetime().optional().nullable(),
        quantity: z.number().int().min(1).max(1_000_000),
        supplier: z.string().trim().max(120).optional().nullable(),
        unitCostBdt: z.number().int().min(0).max(10_000_000).optional().nullable(),
      })
      .parse(request.body);
    const { batch, quantity } = await receiveStock(
      request.user.orgId,
      id,
      { ...body, expiresAt: body.expiresAt ? new Date(body.expiresAt) : null },
      { actorId: request.user.sub, note: body.supplier ? `Received from ${body.supplier}` : 'Received' },
    );
    return reply.status(201).send({ batchId: batch.id, batchNo: batch.batchNo, batchQuantity: batch.quantity, quantity });
  });

  /** The ledger for one item, newest first. */
  app.get('/inventory/:id/movements', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const q = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(request.query);
    const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
    if (!item) return reply.code(404).send({ error: { message: 'Item not found' } });
    const rows = await prisma.stockMovement.findMany({
      where: { itemId: id },
      orderBy: { seq: 'desc' },
      take: q.limit,
      include: { batch: { select: { batchNo: true } } },
    });
    return {
      movements: rows.map((m) => ({
        id: m.id,
        at: m.createdAt.toISOString(),
        reason: m.reason,
        delta: m.delta,
        balanceAfter: m.balanceAfter,
        batchNo: m.batch?.batchNo ?? null,
        refType: m.refType,
        refId: m.refId,
        note: m.note,
        actorId: m.actorId,
      })),
    };
  });

  /** Batches with stock left that have expired or expire within `days`. */
  app.get('/inventory/expiring', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ days: z.coerce.number().int().min(0).max(365).default(60) }).parse(request.query);
    const now = new Date();
    const until = new Date(now.getTime() + q.days * 86_400_000);
    const rows = await prisma.stockBatch.findMany({
      where: { organizationId: request.user.orgId, quantity: { gt: 0 }, expiresAt: { lte: until } },
      orderBy: { expiresAt: 'asc' },
      include: { item: { select: { id: true, name: true, unit: true } } },
      take: 500,
    });
    return {
      batches: rows.map((b) => ({
        id: b.id,
        itemId: b.item.id,
        itemName: b.item.name,
        unit: b.item.unit,
        batchNo: b.batchNo,
        quantity: b.quantity,
        expiresAt: b.expiresAt!.toISOString(),
        expired: b.expiresAt! <= now,
      })),
    };
  });

  /** Takes what is left of every expired batch off the books. Expired stock leaves no other way. */
  app.post('/inventory/expired/write-off', { preHandler: [requirePermission('inventory:adjust'), requireActiveSubscription] }, async (request) => {
    return writeOffExpired(request.user.orgId, { actorId: request.user.sub, note: 'Expired stock written off' });
  });

  app.delete('/inventory/:id', { preHandler: [requirePermission('inventory:administer'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const existing = await prisma.inventoryItem.findFirst({
      where: { id, organizationId: request.user.orgId },
      select: { id: true },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Item not found' } });
    await prisma.inventoryItem.delete({ where: { id } });
    return { ok: true };
  });
}
