import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { labOrderRoutes } from '../../apps/api/src/routes/lab-orders.js';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * A lab order stored the tests as a list of names and nothing created its
 * items, so two things downstream never had anything to work on: the result
 * worksheet, which expands a panel into its member tests from the items, and
 * billing a lab order, which prices the items and refused an order with none.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
let token: string;
const stamp = `${Date.now()}`;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(
    async (api) => {
      await labOrderRoutes(api);
      await labRoutes(api);
      await billingRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `labflow-${stamp}`, name: 'Lab Flow Clinic', timezone: 'Asia/Dhaka' } })).id;
  const admin = await prisma.user.create({ data: { organizationId: orgId, phone: `0167${stamp.slice(-7)}`, role: 'admin' as never, name: 'Lab Admin' } });
  token = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  patientId = (await prisma.patient.create({ data: { id: `P-LAB-${stamp}`, organizationId: orgId, name: 'Lab Patient', init: 'LP', age: 45, sex: 'M', blood: 'B+', phone: `0166${stamp.slice(-7)}` } })).id;

  await prisma.labTest.create({ data: { organizationId: orgId, code: 'CBC', name: 'Complete Blood Count', priceBdt: 400 } });
  const lft = await prisma.labTest.create({ data: { organizationId: orgId, code: 'LFT', name: 'Liver Function Tests', priceBdt: 900 } });
  for (const [code, name] of [['ALT', 'Alanine aminotransferase'], ['AST', 'Aspartate aminotransferase']]) {
    await prisma.labTest.create({ data: { organizationId: orgId, code: code!, name: name!, parentId: lft.id, unit: 'U/L' } });
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

describe('a lab order, from the order to the bill', () => {
  let orderId: string;

  it('records an item per test, priced from the catalogue, by code or name', async () => {
    const res = await call('POST', '/lab-orders', { patientId, tests: ['cbc', 'Liver Function Tests', 'Something unlisted'] });
    expect(res.statusCode, res.body).toBeLessThan(300);
    orderId = res.json().id;

    const items = await prisma.labOrderItem.findMany({ where: { orderId }, orderBy: { name: 'asc' } });
    expect(items.map((i) => [i.name, i.priceBdt, Boolean(i.testId)])).toEqual([
      ['Complete Blood Count', 400, true],
      ['Liver Function Tests', 900, true],
      // A name the catalogue does not know is kept, unpriced, as it always was.
      ['Something unlisted', 0, false],
    ]);
  });

  it('expands the panel into its member tests on the worksheet', async () => {
    const res = await call('GET', `/lab/orders/${orderId}`);
    expect(res.statusCode, res.body).toBe(200);
    const analytes = (res.json().expected as Array<{ analyte: string }>).map((e) => e.analyte);
    expect(analytes).toEqual(expect.arrayContaining(['Alanine aminotransferase', 'Aspartate aminotransferase', 'Complete Blood Count', 'Something unlisted']));
    expect(analytes).not.toContain('Liver Function Tests');
  });

  it('bills the order at catalogue prices', async () => {
    const res = await call('POST', `/invoices/from-lab-order/${orderId}`);
    expect(res.statusCode, res.body).toBeLessThan(300);
    expect(res.json().totalBdt).toBe(1300);
  });

  it("does not price a test from another clinic's catalogue", async () => {
    const other = await prisma.organization.create({ data: { slug: `labflow-other-${stamp}`, name: 'Other Lab', timezone: 'Asia/Dhaka' } });
    try {
      await prisma.labTest.create({ data: { organizationId: other.id, code: 'TSH', name: 'Thyroid stimulating hormone', priceBdt: 5000 } });
      const res = await call('POST', '/lab-orders', { patientId, tests: ['TSH'] });
      const items = await prisma.labOrderItem.findMany({ where: { orderId: res.json().id } });
      expect(items.map((i) => [i.name, i.priceBdt, i.testId])).toEqual([['TSH', 0, null]]);
    } finally {
      await deleteOrganization(other.id);
    }
  });
});
