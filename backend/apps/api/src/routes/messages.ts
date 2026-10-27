import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission, hasPermission } from '../plugins/permissions.js';
import { notifyUser } from '../services/push.js';

const messageSchema = z.object({ body: z.string().min(1).max(2000) });

async function assertPatientThreadAccess(
  request: FastifyRequest,
  patientId: string,
  needed: 'message:read' | 'message:reply',
) {
  if (request.user.role === 'patient') {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (profile?.patientId !== patientId) {
      throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    }
    return prisma.patient.findUniqueOrThrow({ where: { id: patientId } });
  }
  // The route itself can only carry requireAuth, because the branch above --
  // "or the patient this thread belongs to" -- is not expressible as a
  // permission and the patient preset holds nothing. Everyone else needs the
  // permission named here. Until this check existed, any signed-in staff member
  // could read and post into any patient's thread in the organisation,
  // a laboratory technician and the clinic owner included.
  if (!(await hasPermission(request, needed))) {
    throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
  }
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: request.user.orgId },
  });
  if (!patient) throw Object.assign(new Error('Patient not found'), { statusCode: 404 });
  return patient;
}

function mapMessage(m: {
  id: string;
  body: string;
  senderName: string;
  senderRole: string;
  createdAt: Date;
}) {
  return {
    id: m.id,
    body: m.body,
    senderName: m.senderName,
    senderRole: m.senderRole,
    at: m.createdAt.toISOString(),
    mine: false,
  };
}

export async function messageRoutes(app: FastifyInstance) {
  /** Inbox of patient threads for clinic staff (doctor / assistant / admin). */
  app.get('/messages/inbox', { preHandler: requirePermission('message:read') }, async (request) => {
    const rows = await prisma.directMessage.findMany({
      where: { organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      include: { patient: { select: { id: true, name: true, init: true, phone: true } } },
      take: 500,
    });
    const seen = new Set<string>();
    const threads: Array<{
      patientId: string;
      patientName: string;
      patientInit: string;
      patientPhone: string;
      lastMessage: string;
      lastAt: string;
      lastSenderRole: string;
      lastSenderName: string;
    }> = [];
    for (const m of rows) {
      if (seen.has(m.patientId)) continue;
      seen.add(m.patientId);
      threads.push({
        patientId: m.patientId,
        patientName: m.patient.name,
        patientInit: m.patient.init,
        patientPhone: m.patient.phone,
        lastMessage: m.body,
        lastAt: m.createdAt.toISOString(),
        lastSenderRole: m.senderRole,
        lastSenderName: m.senderName,
      });
      if (threads.length >= 50) break;
    }
    return threads;
  });

  app.get('/patients/:patientId/messages', { preHandler: requireAuth }, async (request) => {
    const { patientId } = request.params as { patientId: string };
    await assertPatientThreadAccess(request, patientId, 'message:read');

    const rows = await prisma.directMessage.findMany({
      where: { patientId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    return rows.map((m) => ({
      ...mapMessage(m),
      mine: m.senderUserId === request.user.sub,
    }));
  });

  app.post('/patients/:patientId/messages', { preHandler: requireAuth }, async (request) => {
    const { patientId } = request.params as { patientId: string };
    // Authorize before validating. With the body parsed first, an unauthorized
    // caller sending a malformed body got a validation error instead of a 403,
    // which also hid the guard from the per-role route check.
    const patient = await assertPatientThreadAccess(request, patientId, 'message:reply');
    const body = messageSchema.parse(request.body);

    const msg = await prisma.directMessage.create({
      data: {
        organizationId: patient.organizationId,
        patientId,
        senderUserId: request.user.sub,
        senderRole: request.user.role as never,
        senderName: request.user.name,
        body: body.body.trim(),
      },
    });

    if (request.user.role === 'patient') {
      const doctors = await prisma.user.findMany({
        where: { organizationId: patient.organizationId, role: 'doctor', active: true },
        take: 5,
      });
      for (const d of doctors) {
        await notifyUser(d.id, 'message', `Message from ${patient.name}`, body.body.trim().slice(0, 120));
      }
    } else {
      const profile = await prisma.patientProfile.findUnique({ where: { patientId } });
      if (profile) {
        await notifyUser(profile.userId, 'message', `Reply from ${request.user.name}`, body.body.trim().slice(0, 120));
      }
    }

    return { id: msg.id, at: msg.createdAt.toISOString() };
  });

  app.get('/me/messages', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];

    const rows = await prisma.directMessage.findMany({
      where: { patientId: profile.patientId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    return rows.map((m) => ({
      ...mapMessage(m),
      mine: m.senderUserId === request.user.sub,
    }));
  });

  app.post('/me/messages', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const body = messageSchema.parse(request.body);
    const patient = await prisma.patient.findUniqueOrThrow({ where: { id: profile.patientId } });

    const msg = await prisma.directMessage.create({
      data: {
        organizationId: patient.organizationId,
        patientId: profile.patientId,
        senderUserId: request.user.sub,
        senderRole: 'patient',
        senderName: request.user.name,
        body: body.body.trim(),
      },
    });

    const doctors = await prisma.user.findMany({
      where: { organizationId: patient.organizationId, role: 'doctor', active: true },
      take: 5,
    });
    for (const d of doctors) {
      await notifyUser(d.id, 'message', `Message from ${patient.name}`, body.body.trim().slice(0, 120));
    }

    return { id: msg.id, at: msg.createdAt.toISOString() };
  });
}
