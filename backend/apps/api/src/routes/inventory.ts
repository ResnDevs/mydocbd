import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { hasPermission, requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';
import { assertInBranchScope, branchForCreate, branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';
import { adjustStockIn, changeStock, countStock, openStock, receiveStock, transferStockIn, writeOffExpired } from '../lib/stock.js';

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
        ...(await branchWhere(request)),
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
        controlled: r.controlled,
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
        branchId: z.string().optional().nullable(),
      })
      .parse(request.body);
    await assertRefsInOrg(request.user.orgId, { chamberId: body.chamberId });
    // Resolved before the transaction: it reads through the global client,
    // which would wait on the one connection the transaction holds.
    const branchId = await branchForCreate(request, body.branchId);

    // Created with its opening balance on the ledger, so the ledger accounts
    // for every unit from the first.
    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.inventoryItem.create({
        data: {
          organizationId: request.user.orgId,
          branchId,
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

  /**
   * A count or an adjustment of one item, with the reason: what a one-person
   * stock movement is. Kept apart from the catalogue (PATCH below) because the
   * two are different authorities -- inventory:adjust says how many there are,
   * inventory:administer says what the item is.
   */
  app.post('/inventory/:id/movements', { preHandler: [requirePermission('inventory:adjust'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        /** What a count found on the shelf. */
        quantity: z.number().int().min(0).max(1_000_000).optional(),
        /** Or a signed change: breakage, a donation, a find. */
        delta: z.number().int().min(-100_000).max(100_000).optional(),
        reason: z.string().trim().min(3).max(200),
      })
      .refine((b) => (b.quantity === undefined) !== (b.delta === undefined), 'Give a counted quantity or a change, not both')
      .parse(request.body);
    const orgId = request.user.orgId;
    const existing = await prisma.inventoryItem.findFirst({ where: { id, organizationId: orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, controlled: true } });
    if (!existing) return reply.code(404).send({ error: { message: 'Item not found' } });
    if (existing.controlled) {
      return reply.code(409).send({ error: { message: 'A controlled drug is adjusted only through a stock count approved by someone else' } });
    }
    const ref = { actorId: request.user.sub, note: body.reason };
    const quantity = body.quantity !== undefined ? await countStock(orgId, id, body.quantity, ref) : await changeStock(orgId, id, body.delta!, ref);
    return reply.status(201).send({ id, quantity });
  });

  // ---- Transfers between a clinic's own locations ------------------------------
  //
  // The same medicine in the store and in a chamber's cupboard is two items.
  // A transfer takes from one and gives to the other in one transaction, so
  // the stock is never in neither place nor in both.

  const transferInclude = { fromItem: { select: { id: true, name: true, unit: true } }, toItem: { select: { id: true, name: true } } } as const;
  const serializeTransfer = (t: { id: string; seq: number; quantity: number; note: string | null; movedByName: string; createdAt: Date; fromItem: { id: string; name: string; unit: string }; toItem: { id: string; name: string } }) => ({
    id: t.id,
    number: t.seq,
    from: t.fromItem,
    to: t.toItem,
    quantity: t.quantity,
    note: t.note,
    movedByName: t.movedByName,
    at: t.createdAt.toISOString(),
  });

  app.get('/inventory/transfers', { preHandler: [requireAnyPermission('inventory:transfer', 'inventory:read'), requireActiveSubscription] }, async (request) => {
    const bw = await branchWhere(request);
    const rows = await prisma.stockTransfer.findMany({ where: { organizationId: request.user.orgId, ...(bw.branchId && { OR: [{ fromItem: bw }, { toItem: bw }] }) }, include: transferInclude, orderBy: { seq: 'desc' }, take: 100 });
    return { transfers: rows.map(serializeTransfer) };
  });

  app.post('/inventory/transfers', { preHandler: [requirePermission('inventory:transfer'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({ fromItemId: z.string().min(1), toItemId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), note: z.string().trim().max(300).optional().nullable() })
      .parse(request.body);
    if (body.fromItemId === body.toItemId) return reply.code(400).send({ error: { message: 'A transfer is between two items' } });
    const orgId = request.user.orgId;
    const items = await prisma.inventoryItem.findMany({ where: { id: { in: [body.fromItemId, body.toItemId] }, organizationId: orgId }, select: { id: true, name: true, controlled: true, branchId: true } });
    if (items.length !== 2) return reply.code(404).send({ error: { message: 'Item not found' } });
    const from = items.find((i) => i.id === body.fromItemId)!;
    const to = items.find((i) => i.id === body.toItemId)!;
    // Stock leaves only a branch the caller works at; it may go to any branch
    // of the clinic, which is what a transfer between branches is.
    await assertInBranchScope(request, from.branchId);
    // A controlled drug stays on a register: it does not move to an item
    // nobody is keeping one for, and an uncontrolled one does not arrive on a
    // register it was never counted onto.
    if (from.controlled !== to.controlled) {
      return reply.code(409).send({ error: { message: `${from.controlled ? from.name : to.name} is a controlled drug; it transfers only to and from another controlled item` } });
    }
    const transfer = await prisma.$transaction(
      async (tx) => {
        const created = await tx.stockTransfer.create({
          data: { organizationId: orgId, fromItemId: from.id, toItemId: to.id, quantity: body.quantity, note: body.note ?? null, movedById: request.user.sub, movedByName: request.user.name ?? 'Staff' },
        });
        await transferStockIn(tx, orgId, from.id, to.id, body.quantity, { refType: 'stockTransfer', refId: created.id, actorId: request.user.sub, note: `Transfer ${created.seq}: ${from.name} to ${to.name}` });
        return tx.stockTransfer.findUniqueOrThrow({ where: { id: created.id }, include: transferInclude });
      },
      { timeout: 30_000 },
    );
    return reply.status(201).send(serializeTransfer(transfer));
  });

  // Older clients still send a count or a change here; POST …/movements above
  // is the route for that now, and it asks for a reason. What this route is
  // for is the catalogue: what the item is called, its unit, its code and when
  // to reorder -- inventory:administer. Each half of the body is checked
  // against its own permission, so holding one does not confer the other.
  app.patch('/inventory/:id', { preHandler: [requireAnyPermission('inventory:adjust', 'inventory:administer'), requireActiveSubscription] }, async (request, reply) => {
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
      where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) },
      select: { id: true, controlled: true },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Item not found' } });
    const moves = body.quantity !== undefined || body.delta !== undefined;
    const renames = body.name !== undefined || body.generic !== undefined || body.unit !== undefined || body.reorderAt !== undefined || body.sku !== undefined;
    for (const [wanted, key] of [[moves, 'inventory:adjust'], [renames, 'inventory:administer']] as const) {
      if (wanted && !(await hasPermission(request, key))) {
        return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'You do not have permission to do that.', required: [key] } });
      }
    }
    // A controlled drug's count is never changed by one person: the difference
    // goes through a stock count, which someone else approves.
    if (existing.controlled && (body.quantity !== undefined || body.delta !== undefined)) {
      return reply.code(409).send({ error: { message: 'A controlled drug is adjusted only through a stock count approved by someone else' } });
    }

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
    const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, quantity: true } });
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

  /**
   * Mark an item as a controlled drug, or no longer. From then on its count
   * changes only by receipt, dispensing, return to the supplier or an approved
   * stock count, and the register lists every movement. The switch is logged.
   */
  app.put('/inventory/:id/controlled', { preHandler: [requirePermission('inventory:administer'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { controlled } = z.object({ controlled: z.boolean() }).parse(request.body);
    const moved = await prisma.inventoryItem.updateMany({
      where: { id, organizationId: request.user.orgId, controlled: !controlled, ...(await ownBranchesWhere(request)) },
      data: controlled ? { controlled: true, controlledSince: new Date() } : { controlled: false, controlledSince: null },
    });
    const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, name: true, controlled: true, controlledSince: true } });
    if (!item) return reply.code(404).send({ error: { message: 'Item not found' } });
    if (moved.count === 1) {
      await prisma.auditLog.create({
        data: {
          organizationId: request.user.orgId,
          actorId: request.user.sub,
          actorName: request.user.name ?? 'Staff',
          actorRole: request.user.role,
          action: controlled ? 'inventory.controlled_on' : 'inventory.controlled_off',
          target: id,
          detail: item.name,
        },
      });
    }
    return { id: item.id, name: item.name, controlled: item.controlled, controlledSince: item.controlledSince?.toISOString() ?? null };
  });

  /**
   * The controlled drugs register: every movement of every controlled item
   * since it was marked, oldest first, with the running balance and who made
   * it. The balance is the stock ledger's own, so the register cannot disagree
   * with the count on the books.
   */
  app.get('/inventory/controlled/register', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ itemId: z.string().optional(), from: z.string().date().optional(), to: z.string().date().optional() }).parse(request.query);
    const orgId = request.user.orgId;
    const items = await prisma.inventoryItem.findMany({
      where: { organizationId: orgId, controlled: true, ...(q.itemId && { id: q.itemId }), ...(await branchWhere(request)) },
      select: { id: true, name: true, unit: true, quantity: true, controlledSince: true },
      orderBy: { name: 'asc' },
    });
    const from = q.from ? new Date(`${q.from}T00:00:00+06:00`) : null;
    const to = q.to ? new Date(`${q.to}T23:59:59.999+06:00`) : null;
    const register = [];
    for (const item of items) {
      const since = item.controlledSince!;
      const rows = await prisma.stockMovement.findMany({
        where: { organizationId: orgId, itemId: item.id, createdAt: { gte: from && from > since ? from : since, ...(to && { lte: to }) } },
        orderBy: { seq: 'asc' },
        include: { batch: { select: { batchNo: true } } },
        take: 2000,
      });
      const ids = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => Boolean(x)))];
      const actors = await prisma.user.findMany({ where: { id: { in: ids }, organizationId: orgId }, select: { id: true, name: true } });
      const nameOf = new Map(actors.map((a) => [a.id, a.name]));
      register.push({
        item: { id: item.id, name: item.name, unit: item.unit, onHand: item.quantity, controlledSince: since.toISOString() },
        entries: rows.map((m) => ({
          at: m.createdAt.toISOString(),
          reason: m.reason,
          delta: m.delta,
          balanceAfter: m.balanceAfter,
          batchNo: m.batch?.batchNo ?? null,
          refType: m.refType,
          refId: m.refId,
          note: m.note,
          by: m.actorId ? (nameOf.get(m.actorId) ?? null) : null,
        })),
      });
    }
    return { register };
  });

  /** The ledger for one item, newest first. */
  app.get('/inventory/:id/movements', { preHandler: [requirePermission('inventory:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const q = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(request.query);
    const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true } });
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
      where: { organizationId: request.user.orgId, quantity: { gt: 0 }, expiresAt: { lte: until }, item: await branchWhere(request) },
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
    return writeOffExpired(request.user.orgId, { actorId: request.user.sub, note: 'Expired stock written off' }, await branchWhere(request));
  });

  // ---- Physical stock counts --------------------------------------------------
  //
  // A count is what someone found on the shelf, against what the system held
  // when they submitted it. Nothing moves until someone else approves it; then
  // each difference goes through the stock ledger, in one transaction with the
  // count itself.

  const countInclude = { lines: { include: { item: { select: { id: true, name: true } } } } } as const;
  const serializeCount = (c: { id: string; seq: number; status: string; note: string | null; countedByName: string; createdAt: Date; decidedByName: string | null; decidedAt: Date | null; decisionNote: string | null; lines: Array<{ item: { id: string; name: string }; systemQty: number; countedQty: number }> }) => ({
    id: c.id,
    number: c.seq,
    status: c.status,
    note: c.note,
    countedByName: c.countedByName,
    createdAt: c.createdAt.toISOString(),
    decidedByName: c.decidedByName,
    decidedAt: c.decidedAt?.toISOString() ?? null,
    decisionNote: c.decisionNote,
    lines: c.lines.map((l) => ({ item: l.item, systemQty: l.systemQty, countedQty: l.countedQty, variance: l.countedQty - l.systemQty })),
  });
  const COUNT_READ = [requireAnyPermission('stockcount:submit', 'stockcount:approve'), requireActiveSubscription];
  const COUNT_APPROVE = [requirePermission('stockcount:approve'), requireActiveSubscription];
  const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

  app.get('/inventory/counts', { preHandler: COUNT_READ }, async (request) => {
    const q = z.object({ status: z.enum(['submitted', 'approved', 'rejected']).optional() }).parse(request.query);
    const rows = await prisma.stockCount.findMany({ where: { organizationId: request.user.orgId, ...(q.status && { status: q.status }) }, include: countInclude, orderBy: { seq: 'desc' }, take: 100 });
    return { counts: rows.map(serializeCount) };
  });

  app.post('/inventory/counts', { preHandler: [requirePermission('stockcount:submit'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({ note: z.string().trim().max(500).optional().nullable(), lines: z.array(z.object({ itemId: z.string().min(1), countedQty: z.number().int().min(0).max(10_000_000) })).min(1).max(500) })
      .refine((x) => new Set(x.lines.map((l) => l.itemId)).size === x.lines.length, 'An item is counted twice')
      .parse(request.body);
    const orgId = request.user.orgId;
    const items = await prisma.inventoryItem.findMany({ where: { id: { in: body.lines.map((l) => l.itemId) }, organizationId: orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, quantity: true } });
    if (items.length !== body.lines.length) throw fail(400, 'A line names an item this clinic does not stock');
    const system = new Map(items.map((i) => [i.id, i.quantity]));
    const c = await prisma.stockCount.create({
      data: {
        organizationId: orgId,
        note: body.note ?? null,
        countedById: request.user.sub,
        countedByName: request.user.name ?? 'Staff',
        lines: { create: body.lines.map((l) => ({ itemId: l.itemId, systemQty: system.get(l.itemId)!, countedQty: l.countedQty })) },
      },
      include: countInclude,
    });
    return reply.status(201).send(serializeCount(c));
  });

  /** Approve a count: by someone other than whoever counted, once, moving every difference through the ledger. */
  app.post('/inventory/counts/:id/approve', { preHandler: COUNT_APPROVE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const found = await prisma.stockCount.findFirst({ where: { id, organizationId: orgId }, select: { countedById: true } });
    if (!found) throw fail(404, 'Stock count not found');
    if (found.countedById === request.user.sub) throw fail(403, 'You submitted this count; someone else must approve it');
    await prisma.$transaction(
      async (tx) => {
        const claimed = await tx.stockCount.updateMany({
          where: { id, organizationId: orgId, status: 'submitted' },
          data: { status: 'approved', decidedById: request.user.sub, decidedByName: request.user.name ?? 'Staff', decidedAt: new Date() },
        });
        if (claimed.count !== 1) throw fail(409, 'This count has already been decided');
        const count = await tx.stockCount.findUniqueOrThrow({ where: { id }, include: { lines: true } });
        for (const l of count.lines) {
          await adjustStockIn(tx, orgId, l.itemId, l.countedQty - l.systemQty, { refType: 'stockCount', refId: count.id, actorId: request.user.sub, note: `Stock count ${count.seq}` });
        }
      },
      { timeout: 30_000 },
    );
    return serializeCount(await prisma.stockCount.findUniqueOrThrow({ where: { id }, include: countInclude }));
  });

  app.post('/inventory/counts/:id/reject', { preHandler: COUNT_APPROVE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { note } = z.object({ note: z.string().trim().min(3).max(500) }).parse(request.body);
    const moved = await prisma.stockCount.updateMany({
      where: { id, organizationId: request.user.orgId, status: 'submitted' },
      data: { status: 'rejected', decidedById: request.user.sub, decidedByName: request.user.name ?? 'Staff', decidedAt: new Date(), decisionNote: note },
    });
    if (moved.count !== 1) {
      if (!(await prisma.stockCount.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } }))) throw fail(404, 'Stock count not found');
      throw fail(409, 'This count has already been decided');
    }
    return serializeCount(await prisma.stockCount.findUniqueOrThrow({ where: { id }, include: countInclude }));
  });

  app.delete('/inventory/:id', { preHandler: [requirePermission('inventory:administer'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const existing = await prisma.inventoryItem.findFirst({
      where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) },
      select: { id: true },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Item not found' } });
    await prisma.inventoryItem.delete({ where: { id } });
    return { ok: true };
  });
}
