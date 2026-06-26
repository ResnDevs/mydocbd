import type { FastifyInstance } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';
import { runDemoAuthSeed } from '@connected-care/db/seed';

export async function setupRoutes(app: FastifyInstance) {
  app.post('/setup/seed', async (request, reply) => {
    const env = loadEnv();
    const key = request.headers['x-setup-seed-key'];
    if (!env.SETUP_SEED_KEY || typeof key !== 'string' || key !== env.SETUP_SEED_KEY) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid setup key' } });
    }
    await runDemoAuthSeed();
    return reply.send({ ok: true, message: 'Demo seed complete' });
  });
}
