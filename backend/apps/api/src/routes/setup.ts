import type { FastifyInstance } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { runDemoAuthSeed } from '@connected-care/db/seed';

export async function setupRoutes(app: FastifyInstance) {
  app.post('/setup/seed', async (request, reply) => {
    const env = loadEnv();
    const key = request.headers['x-setup-seed-key'];

    if (env.SETUP_SEED_KEY) {
      // Key configured — enforce it.
      if (typeof key !== 'string' || key !== env.SETUP_SEED_KEY) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid setup key' } });
      }
    } else {
      // No key configured — allow only when database is empty (first-time demo setup).
      const userCount = await prisma.user.count().catch(() => 0);
      if (userCount > 0) {
        return reply.status(409).send({
          error: {
            code: 'ALREADY_SEEDED',
            message: 'Database already has users. Set SETUP_SEED_KEY env var to allow re-seed.',
          },
        });
      }
    }

    await runDemoAuthSeed();
    return reply.send({ ok: true, message: 'Demo seed complete' });
  });
}
