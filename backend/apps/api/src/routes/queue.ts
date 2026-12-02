import type { FastifyInstance } from 'fastify';
import { checkInSchema, chamberActionSchema, queueDiagnosisSchema, queuePauseSchema } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { requireAuth } from '../plugins/auth-guard.js';
import { assertChamberInBranchScope } from '../lib/branch-scope.js';
import { assertChamberInOrg } from '../lib/chamber-scope.js';
import { requirePermission } from '../plugins/permissions.js';
import {
  broadcastQueue,
  callNext,
  checkInPatient,
  completeCurrent,
  getDailyQueueRegister,
  getQueuePayload,
  skipCurrent,
  updateQueueDiagnosis,
} from '../services/queue.js';

export async function queueRoutes(app: FastifyInstance) {
  app.get('/queue', { preHandler: requireAuth }, async (request) => {
    const { chamberId } = request.query as { chamberId: string };
    await assertChamberInOrg(request.user.orgId, chamberId);
    await assertChamberInBranchScope(request, chamberId);
    const payload = await getQueuePayload(chamberId);
    return payload.waiting;
  });

  app.get('/queue/state', { preHandler: requireAuth }, async (request, reply) => {
    const { chamberId } = request.query as { chamberId?: string };
    if (!chamberId?.trim()) {
      return reply.status(400).send({
        error: { code: 'VALIDATION', message: 'chamberId query param is required' },
      });
    }
    await assertChamberInOrg(request.user.orgId, chamberId);
    await assertChamberInBranchScope(request, chamberId);
    return getQueuePayload(chamberId.trim());
  });

  app.get('/queue/stats', { preHandler: requireAuth }, async (request) => {
    const { chamberId } = request.query as { chamberId: string };
    await assertChamberInOrg(request.user.orgId, chamberId);
    await assertChamberInBranchScope(request, chamberId);
    const payload = await getQueuePayload(chamberId);
    return {
      waiting: payload.waiting.length,
      inConsultation: payload.current ? 1 : 0,
      paused: payload.paused,
    };
  });

  /** Every day's patient serial log for a chamber (defaults to today in clinic TZ). */
  app.get('/queue/daily', { preHandler: requireAuth }, async (request, reply) => {
    const { chamberId, date } = request.query as { chamberId?: string; date?: string };
    if (!chamberId?.trim()) {
      return reply.status(400).send({
        error: { code: 'VALIDATION', message: 'chamberId query param is required' },
      });
    }
    await assertChamberInOrg(request.user.orgId, chamberId);
    await assertChamberInBranchScope(request, chamberId);
    return getDailyQueueRegister(chamberId.trim(), date);
  });

  app.post('/queue/check-in', { preHandler: requirePermission('queue:checkin') }, async (request) => {
    const body = checkInSchema.parse(request.body);
    await assertChamberInOrg(request.user.orgId, body.chamberId);
    await assertChamberInBranchScope(request, body.chamberId);
    return checkInPatient(request.user.orgId, body.chamberId, body.patientId, {
      vitals: body.vitals,
      initialDiagnosis: body.initialDiagnosis,
    });
  });

  app.patch('/queue/entries/:id/diagnosis', { preHandler: requirePermission('queue:checkin') }, async (request) => {
    const { id } = request.params as { id: string };
    const body = queueDiagnosisSchema.parse(request.body);
    return updateQueueDiagnosis(request.user.orgId, id, body.initialDiagnosis);
  });

  app.post('/queue/call-next', { preHandler: requirePermission('queue:update') }, async (request) => {
    const body = chamberActionSchema.parse(request.body);
    await assertChamberInOrg(request.user.orgId, body.chamberId);
    await assertChamberInBranchScope(request, body.chamberId);
    const entry = await callNext(body.chamberId);
    if (!entry) return { ok: false };
    return {
      id: entry.id,
      token: entry.token,
      name: entry.patient.name,
      meta: entry.meta,
      status: 'in-progress',
    };
  });

  app.post('/queue/complete', { preHandler: requirePermission('queue:update') }, async (request) => {
    const body = chamberActionSchema.parse(request.body);
    await assertChamberInOrg(request.user.orgId, body.chamberId);
    await assertChamberInBranchScope(request, body.chamberId);
    await completeCurrent(body.chamberId);
    return { ok: true };
  });

  app.post('/queue/skip', { preHandler: requirePermission('queue:update') }, async (request) => {
    const body = chamberActionSchema.parse(request.body);
    await assertChamberInOrg(request.user.orgId, body.chamberId);
    await assertChamberInBranchScope(request, body.chamberId);
    await skipCurrent(body.chamberId);
    return { ok: true };
  });

  app.post('/queue/pause', { preHandler: requirePermission('queue:pause') }, async (request, reply) => {
    // This was the one route in the file reading request.body through an
    // unchecked cast. An empty or malformed body left chamberId undefined,
    // Prisma threw, and the caller got a 500 where every sibling route returns
    // a 400 — found by probing it with {} during the permission migration.
    const body = queuePauseSchema.parse(request.body);
    await assertChamberInOrg(request.user.orgId, body.chamberId);
    await assertChamberInBranchScope(request, body.chamberId);
    const state = await prisma.queueState.findUnique({ where: { chamberId: body.chamberId } });
    if (!state) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No queue for that chamber.' } });
    }
    await prisma.queueState.update({ where: { chamberId: body.chamberId }, data: { paused: body.paused } });
    await broadcastQueue(body.chamberId);
    return { ok: true };
  });
}
