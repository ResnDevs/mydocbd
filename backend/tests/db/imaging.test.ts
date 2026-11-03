import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { imagingRoutes } from '../../apps/api/src/routes/imaging.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Radiology from the order to the signed report, as the four people who do it:
 * the ordering doctor, the technician, the radiologist, and the patient who may
 * read the report only once it is signed.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const tokens: Record<'doctor' | 'technician' | 'radiologist' | 'patient' | 'otherPatient', string> = {} as never;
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
  await app.register(async (api) => imagingRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `imaging-${stamp}`, name: 'Imaging Clinic', timezone: 'Asia/Dhaka' } })).id;
  const user = async (role: string, name: string, preset?: string) => {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `015${stamp.slice(-6)}${++seq}`, role: role as never, name } });
    if (preset) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    return { u, token: app.jwt.sign({ sub: u.id, orgId, role: role as never, name }) };
  };
  tokens.doctor = (await user('doctor', 'Dr Orderer')).token;
  tokens.technician = (await user('assistant', 'Tech Rahim', 'radiology_technician')).token;
  tokens.radiologist = (await user('doctor', 'Dr Radiologist', 'radiologist')).token;
  for (const key of ['patient', 'otherPatient'] as const) {
    const { u, token } = await user('patient', key);
    const p = await prisma.patient.create({
      data: { id: `P-IMG-${stamp}-${key}`, organizationId: orgId, name: key, init: 'IP', age: 50, sex: 'M', blood: 'A+', phone: `0149${stamp.slice(-6)}${++seq}` },
    });
    await prisma.patientProfile.create({ data: { userId: u.id, patientId: p.id } });
    if (key === 'patient') patientId = p.id;
    tokens[key] = token;
  }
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
const order = async () => {
  const res = await call('POST', '/imaging/orders', 'doctor', { patientId, modality: 'xray', studyName: 'Chest X-ray PA', clinicalNotes: 'Cough 3 weeks' });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
};
const report = { findings: 'Clear lung fields. No consolidation.', impression: 'Normal chest radiograph.' };

describe('an imaging study from order to signed report', () => {
  let id: string;

  it('is ordered by the doctor and waits on the worklist', async () => {
    id = await order();
    const list = (await call('GET', '/imaging/orders?open=1', 'technician')).json().orders as Array<{ id: string; status: string }>;
    expect(list.find((o) => o.id === id)?.status).toBe('ordered');
  });

  it('cannot be reported before it is performed, and only a technician performs it', async () => {
    expect((await call('PUT', `/imaging/orders/${id}/report`, 'radiologist', report)).statusCode).toBe(409);
    expect((await call('POST', `/imaging/orders/${id}/perform`, 'doctor', {})).statusCode).toBe(403);
    const done = await call('POST', `/imaging/orders/${id}/perform`, 'technician', { studyRef: 'ACC-2201' });
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json()).toMatchObject({ status: 'performed', performedByName: 'Tech Rahim', studyRef: 'ACC-2201' });
    expect((await call('POST', `/imaging/orders/${id}/perform`, 'technician', {})).statusCode).toBe(409);
  });

  it('is reported, and the report can be rewritten until signed', async () => {
    expect((await call('PUT', `/imaging/orders/${id}/report`, 'radiologist', { ...report, impression: 'Draft' })).statusCode).toBe(200);
    const again = await call('PUT', `/imaging/orders/${id}/report`, 'radiologist', report);
    expect(again.json()).toMatchObject({ status: 'reported', impression: report.impression, reportedByName: 'Dr Radiologist' });
  });

  it('is hidden from the patient until signed', async () => {
    expect((await call('GET', '/me/imaging', 'patient')).json().studies).toEqual([]);
  });

  it('is signed only by someone who may sign, once, and is then final', async () => {
    expect((await call('POST', `/imaging/orders/${id}/sign`, 'technician')).statusCode).toBe(403);
    const signs = await Promise.all([call('POST', `/imaging/orders/${id}/sign`, 'radiologist'), call('POST', `/imaging/orders/${id}/sign`, 'radiologist')]);
    expect(signs.map((r) => r.statusCode).sort()).toEqual([200, 409]);

    expect((await call('PUT', `/imaging/orders/${id}/report`, 'radiologist', { ...report, impression: 'Changed after signing' })).statusCode).toBe(409);
    expect((await prisma.imagingOrder.findUniqueOrThrow({ where: { id } })).impression).toBe(report.impression);
  });

  it('reaches the patient it belongs to, and no other', async () => {
    const mine = (await call('GET', '/me/imaging', 'patient')).json().studies as Array<{ id: string; impression: string; signedByName: string }>;
    expect(mine).toEqual([expect.objectContaining({ id, impression: report.impression, signedByName: 'Dr Radiologist' })]);
    expect((await call('GET', '/me/imaging', 'otherPatient')).json().studies).toEqual([]);
  });

  it('can be cancelled only before anyone has acted on it', async () => {
    const fresh = await order();
    expect((await call('POST', `/imaging/orders/${fresh}/cancel`, 'doctor')).json().status).toBe('cancelled');
    expect((await call('POST', `/imaging/orders/${fresh}/perform`, 'technician', {})).statusCode).toBe(409);
    expect((await call('POST', `/imaging/orders/${id}/cancel`, 'doctor')).statusCode).toBe(409);
  });
});
