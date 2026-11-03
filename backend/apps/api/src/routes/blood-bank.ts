import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';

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
 * This records a workflow. It is not a validated blood bank system: antibody
 * screening, the antiglobulin crossmatch, platelet and cryoprecipitate group
 * rules and traceability requirements need specialist and regulatory review
 * before it is used for transfusion.
 */

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const COMPONENTS = ['whole_blood', 'packed_red_cells', 'platelets', 'plasma', 'cryoprecipitate'] as const;
const STATUSES = ['quarantine', 'available', 'reserved', 'issued', 'discarded', 'expired'] as const;
const TESTS = ['hiv', 'hbsag', 'hcv', 'syphilis', 'malaria'] as const;
/** Shelf life in days when the label gives none. */
const SHELF_DAYS: Record<(typeof COMPONENTS)[number], number> = { whole_blood: 35, packed_red_cells: 42, platelets: 5, plasma: 365, cryoprecipitate: 365 };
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

const ABO: Record<string, Set<string>> = { A: new Set(['A']), B: new Set(['B']), AB: new Set(['A', 'B']), O: new Set() };
function parseGroup(g: string | null | undefined) {
  const m = /^(AB|A|B|O)([+-])$/.exec((g ?? '').trim().toUpperCase());
  return m ? { abo: m[1]!, rhPositive: m[2] === '+' } : null;
}
const subset = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));

/**
 * Whether a unit's group may go to a patient's. Red cells carry the donor's
 * antigens, so the recipient must share them, and an Rh-negative recipient
 * takes Rh-negative cells. Plasma carries the donor's antibodies, so the rule
 * reverses and Rh does not apply. Platelets and cryoprecipitate are not
 * checked here; see the header.
 */
export function groupsCompatible(component: string, unitGroup: string, patientGroup: string): boolean | null {
  const unit = parseGroup(unitGroup);
  const patient = parseGroup(patientGroup);
  if (!unit || !patient) return null;
  if (component === 'whole_blood' || component === 'packed_red_cells') {
    return subset(ABO[unit.abo]!, ABO[patient.abo]!) && (patient.rhPositive || !unit.rhPositive);
  }
  if (component === 'plasma') return subset(ABO[patient.abo]!, ABO[unit.abo]!);
  return true;
}

type UnitRow = Prisma.BloodUnitGetPayload<{ include: { reservedFor: { select: { id: true; name: true } } } }>;
const serializeUnit = (u: UnitRow) => ({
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
});
const unitInclude = { reservedFor: { select: { id: true, name: true } } } as const;

/** Moves a unit of this clinic out of one of `from`, or says why it could not. */
async function claim(tx: Prisma.TransactionClient, orgId: string, id: string, from: string[], data: Prisma.BloodUnitUncheckedUpdateManyInput) {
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
        issue: { include: { patient: { select: { id: true, name: true } } } },
      },
    });
    if (!u) throw notFound('Blood unit');
    return {
      ...serializeUnit(u),
      crossmatches: u.crossmatches.map((c) => ({ id: c.id, patient: c.patient, result: c.result, notes: c.notes, testedByName: c.testedByName, testedAt: c.testedAt.toISOString() })),
      issue: u.issue ? { patient: u.issue.patient, issuedByName: u.issue.issuedByName, issuedAt: u.issue.issuedAt.toISOString(), notes: u.issue.notes } : null,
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
    const body = z.object({ patientId: z.string().min(1), result: z.enum(['compatible', 'incompatible']), notes: z.string().trim().max(500).optional().nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    const [unit, patient] = await Promise.all([
      prisma.bloodUnit.findFirst({ where: { id, organizationId: orgId } }),
      prisma.patient.findFirst({ where: { id: body.patientId, organizationId: orgId }, select: { id: true, blood: true } }),
    ]);
    if (!unit) throw notFound('Blood unit');
    if (!patient) throw notFound('Patient');
    if (unit.status !== 'available') throw conflict(`This unit is ${unit.status}`);
    if (unit.expiresAt <= new Date()) throw conflict('This unit has expired');
    if (body.result === 'compatible') {
      const ok = groupsCompatible(unit.component, unit.bloodGroup, patient.blood);
      if (ok === null) throw conflict("The patient's blood group is not recorded; group them first");
      if (!ok) throw conflict(`A ${unit.bloodGroup} ${unit.component.replace(/_/g, ' ')} unit cannot go to a ${patient.blood} patient`);
    }
    const who = actor(request);
    const match = await prisma.$transaction(async (tx) => {
      if (body.result === 'compatible') await claim(tx, orgId, id, ['available'], { status: 'reserved', reservedForPatientId: patient.id });
      return tx.bloodCrossmatch.create({
        data: { organizationId: orgId, unitId: id, patientId: patient.id, result: body.result, notes: body.notes ?? null, testedById: who.id, testedByName: who.name },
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
      const moved = await tx.bloodUnit.updateMany({ where: { id, organizationId: orgId, status: 'reserved', reservedForPatientId: body.patientId, expiresAt: { gt: new Date() } }, data: { status: 'issued' } });
      if (moved.count !== 1) throw conflict('This unit is no longer reserved for this patient');
      await tx.bloodIssue.create({ data: { organizationId: orgId, unitId: id, patientId: body.patientId, crossmatchId: match.id, issuedById: who.id, issuedByName: who.name, notes: body.notes ?? null } });
    });
    return reply.status(201).send(serializeUnit(await prisma.bloodUnit.findUniqueOrThrow({ where: { id }, include: unitInclude })));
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
}
