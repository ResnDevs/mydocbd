import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { assistantRoutes } from '../../apps/api/src/routes/assistants.js';
import { meRoutes } from '../../apps/api/src/routes/me.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Organization.settings is one JSON value written from eighteen places, and
 * each read it, changed one key and wrote the whole of it back. Two writers at
 * once kept only the change that landed last: a doctor's signature, a logo, a
 * push token, a patient's preferences vanished without an error.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let assistantToken: string;
let assistantId: string;
const patients: Array<{ userId: string; token: string }> = [];
const stamp = `${Date.now()}`;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(
    async (api) => {
      await assistantRoutes(api);
      await meRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `settings-${stamp}`, name: 'Settings Clinic', timezone: 'Asia/Dhaka' } })).id;
  const assistant = await prisma.user.create({ data: { organizationId: orgId, phone: `0165${stamp.slice(-7)}`, role: 'assistant' as never, name: 'Desk' } });
  assistantId = assistant.id;
  assistantToken = app.jwt.sign({ sub: assistant.id, orgId, role: 'assistant' as never, name: assistant.name });
  for (let i = 0; i < 10; i++) {
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `0164${stamp.slice(-6)}${i}`, role: 'patient' as never, name: `Pref ${i}` } });
    patients.push({ userId: user.id, token: app.jwt.sign({ sub: user.id, orgId, role: 'patient' as never, name: user.name }) });
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, token: string, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const settings = async () => ((await prisma.organization.findUniqueOrThrow({ where: { id: orgId } })).settings ?? {}) as Record<string, unknown>;

describe('writes to the organisation settings', () => {
  it('ten patients saving their preferences at once all keep them', async () => {
    const results = await Promise.all(patients.map((p) => call('PUT', '/me/notification-prefs', p.token, { emailAlerts: true })));
    expect(results.every((r) => r.statusCode < 300), results.map((r) => r.statusCode).join(',')).toBe(true);

    const stored = await settings();
    const missing = patients.filter((p) => !stored[`patientPrefs:${p.userId}`]);
    expect(missing, `${missing.length} of 10 preferences lost`).toHaveLength(0);
  });

  it('a write waits for one in progress and keeps both', async () => {
    // Another writer holds the row, as the settings page saving would.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Organization" WHERE "id" = ${orgId} FOR UPDATE`;
      const current = ((await tx.organization.findUniqueOrThrow({ where: { id: orgId } })).settings ?? {}) as Record<string, unknown>;
      await tx.organization.update({ where: { id: orgId }, data: { settings: { ...current, queue: { tokenPrefix: 'H-' } } } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const res = await call('PUT', '/assistants/prefs', assistantToken, { printToken: false });
    await other;

    expect(res.statusCode).toBeLessThan(300);
    const stored = await settings();
    expect(stored.queue, 'the settings page save was overwritten').toEqual({ tokenPrefix: 'H-' });
    expect(stored[`assistant:${assistantId}`], 'the assistant preference was lost').toMatchObject({ printToken: false });
  });
});
