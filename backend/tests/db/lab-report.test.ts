import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * A lab report from the tube to the patient, as the people who handle it:
 * whoever draws the sample, the bench that receives or rejects it, the
 * verifier who signs, whoever may release, and whoever may correct a report
 * already signed. Verifying and releasing are two authorities; one person may
 * hold both.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
let otherPatientId: string;
let cbcId: string;
const tokens = {} as Record<'director' | 'biochemist' | 'phlebotomist' | 'patient' | 'otherPatient', string>;
const userIds = {} as Record<'director' | 'biochemist' | 'phlebotomist', string>;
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
  await app.register(async (api) => labRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `labreport-${stamp}`, name: 'Report Lab', timezone: 'Asia/Dhaka' } })).id;
  let n = 0;
  const staff = async (key: 'director' | 'biochemist' | 'phlebotomist', role: string, preset: string | null) => {
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `015${n++}${stamp.slice(-7)}`, role: role as never, name: `Lab ${key}` } });
    if (preset) {
      const found = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: user.id, roleId: found.id } });
    }
    tokens[key] = app.jwt.sign({ sub: user.id, orgId, role: role as never, name: user.name });
    userIds[key] = user.id;
  };
  // The lab_tech identity verifies, releases and amends. A biochemist verifies
  // and may do neither of the others; a phlebotomist only draws.
  await staff('director', 'lab_tech', null);
  await staff('biochemist', 'assistant', 'biochemist');
  await staff('phlebotomist', 'assistant', 'phlebotomist');

  const person = async (key: 'patient' | 'otherPatient', id: string) => {
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `015${n++}${stamp.slice(-7)}`, role: 'patient' as never, name: `Portal ${key}` } });
    await prisma.patient.create({ data: { id, organizationId: orgId, name: `Report ${key}`, init: 'RP', age: 40, sex: 'F', blood: 'A+', phone: `015${n++}${stamp.slice(-7)}` } });
    await prisma.patientProfile.create({ data: { userId: user.id, patientId: id } });
    tokens[key] = app.jwt.sign({ sub: user.id, orgId, role: 'patient' as never, name: user.name });
    return id;
  };
  patientId = await person('patient', `P-REP-${stamp}`);
  otherPatientId = await person('otherPatient', `P-REPO-${stamp}`);
  cbcId = (await prisma.labTest.create({ data: { organizationId: orgId, code: 'HB', name: 'Haemoglobin', unit: 'g/dL', ranges: { create: [{ low: 12, high: 16 }] } } })).id;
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
const newOrder = async (forPatient = patientId) =>
  (await prisma.labOrder.create({ data: { organizationId: orgId, patientId: forPatient, orderedById: 'x', tests: ['Haemoglobin'], items: { create: [{ testId: cbcId, name: 'Haemoglobin' }] } } })).id;
const hb = (value: string) => ({ results: [{ analyte: 'Haemoglobin', value, testId: cbcId }] });
/** An order with results entered, ready to be signed. */
const resulted = async (value = '13.2', forPatient = patientId) => {
  const id = await newOrder(forPatient);
  expect((await call('PUT', `/lab/orders/${id}/results`, 'director', hb(value))).statusCode).toBe(200);
  return id;
};
const order = (id: string) => prisma.labOrder.findUniqueOrThrow({ where: { id }, include: { results: { orderBy: [{ version: 'asc' }, { sortOrder: 'asc' }] }, amendments: true, specimens: true } });
const mine = async (who: 'patient' | 'otherPatient' = 'patient') => (await call('GET', '/me/lab-results', who)).json().reports as Array<{ orderId: string; corrected: boolean; results: Array<{ value: string }> }>;
const staffView = async (forPatient = patientId) => (await call('GET', `/patients/${forPatient}/lab-results`, 'director')).json() as Array<{ value: string; corrected: boolean }>;

describe('verifying a report and releasing it', () => {
  it('a verifier who may not release signs the report and it waits; nobody outside the bench sees it', async () => {
    const id = await resulted('9.1');
    const res = await call('POST', `/lab/orders/${id}/verify`, 'biochemist');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ status: 'verified', releasedAt: null, released: 0 });
    expect(await order(id)).toMatchObject({ status: 'verified', verifiedById: userIds.biochemist, deliveredAt: null, releasedById: null });

    expect((await mine()).some((r) => r.orderId === id)).toBe(false);
    expect((await staffView()).some((r) => r.value === '9.1')).toBe(false);
    // It is still open work, on the worklist.
    expect((await call('GET', '/lab/worklist', 'director')).json().some((o: { id: string; status: string }) => o.id === id && o.status === 'verified')).toBe(true);

    // The verifier cannot release it themselves.
    expect((await call('POST', `/lab/orders/${id}/release`, 'biochemist')).statusCode).toBe(403);
    const released = await call('POST', `/lab/orders/${id}/release`, 'director');
    expect(released.statusCode, released.body).toBe(200);
    expect(await order(id)).toMatchObject({ status: 'completed', verifiedById: userIds.biochemist, releasedById: userIds.director });
    expect((await mine()).find((r) => r.orderId === id)?.results.map((r) => r.value)).toEqual(['9.1']);
    expect((await staffView()).some((r) => r.value === '9.1')).toBe(true);

    expect((await call('POST', `/lab/orders/${id}/release`, 'director')).statusCode).toBe(409);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'lab.report_released', target: id } })).toBe(1);
  });

  it('a verifier who may release does both at once, unless they hold it', async () => {
    const id = await resulted('14.4');
    const res = await call('POST', `/lab/orders/${id}/verify`, 'director');
    expect(res.json()).toMatchObject({ status: 'completed', released: 1 });
    expect(await order(id)).toMatchObject({ status: 'completed', verifiedById: userIds.director, releasedById: userIds.director });
    expect((await order(id)).deliveredAt).not.toBeNull();

    const held = await resulted('14.5');
    expect((await call('POST', `/lab/orders/${held}/verify`, 'director', { hold: true })).json()).toMatchObject({ status: 'verified', released: 0 });
    expect((await order(held)).deliveredAt).toBeNull();
    expect((await mine()).some((r) => r.orderId === held)).toBe(false);
  });

  it('releases nothing that is not verified, and verifies nothing without results', async () => {
    const empty = await newOrder();
    expect((await call('POST', `/lab/orders/${empty}/verify`, 'director')).statusCode).toBe(400);
    const unsigned = await resulted('12.0');
    expect((await call('POST', `/lab/orders/${unsigned}/release`, 'director')).statusCode).toBe(409);
    expect((await order(unsigned)).deliveredAt).toBeNull();
  });

  it("shows a patient their own released reports and nobody else's", async () => {
    const theirs = await resulted('7.7', otherPatientId);
    expect((await call('POST', `/lab/orders/${theirs}/verify`, 'director')).statusCode).toBe(200);
    expect((await mine('otherPatient')).map((r) => r.orderId)).toContain(theirs);
    expect((await mine('patient')).map((r) => r.orderId)).not.toContain(theirs);
    // The other patient's value, compared as a value: a substring check on the
    // whole body matched a release time ending in .727Z and failed at random.
    expect((await mine('patient')).flatMap((r) => r.results.map((x) => x.value))).not.toContain('7.7');
    expect((await call('GET', '/me/lab-results', 'director')).statusCode).toBe(403);
  });

  it('results entered while a verification is in progress wait for it, and are then refused', async () => {
    const id = await resulted('11.1');
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const other = prisma.$transaction(async (tx) => {
      await tx.labOrder.update({ where: { id }, data: { status: 'completed', verifiedAt: new Date(), verifiedById: 'held' } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await call('PUT', `/lab/orders/${id}/results`, 'director', hb('99.9'));
    await other;

    expect(res.statusCode).toBe(409);
    expect((await order(id)).results.map((r) => r.value)).toEqual(['11.1']);
  });
});

describe('correcting a signed report', () => {
  const amend = (id: string, who: keyof typeof tokens, body: Record<string, unknown>) => call('POST', `/lab/orders/${id}/amend`, who, body);

  it('adds a version that says why, keeps the one it replaces as it was, and shows readers only what stands', async () => {
    const id = await resulted('5.5');
    await call('POST', `/lab/orders/${id}/verify`, 'director');
    const releasedAt = (await order(id)).deliveredAt;

    const res = await amend(id, 'director', { reason: 'Decimal point misplaced', ...hb('15.5') });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toEqual({ version: 2, released: true });

    const after = await order(id);
    expect(after.reportVersion).toBe(2);
    expect(after.deliveredAt).toEqual(releasedAt);
    expect(after.results.map((r) => [r.version, r.value, r.supersededAt !== null, r.abnormal])).toEqual([
      [1, '5.5', true, 'low'],
      [2, '15.5', false, null],
    ]);
    expect(after.results[1]).toMatchObject({ verifiedById: userIds.director });
    expect(after.results[1]!.verifiedAt).not.toBeNull();
    expect(after.amendments).toMatchObject([{ version: 2, reason: 'Decimal point misplaced', amendedById: userIds.director }]);

    const report = (await mine()).find((r) => r.orderId === id)!;
    expect(report).toMatchObject({ corrected: true });
    expect(report.results.map((r) => r.value)).toEqual(['15.5']);
    const seen = await staffView();
    expect(seen.some((r) => r.value === '15.5' && r.corrected)).toBe(true);
    expect(seen.some((r) => r.value === '5.5')).toBe(false);

    // The bench still reads the whole history.
    const bench = (await call('GET', `/lab/orders/${id}`, 'director')).json();
    expect(bench.reportVersion).toBe(2);
    expect(bench.results.map((r: { value: string }) => r.value)).toEqual(['15.5']);
    expect(bench.amendments).toMatchObject([{ version: 2, reason: 'Decimal point misplaced', replaced: [{ value: '5.5' }] }]);

    // A correction that is itself wrong is corrected again.
    expect((await amend(id, 'director', { reason: 'Transposed digits', ...hb('15.2') })).json()).toEqual({ version: 3, released: true });
    expect((await mine()).find((r) => r.orderId === id)!.results.map((r) => r.value)).toEqual(['15.2']);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'lab.report_amended', target: id } })).toBe(2);
  });

  it('a held report corrected stays held', async () => {
    const id = await resulted('8.8');
    await call('POST', `/lab/orders/${id}/verify`, 'biochemist');
    expect((await amend(id, 'director', { reason: 'Wrong sample read', ...hb('12.8') })).json()).toEqual({ version: 2, released: false });
    expect((await order(id)).deliveredAt).toBeNull();
    expect((await mine()).some((r) => r.orderId === id)).toBe(false);
  });

  it('needs the authority, a reason, results, and a report that is already signed', async () => {
    const unsigned = await resulted('10.0');
    expect((await amend(unsigned, 'director', { reason: 'Not signed yet', ...hb('10.1') })).statusCode).toBe(409);

    const id = await resulted('10.2');
    await call('POST', `/lab/orders/${id}/verify`, 'director');
    expect((await amend(id, 'biochemist', { reason: 'No authority', ...hb('10.3') })).statusCode).toBe(403);
    expect((await amend(id, 'director', hb('10.3'))).statusCode).toBe(400);
    expect((await amend(id, 'director', { reason: 'No results', results: [] })).statusCode).toBe(400);
    expect((await call('PUT', `/lab/orders/${id}/results`, 'director', hb('10.3'))).statusCode).toBe(409);
    const after = await order(id);
    expect(after.reportVersion).toBe(1);
    expect(after.results.map((r) => r.value)).toEqual(['10.2']);
  });

  it('two corrections arriving together become two versions, never one overwritten', async () => {
    const id = await resulted('6.0');
    await call('POST', `/lab/orders/${id}/verify`, 'director');
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // A correction in progress: version 2 written and the order's row held.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "LabOrder" WHERE "id" = ${id} FOR UPDATE`;
      await tx.labResult.updateMany({ where: { orderId: id, supersededAt: null }, data: { supersededAt: new Date() } });
      await tx.labResult.create({ data: { orderId: id, analyte: 'Haemoglobin', value: '6.5', version: 2, verifiedAt: new Date(), verifiedById: 'held' } });
      await tx.labReportAmendment.create({ data: { orderId: id, version: 2, reason: 'held correction', amendedById: 'held', amendedByName: 'Held' } });
      await tx.labOrder.update({ where: { id }, data: { reportVersion: 2 } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await amend(id, 'director', { reason: 'Arrived second', ...hb('6.9') });
    await other;

    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().version).toBe(3);
    const after = await order(id);
    expect(after.results.map((r) => [r.version, r.value, r.supersededAt !== null])).toEqual([[1, '6.0', true], [2, '6.5', true], [3, '6.9', false]]);
  });
});

describe('the sample', () => {
  it('is drawn by the collector and taken in by the bench as the same tube', async () => {
    const id = await newOrder();
    // Drawing is not the bench's permission, nor receiving the collector's.
    expect((await call('POST', `/lab/orders/${id}/specimen`, 'phlebotomist', {})).statusCode).toBe(403);
    const drawn = await call('POST', `/lab/orders/${id}/collect`, 'phlebotomist', { specimenType: 'Blood' });
    expect(drawn.statusCode, drawn.body).toBe(201);
    expect((await order(id)).status).toBe('sample_collected');
    expect((await order(id)).specimens).toMatchObject([{ accession: drawn.json().accession, collectedById: userIds.phlebotomist, receivedAt: null }]);

    const received = await call('POST', `/lab/orders/${id}/specimen`, 'director', {});
    expect(received.statusCode, received.body).toBe(200);
    expect(received.json().accession).toBe(drawn.json().accession);
    const after = await order(id);
    expect(after.specimens).toHaveLength(1);
    expect(after.specimens[0]).toMatchObject({ collectedById: userIds.phlebotomist, receivedById: userIds.director });
    expect(after.specimens[0]!.receivedAt).not.toBeNull();
  });

  it('that arrives without having been drawn through the system is registered by the bench in one step', async () => {
    const id = await newOrder();
    const res = await call('POST', `/lab/orders/${id}/specimen`, 'director', { specimenType: 'Urine' });
    expect(res.statusCode, res.body).toBe(200);
    expect((await order(id)).specimens).toMatchObject([{ specimenType: 'Urine', collectedById: userIds.director, receivedById: userIds.director }]);
  });

  it('once rejected takes no results, until another is collected', async () => {
    const id = await newOrder();
    const first = (await call('POST', `/lab/orders/${id}/collect`, 'phlebotomist', {})).json() as { specimenId: string };
    expect((await call('POST', `/lab/specimens/${first.specimenId}/reject`, 'director', { reason: ' ' })).statusCode).toBe(400);
    expect((await call('POST', `/lab/specimens/${first.specimenId}/reject`, 'phlebotomist', { reason: 'Haemolysed' })).statusCode).toBe(403);
    expect((await call('POST', `/lab/specimens/${first.specimenId}/reject`, 'director', { reason: 'Haemolysed' })).statusCode).toBe(200);
    expect((await call('POST', `/lab/specimens/${first.specimenId}/reject`, 'director', { reason: 'Again' })).statusCode).toBe(409);
    expect((await order(id)).specimens[0]).toMatchObject({ rejectReason: 'Haemolysed', rejectedById: userIds.director });

    expect((await call('PUT', `/lab/orders/${id}/results`, 'director', hb('13.0'))).statusCode).toBe(409);
    expect((await order(id)).results).toHaveLength(0);
    // The bench does not take in a tube it rejected: a new one is registered.
    const second = (await call('POST', `/lab/orders/${id}/collect`, 'phlebotomist', {})).json() as { specimenId: string };
    expect(second.specimenId).not.toBe(first.specimenId);
    expect((await call('PUT', `/lab/orders/${id}/results`, 'director', hb('13.0'))).statusCode).toBe(200);
    expect((await order(id)).results[0]!.specimenId).toBe(second.specimenId);
  });

  it('is not taken or rejected for a report already signed', async () => {
    const id = await newOrder();
    const sp = (await call('POST', `/lab/orders/${id}/collect`, 'phlebotomist', {})).json() as { specimenId: string };
    await call('PUT', `/lab/orders/${id}/results`, 'director', hb('13.3'));
    await call('POST', `/lab/orders/${id}/verify`, 'director');
    expect((await call('POST', `/lab/orders/${id}/collect`, 'phlebotomist', {})).statusCode).toBe(409);
    expect((await call('POST', `/lab/specimens/${sp.specimenId}/reject`, 'director', { reason: 'Too late' })).statusCode).toBe(409);
    expect((await order(id)).specimens).toHaveLength(1);
  });
});
