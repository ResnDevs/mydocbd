import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/**
 * Observation charts for admitted patients, scored with NEWS2, and the
 * critical-care board that ranks the ICU, CCU and HDU by that score.
 *
 * The score is the Royal College of Physicians' National Early Warning Score 2,
 * SpO2 scale 1. Scale 2 (for patients with hypercapnic respiratory failure,
 * whose target saturation is lower) is not implemented: those patients score
 * too high here, and the chart says which scale it used. A score supports a
 * clinician's judgement; it does not replace it.
 */

const CONSCIOUSNESS = ['A', 'C', 'V', 'P', 'U'] as const;
/** The critical-care ward kinds the board shows by default. */
const CRITICAL_CARE = ['icu', 'ccu', 'hdu'];

export type ObservationSet = {
  respiratoryRate: number;
  spo2: number;
  onOxygen: boolean;
  systolicBp: number;
  heartRate: number;
  consciousness: (typeof CONSCIOUSNESS)[number];
  temperature: number;
};

/** NEWS2 (scale 1): the total, and whether any single parameter scored 3. */
export function news2(o: ObservationSet) {
  const band = (v: number, bands: Array<[number, number]>) => bands.find(([upTo]) => v <= upTo)![1];
  const parts = [
    band(o.respiratoryRate, [[8, 3], [11, 1], [20, 0], [24, 2], [Infinity, 3]]),
    band(o.spo2, [[91, 3], [93, 2], [95, 1], [Infinity, 0]]),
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

const serialize = (o: { id: string; respiratoryRate: number; spo2: number; onOxygen: boolean; systolicBp: number; heartRate: number; consciousness: string; temperature: number; news2: number; redFlag: boolean; recordedByName: string; recordedAt: Date }) => ({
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
  scale: 1,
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
    const admission = await prisma.admission.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, patientId: true, status: true } });
    if (!admission) return reply.code(404).send({ error: { message: 'Admission not found' } });
    if (admission.status !== 'admitted') return reply.code(409).send({ error: { message: 'Observations are recorded on a current admission' } });
    const { score, redFlag } = news2(body);
    const o = await prisma.observation.create({
      data: { organizationId: request.user.orgId, admissionId: admission.id, patientId: admission.patientId, ...body, news2: score, redFlag, recordedById: request.user.sub, recordedByName: request.user.name ?? 'Staff' },
    });
    return reply.status(201).send(serialize(o));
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
        patient: { select: { id: true, name: true, age: true, sex: true } },
        ward: { select: { name: true, kind: true } },
        bed: { select: { label: true } },
        observations: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });
    const rows = admissions.map((a) => ({
      admissionId: a.id,
      patient: a.patient,
      ward: a.ward.name,
      wardKind: a.ward.kind,
      bed: a.bed.label,
      admittedAt: a.admittedAt.toISOString(),
      latest: a.observations[0] ? serialize(a.observations[0]) : null,
    }));
    rows.sort((x, y) => (y.latest?.news2 ?? -1) - (x.latest?.news2 ?? -1));
    return { patients: rows };
  });
}
