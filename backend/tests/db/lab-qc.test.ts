import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { labQcRoutes } from '../../apps/api/src/routes/lab-qc.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Control lots and the runs recorded against them: each run judged against
 * the ones before it on its lot, the verdict kept as it was given, and a
 * rejected control shown on the worksheet of that test's orders.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let testId: string;
let patientId: string;
const tokens = {} as Record<'bench' | 'quality' | 'desk', string>;
const stamp = `${Date.now()}`;
let seq = 0;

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
      await labRoutes(api);
      await labQcRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `labqc-${stamp}`, name: 'QC Lab', timezone: 'Asia/Dhaka' } })).id;
  let n = 0;
  const staff = async (key: keyof typeof tokens, role: string, preset: string | null) => {
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `014${n++}${stamp.slice(-7)}`, role: role as never, name: `QC ${key}` } });
    if (preset) {
      const found = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: user.id, roleId: found.id } });
    }
    tokens[key] = app.jwt.sign({ sub: user.id, orgId, role: role as never, name: user.name });
  };
  await staff('bench', 'lab_tech', null); // records and reads
  await staff('quality', 'assistant', 'quality_manager'); // reads only
  await staff('desk', 'assistant', null); // neither
  testId = (await prisma.labTest.create({ data: { organizationId: orgId, code: 'GLU', name: 'Glucose', unit: 'mmol/L' } })).id;
  patientId = (await prisma.patient.create({ data: { id: `P-QC-${stamp}`, organizationId: orgId, name: 'QC Patient', init: 'QP', age: 40, sex: 'M', blood: 'O+', phone: `0149${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, who: keyof typeof tokens, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[who]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
/** A lot with mean 5.0 and SD 0.2, so a value's z is easy to read: 5.4 is +2, 5.6 is +3. */
const newLot = async (extra: Record<string, unknown> = {}) => {
  const res = await call('POST', '/lab/qc/lots', 'bench', { testId, level: 2, lotNo: `LOT-${stamp}-${++seq}`, mean: 5, sd: 0.2, ...extra });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
};
const record = (lotId: string, value: number, who: keyof typeof tokens = 'bench') => call('POST', '/lab/qc/runs', who, { lotId, value });

describe('control lots', () => {
  it('are set up by the bench for a test of this clinic, once per lot number and level', async () => {
    const lotNo = `DUP-${stamp}`;
    const first = await call('POST', '/lab/qc/lots', 'bench', { testId, level: 1, lotNo, mean: 3, sd: 0.1 });
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json()).toMatchObject({ test: 'Glucose', level: 1, lotNo, mean: 3, sd: 0.1, active: true, expired: false });
    expect((await call('POST', '/lab/qc/lots', 'bench', { testId, level: 1, lotNo, mean: 3, sd: 0.1 })).statusCode).toBe(409);
    // The same lot number at another level is another lot.
    expect((await call('POST', '/lab/qc/lots', 'bench', { testId, level: 3, lotNo, mean: 12, sd: 0.4 })).statusCode).toBe(201);

    expect((await call('POST', '/lab/qc/lots', 'bench', { testId: 'no-such-test', level: 1, lotNo: 'X', mean: 1, sd: 1 })).statusCode).toBe(404);
    for (const bad of [{ sd: 0 }, { sd: -1 }, { level: 4 }, { level: 0 }]) {
      expect((await call('POST', '/lab/qc/lots', 'bench', { testId, level: 1, lotNo: `BAD-${++seq}`, mean: 1, sd: 1, ...bad })).statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('are recorded by those who may record, and read by those who may read', async () => {
    const lotId = await newLot();
    expect((await call('POST', '/lab/qc/lots', 'quality', { testId, level: 1, lotNo: 'Q', mean: 1, sd: 1 })).statusCode).toBe(403);
    expect((await record(lotId, 5, 'quality')).statusCode).toBe(403);
    expect((await call('GET', '/lab/qc/lots', 'quality')).statusCode).toBe(200);
    expect((await call('GET', `/lab/qc/runs?lotId=${lotId}`, 'quality')).statusCode).toBe(200);
    expect((await call('GET', '/lab/qc/lots', 'desk')).statusCode).toBe(403);
    expect((await record(lotId, 5, 'desk')).statusCode).toBe(403);
  });

  it('keep their mean and SD once a run has been judged against them', async () => {
    const lotId = await newLot();
    expect((await call('PATCH', `/lab/qc/lots/${lotId}`, 'bench', { mean: 5.1, sd: 0.25 })).statusCode).toBe(200);
    expect((await record(lotId, 5.1)).statusCode).toBe(201);
    expect((await call('PATCH', `/lab/qc/lots/${lotId}`, 'bench', { mean: 9 })).statusCode).toBe(409);
    expect((await call('PATCH', `/lab/qc/lots/${lotId}`, 'bench', { sd: 9 })).statusCode).toBe(409);
    expect(await prisma.labQcLot.findUniqueOrThrow({ where: { id: lotId } })).toMatchObject({ mean: 5.1, sd: 0.25 });
    // Retiring is always allowed, and a retired or expired lot takes no run.
    expect((await call('PATCH', `/lab/qc/lots/${lotId}`, 'bench', { active: false })).json().active).toBe(false);
    expect((await record(lotId, 5.1)).statusCode).toBe(409);
    const expired = await newLot({ expiresAt: new Date(Date.now() - 86_400_000).toISOString() });
    expect((await record(expired, 5)).statusCode).toBe(409);
    expect(await prisma.labQcRun.count({ where: { lotId: { in: [expired] } } })).toBe(0);
    // Retired lots leave the working list and stay in the full one.
    expect((await call('GET', '/lab/qc/lots', 'bench')).json().lots.some((l: { id: string }) => l.id === lotId)).toBe(false);
    expect((await call('GET', '/lab/qc/lots?all=true', 'bench')).json().lots.some((l: { id: string }) => l.id === lotId)).toBe(true);
  });
});

describe('control runs', () => {
  it('are judged against the runs before them on the same lot, and the verdict is kept', async () => {
    const lotId = await newLot();
    const verdicts: Array<[number, string, string | null]> = [];
    for (const value of [5.02, 5.45, 5.46, 5.0, 5.7]) {
      const res = await record(lotId, value);
      expect(res.statusCode, res.body).toBe(201);
      verdicts.push([value, res.json().verdict, res.json().rule]);
    }
    expect(verdicts).toEqual([
      [5.02, 'accept', null],
      [5.45, 'warning', '1-2s'], // +2.25 SD, alone
      [5.46, 'reject', '2-2s'], // the second in a row beyond +2 SD
      [5.0, 'accept', null], // an earlier rejection does not reject this one
      [5.7, 'reject', '1-3s'], // +3.5 SD
    ]);
    const chart = (await call('GET', `/lab/qc/runs?lotId=${lotId}`, 'bench')).json();
    expect(chart.lot).toMatchObject({ mean: 5, sd: 0.2 });
    expect(chart.runs.map((r: { value: number; verdict: string }) => [r.value, r.verdict])).toEqual(verdicts.map(([v, verdict]) => [v, verdict]));
    expect(chart.runs[1].z).toBe(2.25);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'lab.qc_rejected', target: lotId } })).toBe(2);
  });

  it('on one lot are not judged against another lot', async () => {
    const [a, b] = [await newLot(), await newLot()];
    expect((await record(a, 5.45)).json().verdict).toBe('warning');
    // Beyond +2 SD on a different lot: its first run, so a warning and not 2-2s.
    expect((await record(b, 5.46)).json()).toMatchObject({ verdict: 'warning', rule: '1-2s' });
  });

  it('recorded while another is being recorded on the lot wait, and are judged with it', async () => {
    const lotId = await newLot();
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // A run in progress: the lot held, a +2.3 SD run written and not yet committed.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "LabQcLot" WHERE "id" = ${lotId} FOR UPDATE`;
      await tx.labQcRun.create({ data: { organizationId: orgId, lotId, value: 5.46, z: 2.3, verdict: 'warning', rule: '1-2s', recordedById: 'held', recordedByName: 'Held' } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await record(lotId, 5.45);
    await other;
    // Judged alone it is a warning; with the run it waited for, it is the second beyond +2 SD.
    expect(res.json()).toMatchObject({ verdict: 'reject', rule: '2-2s' });
  });

  it('whose latest was rejected show on the worksheet of that test, until a run passes', async () => {
    await prisma.labQcLot.updateMany({ where: { organizationId: orgId }, data: { active: false } });
    const lotId = await newLot();
    const order = await prisma.labOrder.create({ data: { organizationId: orgId, patientId, orderedById: 'x', tests: ['Glucose'], items: { create: [{ testId, name: 'Glucose' }] } } });
    const alerts = async () => (await call('GET', `/lab/orders/${order.id}`, 'bench')).json().qcAlerts as Array<{ testId: string; rule: string; level: number }>;

    expect(await alerts()).toEqual([]);
    await record(lotId, 5.7);
    expect(await alerts()).toMatchObject([{ testId, rule: '1-3s', level: 2 }]);
    // Shown, not enforced: results can still be entered.
    expect((await call('PUT', `/lab/orders/${order.id}/results`, 'bench', { results: [{ analyte: 'Glucose', value: '5.1', testId }] })).statusCode).toBe(200);
    await record(lotId, 5.01);
    expect(await alerts()).toEqual([]);
  });
});
