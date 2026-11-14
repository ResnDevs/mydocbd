import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { holdersOf } from '../lib/permission-holders.js';
import { claim, serializeUnit, unitInclude } from './blood-bank.js';

/**
 * The blood bank's cold chain: fridges, their temperature readings, and the
 * holds an out-of-range reading puts on the units inside.
 *
 * A fridge keeps one kind of component at its range: red cells (whole blood
 * and packed cells) 2 to 6 °C, platelets 20 to 24 °C, plasma and
 * cryoprecipitate -25 °C or colder. A unit is stored only in a fridge of its
 * kind. A reading out of range, in one transaction, puts a hold on every unit
 * in that fridge not yet issued and notifies everyone in the clinic who holds
 * blood:administer. A held unit is neither crossmatched nor released
 * (routes/blood-bank.ts) until the officer keeps it or discards it.
 *
 * ⚠️ The ranges are the usual published ones; a clinic's own SOP and the
 * regulator's may differ, and nothing here reads a sensor.
 */

const KINDS = ['red_cells', 'platelets', 'plasma'] as const;
type Kind = (typeof KINDS)[number];
export const RANGE: Record<Kind, { min: number; max: number }> = {
  red_cells: { min: 2, max: 6 },
  platelets: { min: 20, max: 24 },
  plasma: { min: -90, max: -25 },
};
export const KIND_FOR: Record<string, Kind> = { whole_blood: 'red_cells', packed_red_cells: 'red_cells', platelets: 'platelets', plasma: 'plasma', cryoprecipitate: 'plasma' };
/** A fridge with no reading in this long is shown as overdue. */
const READING_DUE_MS = 12 * 3_600_000;
const HOLDABLE = ['quarantine', 'available', 'reserved'];

const ADMINISTER = [requirePermission('blood:administer'), requireActiveSubscription];
const READ = [requirePermission('blood:read'), requireActiveSubscription];
/** Readings: the officer, or the bench technician on the round. */
const RECORD = [requirePermission('blood:read'), requireAnyPermission('blood:administer', 'result:enter'), requireActiveSubscription];

const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });
export const inRange = (kind: Kind, celsius: number) => celsius >= RANGE[kind].min && celsius <= RANGE[kind].max;

export async function bloodColdChainRoutes(app: FastifyInstance) {
  app.get('/blood/fridges', { preHandler: READ }, async (request) => {
    const orgId = request.user.orgId;
    const fridges = await prisma.bloodFridge.findMany({
      where: { organizationId: orgId },
      include: {
        readings: { orderBy: { readAt: 'desc' }, take: 1 },
        _count: { select: { units: { where: { status: { in: HOLDABLE } } } } },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    const now = Date.now();
    return {
      fridges: fridges.map((f) => {
        const last = f.readings[0];
        return {
          id: f.id,
          name: f.name,
          kind: f.kind,
          location: f.location,
          active: f.active,
          range: RANGE[f.kind as Kind],
          units: f._count.units,
          lastReading: last ? { celsius: last.celsius, inRange: last.inRange, readAt: last.readAt.toISOString(), recordedByName: last.recordedByName } : null,
          readingDue: f.active && (!last || now - last.readAt.getTime() > READING_DUE_MS),
        };
      }),
    };
  });

  app.post('/blood/fridges', { preHandler: ADMINISTER }, async (request, reply) => {
    const body = z.object({ name: z.string().trim().min(1).max(80), kind: z.enum(KINDS), location: z.string().trim().max(120).optional().nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    if (await prisma.bloodFridge.findFirst({ where: { organizationId: orgId, name: body.name }, select: { id: true } })) throw fail(409, `${body.name} is already recorded`);
    const f = await prisma.bloodFridge.create({ data: { organizationId: orgId, name: body.name, kind: body.kind, location: body.location ?? null } });
    return reply.status(201).send({ id: f.id, name: f.name, kind: f.kind, location: f.location, active: f.active, range: RANGE[body.kind] });
  });

  /** Taken out of use, or back: an empty fridge only goes out of use. */
  app.patch('/blood/fridges/:id', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ active: z.boolean().optional(), location: z.string().trim().max(120).optional().nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    const f = await prisma.bloodFridge.findFirst({ where: { id, organizationId: orgId } });
    if (!f) throw fail(404, 'Fridge not found');
    if (body.active === false && (await prisma.bloodUnit.count({ where: { fridgeId: id, organizationId: orgId, status: { in: HOLDABLE } } }))) throw fail(409, 'Move the units out of this fridge first');
    const updated = await prisma.bloodFridge.update({ where: { id }, data: { ...(body.active !== undefined && { active: body.active }), ...(body.location !== undefined && { location: body.location }) } });
    return { id: updated.id, name: updated.name, kind: updated.kind, location: updated.location, active: updated.active };
  });

  app.get('/blood/fridges/:id/readings', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const q = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }).parse(request.query);
    const orgId = request.user.orgId;
    const f = await prisma.bloodFridge.findFirst({ where: { id, organizationId: orgId }, select: { id: true } });
    if (!f) throw fail(404, 'Fridge not found');
    const rows = await prisma.bloodFridgeReading.findMany({
      where: { fridgeId: id, organizationId: orgId, readAt: { gte: new Date(Date.now() - q.days * 86_400_000) } },
      orderBy: { readAt: 'desc' },
      take: 1000,
    });
    return { readings: rows.map((r) => ({ id: r.id, celsius: r.celsius, inRange: r.inRange, readAt: r.readAt.toISOString(), note: r.note, recordedByName: r.recordedByName })) };
  });

  /**
   * Record a reading. Out of range, it holds every unit in the fridge not yet
   * issued and tells everyone who runs the blood bank, with the reading, in
   * one transaction: a breach is never recorded without its holds.
   */
  app.post('/blood/fridges/:id/readings', { preHandler: RECORD }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ celsius: z.number().min(-90).max(60), readAt: z.string().datetime().optional(), note: z.string().trim().max(300).optional().nullable() })
      .parse(request.body);
    const orgId = request.user.orgId;
    const readAt = body.readAt ? new Date(body.readAt) : new Date();
    if (readAt.getTime() > Date.now() + 5 * 60_000) throw fail(400, 'A reading is taken, not expected');
    const fridge = await prisma.bloodFridge.findFirst({ where: { id, organizationId: orgId } });
    if (!fridge) throw fail(404, 'Fridge not found');
    if (!fridge.active) throw fail(409, 'This fridge is out of use');
    const ok = inRange(fridge.kind as Kind, body.celsius);
    if (!ok && !body.note) throw fail(400, 'Say what was done about an out-of-range reading');
    const who = actor(request);
    const result = await prisma.$transaction(async (tx) => {
      const reading = await tx.bloodFridgeReading.create({
        data: { organizationId: orgId, fridgeId: id, celsius: body.celsius, inRange: ok, readAt, note: body.note ?? null, recordedById: who.id, recordedByName: who.name },
      });
      if (ok) return { reading, held: 0 };
      // Lock the units first: a release reads the hold under the same lock.
      const units = await tx.$queryRaw<Array<{ id: string; unitNo: string }>>`
        SELECT "id", "unitNo" FROM "BloodUnit"
        WHERE "fridgeId" = ${id} AND "organizationId" = ${orgId} AND "status" IN ('quarantine', 'available', 'reserved')
        FOR UPDATE`;
      if (units.length) await tx.bloodColdChainHold.createMany({ data: units.map((u) => ({ organizationId: orgId, unitId: u.id, readingId: reading.id })), skipDuplicates: true });
      const officers = await holdersOf(tx, orgId, 'blood:administer');
      if (officers.length) {
        await tx.notification.createMany({
          data: officers.map((userId) => ({
            userId,
            cat: 'blood',
            text: `${fridge.name} read ${body.celsius} °C, outside ${RANGE[fridge.kind as Kind].min} to ${RANGE[fridge.kind as Kind].max} °C: ${units.length} unit(s) on hold until you keep or discard them`,
            meta: reading.id,
            href: '/admin/blood-bank',
          })),
        });
      }
      return { reading, held: units.length };
    });
    return reply.status(201).send({ id: result.reading.id, inRange: ok, held: result.held });
  });

  /** Units waiting for a decision after a breach. */
  app.get('/blood/holds', { preHandler: READ }, async (request) => {
    const orgId = request.user.orgId;
    const holds = await prisma.bloodColdChainHold.findMany({
      where: { organizationId: orgId, decidedAt: null, unit: { status: { in: HOLDABLE } } },
      include: {
        unit: { select: { id: true, unitNo: true, bloodGroup: true, component: true, status: true, expiresAt: true } },
        reading: { select: { celsius: true, readAt: true, note: true, fridge: { select: { name: true, kind: true } } } },
      },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return {
      holds: holds.map((h) => ({
        id: h.id,
        unit: { ...h.unit, expiresAt: h.unit.expiresAt.toISOString() },
        fridge: h.reading.fridge.name,
        celsius: h.reading.celsius,
        readAt: h.reading.readAt.toISOString(),
        readingNote: h.reading.note,
      })),
    };
  });

  /**
   * Keep or discard a held unit. Deciding one hold decides every open hold on
   * the unit (a fridge read out of range twice before anyone looked), and a
   * discard discards the unit by claim in the same transaction.
   */
  app.post('/blood/holds/:id/decide', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ decision: z.enum(['keep', 'discard']), note: z.string().trim().min(3).max(300) }).parse(request.body);
    const orgId = request.user.orgId;
    const hold = await prisma.bloodColdChainHold.findFirst({ where: { id, organizationId: orgId }, select: { unitId: true, decidedAt: true } });
    if (!hold) throw fail(404, 'Hold not found');
    if (hold.decidedAt) throw fail(409, 'This hold is already decided');
    const who = actor(request);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "BloodUnit" WHERE "id" = ${hold.unitId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const decided = await tx.bloodColdChainHold.updateMany({
        where: { unitId: hold.unitId, organizationId: orgId, decidedAt: null },
        data: { decision: body.decision, note: body.note, decidedById: who.id, decidedByName: who.name, decidedAt: new Date() },
      });
      if (decided.count === 0) throw fail(409, 'This hold is already decided');
      if (body.decision === 'discard') await claim(tx, orgId, hold.unitId, HOLDABLE, { status: 'discarded', discardReason: `Cold chain: ${body.note}`, reservedForPatientId: null });
    });
    return serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id: hold.unitId }, include: unitInclude }));
  });

  /** Put a unit in a fridge of its kind. Only stock not yet issued is moved. */
  app.post('/blood/units/:id/store', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { fridgeId } = z.object({ fridgeId: z.string().min(1) }).parse(request.body);
    const orgId = request.user.orgId;
    const [unit, fridge] = await Promise.all([
      prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId }, select: { component: true, status: true } }),
      prisma.bloodFridge.findFirst({ where: { id: fridgeId, organizationId: orgId } }),
    ]);
    if (!unit) throw fail(404, 'Blood unit not found');
    if (!fridge) throw fail(404, 'Fridge not found');
    if (!fridge.active) throw fail(409, 'This fridge is out of use');
    if (KIND_FOR[unit.component] !== fridge.kind) throw fail(409, `${unit.component.replace(/_/g, ' ')} is not kept in a ${fridge.kind.replace(/_/g, ' ')} fridge`);
    await claim(prisma, orgId, id, HOLDABLE, { fridgeId });
    return serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude }));
  });
}
