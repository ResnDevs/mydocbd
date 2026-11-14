import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';

/**
 * Incidents: something that went wrong, or nearly did.
 *
 * Reported by whoever may (incident:create): what happened, when, where, and
 * the patient or equipment involved. Reviewed once (incident:review), never
 * by the reporter, who records the harm found and what was learned and done.
 * Reporters see their own; reviewers see every incident. A blood transfusion
 * reaction raises one by itself (raiseTransfusionIncident, called from the
 * blood bank), so a reaction is never only a field on a transfusion.
 */

const KINDS = ['clinical', 'medication', 'fall', 'transfusion', 'equipment', 'infection', 'security', 'other'] as const;
const HARM = ['none', 'minor', 'moderate', 'severe', 'death'] as const;
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

const include = { patient: { select: { id: true, name: true } }, equipment: { select: { id: true, name: true } } } as const;
type Row = Prisma.IncidentGetPayload<{ include: typeof include }>;
const serialize = (i: Row) => ({
  id: i.id,
  number: i.seq,
  kind: i.kind,
  occurredAt: i.occurredAt.toISOString(),
  location: i.location,
  narrative: i.narrative,
  patient: i.patient,
  equipment: i.equipment,
  fromTransfusion: Boolean(i.transfusionId),
  reportedByName: i.reportedByName,
  status: i.status,
  harm: i.harm,
  findings: i.findings,
  actions: i.actions,
  reviewedByName: i.reviewedByName,
  reviewedAt: i.reviewedAt?.toISOString() ?? null,
  createdAt: i.createdAt.toISOString(),
});

/**
 * The incident a transfusion reaction raises: once per transfusion (the
 * transfusion id is unique on Incident), in the caller's transaction so the
 * reaction and its incident are recorded together or not at all.
 */
export async function raiseTransfusionIncident(
  tx: Prisma.TransactionClient,
  t: { id: string; organizationId: string; reaction: string; reactionNotes: string | null; startedAt: Date; patientId: string; unitNo: string; recordedById: string; recordedByName: string },
) {
  if (t.reaction === 'none') return;
  const exists = await tx.incident.findUnique({ where: { transfusionId: t.id }, select: { id: true } });
  if (exists) return;
  await tx.incident.create({
    data: {
      organizationId: t.organizationId,
      kind: 'transfusion',
      occurredAt: t.startedAt,
      location: 'Transfusion',
      narrative: `Transfusion reaction (${t.reaction}) to unit ${t.unitNo}: ${t.reactionNotes ?? 'no description'}`.slice(0, 4000),
      patientId: t.patientId,
      transfusionId: t.id,
      reportedById: t.recordedById,
      reportedByName: t.recordedByName,
    },
  });
}

export async function incidentRoutes(app: FastifyInstance) {
  /** Reviewers see every incident; a reporter, their own. */
  app.get('/incidents', { preHandler: [requireAnyPermission('incident:review', 'incident:create'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ status: z.enum(['open', 'reviewed']).optional(), kind: z.enum(KINDS).optional() }).parse(request.query);
    const { hasPermission } = await import('../plugins/permissions.js');
    const reviewer = await hasPermission(request, 'incident:review');
    const rows = await prisma.incident.findMany({
      where: { organizationId: request.user.orgId, ...(reviewer ? {} : { reportedById: request.user.sub }), ...(q.status && { status: q.status }), ...(q.kind && { kind: q.kind }) },
      include,
      orderBy: { occurredAt: 'desc' },
      take: 300,
    });
    return { reviewer, incidents: rows.map(serialize) };
  });

  app.post('/incidents', { preHandler: [requirePermission('incident:create'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        kind: z.enum(KINDS),
        occurredAt: z.string().datetime(),
        location: z.string().trim().min(2).max(120),
        narrative: z.string().trim().min(10).max(4000),
        patientId: z.string().min(1).optional().nullable(),
        equipmentId: z.string().min(1).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const occurredAt = new Date(body.occurredAt);
    if (occurredAt.getTime() > Date.now() + 5 * 60_000) throw fail(400, 'An incident has already happened');
    // Both come from the body: this clinic's, or nothing.
    if (body.patientId && !(await prisma.patient.findFirst({ where: { id: body.patientId, organizationId: orgId }, select: { id: true } }))) throw fail(404, 'Patient not found');
    if (body.equipmentId && !(await prisma.equipment.findFirst({ where: { id: body.equipmentId, organizationId: orgId }, select: { id: true } }))) throw fail(404, 'Equipment not found');
    const who = actor(request);
    const created = await prisma.incident.create({
      data: { organizationId: orgId, kind: body.kind, occurredAt, location: body.location, narrative: body.narrative, patientId: body.patientId ?? null, equipmentId: body.equipmentId ?? null, reportedById: who.id, reportedByName: who.name },
      include,
    });
    return reply.status(201).send(serialize(created));
  });

  /** The review: once, never by the reporter. */
  app.post('/incidents/:id/review', { preHandler: [requirePermission('incident:review'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ harm: z.enum(HARM), findings: z.string().trim().min(10).max(4000), actions: z.string().trim().min(3).max(4000) }).parse(request.body);
    const orgId = request.user.orgId;
    const found = await prisma.incident.findFirst({ where: { id, organizationId: orgId }, select: { reportedById: true } });
    if (!found) throw fail(404, 'Incident not found');
    if (found.reportedById === request.user.sub) throw fail(403, 'You reported this; someone else must review it');
    const who = actor(request);
    const moved = await prisma.incident.updateMany({
      where: { id, organizationId: orgId, status: 'open' },
      data: { status: 'reviewed', harm: body.harm, findings: body.findings, actions: body.actions, reviewedById: who.id, reviewedByName: who.name, reviewedAt: new Date() },
    });
    if (moved.count !== 1) throw fail(409, 'This incident was already reviewed');
    return serialize(await prisma.incident.findUniqueOrThrow({ where: { id }, include }));
  });
}
