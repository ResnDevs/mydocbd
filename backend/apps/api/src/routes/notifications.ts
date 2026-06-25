import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { requireAuth } from '../plugins/auth-guard.js';

export async function notificationRoutes(app: FastifyInstance) {
  app.get('/notifications', { preHandler: requireAuth }, async (request) => {
    const items = await prisma.notification.findMany({
      where: { userId: request.user.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return items.map((n) => ({
      id: n.id,
      cat: n.cat,
      text: n.text,
      meta: n.meta,
      unread: n.unread,
      href: n.href,
    }));
  });

  app.get('/notifications/unread-count', { preHandler: requireAuth }, async (request) => {
    const count = await prisma.notification.count({
      where: { userId: request.user.sub, unread: true },
    });
    return { count };
  });

  app.patch('/notifications/:id/read', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const n = await prisma.notification.findFirst({
      where: { id, userId: request.user.sub },
    });
    if (!n) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
    await prisma.notification.update({ where: { id }, data: { unread: false } });
    return { ok: true };
  });

  app.post('/notifications/read-all', { preHandler: requireAuth }, async (request) => {
    await prisma.notification.updateMany({
      where: { userId: request.user.sub, unread: true },
      data: { unread: false },
    });
    return { ok: true };
  });
}
