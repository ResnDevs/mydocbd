import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { takeStockIn } from '../lib/stock.js';
import { aldreteTotal, mayLeaveRecovery, ALDRETE_DISCHARGE } from '../lib/aldrete.js';
import { branchForCreate, branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';

/**
 * Operating theatres: the schedule and the WHO surgical safety checklist.
 *
 *   scheduled --sign in--> --time out--> --start--> in_progress --sign out--> --complete--> completed
 *
 * Bookings in one theatre do not overlap; the check runs under the theatre's
 * lock, so two bookings made at once cannot both take the same slot. A case
 * cannot start before both sign in and time out are recorded, nor complete
 * before sign out, and each phase is recorded once. An item answered "no"
 * stops the phase: the checklist exists to stop the operation until it is put
 * right, so the server will not record it as done. A surgeon is not booked
 * into two theatres at once either.
 *
 * The anaesthetic is recorded on the case from sign in until it is completed,
 * with readings while it runs. Stock used in the operation comes off the shelf
 * through lib/stock.ts, and is refused rather than recorded when the shelf is
 * short. Implants are registered by manufacturer and lot, so a recall finds
 * every patient who received one.
 *
 * Before sign in, the anaesthetist records the pre-operative assessment: ASA
 * grade, airway (Mallampati), fasting, allergies, anticoagulants, and that
 * consent was confirmed. Sign in is refused until it exists with consent
 * confirmed -- checked again inside the conditional update that records sign
 * in -- and the assessment is fixed from sign in on.
 *
 * After the operation the recovery room receives the patient, by name, once;
 * scores them on the Modified Aldrete scale (lib/aldrete.ts); and discharges
 * them to a ward or home only on a latest score of 9 or more, or to critical
 * care at any score.
 */

const READ = [requirePermission('theatre:read'), requireActiveSubscription];
const SCHEDULE = [requirePermission('theatre:schedule'), requireActiveSubscription];
const CHECKLIST = [requirePermission('theatre:checklist'), requireActiveSubscription];

/** Each phase's items; `true` where "not applicable" is a valid answer. */
const PHASES = {
  signIn: {
    identityConfirmed: false,
    siteMarked: true,
    consentSigned: false,
    anaesthesiaCheckComplete: false,
    pulseOximeterOn: false,
    allergiesChecked: false,
    airwayRiskAssessed: false,
    bloodLossRiskAssessed: false,
  },
  timeOut: {
    teamIntroduced: false,
    patientSiteProcedureConfirmed: false,
    antibioticProphylaxisGiven: true,
    criticalEventsReviewed: false,
    imagingDisplayed: true,
  },
  signOut: {
    procedureRecorded: false,
    countsCorrect: false,
    specimensLabelled: true,
    equipmentProblemsAddressed: false,
    recoveryConcernsReviewed: false,
  },
} as const;
type Phase = keyof typeof PHASES;
const PHASE_PATH: Record<string, Phase> = { 'sign-in': 'signIn', 'time-out': 'timeOut', 'sign-out': 'signOut' };

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

const caseInclude = {
  theatre: { select: { id: true, name: true } },
  patient: { select: { id: true, name: true, age: true, sex: true, blood: true } },
  anaesthesia: { include: { readings: { orderBy: { takenAt: 'asc' } } } },
  consumables: { orderBy: { createdAt: 'asc' } },
  implants: { orderBy: { createdAt: 'asc' } },
  recovery: { include: { scores: { orderBy: { takenAt: 'asc' } } } },
  preOp: true,
} as const;
type CaseRow = Prisma.SurgeryCaseGetPayload<{ include: typeof caseInclude }>;
const iso = (d: Date | null) => d?.toISOString() ?? null;
const serializeCase = (c: CaseRow) => ({
  id: c.id,
  theatre: c.theatre,
  patient: c.patient,
  procedure: c.procedure,
  surgeonName: c.surgeonName,
  anaesthetistName: c.anaesthetistName,
  scheduledStart: c.scheduledStart.toISOString(),
  scheduledEnd: c.scheduledEnd.toISOString(),
  status: c.status,
  checklist: c.checklist,
  signInAt: iso(c.signInAt),
  signInByName: c.signInByName,
  timeOutAt: iso(c.timeOutAt),
  timeOutByName: c.timeOutByName,
  signOutAt: iso(c.signOutAt),
  signOutByName: c.signOutByName,
  startedAt: iso(c.startedAt),
  endedAt: iso(c.endedAt),
  cancelReason: c.cancelReason,
  notes: c.notes,
  preOp: c.preOp
    ? {
        asaGrade: c.preOp.asaGrade,
        mallampati: c.preOp.mallampati,
        fastingSince: c.preOp.fastingSince.toISOString(),
        fastingHours: Math.floor((Date.now() - c.preOp.fastingSince.getTime()) / 3_600_000),
        allergies: c.preOp.allergies,
        anticoagulants: c.preOp.anticoagulants,
        consentConfirmed: c.preOp.consentConfirmed,
        notes: c.preOp.notes,
        assessedByName: c.preOp.assessedByName,
        assessedAt: c.preOp.assessedAt.toISOString(),
      }
    : null,
  anaesthesia: c.anaesthesia
    ? {
        technique: c.anaesthesia.technique,
        asaGrade: c.anaesthesia.asaGrade,
        emergency: c.anaesthesia.emergency,
        airway: c.anaesthesia.airway,
        agents: c.anaesthesia.agents,
        fluidsMl: c.anaesthesia.fluidsMl,
        bloodLossMl: c.anaesthesia.bloodLossMl,
        urineMl: c.anaesthesia.urineMl,
        notes: c.anaesthesia.notes,
        recordedByName: c.anaesthesia.recordedByName,
        readings: c.anaesthesia.readings.map((r) => ({ takenAt: r.takenAt.toISOString(), heartRate: r.heartRate, systolicBp: r.systolicBp, diastolicBp: r.diastolicBp, spo2: r.spo2, etco2: r.etco2, note: r.note })),
      }
    : null,
  consumables: c.consumables.map((x) => ({ id: x.id, itemId: x.itemId, itemName: x.itemName, quantity: x.quantity, recordedByName: x.recordedByName })),
  implants: c.implants.map((x) => ({
    id: x.id,
    name: x.name,
    manufacturer: x.manufacturer,
    lotNumber: x.lotNumber,
    serialNumber: x.serialNumber,
    expiresAt: x.expiresAt?.toISOString() ?? null,
    site: x.site,
    recordedByName: x.recordedByName,
  })),
  recovery: c.recovery
    ? {
        arrivedAt: c.recovery.arrivedAt.toISOString(),
        handedOverByName: c.recovery.handedOverByName,
        receivedByName: c.recovery.receivedByName,
        handoverNote: c.recovery.handoverNote,
        dischargedAt: iso(c.recovery.dischargedAt),
        dischargedByName: c.recovery.dischargedByName,
        destination: c.recovery.destination,
        dischargeNote: c.recovery.dischargeNote,
        latestTotal: c.recovery.scores.at(-1)?.total ?? null,
        scores: c.recovery.scores.map((x) => ({
          takenAt: x.takenAt.toISOString(),
          activity: x.activity,
          respiration: x.respiration,
          circulation: x.circulation,
          consciousness: x.consciousness,
          saturation: x.saturation,
          total: x.total,
          painScore: x.painScore,
          takenByName: x.takenByName,
        })),
      }
    : null,
});

/** Serialises bookings for one theatre. Transaction-scoped, so it works through the pooler. */
const lockTheatre = (tx: Prisma.TransactionClient, theatreId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`theatre:${theatreId}`}))`;

/** Refuses a booking that overlaps another live case in the same theatre. Call under lockTheatre. */
async function assertSlotFree(tx: Prisma.TransactionClient, theatreId: string, start: Date, end: Date, exceptId?: string) {
  const clash = await tx.surgeryCase.findFirst({
    where: { theatreId, status: { in: ['scheduled', 'in_progress'] }, scheduledStart: { lt: end }, scheduledEnd: { gt: start }, ...(exceptId && { id: { not: exceptId } }) },
    select: { procedure: true, scheduledStart: true, scheduledEnd: true },
  });
  if (clash) throw conflict(`The theatre is booked for ${clash.procedure} from ${clash.scheduledStart.toISOString()} to ${clash.scheduledEnd.toISOString()}`);
}

/**
 * A surgeon operates in one place at a time. The name is free text, so the
 * match is on the name as typed, ignoring case and spacing; it takes its own
 * lock, because two theatres' locks do not exclude each other. Call after
 * lockTheatre, so the order of locks is always theatre, then surgeon.
 */
async function assertSurgeonFree(tx: Prisma.TransactionClient, orgId: string, surgeonName: string, start: Date, end: Date, exceptId?: string) {
  const name = surgeonName.trim().replace(/\s+/g, ' ');
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`surgeon:${orgId}:${name.toLowerCase()}`}))`;
  const clash = await tx.surgeryCase.findFirst({
    where: { organizationId: orgId, surgeonName: { equals: name, mode: 'insensitive' }, status: { in: ['scheduled', 'in_progress'] }, scheduledStart: { lt: end }, scheduledEnd: { gt: start }, ...(exceptId && { id: { not: exceptId } }) },
    select: { procedure: true, theatre: { select: { name: true } } },
  });
  if (clash) throw conflict(`${name} is already booked for ${clash.procedure} in ${clash.theatre.name} at that time`);
}

const times = (start: string, end: string) => {
  const s = new Date(start);
  const e = new Date(end);
  if (e <= s) throw badRequest('An operation ends after it starts');
  if (e.getTime() - s.getTime() > 24 * 3_600_000) throw badRequest('A booking is at most 24 hours');
  return { s, e };
};

/** Explains why a transition did not happen, from the case as it now is. */
async function refuse(orgId: string, id: string, step: string): Promise<never> {
  const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId } });
  if (!c) throw notFound('Case');
  if (c.status === 'cancelled' || c.status === 'completed') throw conflict(`This case is ${c.status}`);
  const missing = [!c.signInAt && 'sign in', !c.timeOutAt && 'time out', c.status === 'in_progress' && !c.signOutAt && 'sign out'].filter(Boolean);
  throw conflict(`Cannot ${step}: the case is ${c.status.replace('_', ' ')}${missing.length ? `, ${missing.join(' and ')} not recorded` : ''}`);
}

export async function theatreRoutes(app: FastifyInstance) {
  app.get('/theatres', { preHandler: READ }, async (request) => {
    const rows = await prisma.theatre.findMany({ where: { organizationId: request.user.orgId, ...(await branchWhere(request)) }, orderBy: { name: 'asc' } });
    return { theatres: rows.map((t) => ({ id: t.id, name: t.name, active: t.active })) };
  });

  app.post('/theatres', { preHandler: [requirePermission('theatre:administer'), requireActiveSubscription] }, async (request, reply) => {
    const { name, branchId } = z.object({ name: z.string().trim().min(1).max(60), branchId: z.string().trim().min(1).optional() }).parse(request.body);
    try {
      const t = await prisma.theatre.create({ data: { organizationId: request.user.orgId, name, branchId: await branchForCreate(request, branchId) } });
      return reply.status(201).send({ id: t.id, name: t.name, active: t.active });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict(`${name} already exists`);
      throw err;
    }
  });

  app.patch('/theatres/:id', { preHandler: [requirePermission('theatre:administer'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ name: z.string().trim().min(1).max(60).optional(), active: z.boolean().optional() }).parse(request.body);
    const t = await prisma.theatre.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
    if (!t) throw notFound('Theatre');
    const u = await prisma.theatre.update({ where: { id: t.id }, data: { ...(body.name !== undefined && { name: body.name }), ...(body.active !== undefined && { active: body.active }) } });
    return { id: u.id, name: u.name, active: u.active };
  });

  /** The schedule: by default from yesterday to a week ahead. */
  /**
   * Theatre utilisation over a period: per theatre, the minutes booked (cases
   * not cancelled), the minutes actually used (start to end of completed
   * cases), cases completed and cancelled, how late cases started on average
   * and how many ran past their booked end. There are no session hours in the
   * model, so this is use against bookings, not against opening time.
   */
  app.get('/theatre/utilisation', { preHandler: READ }, async (request) => {
    const q = z.object({ from: z.string().date().optional(), to: z.string().date().optional() }).parse(request.query);
    const to = q.to ? new Date(`${q.to}T23:59:59.999+06:00`) : new Date();
    const from = q.from ? new Date(`${q.from}T00:00:00+06:00`) : new Date(to.getTime() - 30 * 86_400_000);
    const orgId = request.user.orgId;
    // The branch filter as an array, or null for every branch.
    const bw = await branchWhere(request);
    const branchIds = typeof bw.branchId === 'string' ? [bw.branchId] : bw.branchId ? bw.branchId.in : null;
    const rows = await prisma.$queryRaw<
      Array<{ theatreId: string; name: string; booked: number | null; used: number | null; completed: bigint; cancelled: bigint; lateStart: number | null; overran: bigint }>
    >`
      SELECT t.id AS "theatreId", t.name,
             SUM(EXTRACT(EPOCH FROM (c."scheduledEnd" - c."scheduledStart")) / 60) FILTER (WHERE c.status <> 'cancelled')::float AS booked,
             SUM(EXTRACT(EPOCH FROM (c."endedAt" - c."startedAt")) / 60) FILTER (WHERE c.status = 'completed' AND c."startedAt" IS NOT NULL AND c."endedAt" IS NOT NULL)::float AS used,
             COUNT(c.id) FILTER (WHERE c.status = 'completed') AS completed,
             COUNT(c.id) FILTER (WHERE c.status = 'cancelled') AS cancelled,
             AVG(EXTRACT(EPOCH FROM (c."startedAt" - c."scheduledStart")) / 60) FILTER (WHERE c."startedAt" IS NOT NULL)::float AS "lateStart",
             COUNT(c.id) FILTER (WHERE c."endedAt" IS NOT NULL AND c."endedAt" > c."scheduledEnd") AS overran
      FROM "Theatre" t
      LEFT JOIN "SurgeryCase" c ON c."theatreId" = t.id AND c."scheduledStart" BETWEEN ${from} AND ${to}
      WHERE t."organizationId" = ${orgId}
        AND (${branchIds}::text[] IS NULL OR t."branchId" = ANY(${branchIds}::text[]))
      GROUP BY t.id, t.name
      ORDER BY t.name`;
    const round = (n: number | null) => (n === null ? null : Math.round(n));
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      theatres: rows.map((r) => ({
        theatreId: r.theatreId,
        name: r.name,
        bookedMinutes: round(r.booked) ?? 0,
        usedMinutes: round(r.used) ?? 0,
        usedOfBookedPct: r.booked ? Math.round(((r.used ?? 0) / r.booked) * 1000) / 10 : null,
        completed: Number(r.completed),
        cancelled: Number(r.cancelled),
        averageLateStartMinutes: round(r.lateStart),
        overran: Number(r.overran),
      })),
    };
  });

  app.get('/theatre/cases', { preHandler: READ }, async (request) => {
    const q = z.object({ from: z.string().datetime().optional(), to: z.string().datetime().optional(), theatreId: z.string().optional() }).parse(request.query);
    const from = q.from ? new Date(q.from) : new Date(Date.now() - 86_400_000);
    const to = q.to ? new Date(q.to) : new Date(Date.now() + 7 * 86_400_000);
    const rows = await prisma.surgeryCase.findMany({
      where: { organizationId: request.user.orgId, theatre: await branchWhere(request), scheduledStart: { lt: to }, scheduledEnd: { gt: from }, ...(q.theatreId && { theatreId: q.theatreId }) },
      include: caseInclude,
      orderBy: { scheduledStart: 'asc' },
      take: 500,
    });
    return { cases: rows.map(serializeCase) };
  });

  app.get('/theatre/cases/:id', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: request.user.orgId }, include: caseInclude });
    if (!c) throw notFound('Case');
    return serializeCase(c);
  });

  app.post('/theatre/cases', { preHandler: SCHEDULE }, async (request, reply) => {
    const body = z
      .object({
        theatreId: z.string().min(1),
        patientId: z.string().min(1),
        procedure: z.string().trim().min(2).max(200),
        surgeonName: z.string().trim().min(2).max(120).transform((v) => v.replace(/\s+/g, ' ')),
        anaesthetistName: z.string().trim().max(120).optional().nullable(),
        scheduledStart: z.string().datetime(),
        scheduledEnd: z.string().datetime(),
        notes: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const { s, e } = times(body.scheduledStart, body.scheduledEnd);
    const [theatre, patient] = await Promise.all([
      prisma.theatre.findFirst({ where: { id: body.theatreId, organizationId: orgId, active: true, ...(await ownBranchesWhere(request)) }, select: { id: true } }),
      prisma.patient.findFirst({ where: { id: body.patientId, organizationId: orgId }, select: { id: true } }),
    ]);
    if (!theatre) throw notFound('Theatre');
    if (!patient) throw notFound('Patient');
    const created = await prisma.$transaction(async (tx) => {
      await lockTheatre(tx, theatre.id);
      await assertSlotFree(tx, theatre.id, s, e);
      await assertSurgeonFree(tx, orgId, body.surgeonName, s, e);
      return tx.surgeryCase.create({
        data: {
          organizationId: orgId,
          theatreId: theatre.id,
          patientId: patient.id,
          procedure: body.procedure,
          surgeonName: body.surgeonName,
          anaesthetistName: body.anaesthetistName ?? null,
          scheduledStart: s,
          scheduledEnd: e,
          notes: body.notes ?? null,
          bookedById: request.user.sub,
        },
        include: caseInclude,
      });
    });
    return reply.status(201).send(serializeCase(created));
  });

  /** Move or amend a booking that has not begun its checklist. */
  app.patch('/theatre/cases/:id', { preHandler: SCHEDULE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        theatreId: z.string().min(1).optional(),
        procedure: z.string().trim().min(2).max(200).optional(),
        surgeonName: z.string().trim().min(2).max(120).optional(),
        anaesthetistName: z.string().trim().max(120).optional().nullable(),
        scheduledStart: z.string().datetime().optional(),
        scheduledEnd: z.string().datetime().optional(),
        notes: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const current = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId } });
    if (!current) throw notFound('Case');
    if (current.status !== 'scheduled' || current.signInAt) throw conflict('Only a booking whose checklist has not begun can be changed');
    const theatreId = body.theatreId ?? current.theatreId;
    if (body.theatreId && !(await prisma.theatre.findFirst({ where: { id: body.theatreId, organizationId: orgId, active: true, ...(await ownBranchesWhere(request)) }, select: { id: true } }))) throw notFound('Theatre');
    const { s, e } = times(body.scheduledStart ?? current.scheduledStart.toISOString(), body.scheduledEnd ?? current.scheduledEnd.toISOString());
    const updated = await prisma.$transaction(async (tx) => {
      await lockTheatre(tx, theatreId);
      await assertSlotFree(tx, theatreId, s, e, id);
      await assertSurgeonFree(tx, orgId, body.surgeonName ?? current.surgeonName, s, e, id);
      const moved = await tx.surgeryCase.updateMany({
        where: { id, organizationId: orgId, status: 'scheduled', signInAt: null },
        data: {
          theatreId,
          scheduledStart: s,
          scheduledEnd: e,
          ...(body.procedure !== undefined && { procedure: body.procedure }),
          ...(body.surgeonName !== undefined && { surgeonName: body.surgeonName }),
          ...(body.anaesthetistName !== undefined && { anaesthetistName: body.anaesthetistName }),
          ...(body.notes !== undefined && { notes: body.notes }),
        },
      });
      if (moved.count !== 1) throw conflict('Only a booking whose checklist has not begun can be changed');
      return tx.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude });
    });
    return serializeCase(updated);
  });

  app.post('/theatre/cases/:id/cancel', { preHandler: SCHEDULE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { reason } = z.object({ reason: z.string().trim().min(3).max(300) }).parse(request.body);
    const moved = await prisma.surgeryCase.updateMany({ where: { id, organizationId: request.user.orgId, status: 'scheduled' }, data: { status: 'cancelled', cancelReason: reason } });
    if (moved.count !== 1) await refuse(request.user.orgId, id, 'cancel');
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });

  /** Record one checklist phase. Every item must be confirmed, or not applicable where that is allowed. */
  app.post('/theatre/cases/:id/checklist/:phase', { preHandler: CHECKLIST }, async (request) => {
    const params = z.object({ id: z.string(), phase: z.enum(['sign-in', 'time-out', 'sign-out']) }).parse(request.params);
    const phase = PHASE_PATH[params.phase]!;
    const items = PHASES[phase];
    const answers = z.object(Object.fromEntries(Object.keys(items).map((k) => [k, z.enum(['yes', 'no', 'na'])]))).parse(request.body) as Record<string, 'yes' | 'no' | 'na'>;
    const notDone = Object.entries(items).filter(([k, naAllowed]) => !(answers[k] === 'yes' || (naAllowed && answers[k] === 'na'))).map(([k]) => k);
    if (notDone.length) throw conflict(`The checklist stops here until these are put right: ${notDone.join(', ')}`);

    const orgId = request.user.orgId;
    const existing = await prisma.surgeryCase.findFirst({ where: { id: params.id, organizationId: orgId }, select: { checklist: true, preOp: { select: { consentConfirmed: true } } } });
    if (!existing) throw notFound('Case');
    if (phase === 'signIn' && !existing.preOp) throw conflict('Record the pre-operative assessment before sign in');
    if (phase === 'signIn' && !existing.preOp?.consentConfirmed) throw conflict('Consent is not confirmed on the pre-operative assessment');
    const who = actor(request);
    const at = new Date();
    // The phase's own timestamp is the claim: a phase is recorded once, in order.
    const where: Prisma.SurgeryCaseWhereInput =
      phase === 'signIn'
        ? { status: 'scheduled', signInAt: null, preOp: { is: { consentConfirmed: true } } }
        : phase === 'timeOut'
          ? { status: 'scheduled', signInAt: { not: null }, timeOutAt: null }
          : { status: 'in_progress', signOutAt: null };
    const stamp =
      phase === 'signIn' ? { signInAt: at, signInByName: who.name } : phase === 'timeOut' ? { timeOutAt: at, timeOutByName: who.name } : { signOutAt: at, signOutByName: who.name };
    const checklist = { ...((existing.checklist ?? {}) as Record<string, unknown>), [phase]: { ...answers, by: who.name, at: at.toISOString() } };
    const moved = await prisma.surgeryCase.updateMany({ where: { id: params.id, organizationId: orgId, ...where }, data: { ...stamp, checklist: checklist as Prisma.InputJsonValue } });
    if (moved.count !== 1) await refuse(orgId, params.id, `record ${params.phase.replace('-', ' ')}`);
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id: params.id }, include: caseInclude }));
  });

  /**
   * The pre-operative assessment, recorded or revised until sign in and fixed
   * after it: what the checklist was signed against is what stays on the case.
   */
  app.put('/theatre/cases/:id/pre-op', { preHandler: CHECKLIST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        asaGrade: z.number().int().min(1).max(6),
        mallampati: z.number().int().min(1).max(4),
        fastingSince: z.string().datetime({ offset: true }),
        allergies: z.string().trim().min(1).max(500),
        anticoagulants: z.boolean(),
        consentConfirmed: z.boolean(),
        notes: z.string().trim().max(2000).optional().nullable(),
      })
      .parse(request.body);
    const fastingSince = new Date(body.fastingSince);
    if (fastingSince.getTime() > Date.now() + 60_000) throw badRequest('Fasting cannot start in the future');
    const orgId = request.user.orgId;
    const who = actor(request);
    await prisma.$transaction(async (tx) => {
      // The case row is the lock: sign in takes it too, so the two cannot interleave.
      await tx.$queryRaw`SELECT id FROM "SurgeryCase" WHERE id = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      const c = await tx.surgeryCase.findFirst({ where: { id, organizationId: orgId }, select: { status: true, signInAt: true } });
      if (!c) throw notFound('Case');
      if (c.status !== 'scheduled' || c.signInAt) throw conflict('The pre-operative assessment is fixed once sign in is recorded');
      const data = { ...body, fastingSince, notes: body.notes ?? null, assessedById: who.id, assessedByName: who.name, assessedAt: new Date() };
      await tx.preOpAssessment.upsert({ where: { caseId: id }, create: { organizationId: orgId, caseId: id, ...data }, update: data });
    });
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });

  /** The anaesthetic record: from sign in until the case is completed. */
  app.put('/theatre/cases/:id/anaesthesia', { preHandler: CHECKLIST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const ml = z.number().int().min(0).max(50_000).optional().nullable();
    const body = z
      .object({
        technique: z.enum(['general', 'spinal', 'epidural', 'regional', 'local', 'sedation']),
        asaGrade: z.number().int().min(1).max(6),
        emergency: z.boolean().default(false),
        airway: z.string().trim().max(300).optional().nullable(),
        agents: z.string().trim().max(1000).optional().nullable(),
        fluidsMl: ml,
        bloodLossMl: ml,
        urineMl: ml,
        notes: z.string().trim().max(2000).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true, signInAt: true } });
    if (!c) throw notFound('Case');
    if (!(c.status === 'in_progress' || (c.status === 'scheduled' && c.signInAt))) throw conflict('The anaesthetic is recorded from sign in until the case is completed');
    const data = { ...body, airway: body.airway ?? null, agents: body.agents ?? null, fluidsMl: body.fluidsMl ?? null, bloodLossMl: body.bloodLossMl ?? null, urineMl: body.urineMl ?? null, notes: body.notes ?? null, recordedByName: actor(request).name };
    await prisma.anaesthesiaRecord.upsert({ where: { caseId: c.id }, create: { organizationId: orgId, caseId: c.id, ...data }, update: data });
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });

  /** One set of intraoperative readings, while the operation runs. */
  app.post('/theatre/cases/:id/anaesthesia/readings', { preHandler: CHECKLIST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        heartRate: z.number().int().min(10).max(300),
        systolicBp: z.number().int().min(30).max(300),
        diastolicBp: z.number().int().min(10).max(200),
        spo2: z.number().int().min(50).max(100),
        etco2: z.number().int().min(0).max(150).optional().nullable(),
        note: z.string().trim().max(300).optional().nullable(),
      })
      .parse(request.body);
    const record = await prisma.anaesthesiaRecord.findFirst({ where: { caseId: id, organizationId: request.user.orgId }, select: { id: true, case: { select: { status: true } } } });
    if (!record) {
      if (!(await prisma.surgeryCase.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } }))) throw notFound('Case');
      throw conflict('Record the anaesthetic before its readings');
    }
    if (record.case.status !== 'in_progress') throw conflict('Readings are taken while the operation runs');
    await prisma.anaesthesiaReading.create({ data: { recordId: record.id, ...body, etco2: body.etco2 ?? null, note: body.note ?? null, recordedByName: actor(request).name } });
    return reply.status(201).send(serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude })));
  });

  /** Stock used in the operation. Refused, not recorded, when the shelf is short. */
  app.post('/theatre/cases/:id/consumables', { preHandler: CHECKLIST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(10_000) }).parse(request.body);
    const orgId = request.user.orgId;
    const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true } });
    if (!c) throw notFound('Case');
    if (c.status !== 'in_progress') throw conflict('Stock is recorded against an operation while it runs');
    const who = actor(request);
    await prisma.$transaction(async (tx) => {
      const taken = await takeStockIn(tx, orgId, body.itemId, body.quantity, 'dispense', { refType: 'surgeryCase', refId: c.id, actorId: who.id, note: 'Used in theatre' });
      if (taken.shortfall > 0) throw conflict(`Only ${taken.taken} usable in stock`);
      const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: body.itemId }, select: { name: true } });
      await tx.surgeryConsumable.create({ data: { organizationId: orgId, caseId: c.id, itemId: body.itemId, itemName: item.name, quantity: body.quantity, recordedByName: who.name } });
    });
    return reply.status(201).send(serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude })));
  });

  /** An implant placed in the operation, while it runs. An expired implant is refused. */
  app.post('/theatre/cases/:id/implants', { preHandler: CHECKLIST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        name: z.string().trim().min(2).max(160),
        manufacturer: z.string().trim().min(2).max(120),
        lotNumber: z.string().trim().min(1).max(80),
        serialNumber: z.string().trim().max(80).optional().nullable(),
        expiresAt: z.string().datetime().optional().nullable(),
        site: z.string().trim().max(120).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true } });
    if (!c) throw notFound('Case');
    if (c.status !== 'in_progress') throw conflict('Implants are recorded against an operation while it runs');
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) throw conflict('This implant has expired');
    await prisma.surgeryImplant.create({
      data: { organizationId: orgId, caseId: c.id, name: body.name, manufacturer: body.manufacturer, lotNumber: body.lotNumber, serialNumber: body.serialNumber ?? null, expiresAt, site: body.site ?? null, recordedByName: actor(request).name },
    });
    return reply.status(201).send(serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude })));
  });

  // ---- Recovery room ---------------------------------------------------------

  const caseIn = async (orgId: string, id: string) => {
    const c = await prisma.surgeryCase.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true, recovery: { select: { id: true, dischargedAt: true } } } });
    if (!c) throw notFound('Case');
    return c;
  };

  /** The patient arrives in recovery from a completed operation, handed over by name. Once. */
  app.post('/theatre/cases/:id/recovery', { preHandler: CHECKLIST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ handedOverByName: z.string().trim().min(2).max(120), handoverNote: z.string().trim().min(3).max(2000) }).parse(request.body);
    const orgId = request.user.orgId;
    const c = await caseIn(orgId, id);
    if (c.status !== 'completed') throw conflict('A patient comes to recovery once the operation is complete');
    try {
      await prisma.recoveryRecord.create({ data: { organizationId: orgId, caseId: c.id, handedOverByName: body.handedOverByName, receivedByName: actor(request).name, handoverNote: body.handoverNote } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict('This patient has already been received in recovery');
      throw err;
    }
    return reply.status(201).send(serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude })));
  });

  /** A Modified Aldrete score while the patient is in recovery. */
  app.post('/theatre/cases/:id/recovery/scores', { preHandler: CHECKLIST }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const item = z.number().int().min(0).max(2);
    const body = z.object({ activity: item, respiration: item, circulation: item, consciousness: item, saturation: item, painScore: z.number().int().min(0).max(10).optional().nullable() }).parse(request.body);
    const c = await caseIn(request.user.orgId, id);
    if (!c.recovery) throw conflict('The patient has not been received in recovery');
    if (c.recovery.dischargedAt) throw conflict('The patient has left recovery');
    await prisma.recoveryScore.create({ data: { recoveryId: c.recovery.id, ...body, painScore: body.painScore ?? null, total: aldreteTotal(body), takenByName: actor(request).name } });
    return reply.status(201).send(serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude })));
  });

  /**
   * Discharge from recovery: to a ward or home only on a latest Modified
   * Aldrete of 9 or more; to critical care at any score. Once.
   */
  app.post('/theatre/cases/:id/recovery/discharge', { preHandler: CHECKLIST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ destination: z.enum(['ward', 'home', 'icu']), note: z.string().trim().max(1000).optional().nullable() }).parse(request.body);
    const c = await caseIn(request.user.orgId, id);
    if (!c.recovery) throw conflict('The patient has not been received in recovery');
    const latest = await prisma.recoveryScore.findFirst({ where: { recoveryId: c.recovery.id }, orderBy: { takenAt: 'desc' }, select: { total: true } });
    if (!mayLeaveRecovery(body.destination, latest?.total ?? null)) {
      throw conflict(latest ? `The latest Modified Aldrete is ${latest.total}; ${ALDRETE_DISCHARGE} or more to leave for a ward or home` : 'Score the patient before they leave recovery');
    }
    const moved = await prisma.recoveryRecord.updateMany({
      where: { id: c.recovery.id, dischargedAt: null },
      data: { dischargedAt: new Date(), dischargedByName: actor(request).name, destination: body.destination, dischargeNote: body.note ?? null },
    });
    if (moved.count !== 1) throw conflict('The patient has left recovery');
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });

  /** A recall: every implant of a lot (or a manufacturer's), with the patient who has it. */
  app.get('/theatre/implants', { preHandler: READ }, async (request) => {
    const q = z.object({ lot: z.string().trim().min(1).max(80).optional(), manufacturer: z.string().trim().min(2).max(120).optional() }).refine((x) => x.lot || x.manufacturer, 'Search by lot or manufacturer').parse(request.query);
    const rows = await prisma.surgeryImplant.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.lot && { lotNumber: { equals: q.lot, mode: 'insensitive' } }),
        ...(q.manufacturer && { manufacturer: { contains: q.manufacturer, mode: 'insensitive' } }),
      },
      include: { case: { select: { id: true, procedure: true, startedAt: true, patient: { select: { id: true, name: true, phone: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return {
      implants: rows.map((r) => ({
        id: r.id,
        name: r.name,
        manufacturer: r.manufacturer,
        lotNumber: r.lotNumber,
        serialNumber: r.serialNumber,
        implantedAt: r.createdAt.toISOString(),
        case: { id: r.case.id, procedure: r.case.procedure },
        patient: r.case.patient,
      })),
    };
  });

  /** The first incision: only after sign in and time out. */
  app.post('/theatre/cases/:id/start', { preHandler: CHECKLIST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const moved = await prisma.surgeryCase.updateMany({
      where: { id, organizationId: request.user.orgId, status: 'scheduled', signInAt: { not: null }, timeOutAt: { not: null } },
      data: { status: 'in_progress', startedAt: new Date() },
    });
    if (moved.count !== 1) await refuse(request.user.orgId, id, 'start');
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });

  /** The patient leaves the theatre: only after sign out. */
  app.post('/theatre/cases/:id/complete', { preHandler: CHECKLIST }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const moved = await prisma.surgeryCase.updateMany({
      where: { id, organizationId: request.user.orgId, status: 'in_progress', signOutAt: { not: null } },
      data: { status: 'completed', endedAt: new Date() },
    });
    if (moved.count !== 1) await refuse(request.user.orgId, id, 'complete');
    return serializeCase(await prisma.surgeryCase.findUniqueOrThrow({ where: { id }, include: caseInclude }));
  });
}
