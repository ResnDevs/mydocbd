import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';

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

    const item = await prisma.inventoryItem.create({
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

    // A delta was applied to the quantity read at the start of the request,
    // so movements arriving together overwrote one another: twenty -1s left
    // the stock one lower. The read and the write now share a row lock.
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "InventoryItem" WHERE "id" = ${id} FOR UPDATE`;
      const existing = await tx.inventoryItem.findFirst({
        where: { id, organizationId: request.user.orgId },
      });
      if (!existing) return null;

      const nextQty =
        body.quantity !== undefined
          ? body.quantity
          : body.delta !== undefined
            ? Math.max(0, existing.quantity + body.delta)
            : existing.quantity;

      return tx.inventoryItem.update({
        where: { id },
        data: {
          ...(body.name ? { name: body.name } : {}),
          ...(body.generic !== undefined ? { generic: body.generic } : {}),
          quantity: nextQty,
          ...(body.unit ? { unit: body.unit } : {}),
          ...(body.reorderAt !== undefined ? { reorderAt: body.reorderAt } : {}),
          ...(body.sku !== undefined ? { sku: body.sku } : {}),
        },
      });
    });
    if (!updated) return reply.code(404).send({ error: { message: 'Item not found' } });

    return {
      id: updated.id,
      name: updated.name,
      quantity: updated.quantity,
      unit: updated.unit,
      reorderAt: updated.reorderAt,
      low: updated.quantity <= updated.reorderAt,
    };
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
