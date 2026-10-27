import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { runDemoAuthSeed } from '@connected-care/db/seed';
import { seedCoreDrugs } from '@connected-care/db/seed-core-drugs';
import { ensureDrugCatalog } from '../lib/drug-catalog.js';

/** 5 attempts per quarter hour: these take a key, so a loop is an attack. */
const SETUP_RATE_LIMIT = { rateLimit: { max: 5, timeWindow: '15 minutes' } };

export function keysMatch(given: string, expected: string) {
  // Hash first so the comparison is over two equal-length buffers; comparing
  // the raw strings would leak the key's length and then its prefix.
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * These routes carry no session and write to the database, so SETUP_SEED_KEY is
 * the whole of their authorization.
 *
 * They used to fall back to "allow it when the database looks empty" whenever
 * the key was unset, and `/setup/ensure-drugs` checked nothing at all. On a
 * deployed system that is not a convenience: production runs with the key unset
 * today, so an anonymous caller could run the drug-catalogue import on demand,
 * and could re-run the demo seed the moment the row it probes for stopped
 * matching. The fallback now exists only outside production.
 */
async function setupAuthorized(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
  const env = loadEnv();
  const key = request.headers['x-setup-seed-key'];

  if (!env.SETUP_SEED_KEY) {
    if (env.NODE_ENV === 'production') {
      reply.status(403).send({
        error: {
          code: 'SETUP_DISABLED',
          message: 'Setup endpoints are disabled because SETUP_SEED_KEY is not configured.',
        },
      });
      return false;
    }
    // Development and test: first boot has no key to present yet.
    return true;
  }

  if (typeof key !== 'string' || !keysMatch(key, env.SETUP_SEED_KEY)) {
    reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid setup key' } });
    return false;
  }
  return true;
}

export async function setupRoutes(app: FastifyInstance) {
  app.post('/setup/seed', { config: SETUP_RATE_LIMIT }, async (request, reply) => {
    if (!(await setupAuthorized(request, reply))) return;

    // A valid key is a deliberate re-seed. Without one -- development only --
    // keep the guard that stops a populated database being overwritten by a
    // stray call.
    if (!loadEnv().SETUP_SEED_KEY) {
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

  app.post('/setup/seed-drugs', { config: SETUP_RATE_LIMIT }, async (request, reply) => {
    if (!(await setupAuthorized(request, reply))) return;

    const existing = await prisma.drug.count({ where: { organizationId: null } }).catch(() => 0);
    if (existing > 0) {
      return reply.send({ ok: true, message: 'Catalog already loaded', total: existing, imported: 0 });
    }

    const { imported, total } = await seedCoreDrugs(prisma);
    return reply.send({ ok: true, message: 'Medicine catalog seeded', imported, total });
  });

  app.post('/setup/ensure-drugs', { config: SETUP_RATE_LIMIT }, async (request, reply) => {
    if (!(await setupAuthorized(request, reply))) return;

    const result = await ensureDrugCatalog();
    return reply.send({ ok: true, ...result });
  });
}
