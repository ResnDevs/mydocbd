import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { takeStockIn } from '../lib/stock.js';
import { branchForCreate, branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';

/**
 * Equipment and maintenance.
 *
 * A repair that uses spare parts takes them from stock in the transaction
 * that records it, first expiry first, through the stock ledger -- refused
 * whole if any part is short, and never a controlled drug. The parts and what
 * they cost are kept against the service record.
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
  /** The branch it is at. Moving it is a PATCH naming another branch. */
  branchId: z.string().trim().min(1).optional().nullable(),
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

const CONTRACT_KINDS = ['amc', 'cmc', 'warranty', 'calibration'] as const;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const asDay = (v: string) => new Date(`${v}T00:00:00.000Z`);
/** Running, ending within 30 days, not yet begun, or over (by date or ended early). */
function contractState(c: { startsOn: Date; endsOn: Date; endedOn: Date | null }, now = new Date()) {
  const today = asDay(now.toISOString().slice(0, 10));
  const end = c.endedOn ?? c.endsOn;
  if (end < today) return 'ended';
  if (c.startsOn > today) return 'upcoming';
  return end.getTime() - today.getTime() <= 30 * 86_400_000 ? 'expiring' : 'running';
}
type ContractRow = { id: string; equipmentId: string; kind: string; vendor: string; reference: string | null; startsOn: Date; endsOn: Date; costBdt: number; coversParts: boolean; endedOn: Date | null; endReason: string | null };
const serializeContract = (c: ContractRow) => ({
  id: c.id,
  equipmentId: c.equipmentId,
  kind: c.kind,
  vendor: c.vendor,
  reference: c.reference,
  startsOn: ymd(c.startsOn),
  endsOn: ymd(c.endsOn),
  costBdt: c.costBdt,
  coversParts: c.coversParts,
  endedOn: c.endedOn ? ymd(c.endedOn) : null,
  endReason: c.endReason,
  state: contractState(c),
});

export async function equipmentRoutes(app: FastifyInstance) {
  /**
   * What an engineer can fit: this clinic's stock on the shelf, never a
   * controlled drug. Engineers hold equipment:administer and not
   * inventory:read, so without this they could draw parts they cannot name.
   */
  app.get('/equipment/parts', { preHandler: ADMINISTER }, async (request) => {
    const items = await prisma.inventoryItem.findMany({
      where: { organizationId: request.user.orgId, controlled: false, quantity: { gt: 0 }, ...(await branchWhere(request)) },
      select: { id: true, name: true, unit: true, quantity: true },
      orderBy: { name: 'asc' },
      take: 1000,
    });
    return { items };
  });

  /* ── Maintenance contracts ─────────────────────────────────────────────── */

  /** Every contract, soonest-ending first: what the engineer renews this month. */
  app.get('/equipment/contracts', { preHandler: READ }, async (request) => {
    const rows = await prisma.equipmentContract.findMany({
      where: { organizationId: request.user.orgId, equipment: await branchWhere(request) },
      include: { equipment: { select: { id: true, name: true } } },
      orderBy: { endsOn: 'asc' },
      take: 500,
    });
    return { contracts: rows.map((c) => ({ ...serializeContract(c), equipment: c.equipment })) };
  });

  /**
   * Equipment downtime report over the last N days (default 90).
   * Pairs each fault record with the next service record after it (or now if
   * the item is currently out of service), clamped to the requested window.
   */
  app.get('/equipment/downtime', { preHandler: READ }, async (request) => {
    const q = z.object({ days: z.coerce.number().int().min(1).max(3650).default(90) }).parse(request.query);
    const now = new Date();
    const since = new Date(now.getTime() - q.days * 86_400_000);
    const windowMs = q.days * 86_400_000;

    const equipment = await prisma.equipment.findMany({
      where: { organizationId: request.user.orgId, status: { not: 'retired' }, ...(await branchWhere(request)) },
      select: {
        id: true,
        name: true,
        category: true,
        location: true,
        status: true,
        records: { orderBy: { performedAt: 'asc' }, select: { kind: true, performedAt: true } },
      },
      orderBy: { name: 'asc' },
      take: 500,
    });

    const items = equipment.map((eq) => {
      let faultStart: Date | null = null;
      let faultCount = 0;
      let resolvedCount = 0;
      let resolvedMs = 0;
      let totalMs = 0;

      for (const r of eq.records) {
        if (r.kind === 'fault') {
          if (!faultStart) faultStart = r.performedAt;
        } else if (faultStart) {
          const end = r.performedAt;
          if (end > since && faultStart < now) {
            const clampedStart = faultStart < since ? since : faultStart;
            const clampedEnd = end > now ? now : end;
            if (clampedEnd > clampedStart) {
              totalMs += clampedEnd.getTime() - clampedStart.getTime();
              resolvedMs += clampedEnd.getTime() - clampedStart.getTime();
              faultCount += 1;
              resolvedCount += 1;
            }
          }
          faultStart = null;
        }
      }

      const openFault = Boolean(faultStart && (eq.status === 'under_maintenance' || eq.status === 'out_of_service'));
      if (openFault && faultStart && faultStart < now) {
        const clampedStart = faultStart < since ? since : faultStart;
        totalMs += Math.max(0, now.getTime() - clampedStart.getTime());
        faultCount += 1;
      }

      const downtimeHours = Math.round((totalMs / 3_600_000) * 10) / 10;
      const mttrHours = resolvedCount > 0 ? Math.round((resolvedMs / resolvedCount / 3_600_000) * 10) / 10 : null;
      const availabilityPct = Math.round(Math.max(0, (1 - totalMs / windowMs) * 100) * 10) / 10;

      return {
        id: eq.id,
        name: eq.name,
        category: eq.category,
        location: eq.location,
        status: eq.status,
        faultCount,
        openFault,
        downtimeHours,
        mttrHours,
        availabilityPct,
      };
    });

    items.sort((a, b) => b.downtimeHours - a.downtimeHours || b.faultCount - a.faultCount || a.name.localeCompare(b.name));
    return {
      days: q.days,
      totalFaults: items.reduce((s, i) => s + i.faultCount, 0),
      openFaults: items.filter((i) => i.openFault).length,
      totalDowntimeHours: Math.round(items.reduce((s, i) => s + i.downtimeHours, 0) * 10) / 10,
      items,
    };
  });

  /** A contract on one item. Never two over the same days: checked under the item's row lock. */
  app.post('/equipment/:id/contracts', { preHandler: ADMINISTER }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        kind: z.enum(CONTRACT_KINDS),
        vendor: z.string().trim().min(2).max(120),
        reference: z.string().trim().max(80).optional().nullable(),
        startsOn: day,
        endsOn: day,
        costBdt: z.number().int().min(0).max(100_000_000).default(0),
        coversParts: z.boolean().default(false),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const startsOn = asDay(body.startsOn);
    const endsOn = asDay(body.endsOn);
    if (endsOn < startsOn) return reply.code(400).send({ error: { message: 'A contract ends after it starts' } });
    // Read before the transaction: it goes through the global client.
    const own = await ownBranchesWhere(request);
    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Equipment" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      const item = await tx.equipment.findFirst({ where: { id, organizationId: orgId, ...own }, select: { id: true, status: true } });
      if (!item) throw Object.assign(new Error('Equipment not found'), { statusCode: 404 });
      if (item.status === 'retired') throw Object.assign(new Error('This equipment is retired'), { statusCode: 409 });
      // Overlap counts the days a contract actually ran, so one ended early frees the rest of its term.
      const clash = await tx.equipmentContract.findFirst({
        where: {
          equipmentId: id,
          startsOn: { lte: endsOn },
          OR: [
            { endedOn: { gte: startsOn } },
            { endedOn: null, endsOn: { gte: startsOn } },
          ],
        },
        select: { vendor: true },
      });
      if (clash) throw Object.assign(new Error(`Overlaps the contract with ${clash.vendor}`), { statusCode: 409 });
      return tx.equipmentContract.create({
        data: { organizationId: orgId, equipmentId: id, kind: body.kind, vendor: body.vendor, reference: body.reference ?? null, startsOn, endsOn, costBdt: body.costBdt, coversParts: body.coversParts, createdById: request.user.sub },
      });
    });
    return reply.status(201).send(serializeContract(created));
  });

  /** End a contract early, once, with why. */
  app.post('/equipment/contracts/:contractId/end', { preHandler: ADMINISTER }, async (request, reply) => {
    const { contractId } = z.object({ contractId: z.string() }).parse(request.params);
    const body = z.object({ endedOn: day, reason: z.string().trim().min(3).max(300) }).parse(request.body);
    const c = await prisma.equipmentContract.findFirst({ where: { id: contractId, organizationId: request.user.orgId, equipment: await ownBranchesWhere(request) } });
    if (!c) return reply.code(404).send({ error: { message: 'Contract not found' } });
    const endedOn = asDay(body.endedOn);
    if (endedOn < c.startsOn || endedOn > c.endsOn) return reply.code(400).send({ error: { message: 'It ends within its own term' } });
    const moved = await prisma.equipmentContract.updateMany({ where: { id: contractId, organizationId: request.user.orgId, endedOn: null }, data: { endedOn, endReason: body.reason } });
    if (moved.count !== 1) return reply.code(409).send({ error: { message: 'This contract was already ended' } });
    return serializeContract(await prisma.equipmentContract.findUniqueOrThrow({ where: { id: contractId } }));
  });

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
        ...(await branchWhere(request)),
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
        branchId: await branchForCreate(request, body.branchId),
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
      where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) },
      include: {
        records: { orderBy: { performedAt: 'desc' }, take: 100, include: { parts: { include: { item: { select: { name: true, unit: true } } } } } },
        contracts: { orderBy: { endsOn: 'desc' } },
      },
    });
    if (!item) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    const { records, contracts, ...rest } = item;
    return {
      ...serialize(rest),
      records: records.map((r) => ({
        id: r.id,
        kind: r.kind,
        performedAt: r.performedAt.toISOString(),
        performedBy: r.performedBy,
        costBdt: r.costBdt,
        notes: r.notes,
        parts: r.parts.map((p) => ({ item: p.item.name, unit: p.item.unit, quantity: p.quantity, costBdt: p.costBdt })),
      })),
      contracts: contracts.map(serializeContract),
    };
  });

  app.patch('/equipment/:id', { preHandler: ADMINISTER }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = equipmentBody.partial().extend({ status: z.enum(STATUSES).optional() }).parse(request.body);
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
    if (!existing) return reply.code(404).send({ error: { message: 'Equipment not found' } });
    const updated = await prisma.equipment.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.branchId && { branchId: await branchForCreate(request, body.branchId) }),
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
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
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
        /** Spare parts taken from stock for the job. */
        parts: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(10_000) })).max(30).default([]),
      })
      .parse(request.body);
    const existing = await prisma.equipment.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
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

    const orgId = request.user.orgId;
    // The same item named twice is one quantity of it.
    const wanted = new Map<string, number>();
    for (const p of body.parts) wanted.set(p.itemId, (wanted.get(p.itemId) ?? 0) + p.quantity);

    // Parts come from the caller's own branches' shelves. Read before the transaction.
    const partScope = await ownBranchesWhere(request);
    const { record, updated, partsCostBdt } = await prisma.$transaction(
      async (tx) => {
        const created = await tx.equipmentServiceRecord.create({
          data: { organizationId: orgId, equipmentId: id, kind: body.kind, performedAt, performedBy: body.performedBy ?? null, costBdt: body.costBdt ?? null, notes: body.notes ?? null, recordedById: request.user.sub },
        });
        let partsCost = 0;
        for (const [itemId, quantity] of wanted) {
          const item = await tx.inventoryItem.findFirst({ where: { id: itemId, organizationId: orgId, ...partScope }, select: { name: true, controlled: true } });
          if (!item) throw Object.assign(new Error('Part not found in stock'), { statusCode: 404 });
          if (item.controlled) throw Object.assign(new Error(`${item.name} is a controlled drug, not a spare part`), { statusCode: 409 });
          const taken = await takeStockIn(tx, orgId, itemId, quantity, 'dispense', { refType: 'equipmentService', refId: created.id, actorId: request.user.sub, note: `Part for ${existing.name}` });
          if (taken.shortfall > 0) throw Object.assign(new Error(`${item.name}: only ${taken.taken} usable on the shelf, ${quantity} needed. Nothing was recorded.`), { statusCode: 409 });
          const cost = taken.parts.reduce((t, p) => t + p.quantity * (p.unitCostBdt ?? 0), 0);
          partsCost += cost;
          await tx.equipmentPartUse.create({ data: { organizationId: orgId, serviceRecordId: created.id, itemId, quantity, costBdt: cost } });
        }
        // The job's cost includes the parts, so the item's maintenance cost reads whole.
        const withParts = partsCost > 0 ? await tx.equipmentServiceRecord.update({ where: { id: created.id }, data: { costBdt: (body.costBdt ?? 0) + partsCost } }) : created;
        const item = await tx.equipment.update({ where: { id }, data: { lastServiceAt: performedAt, nextServiceDue, status } });
        return { record: withParts, updated: item, partsCostBdt: partsCost };
      },
      { timeout: 30_000 },
    );
    return reply.status(201).send({ id: record.id, costBdt: record.costBdt, partsCostBdt, equipment: serialize(updated) });
  });
}
