import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

const intakeSchema = z.object({
  appointmentId: z.string().optional(),
  chiefComplaint: z.string().trim().min(1).max(300),
  symptoms: z.string().trim().max(2000).optional(),
  durationDays: z.number().int().min(0).max(3650).optional(),
  severity: z.number().int().min(1).max(10).optional(),
  currentMeds: z.string().trim().max(1000).optional(),
  allergies: z.string().trim().max(1000).optional(),
});

function serialize(f: {
  id: string;
  chiefComplaint: string;
  symptoms: string | null;
  durationDays: number | null;
  severity: number | null;
  currentMeds: string | null;
  allergies: string | null;
  status: string;
  createdAt: Date;
}) {
  return {
    id: f.id,
    chiefComplaint: f.chiefComplaint,
    symptoms: f.symptoms,
    durationDays: f.durationDays,
    severity: f.severity,
    currentMeds: f.currentMeds,
    allergies: f.allergies,
    status: f.status,
    createdAt: f.createdAt.toISOString(),
  };
}

export async function intakeRoutes(app: FastifyInstance) {
  /** Patient submits a pre-visit intake form. */
  app.post('/me/intake', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = intakeSchema.parse(request.body);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    const form = await prisma.intakeForm.create({
      data: {
        organizationId: request.user.orgId,
        patientId: profile.patientId,
        appointmentId: body.appointmentId,
        chiefComplaint: body.chiefComplaint,
        symptoms: body.symptoms,
        durationDays: body.durationDays,
        severity: body.severity,
        currentMeds: body.currentMeds,
        allergies: body.allergies,
      },
    });
    return reply.status(201).send(serialize(form));
  });

  /** Patient sees their own submitted intake forms (most recent first). */
  app.get('/me/intake', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const forms = await prisma.intakeForm.findMany({
      where: { patientId: profile.patientId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return forms.map(serialize);
  });

  /** Clinic staff view a patient's intake forms (org-scoped). */
  app.get('/patients/:patientId/intake', { preHandler: requirePermission('intake:read') }, async (request, reply) => {
    const { patientId } = request.params as { patientId: string };
    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: request.user.orgId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    const forms = await prisma.intakeForm.findMany({
      where: { patientId, organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return forms.map(serialize);
  });

  /** Doctor/assistant marks an intake form as reviewed. */
  app.patch('/patients/:patientId/intake/:id/reviewed', { preHandler: requirePermission('intake:review') }, async (request, reply) => {
    const { patientId, id } = request.params as { patientId: string; id: string };
    const existing = await prisma.intakeForm.findFirst({ where: { id, patientId, organizationId: request.user.orgId } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Intake form not found' } });
    const updated = await prisma.intakeForm.update({ where: { id }, data: { status: 'reviewed' } });
    return serialize(updated);
  });
}
