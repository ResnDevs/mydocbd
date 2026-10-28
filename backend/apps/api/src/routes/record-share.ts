import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import {
  createPatientRecordShare,
  importSharedRecord,
  lookupRecordShareByCode,
  revokePatientRecordShare,
} from '../services/record-share.js';

const SHARE_RATE_LIMIT = { rateLimit: { max: 20, timeWindow: '1 hour' } };

export async function recordShareRoutes(app: FastifyInstance) {
  app.get('/patients/:id/record-shares', { preHandler: requirePermission('recordshare:read') }, async (request) => {
    const { id } = request.params as { id: string };
    const rows = await prisma.patientRecordShare.findMany({
      where: { sourcePatientId: id, sourceOrgId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      shareCode: r.shareCode,
      expiresAt: r.expiresAt.toISOString(),
      revokedAt: r.revokedAt?.toISOString() ?? null,
      accessedAt: r.accessedAt?.toISOString() ?? null,
      accessedByName: r.accessedByName,
      createdAt: r.createdAt.toISOString(),
      active: !r.revokedAt && r.expiresAt > new Date(),
    }));
  });

  app.post('/patients/:id/record-shares', { preHandler: requirePermission('recordshare:create') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ daysValid: z.number().min(1).max(30).default(7) }).parse(request.body ?? {});
    const doctor = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const row = await createPatientRecordShare({
      patientId: id,
      orgId: request.user.orgId,
      userId: request.user.sub,
      userName: doctor?.name ?? 'Doctor',
      // Was hardcoded to 'doctor'. An administrator, and now any role granted
      // recordshare:create, issues shares too, and the audit row said doctor.
      userRole: request.user.role,
      daysValid: body.daysValid,
    });
    return reply.status(201).send({
      id: row.id,
      shareCode: row.shareCode,
      expiresAt: row.expiresAt.toISOString(),
    });
  });

  app.delete('/patients/:id/record-shares/:shareId', { preHandler: requirePermission('recordshare:revoke') }, async (request) => {
    const { id, shareId } = request.params as { id: string; shareId: string };
    const actor = await prisma.user.findUnique({ where: { id: request.user.sub } });
    return revokePatientRecordShare(id, request.user.orgId, shareId, {
      userId: request.user.sub,
      userName: actor?.name ?? request.user.name,
      userRole: request.user.role,
    });
  });

  // Twenty an hour per address: a clinic looks up a handful of codes a day, and
  // anything beyond that is someone enumerating them. The global limit alone
  // allowed 200 a minute.
  app.get('/record-shares/lookup', { preHandler: requirePermission('recordshare:lookup'), config: SHARE_RATE_LIMIT }, async (request) => {
    const { code } = request.query as { code?: string };
    if (!code?.trim()) throw Object.assign(new Error('Share code required'), { statusCode: 400 });
    const viewer = await prisma.user.findUnique({ where: { id: request.user.sub }, select: { name: true } });
    const { share, snapshot } = await lookupRecordShareByCode(code, {
      userId: request.user.sub,
      userName: viewer?.name ?? request.user.name,
      userRole: request.user.role,
      orgId: request.user.orgId,
      action: 'looked_up',
    });
    return {
      shareCode: share.shareCode,
      expiresAt: share.expiresAt.toISOString(),
      snapshot,
    };
  });

  app.get('/me/record-shares', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];
    const rows = await prisma.patientRecordShare.findMany({
      where: { sourcePatientId: profile.patientId, sourceOrgId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      shareCode: r.shareCode,
      expiresAt: r.expiresAt.toISOString(),
      revokedAt: r.revokedAt?.toISOString() ?? null,
      active: !r.revokedAt && r.expiresAt > new Date(),
      createdAt: r.createdAt.toISOString(),
    }));
  });

  app.post('/me/record-shares', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const body = z.object({ daysValid: z.number().min(1).max(30).default(7) }).parse(request.body ?? {});
    const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const row = await createPatientRecordShare({
      patientId: profile.patientId,
      orgId: request.user.orgId,
      userId: request.user.sub,
      userName: user?.name ?? 'Patient',
      userRole: request.user.role,
      daysValid: body.daysValid,
    });
    return reply.status(201).send({
      id: row.id,
      shareCode: row.shareCode,
      expiresAt: row.expiresAt.toISOString(),
    });
  });

  app.delete('/me/record-shares/:shareId', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const { shareId } = request.params as { shareId: string };
    const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
    return revokePatientRecordShare(profile.patientId, request.user.orgId, shareId, {
      userId: request.user.sub,
      userName: user?.name ?? request.user.name,
      userRole: request.user.role,
    });
  });

  app.post('/record-shares/import', { preHandler: requirePermission('recordshare:import'), config: SHARE_RATE_LIMIT }, async (request) => {
    const body = z.object({ code: z.string().min(4) }).parse(request.body);
    const doctor = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const result = await importSharedRecord({
      code: body.code,
      targetOrgId: request.user.orgId,
      userId: request.user.sub,
      userName: doctor?.name ?? 'Doctor',
      userRole: request.user.role,
    });
    return {
      ok: true,
      patientId: result.patientId,
      created: result.created,
      sourceOrgName: result.snapshot.sourceOrgName,
    };
  });
}
