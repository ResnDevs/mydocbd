import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { equipmentRoutes } from '../../apps/api/src/routes/equipment.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Equipment and maintenance: anyone who can see the equipment reports a fault,
 * the engineer records the service, and the item's status and next service date
 * follow from what was recorded.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let nurseToken: string;
let engineerToken: string;
const stamp = `${Date.now()}`;
const day = 86_400_000;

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
  await app.register(async (api) => equipmentRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `equip-${stamp}`, name: 'Equipment Clinic', timezone: 'Asia/Dhaka' } })).id;
  // A clinic administrator sees equipment (equipment:read) but does not service it.
  const nurse = await prisma.user.create({ data: { organizationId: orgId, phone: `0158${stamp.slice(-7)}`, role: 'admin' as never, name: 'Ward Admin' } });
  nurseToken = app.jwt.sign({ sub: nurse.id, orgId, role: 'admin' as never, name: nurse.name });
  const engineer = await prisma.user.create({ data: { organizationId: orgId, phone: `0157${stamp.slice(-7)}`, role: 'assistant' as never, name: 'Biomed' } });
  const preset = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'biomedical_engineer' } });
  await prisma.userAccessRole.create({ data: { userId: engineer.id, roleId: preset.id } });
  engineerToken = app.jwt.sign({ sub: engineer.id, orgId, role: 'assistant' as never, name: engineer.name });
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

describe('equipment and maintenance', () => {
  let ventilator: string;

  it('the engineer registers equipment, and its first service falls due one interval after purchase', async () => {
    const purchasedAt = new Date(Date.now() - 200 * day);
    const res = await call('POST', '/equipment', engineerToken, {
      name: 'Ventilator V-300',
      category: 'respiratory',
      serialNo: 'VT-0042',
      purchasedAt: purchasedAt.toISOString(),
      serviceIntervalDays: 180,
      warrantyUntil: new Date(Date.now() + 100 * day).toISOString(),
    });
    expect(res.statusCode, res.body).toBe(201);
    ventilator = res.json().id;
    expect(new Date(res.json().nextServiceDue).getTime()).toBe(purchasedAt.getTime() + 180 * day);
    expect(res.json()).toMatchObject({ serviceOverdue: true, underWarranty: true, status: 'in_service' });
  });

  it('lists what is overdue', async () => {
    const res = await call('GET', '/equipment?dueWithinDays=0', nurseToken);
    expect(res.statusCode).toBe(200);
    expect(res.json().items.map((i: { id: string }) => i.id)).toContain(ventilator);
    expect(res.json().overdue).toBeGreaterThanOrEqual(1);
  });

  it('anyone who can see it reports a fault, which takes it out of service', async () => {
    const res = await call('POST', `/equipment/${ventilator}/faults`, nurseToken, { notes: 'Alarm sounds continuously' });
    expect(res.statusCode, res.body).toBe(201);
    expect((await prisma.equipment.findUniqueOrThrow({ where: { id: ventilator } })).status).toBe('under_maintenance');
  });

  it('only the engineer records service', async () => {
    expect((await call('POST', `/equipment/${ventilator}/service`, nurseToken, { kind: 'repair' })).statusCode).toBe(403);
    expect((await call('POST', '/equipment', nurseToken, { name: 'Unauthorised' })).statusCode).toBe(403);
  });

  it('a repair that did not fix it leaves it out of service', async () => {
    const res = await call('POST', `/equipment/${ventilator}/service`, engineerToken, { kind: 'repair', notes: 'Part on order', returnToService: false });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().equipment.status).toBe('under_maintenance');
  });

  it('a repair that did returns it to service and sets the next service from today', async () => {
    const before = Date.now();
    const res = await call('POST', `/equipment/${ventilator}/service`, engineerToken, { kind: 'repair', performedBy: 'MedTech BD', costBdt: 12000 });
    expect(res.statusCode, res.body).toBe(201);
    const e = res.json().equipment;
    expect(e.status).toBe('in_service');
    expect(e.serviceOverdue).toBe(false);
    expect(new Date(e.nextServiceDue).getTime()).toBeGreaterThanOrEqual(before + 180 * day - 1000);

    const history = (await call('GET', `/equipment/${ventilator}`, nurseToken)).json().records as Array<{ kind: string }>;
    expect(history.map((r) => r.kind)).toEqual(['repair', 'repair', 'fault']);
  });

  it('retired equipment takes no faults or service, and leaves the default list', async () => {
    expect((await call('PATCH', `/equipment/${ventilator}`, engineerToken, { status: 'retired' })).statusCode).toBe(200);
    expect((await call('POST', `/equipment/${ventilator}/faults`, nurseToken, { notes: 'Still broken' })).statusCode).toBe(409);
    expect((await call('POST', `/equipment/${ventilator}/service`, engineerToken, { kind: 'inspection' })).statusCode).toBe(409);
    const list = (await call('GET', '/equipment', nurseToken)).json().items.map((i: { id: string }) => i.id);
    expect(list).not.toContain(ventilator);
  });

  it('reports equipment downtime, fault counts, MTTR, and availability', async () => {
    const made = await call('POST', '/equipment', engineerToken, { name: 'Monitor M-10', category: 'icu' });
    expect(made.statusCode).toBe(201);
    const monId = made.json().id as string;
    const faultAt = new Date(Date.now() - 10 * 3_600_000);
    const repairAt = new Date(Date.now() - 4 * 3_600_000);
    await prisma.equipmentServiceRecord.create({
      data: { organizationId: orgId, equipmentId: monId, kind: 'fault', performedAt: faultAt, notes: 'Screen blank', recordedById: 'test' },
    });
    await prisma.equipmentServiceRecord.create({
      data: { organizationId: orgId, equipmentId: monId, kind: 'repair', performedAt: repairAt, notes: 'Replaced cable', recordedById: 'test' },
    });
    const res = await call('GET', '/equipment/downtime?days=30', nurseToken);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as { totalFaults: number; openFaults: number; items: Array<{ id: string; faultCount: number; openFault: boolean; downtimeHours: number; mttrHours: number | null; availabilityPct: number }> };
    const row = body.items.find((i) => i.id === monId);
    expect(row).toBeDefined();
    expect(row!.faultCount).toBe(1);
    expect(row!.openFault).toBe(false);
    expect(row!.downtimeHours).toBe(6);
    expect(row!.mttrHours).toBe(6);
    expect(row!.availabilityPct).toBeLessThan(100);
  });
});
