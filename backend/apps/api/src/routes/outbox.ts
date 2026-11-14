import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { flushOutbox } from '../services/outbox.js';

/**
 * What the clinic's notifications did: queued, sent, or parked after five
 * failures with the provider's last answer. Whoever runs the clinic's
 * integrations (integration:administer) sees its own rows -- never another
 * clinic's or the platform's -- and may put a parked one back to be tried.
 * A recipient is shown masked: this is a delivery log, not a contact list.
 */
const ADMINISTER = [requirePermission('integration:administer'), requireActiveSubscription];
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

const mask = (channel: string, recipient: string) => {
  if (channel === 'push') return 'app user';
  if (recipient.includes('@')) return recipient.replace(/^(.).*(@.*)$/, '$1•••$2');
  return recipient.length > 4 ? `•••${recipient.slice(-4)}` : '•••';
};

export async function outboxRoutes(app: FastifyInstance) {
  app.get('/notifications/outbox', { preHandler: ADMINISTER }, async (request) => {
    const q = z.object({ status: z.enum(['pending', 'sent', 'parked']).optional() }).parse(request.query);
    const orgId = request.user.orgId;
    const [rows, counts] = await Promise.all([
      prisma.notificationOutbox.findMany({ where: { organizationId: orgId, ...(q.status && { status: q.status }) }, orderBy: { createdAt: 'desc' }, take: 200 }),
      prisma.notificationOutbox.groupBy({ by: ['status'], where: { organizationId: orgId }, _count: { _all: true } }),
    ]);
    return {
      counts: Object.fromEntries(['pending', 'sent', 'parked'].map((s) => [s, counts.find((c) => c.status === s)?._count._all ?? 0])),
      messages: rows.map((r) => ({
        id: r.id,
        channel: r.channel,
        recipient: mask(r.channel, r.recipient),
        // The kind of event, not its identifiers: "rx-sms", "appt-reminder", "escalation".
        kind: r.eventKey.split(':')[0],
        subject: r.subject,
        status: r.status,
        attempts: r.attempts,
        nextAttemptAt: r.status === 'pending' ? r.nextAttemptAt.toISOString() : null,
        sentAt: r.sentAt?.toISOString() ?? null,
        outcome: r.outcome,
        lastError: r.lastError,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  /** Put a parked message back and try it now. */
  app.post('/notifications/outbox/:id/retry', { preHandler: ADMINISTER }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const row = await prisma.notificationOutbox.findFirst({ where: { id, organizationId: orgId }, select: { eventKey: true } });
    if (!row) throw fail(404, 'Message not found');
    const moved = await prisma.notificationOutbox.updateMany({ where: { id, organizationId: orgId, status: 'parked' }, data: { status: 'pending', attempts: 0, nextAttemptAt: new Date() } });
    if (moved.count !== 1) throw fail(409, 'Only a parked message is retried');
    const r = await flushOutbox([row.eventKey]);
    return { status: r[row.eventKey] };
  });
}
