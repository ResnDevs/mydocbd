import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { referralLetterHtml } from '../lib/referral-html.js';

const referralSchema = z.object({
  toSpecialist: z.string().min(2),
  toFacility: z.string().optional(),
  reason: z.string().min(2),
  notes: z.string().optional(),
  urgency: z.enum(['routine', 'urgent', 'emergency']).default('routine'),
});

const consentSchema = z.object({
  consentType: z.string().min(2),
  version: z.string().default('v1'),
  agreed: z.boolean(),
});

const clinicalGuard = [requireAuth, requireRole('doctor', 'admin')];

async function assertPatient(orgId: string, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: orgId } });
  if (!patient) throw Object.assign(new Error('Patient not found'), { statusCode: 404 });
  return patient;
}

export async function clinicalDocsRoutes(app: FastifyInstance) {
  app.get('/patients/:id/referrals', { preHandler: clinicalGuard }, async (request) => {
    const { id } = request.params as { id: string };
    await assertPatient(request.user.orgId, id);
    const rows = await prisma.referralLetter.findMany({
      where: { patientId: id, organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      toSpecialist: r.toSpecialist,
      toFacility: r.toFacility,
      reason: r.reason,
      notes: r.notes,
      urgency: r.urgency,
      doctorName: r.doctorName,
      createdAt: r.createdAt.toISOString(),
    }));
  });

  app.post('/patients/:id/referrals', { preHandler: clinicalGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await assertPatient(request.user.orgId, id);
    const body = referralSchema.parse(request.body);
    const doctor = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const row = await prisma.referralLetter.create({
      data: {
        organizationId: request.user.orgId,
        patientId: id,
        doctorId: request.user.sub,
        doctorName: doctor?.name ?? 'Doctor',
        toSpecialist: body.toSpecialist,
        toFacility: body.toFacility,
        reason: body.reason,
        notes: body.notes,
        urgency: body.urgency,
      },
    });
    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: doctor?.name ?? 'Doctor',
        actorRole: request.user.role,
        action: 'referral.created',
        target: id,
        detail: body.toSpecialist,
      },
    });
    await prisma.historyEvent.create({
      data: {
        patientId: id,
        type: 'referral',
        cat: 'clinical',
        eventDate: new Date(),
        doc: doctor?.name ?? 'Doctor',
        summary: `Referral to ${body.toSpecialist}`,
        payload: { referralId: row.id, urgency: body.urgency },
      },
    });
    return reply.status(201).send({ id: row.id });
  });

  app.get('/patients/:id/referrals/:referralId/receipt', { preHandler: clinicalGuard }, async (request, reply) => {
    const { id, referralId } = request.params as { id: string; referralId: string };
    const patient = await assertPatient(request.user.orgId, id);
    const referral = await prisma.referralLetter.findFirst({
      where: { id: referralId, patientId: id, organizationId: request.user.orgId },
    });
    if (!referral) throw Object.assign(new Error('Referral not found'), { statusCode: 404 });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const html = referralLetterHtml({
      patientName: patient.name,
      patientId: patient.id,
      patientAge: patient.age,
      patientSex: patient.sex,
      doctorName: referral.doctorName,
      orgName: org?.name ?? 'Clinic',
      toSpecialist: referral.toSpecialist,
      toFacility: referral.toFacility,
      reason: referral.reason,
      notes: referral.notes,
      urgency: referral.urgency,
      date: referral.createdAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    });
    reply.type('text/html').send(html);
  });

  app.get('/patients/:id/consents', { preHandler: clinicalGuard }, async (request) => {
    const { id } = request.params as { id: string };
    await assertPatient(request.user.orgId, id);
    const rows = await prisma.consentLog.findMany({
      where: { patientId: id, organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((c) => ({
      id: c.id,
      consentType: c.consentType,
      version: c.version,
      agreed: c.agreed,
      recordedByName: c.recordedByName,
      createdAt: c.createdAt.toISOString(),
    }));
  });

  app.post('/patients/:id/consents', { preHandler: clinicalGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertPatient(request.user.orgId, id);
    const body = consentSchema.parse(request.body);
    const doctor = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const row = await prisma.consentLog.create({
      data: {
        organizationId: request.user.orgId,
        patientId: id,
        consentType: body.consentType,
        version: body.version,
        agreed: body.agreed,
        ip: request.ip,
        userAgent: request.headers['user-agent']?.slice(0, 200),
        recordedById: request.user.sub,
        recordedByName: doctor?.name ?? request.user.role,
      },
    });
    return reply.status(201).send({ id: row.id });
  });
}
