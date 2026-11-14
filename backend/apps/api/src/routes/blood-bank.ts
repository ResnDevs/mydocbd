import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { raiseTransfusionIncident } from './incidents.js';
import { compatibility } from '../lib/blood-compatibility.js';

/**
 * The blood bank: units from collection to transfusion.
 *
 *   quarantine --screen--> available --compatible crossmatch--> reserved --release--> issued
 *
 * A received unit is quarantined until all five mandatory screening tests are
 * recorded; one reactive result discards it. A compatible crossmatch reserves
 * it for one patient, and the server refuses to record "compatible" where the
 * ABO and Rh groups forbid it. Release is the transfusion officer's
 * (blood:release), never the person who did the crossmatch, and never once the
 * unit has expired. Every transition is a conditional claim on the status it
 * leaves, so one unit cannot be reserved for two patients or issued twice.
 *
 * A crossmatch records its method and the patient's antibody screen, and a
 * positive screen is never passed as compatible on immediate spin alone. The
 * transfusion itself is recorded with a two-person bedside check and any
 * reaction.
 *
 * A whole-blood unit may be split into its components (it closes as
 * `processed`), and a unit is stored in a fridge whose readings can put it on
 * hold (routes/blood-cold-chain.ts): a held unit is neither crossmatched nor
 * released until the officer keeps or discards it.
 *
 * This records a workflow. It is not a validated blood bank system: the group
 * rules (lib/blood-compatibility.ts), the serology itself and traceability
 * requirements need specialist and regulatory review before it is used for
 * transfusion.
 */

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const COMPONENTS = ['whole_blood', 'packed_red_cells', 'platelets', 'plasma', 'cryoprecipitate'] as const;
const STATUSES = ['quarantine', 'available', 'reserved', 'issued', 'discarded', 'expired', 'processed'] as const;
const TESTS = ['hiv', 'hbsag', 'hcv', 'syphilis', 'malaria'] as const;
const REACTIONS = ['none', 'febrile', 'allergic', 'haemolytic', 'taco', 'trali', 'other'] as const;
/** Shelf life in days when the label gives none. */
export const SHELF_DAYS: Record<(typeof COMPONENTS)[number], number> = { whole_blood: 35, packed_red_cells: 42, platelets: 5, plasma: 365, cryoprecipitate: 365 };
const DAY = 86_400_000;

const READ = [requirePermission('blood:read'), requireActiveSubscription];
const ADMINISTER = [requirePermission('blood:administer'), requireActiveSubscription];
/** Screening and compatibility testing: the officer, or the bench technician. */
const TEST = [requirePermission('blood:read'), requireAnyPermission('blood:administer', 'result:enter'), requireActiveSubscription];

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const forbidden = (message: string) => Object.assign(new Error(message), { statusCode: 403 });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

export const unitInclude = {
  reservedFor: { select: { id: true, name: true } },
  fridge: { select: { id: true, name: true } },
  holds: { where: { decidedAt: null }, select: { id: true } },
} as const;
type UnitRow = Prisma.BloodUnitGetPayload<{ include: typeof unitInclude }>;
export const serializeUnit = (u: UnitRow) => ({
  id: u.id,
  unitNo: u.unitNo,
  donorId: u.donorId,
  donorName: u.donorName,
  bloodGroup: u.bloodGroup,
  component: u.component,
  volumeMl: u.volumeMl,
  collectedAt: u.collectedAt.toISOString(),
  expiresAt: u.expiresAt.toISOString(),
  expired: u.expiresAt <= new Date(),
  status: u.status,
  screening: u.screening,
  screenedAt: u.screenedAt?.toISOString() ?? null,
  screenedByName: u.screenedByName,
  reservedFor: u.reservedFor,
  discardReason: u.discardReason,
  parentUnitId: u.parentUnitId,
  fridge: u.fridge,
  /** Held by an out-of-range fridge reading until the officer decides. */
  onHold: u.holds.length > 0,
});

/** An open cold-chain hold stops a unit being matched or released. */
async function assertNotHeld(db: Prisma.TransactionClient, unitId: string) {
  const open = await db.bloodColdChainHold.count({ where: { unitId, decidedAt: null } });
  if (open) throw conflict('This unit is on hold after an out-of-range fridge reading; the blood bank officer must keep or discard it first');
}

/** Moves a unit of this clinic out of one of `from`, or says why it could not. */
export async function claim(tx: Prisma.TransactionClient, orgId: string, id: string, from: string[], data: Prisma.BloodUnitUncheckedUpdateManyInput) {
  const moved = await tx.bloodUnit.updateMany({ where: { id, organizationId: orgId, status: { in: from } }, data });
  if (moved.count === 1) return;
  const now = await tx.bloodUnit.findFirst({ where: { id, organizationId: orgId }, select: { status: true } });
  if (!now) throw notFound('Blood unit');
  throw conflict(`This unit is ${now.status}`);
}

export async function bloodBankRoutes(app: FastifyInstance) {
  app.get('/blood/units', { preHandler: READ }, async (request) => {
    const q = z
      .object({ status: z.enum(STATUSES).optional(), bloodGroup: z.enum(GROUPS).optional(), component: z.enum(COMPONENTS).optional() })
      .parse(request.query);
    const rows = await prisma.bloodUnit.findMany({
      where: { organizationId: request.user.orgId, ...(q.status && { status: q.status }), ...(q.bloodGroup && { bloodGroup: q.bloodGroup }), ...(q.component && { component: q.component }) },
      include: unitInclude,
      orderBy: [{ expiresAt: 'asc' }],
      take: 500,
    });
    return { units: rows.map(serializeUnit) };
  });

  /** What can be issued now: unexpired available units by group and component, and what expires within three days. */
  app.get('/blood/stock', { preHandler: READ }, async (request) => {
    const now = new Date();
    const rows = await prisma.bloodUnit.groupBy({
      by: ['bloodGroup', 'component'],
      where: { organizationId: request.user.orgId, status: 'available', expiresAt: { gt: now } },
      _count: { _all: true },
    });
    const expiringSoon = await prisma.bloodUnit.count({
      where: { organizationId: request.user.orgId, status: { in: ['available', 'reserved'] }, expiresAt: { gt: now, lte: new Date(now.getTime() + 3 * DAY) } },
    });
    return { stock: rows.map((r) => ({ bloodGroup: r.bloodGroup, component: r.component, units: r._count._all })), expiringSoon };
  });

  app.get('/blood/units/:id', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const u = await prisma.bloodUnit.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: {
        ...unitInclude,
        crossmatches: { include: { patient: { select: { id: true, name: true, blood: true } } }, orderBy: { testedAt: 'desc' } },
        issue: { include: { patient: { select: { id: true, name: true } }, transfusion: true } },
      },
    });
    if (!u) throw notFound('Blood unit');
    return {
      ...serializeUnit(u),
      crossmatches: u.crossmatches.map((c) => ({ id: c.id, patient: c.patient, result: c.result, method: c.method, antibodyScreen: c.antibodyScreen, groupNote: c.groupNote, notes: c.notes, testedByName: c.testedByName, testedAt: c.testedAt.toISOString() })),
      issue: u.issue
        ? {
            patient: u.issue.patient,
            issuedByName: u.issue.issuedByName,
            issuedAt: u.issue.issuedAt.toISOString(),
            notes: u.issue.notes,
            transfusion: u.issue.transfusion
              ? {
                  checkedByName: u.issue.transfusion.checkedByName,
                  secondCheckerName: u.issue.transfusion.secondCheckerName,
                  startedAt: u.issue.transfusion.startedAt.toISOString(),
                  completedAt: u.issue.transfusion.completedAt?.toISOString() ?? null,
                  reaction: u.issue.transfusion.reaction,
                  reactionNotes: u.issue.transfusion.reactionNotes,
                }
              : null,
          }
        : null,
    };
  });

  /** Receive a collected unit into quarantine. A named donor's record is updated. */
  app.post('/blood/units', { preHandler: ADMINISTER }, async (request, reply) => {
    const body = z
      .object({
        unitNo: z.string().trim().min(1).max(40),
        donorId: z.string().min(1).optional().nullable(),
        donorName: z.string().trim().max(120).optional().nullable(),
        bloodGroup: z.enum(GROUPS),
        component: z.enum(COMPONENTS),
        volumeMl: z.number().int().min(10).max(1000),
        collectedAt: z.string().datetime(),
        expiresAt: z.string().datetime().optional(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const collectedAt = new Date(body.collectedAt);
    if (collectedAt > new Date()) throw badRequest('Collected in the future');
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : new Date(collectedAt.getTime() + SHELF_DAYS[body.component] * DAY);
    if (expiresAt <= new Date()) throw badRequest('This unit has already expired');
    const donor = body.donorId ? await prisma.bloodDonor.findFirst({ where: { id: body.donorId, organizationId: orgId }, select: { id: true, name: true } }) : null;
    if (body.donorId && !donor) throw badRequest("That donor is not in this clinic's register");
    try {
      const u = await prisma.$transaction(async (tx) => {
        const created = await tx.bloodUnit.create({
          data: {
            organizationId: orgId,
            unitNo: body.unitNo,
            donorId: donor?.id ?? null,
            donorName: donor?.name ?? body.donorName ?? null,
            bloodGroup: body.bloodGroup,
            component: body.component,
            volumeMl: body.volumeMl,
            collectedAt,
            expiresAt,
            receivedById: request.user.sub,
          },
          include: unitInclude,
        });
        if (donor) await tx.bloodDonor.update({ where: { id: donor.id }, data: { lastDonationAt: collectedAt, donationCount: { increment: 1 } } });
        return created;
      });
      return reply.status(201).send(serializeUnit(u));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict(`Unit ${body.unitNo} is already recorded`);
      throw err;
    }
  });

  /** Record the mandatory screening. Every test, all negative, or the unit is discarded. */
  app.post('/blood/units/:id/screen', { preHandler: TEST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const result = z.enum(['negative', 'reactive']);
    const results = z.object({ hiv: result, hbsag: result, hcv: result, syphilis: result, malaria: result }).parse(request.body);
    const reactive = TESTS.filter((t) => results[t] === 'reactive');
    const who = actor(request);
    await claim(prisma, request.user.orgId, id, ['quarantine'], {
      screening: results,
      screenedAt: new Date(),
      screenedById: who.id,
      screenedByName: who.name,
      ...(reactive.length ? { status: 'discarded', discardReason: `Reactive on screening: ${reactive.join(', ')}` } : { status: 'available' }),
    });
    return serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude }));
  });

  /**
   * Record a crossmatch. "Compatible" is refused where the groups forbid it,
   * and reserves the unit for the patient; "incompatible" leaves it available.
   */
  app.post('/blood/units/:id/crossmatch', { preHandler: TEST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        patientId: z.string().min(1),
        result: z.enum(['compatible', 'incompatible']),
        method: z.enum(['immediate_spin', 'antiglobulin']).default('immediate_spin'),
        antibodyScreen: z.enum(['negative', 'positive', 'not_done']).default('not_done'),
        /** Records a compatible match the group rules allow only with a note (non-identical platelets or whole blood, Rh-positive platelets to an Rh-negative patient). */
        acceptNote: z.boolean().default(false),
        notes: z.string().trim().max(500).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const [unit, patient] = await Promise.all([
      prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId } }),
      prisma.patient.findFirst({ where: { id: body.patientId, organizationId: orgId }, select: { id: true, blood: true, sex: true, age: true } }),
    ]);
    if (!unit) throw notFound('Blood unit');
    if (!patient) throw notFound('Patient');
    if (unit.status !== 'available') throw conflict(`This unit is ${unit.status}`);
    if (unit.expiresAt <= new Date()) throw conflict('This unit has expired');
    let groupNote: string | null = null;
    if (body.result === 'compatible') {
      // A patient with antibodies needs the full antiglobulin crossmatch; immediate spin alone does not show compatibility.
      if (body.antibodyScreen === 'positive' && body.method === 'immediate_spin') throw conflict('A positive antibody screen needs an antiglobulin crossmatch');
      const v = compatibility(unit.component, unit.bloodGroup, patient);
      if (v === null) throw conflict("The patient's blood group is not recorded; group them first");
      if (v.verdict === 'incompatible') throw conflict(v.reason);
      if (v.verdict === 'acceptable_with_note') {
        // Allowed, but only knowingly: the note is shown, accepted and kept with the match.
        if (!body.acceptNote) throw conflict(`${v.note}. Accept the note to record this match.`);
        groupNote = v.note;
      }
    }
    const who = actor(request);
    const match = await prisma.$transaction(async (tx) => {
      if (body.result === 'compatible') {
        await tx.$executeRaw`SELECT 1 FROM "BloodUnit" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
        await assertNotHeld(tx, id);
        await claim(tx, orgId, id, ['available'], { status: 'reserved', reservedForPatientId: patient.id });
      }
      return tx.bloodCrossmatch.create({
        data: { organizationId: orgId, unitId: id, patientId: patient.id, result: body.result, method: body.method, antibodyScreen: body.antibodyScreen, groupNote, notes: body.notes ?? null, testedById: who.id, testedByName: who.name },
      });
    });
    return reply.status(201).send({ id: match.id, result: match.result, unitStatus: body.result === 'compatible' ? 'reserved' : unit.status });
  });

  /** Release a reserved unit for transfusion to the patient it was crossmatched for. */
  app.post('/blood/units/:id/release', { preHandler: [requirePermission('blood:release'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ patientId: z.string().min(1), notes: z.string().trim().max(500).optional().nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    const unit = await prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId } });
    if (!unit) throw notFound('Blood unit');
    if (unit.status !== 'reserved' || unit.reservedForPatientId !== body.patientId) throw conflict(unit.status === 'reserved' ? 'This unit is reserved for another patient' : `This unit is ${unit.status}`);
    if (unit.expiresAt <= new Date()) throw conflict('This unit has expired');
    const match = await prisma.bloodCrossmatch.findFirst({ where: { unitId: id, patientId: body.patientId, result: 'compatible' }, orderBy: { testedAt: 'desc' } });
    if (!match) throw conflict('No compatible crossmatch is recorded for this patient');
    // Two people: whoever matched the unit to the patient does not also release it.
    if (match.testedById === request.user.sub) throw forbidden('You crossmatched this unit; a second person must release it');
    const who = actor(request);
    await prisma.$transaction(async (tx) => {
      // The hold is read under the unit's row lock, so a reading that holds it now is not overtaken.
      await tx.$executeRaw`SELECT 1 FROM "BloodUnit" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      await assertNotHeld(tx, id);
      const moved = await tx.bloodUnit.updateMany({ where: { id, organizationId: orgId, status: 'reserved', reservedForPatientId: body.patientId, expiresAt: { gt: new Date() } }, data: { status: 'issued' } });
      if (moved.count !== 1) throw conflict('This unit is no longer reserved for this patient');
      await tx.bloodIssue.create({ data: { organizationId: orgId, unitId: id, patientId: body.patientId, crossmatchId: match.id, issuedById: who.id, issuedByName: who.name, notes: body.notes ?? null } });
    });
    return reply.status(201).send(serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude })));
  });

  /**
   * The transfusion of an issued unit: two people check patient and unit
   * against each other at the bedside before it starts. Recorded once per unit;
   * its end and any reaction can be added afterwards.
   */
  app.post('/blood/units/:id/transfusion', { preHandler: [requireAnyPermission('blood:release', 'vitals:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        secondCheckerName: z.string().trim().min(2).max(120),
        startedAt: z.string().datetime(),
        completedAt: z.string().datetime().optional().nullable(),
        reaction: z.enum(REACTIONS).default('none'),
        reactionNotes: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const who = actor(request);
    if (body.secondCheckerName.toLowerCase() === who.name.toLowerCase()) throw badRequest('The second check is by someone else');
    if (body.reaction !== 'none' && !body.reactionNotes) throw badRequest('Describe the reaction');
    const startedAt = new Date(body.startedAt);
    const completedAt = body.completedAt ? new Date(body.completedAt) : null;
    if (completedAt && completedAt < startedAt) throw badRequest('A transfusion ends after it starts');
    const issue = await prisma.bloodIssue.findFirst({ where: { unitId: id, organizationId: orgId }, select: { id: true, patientId: true, unit: { select: { unitNo: true } } } });
    if (!issue) {
      if (!(await prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId }, select: { id: true } }))) throw notFound('Blood unit');
      throw conflict('Only an issued unit is transfused');
    }
    try {
      // A reaction is an incident too, recorded with the transfusion or not at all.
      await prisma.$transaction(async (tx) => {
        const t = await tx.bloodTransfusion.create({
          data: { organizationId: orgId, issueId: issue.id, checkedByName: who.name, secondCheckerName: body.secondCheckerName, startedAt, completedAt, reaction: body.reaction, reactionNotes: body.reactionNotes ?? null, recordedByName: who.name },
        });
        await raiseTransfusionIncident(tx, { id: t.id, organizationId: orgId, reaction: t.reaction, reactionNotes: t.reactionNotes, startedAt, patientId: issue.patientId, unitNo: issue.unit.unitNo, recordedById: who.id, recordedByName: who.name });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict('This transfusion is already recorded');
      throw err;
    }
    return reply.status(201).send({ ok: true });
  });

  /** Add the end of a transfusion, or a reaction found later. The end is set once. */
  app.patch('/blood/units/:id/transfusion', { preHandler: [requireAnyPermission('blood:release', 'vitals:create'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ completedAt: z.string().datetime().optional(), reaction: z.enum(REACTIONS).optional(), reactionNotes: z.string().trim().max(1000).optional().nullable() })
      .parse(request.body);
    const t = await prisma.bloodTransfusion.findFirst({ where: { organizationId: request.user.orgId, issue: { unitId: id } }, include: { issue: { select: { patientId: true, unit: { select: { unitNo: true } } } } } });
    if (!t) throw notFound('Transfusion');
    if (body.completedAt && t.completedAt) throw conflict('The end of this transfusion is already recorded');
    if (body.completedAt && new Date(body.completedAt) < t.startedAt) throw badRequest('A transfusion ends after it starts');
    if (body.reaction && body.reaction !== 'none' && !(body.reactionNotes ?? t.reactionNotes)) throw badRequest('Describe the reaction');
    const who = actor(request);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.bloodTransfusion.update({
        where: { id: t.id },
        data: {
          ...(body.completedAt && { completedAt: new Date(body.completedAt) }),
          ...(body.reaction && { reaction: body.reaction }),
          ...(body.reactionNotes !== undefined && { reactionNotes: body.reactionNotes }),
        },
      });
      // A reaction found after the transfusion was recorded raises its incident now.
      await raiseTransfusionIncident(tx, { id: t.id, organizationId: t.organizationId, reaction: updated.reaction, reactionNotes: updated.reactionNotes, startedAt: t.startedAt, patientId: t.issue.patientId, unitNo: t.issue.unit.unitNo, recordedById: who.id, recordedByName: who.name });
    });
    return { ok: true };
  });

  /** Return a reserved unit to stock when it was not transfused. */
  app.post('/blood/units/:id/unreserve', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    await claim(prisma, request.user.orgId, id, ['reserved'], { status: 'available', reservedForPatientId: null });
    return serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude }));
  });

  app.post('/blood/units/:id/discard', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { reason } = z.object({ reason: z.string().trim().min(3).max(300) }).parse(request.body);
    await claim(prisma, request.user.orgId, id, ['quarantine', 'available', 'reserved'], { status: 'discarded', discardReason: reason, reservedForPatientId: null });
    return serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude }));
  });

  /** Mark everything past its expiry. Release refuses an expired unit whether or not this has run. */
  app.post('/blood/units/expire', { preHandler: ADMINISTER }, async (request) => {
    const r = await prisma.bloodUnit.updateMany({
      where: { organizationId: request.user.orgId, status: { in: ['quarantine', 'available', 'reserved'] }, expiresAt: { lte: new Date() } },
      data: { status: 'expired', reservedForPatientId: null },
    });
    return { expired: r.count };
  });
  /**
   * Prepare components from a whole-blood unit: at most one each of red cells,
   * platelets, plasma and cryoprecipitate, each with its own unit number and
   * volume, together no more than the whole. Each takes the parent's group,
   * donor, collection time, screening and status, and its own shelf life from
   * collection. The parent closes as processed, by claim, in the same
   * transaction: a unit is split once.
   */
  app.post('/blood/units/:id/split', { preHandler: ADMINISTER }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { components } = z
      .object({
        components: z
          .array(z.object({ component: z.enum(['packed_red_cells', 'platelets', 'plasma', 'cryoprecipitate']), unitNo: z.string().trim().min(1).max(40), volumeMl: z.number().int().min(10).max(1000) }))
          .min(1)
          .max(4),
      })
      .parse(request.body);
    if (new Set(components.map((c) => c.component)).size !== components.length) throw badRequest('Each component once');
    if (new Set(components.map((c) => c.unitNo.toUpperCase())).size !== components.length) throw badRequest('Each component needs its own unit number');
    const orgId = request.user.orgId;
    const parent = await prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId } });
    if (!parent) throw notFound('Blood unit');
    if (parent.component !== 'whole_blood') throw conflict('Only whole blood is split into components');
    if (!['quarantine', 'available'].includes(parent.status)) throw conflict(`This unit is ${parent.status}`);
    const now = new Date();
    if (parent.expiresAt <= now) throw conflict('This unit has expired');
    const total = components.reduce((t, c) => t + c.volumeMl, 0);
    if (total > parent.volumeMl) throw badRequest(`The components come to ${total} ml, more than the ${parent.volumeMl} ml unit`);
    const expiry = (component: keyof typeof SHELF_DAYS) => new Date(parent.collectedAt.getTime() + SHELF_DAYS[component] * DAY);
    const stale = components.filter((c) => expiry(c.component) <= now);
    if (stale.length) throw badRequest(`Already past its shelf life: ${stale.map((c) => c.component.replace(/_/g, ' ')).join(', ')}`);
    try {
      const created = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "BloodUnit" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
        await assertNotHeld(tx, id);
        const moved = await tx.bloodUnit.updateMany({ where: { id, organizationId: orgId, status: parent.status, component: 'whole_blood' }, data: { status: 'processed' } });
        if (moved.count !== 1) throw conflict('This unit has changed; reload it');
        const out = [];
        for (const c of components) {
          out.push(
            await tx.bloodUnit.create({
              data: {
                organizationId: orgId,
                unitNo: c.unitNo,
                parentUnitId: parent.id,
                donorId: parent.donorId,
                donorName: parent.donorName,
                bloodGroup: parent.bloodGroup,
                component: c.component,
                volumeMl: c.volumeMl,
                collectedAt: parent.collectedAt,
                expiresAt: expiry(c.component),
                status: parent.status,
                screening: parent.screening ?? Prisma.JsonNull,
                screenedAt: parent.screenedAt,
                screenedById: parent.screenedById,
                screenedByName: parent.screenedByName,
                receivedById: request.user.sub,
              },
              include: unitInclude,
            }),
          );
        }
        return out;
      });
      return reply.status(201).send({ components: created.map(serializeUnit) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict('One of those unit numbers is already recorded');
      throw err;
    }
  });

  /**
   * Haemovigilance: transfusions in a period, the reactions among them by type
   * and by component, the rate per hundred, and one row per reaction with its
   * incident's review. No patient is named. Read from the transfusion records
   * and the incidents each reaction raised.
   */
  app.get('/blood/haemovigilance', { preHandler: [requireAnyPermission('blood:administer', 'incident:review'), requireActiveSubscription] }, async (request, reply) => {
    const q = z
      .object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), format: z.enum(['json', 'csv']).default('json') })
      .parse(request.query);
    const to = q.to ? new Date(`${q.to}T00:00:00Z`) : new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const from = q.from ? new Date(`${q.from}T00:00:00Z`) : new Date(to.getTime() - 89 * DAY);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw badRequest('From must be on or before to');
    if (to.getTime() - from.getTime() > 400 * DAY) throw badRequest('At most a year and a month at a time');
    const until = new Date(to.getTime() + DAY);
    const orgId = request.user.orgId;
    const transfusions = await prisma.bloodTransfusion.findMany({
      where: { organizationId: orgId, startedAt: { gte: from, lt: until } },
      select: {
        reaction: true,
        startedAt: true,
        issue: { select: { unit: { select: { unitNo: true, component: true, bloodGroup: true } } } },
        incident: { select: { seq: true, status: true, harm: true } },
      },
      orderBy: { startedAt: 'asc' },
    });
    const reactions = transfusions.filter((t) => t.reaction !== 'none');
    const tally = (key: (t: (typeof reactions)[number]) => string) => {
      const m = new Map<string, number>();
      for (const t of reactions) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
      return [...m].map(([k, n]) => ({ key: k, count: n })).sort((a, b) => b.count - a.count);
    };
    const rows = reactions.map((t) => ({
      incident: t.incident?.seq ?? null,
      date: t.startedAt.toISOString().slice(0, 10),
      reaction: t.reaction,
      component: t.issue.unit.component,
      bloodGroup: t.issue.unit.bloodGroup,
      unitNo: t.issue.unit.unitNo,
      review: t.incident?.status ?? 'no incident',
      harm: t.incident?.harm ?? null,
    }));
    const ymd = (d: Date) => d.toISOString().slice(0, 10);
    if (q.format === 'csv') {
      const cell = (v: string | number | null) => {
        const t = v === null ? '' : String(v);
        return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
      };
      const lines = [['Incident', 'Date', 'Reaction', 'Component', 'Group', 'Unit', 'Review', 'Harm'], ...rows.map((r) => [r.incident, r.date, r.reaction, r.component, r.bloodGroup, r.unitNo, r.review, r.harm])];
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="haemovigilance-${ymd(from)}-to-${ymd(to)}.csv"`)
        .send(lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n');
    }
    return {
      from: ymd(from),
      to: ymd(to),
      transfusions: transfusions.length,
      reactions: reactions.length,
      ratePer100: transfusions.length ? Math.round((reactions.length / transfusions.length) * 1000) / 10 : null,
      byReaction: tally((t) => t.reaction),
      byComponent: tally((t) => t.issue.unit.component),
      rows,
    };
  });
}
