import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { notifyUser } from '../services/push.js';
import { calloutEscalation } from '../services/escalations.js';

/**
 * Observation charts for admitted patients, scored with NEWS2, and the
 * critical-care board that ranks the ICU, CCU and HDU by that score.
 *
 * The score is the Royal College of Physicians' National Early Warning Score 2.
 * SpO2 is scored on scale 1 unless a clinician has put the admission on scale 2
 * (for patients with hypercapnic respiratory failure, whose target saturation
 * is 88-92%); each set records the scale it was scored on. A score supports a
 * clinician's judgement; it does not replace it.
 *
 * The same admissions carry a fluid balance chart (in and out, totalled over
 * a window), a ventilator chart and an infusion chart, all recorded only on a
 * current admission. A set that moves a patient up into the medium or high
 * response band raises an escalation: the admitting doctor and whoever is on
 * call for the ward at that moment are notified, and it stays open on the
 * board until a clinician answers it, once, with what they did.
 */

const CONSCIOUSNESS = ['A', 'C', 'V', 'P', 'U'] as const;
/** The critical-care ward kinds the board shows by default. */
const CRITICAL_CARE = ['icu', 'ccu', 'hdu'];
const DAY = 86_400_000;
const ROUTES = { in: ['oral', 'iv', 'blood', 'feed'], out: ['urine', 'drain', 'vomit', 'aspirate', 'stool', 'other'] } as const;
const MODES = ['VC-AC', 'PC-AC', 'SIMV', 'PSV', 'CPAP', 'BiPAP', 'HFNC'] as const;

export type ObservationSet = {
  respiratoryRate: number;
  spo2: number;
  onOxygen: boolean;
  systolicBp: number;
  heartRate: number;
  consciousness: (typeof CONSCIOUSNESS)[number];
  temperature: number;
};

/**
 * NEWS2: the total, and whether any single parameter scored 3.
 *
 * SpO2 is scored on scale 1 unless a clinician has put the patient on scale 2
 * (target saturation 88-92%, hypercapnic respiratory failure). On scale 2 a
 * saturation of 88-92 scores nothing, lower scores as it falls, and a
 * saturation ABOVE the target scores too -- but only on oxygen, where it means
 * too much is being given; on air it scores nothing.
 */
export function news2(o: ObservationSet, scale: 1 | 2 = 1) {
  const band = (v: number, bands: Array<[number, number]>) => bands.find(([upTo]) => v <= upTo)![1];
  const saturation =
    scale === 1
      ? band(o.spo2, [[91, 3], [93, 2], [95, 1], [Infinity, 0]])
      : o.spo2 <= 92 || !o.onOxygen
        ? band(o.spo2, [[83, 3], [85, 2], [87, 1], [Infinity, 0]])
        : band(o.spo2, [[94, 1], [96, 2], [Infinity, 3]]);
  const parts = [
    band(o.respiratoryRate, [[8, 3], [11, 1], [20, 0], [24, 2], [Infinity, 3]]),
    saturation,
    o.onOxygen ? 2 : 0,
    band(o.systolicBp, [[90, 3], [100, 2], [110, 1], [219, 0], [Infinity, 3]]),
    band(o.heartRate, [[40, 3], [50, 1], [90, 0], [110, 1], [130, 2], [Infinity, 3]]),
    o.consciousness === 'A' ? 0 : 3,
    // Temperatures are recorded to one decimal place; the bands are 35.0, 36.0, 38.0 and 39.0 inclusive.
    band(Math.round(o.temperature * 10) / 10, [[35, 3], [36, 1], [38, 0], [39, 1], [Infinity, 2]]),
  ];
  return { score: parts.reduce((a, b) => a + b, 0), redFlag: parts.some((p) => p === 3) };
}

/** The clinical response band. A single parameter scoring 3 lifts a low score to low-medium. */
export const riskBand = (score: number, redFlag: boolean) => (score >= 7 ? 'high' : score >= 5 ? 'medium' : redFlag ? 'low-medium' : 'low');
const RANK = { low: 0, 'low-medium': 1, medium: 2, high: 3 } as const;

const serialize = (o: { id: string; respiratoryRate: number; spo2: number; onOxygen: boolean; systolicBp: number; heartRate: number; consciousness: string; temperature: number; news2: number; spo2Scale: number; redFlag: boolean; recordedByName: string; recordedAt: Date }) => ({
  id: o.id,
  respiratoryRate: o.respiratoryRate,
  spo2: o.spo2,
  onOxygen: o.onOxygen,
  systolicBp: o.systolicBp,
  heartRate: o.heartRate,
  consciousness: o.consciousness,
  temperature: o.temperature,
  news2: o.news2,
  redFlag: o.redFlag,
  risk: riskBand(o.news2, o.redFlag),
  scale: o.spo2Scale,
  recordedByName: o.recordedByName,
  recordedAt: o.recordedAt.toISOString(),
});

export async function observationRoutes(app: FastifyInstance) {
  app.post('/admissions/:id/observations', { preHandler: [requirePermission('vitals:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        respiratoryRate: z.number().int().min(0).max(80),
        spo2: z.number().int().min(50).max(100),
        onOxygen: z.boolean(),
        systolicBp: z.number().int().min(30).max(300),
        heartRate: z.number().int().min(10).max(300),
        consciousness: z.enum(CONSCIOUSNESS),
        temperature: z.number().min(25).max(45),
      })
      .parse(request.body);
    const admission = await prisma.admission.findFirst({
      where: { id, organizationId: request.user.orgId },
      select: {
        id: true,
        patientId: true,
        status: true,
        spo2Scale: true,
        patient: { select: { name: true } },
        ward: { select: { name: true } },
        bed: { select: { label: true } },
        wardId: true,
        admittingDoctor: { select: { userId: true } },
        observations: { orderBy: { recordedAt: 'desc' }, take: 1, select: { news2: true, redFlag: true } },
      },
    });
    if (!admission) return reply.code(404).send({ error: { message: 'Admission not found' } });
    if (admission.status !== 'admitted') return reply.code(409).send({ error: { message: 'Observations are recorded on a current admission' } });
    const scale = admission.spo2Scale === 2 ? 2 : 1;
    const { score, redFlag } = news2(body, scale);
    const o = await prisma.observation.create({
      data: { organizationId: request.user.orgId, admissionId: admission.id, patientId: admission.patientId, ...body, news2: score, spo2Scale: scale, redFlag, recordedById: request.user.sub, recordedByName: request.user.name ?? 'Staff' },
    });
    // Escalate when this set moves the patient up into a band that calls for
    // urgent review (medium) or an emergency response (high), not on every set
    // that stays there.
    const risk = riskBand(score, redFlag);
    const before = admission.observations[0] ? riskBand(admission.observations[0].news2, admission.observations[0].redFlag) : 'low';
    const escalated = (risk === 'medium' || risk === 'high') && RANK[risk] > RANK[before];
    let notified = 0;
    let alertId: string | null = null;
    if (escalated) {
      // The admitting doctor and whoever is on call for the ward now, each told once.
      const now = new Date();
      const onCall = await prisma.wardOnCall.findMany({ where: { organizationId: request.user.orgId, wardId: admission.wardId, startsAt: { lte: now }, endsAt: { gt: now } }, select: { userId: true } });
      const recipients = [...new Set([admission.admittingDoctor?.userId, ...onCall.map((c) => c.userId)].filter((x): x is string => Boolean(x)))];
      const alert = await prisma.escalationAlert.create({
        data: { organizationId: request.user.orgId, admissionId: admission.id, observationId: o.id, news2: score, risk, notifiedUserIds: recipients },
      });
      alertId = alert.id;
      for (const userId of recipients) {
        await notifyUser(
          userId,
          'ward',
          `NEWS2 ${score} (${risk}) for ${admission.patient.name}, ${admission.ward.name} bed ${admission.bed.label}`,
          JSON.stringify({ admissionId: admission.id, observationId: o.id, alertId: alert.id }),
          '/app/critical-care',
        );
      }
      await calloutEscalation({ organizationId: request.user.orgId, alertId: alert.id, repeat: 0, risk, news2: score, ward: admission.ward.name, bed: admission.bed.label, userIds: recipients });
      notified = recipients.length;
    }
    return reply.status(201).send({ ...serialize(o), escalated, notified: notified > 0, notifiedCount: notified, alertId });
  });

  app.get('/admissions/:id/observations', { preHandler: [requirePermission('vitals:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const admission = await prisma.admission.findFirst({
      where: { id, organizationId: request.user.orgId },
      select: { id: true, status: true, patient: { select: { id: true, name: true } }, ward: { select: { name: true, kind: true } }, bed: { select: { label: true } } },
    });
    if (!admission) return reply.code(404).send({ error: { message: 'Admission not found' } });
    const rows = await prisma.observation.findMany({ where: { admissionId: admission.id }, orderBy: { recordedAt: 'desc' }, take: 200 });
    return { admission: { id: admission.id, status: admission.status, patient: admission.patient, ward: admission.ward.name, bed: admission.bed.label }, observations: rows.map(serialize) };
  });

  /** Everyone admitted to critical care (or every ward, with ?all=1), highest score first; the unobserved last. */
  app.get('/observations/board', { preHandler: [requirePermission('admission:read'), requirePermission('vitals:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ all: z.enum(['1', 'true']).optional() }).parse(request.query);
    const admissions = await prisma.admission.findMany({
      where: { organizationId: request.user.orgId, status: 'admitted', ...(q.all ? {} : { ward: { kind: { in: CRITICAL_CARE } } }) },
      select: {
        id: true,
        admittedAt: true,
        spo2Scale: true,
        patient: { select: { id: true, name: true, age: true, sex: true } },
        ward: { select: { name: true, kind: true } },
        bed: { select: { label: true } },
        observations: { orderBy: { recordedAt: 'desc' }, take: 1 },
        ventilation: { orderBy: { recordedAt: 'desc' }, take: 1, select: { mode: true, fio2: true, peep: true, recordedAt: true } },
        fluids: { where: { recordedAt: { gte: new Date(Date.now() - DAY) } }, select: { direction: true, volumeMl: true } },
        escalations: { where: { acknowledgedAt: null }, orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, news2: true, risk: true, createdAt: true } },
      },
    });
    const rows = admissions.map((a) => ({
      admissionId: a.id,
      patient: a.patient,
      ward: a.ward.name,
      wardKind: a.ward.kind,
      bed: a.bed.label,
      admittedAt: a.admittedAt.toISOString(),
      spo2Scale: a.spo2Scale,
      latest: a.observations[0] ? serialize(a.observations[0]) : null,
      ventilation: a.ventilation[0] ? { ...a.ventilation[0], recordedAt: a.ventilation[0].recordedAt.toISOString() } : null,
      fluidBalance24hMl: a.fluids.reduce((t, f) => t + (f.direction === 'in' ? f.volumeMl : -f.volumeMl), 0),
      openEscalation: a.escalations[0] ? { ...a.escalations[0], createdAt: a.escalations[0].createdAt.toISOString() } : null,
    }));
    rows.sort((x, y) => (y.latest?.news2 ?? -1) - (x.latest?.news2 ?? -1));
    return { patients: rows };
  });

  /** A current admission of this clinic, or the reason there is none. */
  /**
   * Put a current admission on SpO2 scale 2, or back on scale 1. A clinician's
   * decision (`encounter:create`): it changes how every later set is scored.
   * Sets already recorded keep the scale they were scored on.
   */
  app.put('/admissions/:id/spo2-scale', { preHandler: [requirePermission('encounter:create'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { scale } = z.object({ scale: z.union([z.literal(1), z.literal(2)]) }).parse(request.body);
    const moved = await prisma.admission.updateMany({ where: { id, organizationId: request.user.orgId, status: 'admitted' }, data: { spo2Scale: scale } });
    if (moved.count !== 1) {
      const a = await prisma.admission.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
      throw Object.assign(new Error(a ? 'The scale is set on a current admission' : 'Admission not found'), { statusCode: a ? 409 : 404 });
    }
    await prisma.auditLog.create({ data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Clinician', actorRole: request.user.role, action: 'admission.spo2_scale', target: id, detail: `scale ${scale}` } });
    return { admissionId: id, spo2Scale: scale };
  });

  // ---- Escalations and the on-call rota -------------------------------------

  /** Escalations, open ones by default, newest first. */
  app.get('/observations/escalations', { preHandler: [requirePermission('vitals:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ all: z.enum(['1', 'true']).optional() }).parse(request.query);
    const rows = await prisma.escalationAlert.findMany({
      where: { organizationId: request.user.orgId, ...(q.all ? {} : { acknowledgedAt: null }) },
      include: { admission: { select: { id: true, patient: { select: { id: true, name: true } }, ward: { select: { name: true } }, bed: { select: { label: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return {
      escalations: rows.map((r) => ({
        id: r.id,
        news2: r.news2,
        risk: r.risk,
        createdAt: r.createdAt.toISOString(),
        notifiedCount: r.notifiedUserIds.length,
        reminderCount: r.reminderCount,
        remindedAt: r.remindedAt?.toISOString() ?? null,
        acknowledgedAt: r.acknowledgedAt?.toISOString() ?? null,
        acknowledgedByName: r.acknowledgedByName,
        response: r.response,
        admissionId: r.admission.id,
        patient: r.admission.patient,
        ward: r.admission.ward.name,
        bed: r.admission.bed.label,
      })),
    };
  });

  /**
   * A clinician answers an escalation: what they did or will do. Once. Held to
   * `encounter:create`, the clinicians' key: nursing staff write notes too, but
   * the review an escalation asks for is a doctor's.
   */
  app.post('/observations/escalations/:id/acknowledge', { preHandler: [requirePermission('encounter:create'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { response } = z.object({ response: z.string().trim().min(3).max(1000) }).parse(request.body);
    const moved = await prisma.escalationAlert.updateMany({
      where: { id, organizationId: request.user.orgId, acknowledgedAt: null },
      data: { acknowledgedAt: new Date(), acknowledgedById: request.user.sub, acknowledgedByName: request.user.name ?? 'Clinician', response },
    });
    if (moved.count !== 1) {
      const a = await prisma.escalationAlert.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
      throw Object.assign(new Error(a ? 'This escalation has been answered' : 'Escalation not found'), { statusCode: a ? 409 : 404 });
    }
    const a = await prisma.escalationAlert.findUniqueOrThrow({ where: { id } });
    return { id: a.id, acknowledgedAt: a.acknowledgedAt!.toISOString(), acknowledgedByName: a.acknowledgedByName, response: a.response };
  });

  const wardIn = async (orgId: string, id: string) => {
    const w = await prisma.ward.findFirst({ where: { id, organizationId: orgId }, select: { id: true } });
    if (!w) throw Object.assign(new Error('Ward not found'), { statusCode: 404 });
    return w;
  };

  /** Who is on call for a ward from now on (and the last day). */
  app.get('/wards/:id/on-call', { preHandler: [requirePermission('ward:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const w = await wardIn(request.user.orgId, id);
    const rows = await prisma.wardOnCall.findMany({ where: { wardId: w.id, endsAt: { gte: new Date(Date.now() - DAY) } }, include: { user: { select: { id: true, name: true } } }, orderBy: { startsAt: 'asc' }, take: 200 });
    return { onCall: rows.map((r) => ({ id: r.id, user: r.user, startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString() })) };
  });

  /** Put a doctor of this clinic on call for a ward over a span of time. */
  app.post('/wards/:id/on-call', { preHandler: [requirePermission('ward:administer'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ userId: z.string().min(1), startsAt: z.string().datetime(), endsAt: z.string().datetime() }).parse(request.body);
    const orgId = request.user.orgId;
    const w = await wardIn(orgId, id);
    const doctor = await prisma.user.findFirst({ where: { id: body.userId, organizationId: orgId, role: 'doctor' }, select: { id: true } });
    if (!doctor) throw Object.assign(new Error("That is not one of this clinic's doctors"), { statusCode: 400 });
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (endsAt <= startsAt) throw Object.assign(new Error('The shift ends before it starts'), { statusCode: 400 });
    if (endsAt.getTime() - startsAt.getTime() > 7 * DAY) throw Object.assign(new Error('A shift on call is at most a week'), { statusCode: 400 });
    const row = await prisma.wardOnCall.create({ data: { organizationId: orgId, wardId: w.id, userId: doctor.id, startsAt, endsAt, createdById: request.user.sub }, include: { user: { select: { id: true, name: true } } } });
    return reply.status(201).send({ id: row.id, user: row.user, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() });
  });

  app.delete('/wards/:id/on-call/:entryId', { preHandler: [requirePermission('ward:administer'), requireActiveSubscription] }, async (request) => {
    const { id, entryId } = z.object({ id: z.string(), entryId: z.string() }).parse(request.params);
    const w = await wardIn(request.user.orgId, id);
    const gone = await prisma.wardOnCall.deleteMany({ where: { id: entryId, wardId: w.id, organizationId: request.user.orgId } });
    if (gone.count !== 1) throw Object.assign(new Error('On-call entry not found'), { statusCode: 404 });
    return { ok: true };
  });

  const current = async (orgId: string, id: string) => {
    const a = await prisma.admission.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true } });
    if (!a) throw Object.assign(new Error('Admission not found'), { statusCode: 404 });
    if (a.status !== 'admitted') throw Object.assign(new Error('Charts are recorded on a current admission'), { statusCode: 409 });
    return a;
  };

  app.post('/admissions/:id/fluids', { preHandler: [requirePermission('vitals:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ direction: z.enum(['in', 'out']), route: z.string(), volumeMl: z.number().int().min(1).max(10_000) })
      .refine((b) => (ROUTES[b.direction] as readonly string[]).includes(b.route), 'That route is not one of this direction')
      .parse(request.body);
    const a = await current(request.user.orgId, id);
    const e = await prisma.fluidEntry.create({ data: { organizationId: request.user.orgId, admissionId: a.id, ...body, recordedByName: request.user.name ?? 'Staff' } });
    return reply.status(201).send({ id: e.id, direction: e.direction, route: e.route, volumeMl: e.volumeMl, recordedAt: e.recordedAt.toISOString() });
  });

  /** The balance over the last `hours` (24 by default): in, out and the difference, with the entries. */
  app.get('/admissions/:id/fluids', { preHandler: [requirePermission('vitals:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { hours } = z.object({ hours: z.coerce.number().int().min(1).max(168).default(24) }).parse(request.query);
    const a = await prisma.admission.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
    if (!a) throw Object.assign(new Error('Admission not found'), { statusCode: 404 });
    const rows = await prisma.fluidEntry.findMany({ where: { admissionId: a.id, recordedAt: { gte: new Date(Date.now() - hours * 3_600_000) } }, orderBy: { recordedAt: 'desc' } });
    const total = (d: string) => rows.filter((r) => r.direction === d).reduce((t, r) => t + r.volumeMl, 0);
    return {
      hours,
      inMl: total('in'),
      outMl: total('out'),
      balanceMl: total('in') - total('out'),
      entries: rows.map((r) => ({ id: r.id, direction: r.direction, route: r.route, volumeMl: r.volumeMl, recordedByName: r.recordedByName, recordedAt: r.recordedAt.toISOString() })),
    };
  });

  app.post('/admissions/:id/ventilation', { preHandler: [requirePermission('vitals:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const opt = (max: number) => z.number().int().min(0).max(max).optional().nullable();
    const body = z
      .object({
        mode: z.enum(MODES),
        fio2: z.number().int().min(21).max(100),
        peep: opt(30),
        tidalVolumeMl: opt(2000),
        setRate: opt(80),
        pressureSupport: opt(60),
        peakPressure: opt(80),
        note: z.string().trim().max(300).optional().nullable(),
      })
      .parse(request.body);
    const a = await current(request.user.orgId, id);
    const v = await prisma.ventilatorSetting.create({
      data: {
        organizationId: request.user.orgId,
        admissionId: a.id,
        mode: body.mode,
        fio2: body.fio2,
        peep: body.peep ?? null,
        tidalVolumeMl: body.tidalVolumeMl ?? null,
        setRate: body.setRate ?? null,
        pressureSupport: body.pressureSupport ?? null,
        peakPressure: body.peakPressure ?? null,
        note: body.note ?? null,
        recordedByName: request.user.name ?? 'Staff',
      },
    });
    return reply.status(201).send({ id: v.id, mode: v.mode, fio2: v.fio2, recordedAt: v.recordedAt.toISOString() });
  });

  app.get('/admissions/:id/ventilation', { preHandler: [requirePermission('vitals:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const a = await prisma.admission.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
    if (!a) throw Object.assign(new Error('Admission not found'), { statusCode: 404 });
    const rows = await prisma.ventilatorSetting.findMany({ where: { admissionId: a.id }, orderBy: { recordedAt: 'desc' }, take: 200 });
    return {
      settings: rows.map((v) => ({
        id: v.id,
        mode: v.mode,
        fio2: v.fio2,
        peep: v.peep,
        tidalVolumeMl: v.tidalVolumeMl,
        setRate: v.setRate,
        pressureSupport: v.pressureSupport,
        peakPressure: v.peakPressure,
        note: v.note,
        recordedByName: v.recordedByName,
        recordedAt: v.recordedAt.toISOString(),
      })),
    };
  });

  const INFUSE = [requireAnyPermission('medication:administer_dose', 'vitals:create'), requireActiveSubscription];
  const infusionInclude = { rates: { orderBy: { changedAt: 'asc' } } } as const;
  const serializeInfusion = (i: { id: string; drug: string; concentration: string; startedAt: Date; startedByName: string; stoppedAt: Date | null; stoppedByName: string | null; notes: string | null; rates: Array<{ rateMlPerHour: number; changedAt: Date; changedByName: string }> }) => ({
    id: i.id,
    drug: i.drug,
    concentration: i.concentration,
    startedAt: i.startedAt.toISOString(),
    startedByName: i.startedByName,
    stoppedAt: i.stoppedAt?.toISOString() ?? null,
    stoppedByName: i.stoppedByName,
    notes: i.notes,
    rateMlPerHour: i.stoppedAt ? 0 : (i.rates[i.rates.length - 1]?.rateMlPerHour ?? 0),
    rates: i.rates.map((r) => ({ rateMlPerHour: r.rateMlPerHour, changedAt: r.changedAt.toISOString(), changedByName: r.changedByName })),
  });

  /** Start an infusion at a rate. */
  app.post('/admissions/:id/infusions', { preHandler: INFUSE }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        drug: z.string().trim().min(2).max(120),
        concentration: z.string().trim().min(1).max(120),
        rateMlPerHour: z.number().min(0).max(1000),
        notes: z.string().trim().max(500).optional().nullable(),
      })
      .parse(request.body);
    const a = await current(request.user.orgId, id);
    const who = request.user.name ?? 'Staff';
    const i = await prisma.infusion.create({
      data: { organizationId: request.user.orgId, admissionId: a.id, drug: body.drug, concentration: body.concentration, notes: body.notes ?? null, startedByName: who, rates: { create: [{ rateMlPerHour: body.rateMlPerHour, changedByName: who }] } },
      include: infusionInclude,
    });
    return reply.status(201).send(serializeInfusion(i));
  });

  /** Change the rate of a running infusion, or stop it. Nothing changes once it has stopped. */
  const runningInfusion = async (orgId: string, admissionId: string, infusionId: string) => {
    const i = await prisma.infusion.findFirst({ where: { id: infusionId, admissionId, organizationId: orgId }, select: { id: true, stoppedAt: true } });
    if (!i) throw Object.assign(new Error('Infusion not found'), { statusCode: 404 });
    if (i.stoppedAt) throw Object.assign(new Error('This infusion has stopped'), { statusCode: 409 });
    return i;
  };

  app.post('/admissions/:id/infusions/:infusionId/rate', { preHandler: INFUSE }, async (request) => {
    const { id, infusionId } = z.object({ id: z.string(), infusionId: z.string() }).parse(request.params);
    const { rateMlPerHour } = z.object({ rateMlPerHour: z.number().min(0).max(1000) }).parse(request.body);
    const i = await runningInfusion(request.user.orgId, id, infusionId);
    await prisma.infusionRate.create({ data: { infusionId: i.id, rateMlPerHour, changedByName: request.user.name ?? 'Staff' } });
    return serializeInfusion(await prisma.infusion.findUniqueOrThrow({ where: { id: i.id }, include: infusionInclude }));
  });

  app.post('/admissions/:id/infusions/:infusionId/stop', { preHandler: INFUSE }, async (request) => {
    const { id, infusionId } = z.object({ id: z.string(), infusionId: z.string() }).parse(request.params);
    const i = await runningInfusion(request.user.orgId, id, infusionId);
    // Stopped once: the conditional update loses to a stop that got there first.
    const stopped = await prisma.infusion.updateMany({ where: { id: i.id, stoppedAt: null }, data: { stoppedAt: new Date(), stoppedByName: request.user.name ?? 'Staff' } });
    if (stopped.count !== 1) throw Object.assign(new Error('This infusion has stopped'), { statusCode: 409 });
    return serializeInfusion(await prisma.infusion.findUniqueOrThrow({ where: { id: i.id }, include: infusionInclude }));
  });

  app.get('/admissions/:id/infusions', { preHandler: [requirePermission('vitals:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const a = await prisma.admission.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
    if (!a) throw Object.assign(new Error('Admission not found'), { statusCode: 404 });
    const rows = await prisma.infusion.findMany({ where: { admissionId: a.id }, include: infusionInclude, orderBy: { startedAt: 'desc' }, take: 100 });
    return { infusions: rows.map(serializeInfusion) };
  });
}
