import type { FastifyInstance } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { runDemoAuthSeed } from '@connected-care/db/seed';
import { seedCoreDrugs } from '@connected-care/db/seed-core-drugs';
import { ensureDrugCatalog } from '../lib/drug-catalog.js';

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
      // No key configured — allow when database is empty or demo login accounts are missing.
      const [userCount, demoDoctor] = await Promise.all([
        prisma.user.count().catch(() => 0),
        prisma.user.findFirst({
          where: { phone: '01711042309', role: 'doctor' },
          select: { id: true },
        }),
      ]);
      if (userCount > 0 && demoDoctor) {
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

  app.post('/setup/seed-drugs', async (request, reply) => {
    const env = loadEnv();
    const key = request.headers['x-setup-seed-key'];

    if (env.SETUP_SEED_KEY) {
      if (typeof key !== 'string' || key !== env.SETUP_SEED_KEY) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid setup key' } });
      }
    }

    const existing = await prisma.drug.count({ where: { organizationId: null } }).catch(() => 0);
    if (existing > 0) {
      return reply.send({ ok: true, message: 'Catalog already loaded', total: existing, imported: 0 });
    }

    const { imported, total } = await seedCoreDrugs(prisma);
    return reply.send({ ok: true, message: 'Medicine catalog seeded', imported, total });
  });

  app.post('/setup/ensure-drugs', async (_request, reply) => {
    const result = await ensureDrugCatalog();
    return reply.send({ ok: true, ...result });
  });
}
