import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireRole, requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/** Bangladesh EPI childhood schedule offsets from DOB (days). */
export const EPI_SCHEDULE: Array<{ vaccine: string; offsetDays: number }> = [
  { vaccine: 'BCG', offsetDays: 0 },
  { vaccine: 'OPV-0', offsetDays: 0 },
  { vaccine: 'Penta-1', offsetDays: 42 },
  { vaccine: 'OPV-1', offsetDays: 42 },
  { vaccine: 'PCV-1', offsetDays: 42 },
  { vaccine: 'Penta-2', offsetDays: 70 },
  { vaccine: 'OPV-2', offsetDays: 70 },
  { vaccine: 'PCV-2', offsetDays: 70 },
  { vaccine: 'Penta-3', offsetDays: 98 },
  { vaccine: 'OPV-3', offsetDays: 98 },
  { vaccine: 'PCV-3', offsetDays: 98 },
  { vaccine: 'IPV', offsetDays: 98 },
  { vaccine: 'MR-1', offsetDays: 274 },
  { vaccine: 'MR-2', offsetDays: 456 },
];

function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export async function vaccinationRoutes(app: FastifyInstance) {
  app.get('/me/vaccinations', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findFirst({
      where: { userId: request.user.sub },
      select: { patientId: true },
    });
    if (!profile?.patientId) return reply.code(404).send({ error: { message: 'Patient profile not found' } });

    const rows = await prisma.vaccinationRecord.findMany({
      where: { patientId: profile.patientId, organizationId: request.user.orgId },
      orderBy: { dueAt: 'asc' },
    });
    const now = Date.now();
    return {
      items: rows.map((r) => ({
        id: r.id,
        childName: r.childName,
        vaccine: r.vaccine,
        dueAt: r.dueAt.toISOString(),
        givenAt: r.givenAt?.toISOString() ?? null,
        note: r.note,
        status: r.givenAt ? 'done' : r.dueAt.getTime() < now ? 'overdue' : 'due',
      })),
    };
  });

  app.post('/me/vaccinations/schedule', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        childName: z.string().trim().min(1).max(80),
        childDob: z.string().min(4),
      })
      .parse(request.body);

    const profile = await prisma.patientProfile.findFirst({
      where: { userId: request.user.sub },
      select: { patientId: true },
    });
    if (!profile?.patientId) return reply.code(404).send({ error: { message: 'Patient profile not found' } });

    const dob = new Date(body.childDob);
    if (Number.isNaN(dob.getTime())) return reply.code(400).send({ error: { message: 'Invalid date of birth' } });

    const existing = await prisma.vaccinationRecord.count({
      where: {
        patientId: profile.patientId,
        organizationId: request.user.orgId,
        childName: body.childName,
      },
    });
    if (existing > 0) {
      return reply.code(409).send({ error: { message: 'Schedule already exists for this child — delete or mark doses first' } });
    }

    await prisma.vaccinationRecord.createMany({
      data: EPI_SCHEDULE.map((s) => ({
        organizationId: request.user.orgId,
        patientId: profile.patientId,
        childName: body.childName,
        childDob: dob,
        vaccine: s.vaccine,
        dueAt: addDays(dob, s.offsetDays),
      })),
    });

    return { ok: true, count: EPI_SCHEDULE.length };
  });

  app.get('/vaccinations', { preHandler: [requirePermission('vaccination:read'), requireActiveSubscription] }, async (request) => {
    const q = z
      .object({
        dueDays: z.coerce.number().int().min(1).max(90).optional(),
        overdueOnly: z.enum(['1', 'true']).optional(),
      })
      .parse(request.query);

    const now = new Date();
    const until = new Date(now);
    until.setDate(until.getDate() + (q.dueDays ?? 14));

    const rows = await prisma.vaccinationRecord.findMany({
      where: {
        organizationId: request.user.orgId,
        givenAt: null,
        dueAt: q.overdueOnly ? { lt: now } : { lte: until },
      },
      include: { patient: { select: { id: true, name: true, phone: true } } },
      orderBy: { dueAt: 'asc' },
      take: 200,
    });

    return {
      items: rows.map((r) => ({
        id: r.id,
        childName: r.childName,
        vaccine: r.vaccine,
        dueAt: r.dueAt.toISOString(),
        overdue: r.dueAt < now,
        patientId: r.patient.id,
        patientName: r.patient.name,
        patientPhone: r.patient.phone,
      })),
    };
  });

  app.patch('/vaccinations/:id', { preHandler: [requireRole('doctor', 'assistant', 'admin', 'patient'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        given: z.boolean().optional(),
        note: z.string().max(500).optional().nullable(),
      })
      .parse(request.body);

    let where: { id: string; organizationId: string; patientId?: string } = {
      id,
      organizationId: request.user.orgId,
    };
    if (request.user.role === 'patient') {
      const profile = await prisma.patientProfile.findFirst({
        where: { userId: request.user.sub },
        select: { patientId: true },
      });
      if (!profile?.patientId) return reply.code(404).send({ error: { message: 'Not found' } });
      where = { ...where, patientId: profile.patientId };
    }

    const existing = await prisma.vaccinationRecord.findFirst({ where });
    if (!existing) return reply.code(404).send({ error: { message: 'Record not found' } });

    const updated = await prisma.vaccinationRecord.update({
      where: { id },
      data: {
        ...(body.given === true ? { givenAt: new Date(), givenById: request.user.sub } : {}),
        ...(body.given === false ? { givenAt: null, givenById: null } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
    });

    return { id: updated.id, givenAt: updated.givenAt?.toISOString() ?? null };
  });
}
