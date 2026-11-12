import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission, hasPermission } from '../plugins/permissions.js';
import { notifyUser } from '../services/push.js';
import { takeStock } from '../lib/stock.js';

const STATUSES = ['pending', 'preparing', 'ready', 'dispensed', 'cancelled'] as const;
/** Nothing leaves these: the medicine has been handed over, or the order withdrawn. */
const FINAL = ['dispensed', 'cancelled'] as const;

function asLines(rx: { lines: Array<{ name: string; dose: string; duration: string; generic: string | null }> }) {
  return rx.lines.map((l) => ({
    name: l.name,
    generic: l.generic,
    dose: l.dose,
    duration: l.duration,
  }));
}

export async function pharmacyRoutes(app: FastifyInstance) {
  app.get('/pharmacy/orders', { preHandler: [requirePermission('pharmacy:read'), requireActiveSubscription] }, async (request) => {
    const q = z
      .object({
        status: z.enum(STATUSES).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);

    const rows = await prisma.pharmacyOrder.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.status ? { status: q.status } : { status: { not: 'cancelled' } }),
      },
      include: {
        patient: { select: { id: true, name: true, phone: true } },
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

    return {
      items: rows.map((o) => {
        const rx = rxMap.get(o.prescriptionId);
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
          createdAt: o.createdAt.toISOString(),
          fulfilledAt: o.fulfilledAt?.toISOString() ?? null,
        };
      }),
    };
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
              OR: [
                { name: { equals: line.name, mode: 'insensitive' as const } },
                ...(line.generic ? [{ generic: { equals: line.generic, mode: 'insensitive' as const } }] : []),
              ],
            },
          });
          if (item) {
            // Through the stock ledger: first-expiry-first-out across the
            // item's batches, never an expired one, under the item's lock.
            await takeStock(request.user.orgId, item.id, 1, 'dispense', {
              refType: 'pharmacyOrder',
              refId: id,
              actorId: request.user.sub,
              note: line.name,
            });
          }
        }
      }
    }

    if (body.status === 'ready' || body.status === 'dispensed') {
      const profile = await prisma.patientProfile.findFirst({
        where: { patientId: existing.patientId },
        select: { userId: true },
      });
      if (profile?.userId) {
        await notifyUser(
          profile.userId,
          'pharmacy',
          body.status === 'ready' ? 'Your medicines are ready for pickup' : 'Medicines dispensed',
          JSON.stringify({ pharmacyOrderId: updated.id, status: body.status }),
        ).catch(() => undefined);
      }
    }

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
