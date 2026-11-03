import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/**
 * Equipment and maintenance.
 *
 * Anyone who can see the equipment can report a fault -- the nurse who finds the
 * suction pump dead is not the engineer who fixes it -- and a fault takes the
 * item out of service at once. Recording service is the engineer's
 * (equipment:administer): a repair puts the item back in service, and any
 * service sets the next one due from the item's interval.
 */

const STATUSES = ['in_service', 'under_maintenance', 'out_of_service', 'retired'] as const;
const SERVICE_KINDS = ['preventive', 'repair', 'calibration', 'inspection'] as const;
const READ = [requirePermission('equipment:read'), requireActiveSubscription];
const ADMINISTER = [requirePermission('equipment:administer'), requireActiveSubscription];

const date = z.string().datetime().optional().nullable();
const equipmentBody = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60).optional(),
  serialNo: z.string().trim().max(80).optional().nullable(),
  manufacturer: z.string().trim().max(80).optional().nullable(),
  model: z.string().trim().max(80).optional().nullable(),
  location: z.string().trim().max(120).optional().nullable(),
  purchasedAt: date,
  warrantyUntil: date,
  serviceIntervalDays: z.number().int().min(1).max(3650).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const toDate = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : new Date(v));
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

function serialize(e: {
  id: string;
  name: string;
  category: string;
  serialNo: string | null;
  manufacturer: string | null;
  model: string | null;
  location: string | null;
  status: string;
  purchasedAt: Date | null;
  warrantyUntil: Date | null;
  serviceIntervalDays: number | null;
  lastServiceAt: Date | null;
  nextServiceDue: Date | null;
  notes: string | null;
}) {
  const now = new Date();
  return {
    ...e,
    purchasedAt: e.purchasedAt?.toISOString() ?? null,
    warrantyUntil: e.warrantyUntil?.toISOString() ?? null,
    lastServiceAt: e.lastServiceAt?.toISOString() ?? null,
    nextServiceDue: e.nextServiceDue?.toISOString() ?? null,
    serviceOverdue: e.status !== 'retired' && e.nextServiceDue !== null && e.nextServiceDue < now,
    underWarranty: e.warrantyUntil !== null && e.warrantyUntil >= now,
  };
}

export async function equipmentRoutes(app: FastifyInstance) {
  app.get('/equipment', { preHandler: READ }, async (request) => {
    const q = z
      .object({
        status: z.enum(STATUSES).optional(),
        /** Service overdue, or due within this many days. */
        dueWithinDays: z.coerce.number().int().min(0).max(365).optional(),
        includeRetired: z.enum(['1', 'true']).optional(),
      })
      .parse(request.query);
    const rows = await prisma.equipment.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.status ? { status: q.status } : q.includeRetired ? {} : { status: { not: 'retired' } }),
        ...(q.dueWithinDays !== undefined ? { nextServiceDue: { lte: addDays(new Date(), q.dueWithinDays) } } : {}),
      },
      orderBy: [{ nextServiceDue: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }],
      take: 500,
    });
    const items = rows.map(serialize);
    return {
      items,
      overdue: items.filter((i) => i.serviceOverdue).length,
      outOfService: items.filter((i) => i.status === 'under_maintenance' || i.status === 'out_of_service').length,
    };
  });

  app.post('/equipment', { preHandler: ADMINISTER }, async (request, reply) => {
    const body = equipmentBody.parse(request.body);
    const purchasedAt = toDate(body.purchasedAt) ?? null;
    const created = await prisma.equipment.create({
      data: {
        organizationId: request.user.orgId,
        name: body.name,
        category: body.category ?? 'general',
        serialNo: body.serialNo ?? null,
        manufacturer: body.manufacturer ?? null,
        model: body.model ?? null,
        location: body.location ?? null,
        purchasedAt,
        warrantyUntil: toDate(body.warrantyUntil) ?? null,
        serviceIntervalDays: body.serviceIntervalDays ?? null,
        // First service falls due one interval after it entered service.
        nextServiceDue: body.serviceIntervalDays ? addDays(purchasedAt ?? new Date(), body.serviceIntervalDays) : null,
        notes: body.notes ?? null,
      },
    });
    return reply.status(201).send(serialize(created));
  });

  app.get('/equipment/:id', { preHandler: READ }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const item = await prisma.equipment.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { records: { orderBy: { performedAt: 'desc' }, take: 100 } },
    });
    if (!item) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    const { records, ...rest } = item;
    return {
      ...serialize(rest),
      records: records.map((r) => ({
        id: r.id,
        kind: r.kind,
        performedAt: r.performedAt.toISOString(),
        performedBy: r.performedBy,
        costBdt: r.costBdt,
        notes: r.notes,
      })),
    };
  });

  app.patch('/equipment/:id', { preHandler: ADMINISTER }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = equipmentBody.partial().extend({ status: z.enum(STATUSES).optional() }).parse(request.body);
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!existing) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    const updated = await prisma.equipment.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.serialNo !== undefined && { serialNo: body.serialNo }),
        ...(body.manufacturer !== undefined && { manufacturer: body.manufacturer }),
        ...(body.model !== undefined && { model: body.model }),
        ...(body.location !== undefined && { location: body.location }),
        ...(body.purchasedAt !== undefined && { purchasedAt: toDate(body.purchasedAt) }),
        ...(body.warrantyUntil !== undefined && { warrantyUntil: toDate(body.warrantyUntil) }),
        ...(body.serviceIntervalDays !== undefined && { serviceIntervalDays: body.serviceIntervalDays }),
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.status !== undefined && { status: body.status }),
      },
    });
    return serialize(updated);
  });

  /** A fault. Reported by whoever finds it; the item leaves service until a repair is recorded. */
  app.post('/equipment/:id/faults', { preHandler: READ }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ notes: z.string().trim().min(3).max(1000) }).parse(request.body);
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!existing) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    if (existing.status === 'retired') return reply.code(409).send({ error: { message: 'This equipment is retired' } });
    const [record] = await prisma.$transaction([
      prisma.equipmentServiceRecord.create({
        data: { organizationId: request.user.orgId, equipmentId: id, kind: 'fault', notes: body.notes, recordedById: request.user.sub },
      }),
      prisma.equipment.update({ where: { id }, data: { status: 'under_maintenance' } }),
    ]);
    return reply.status(201).send({ id: record.id, status: 'under_maintenance' });
  });

  /** A service: preventive, repair, calibration or inspection. Sets the next one due. */
  app.post('/equipment/:id/service', { preHandler: ADMINISTER }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        kind: z.enum(SERVICE_KINDS),
        performedAt: z.string().datetime().optional(),
        performedBy: z.string().trim().max(120).optional().nullable(),
        costBdt: z.number().int().min(0).max(100_000_000).optional().nullable(),
        notes: z.string().trim().max(1000).optional().nullable(),
        /** Overrides the interval, as a calibration certificate sometimes does. */
        nextDueAt: z.string().datetime().optional().nullable(),
        /** False when the work did not fix it; the item stays out of service. */
        returnToService: z.boolean().optional(),
      })
      .parse(request.body);
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!existing) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    if (existing.status === 'retired') return reply.code(409).send({ error: { message: 'This equipment is retired' } });

    const performedAt = body.performedAt ? new Date(body.performedAt) : new Date();
    const nextServiceDue = body.nextDueAt
      ? new Date(body.nextDueAt)
      : existing.serviceIntervalDays
        ? addDays(performedAt, existing.serviceIntervalDays)
        : existing.nextServiceDue;
    // Service puts a faulty item back unless the engineer says it is still broken.
    const back = body.returnToService ?? true;
    const status = existing.status === 'in_service' ? 'in_service' : back ? 'in_service' : existing.status;

    const [record, updated] = await prisma.$transaction([
      prisma.equipmentServiceRecord.create({
        data: {
          organizationId: request.user.orgId,
          equipmentId: id,
          kind: body.kind,
          performedAt,
          performedBy: body.performedBy ?? null,
          costBdt: body.costBdt ?? null,
          notes: body.notes ?? null,
          recordedById: request.user.sub,
        },
      }),
      prisma.equipment.update({ where: { id }, data: { lastServiceAt: performedAt, nextServiceDue, status } }),
    ]);
    return reply.status(201).send({ id: record.id, equipment: serialize(updated) });
  });
}
