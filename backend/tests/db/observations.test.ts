import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { observationRoutes } from '../../apps/api/src/routes/observations.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Observation charts on admitted patients, scored as they are recorded, and
 * the critical-care board ranked by that score.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const tokens = {} as Record<'nurse' | 'patient', string>;
const adm = {} as Record<'icuA' | 'icuB' | 'general' | 'discharged', string>;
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
  await app.register(async (api) => observationRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `obs-${stamp}`, name: 'Observation Clinic', timezone: 'Asia/Dhaka' } })).id;
  for (const [key, role, preset] of [['nurse', 'assistant', 'icu_staff'], ['patient', 'patient', null]] as const) {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0132${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  const icu = await prisma.ward.create({ data: { organizationId: orgId, name: 'ICU', kind: 'icu' } });
  const general = await prisma.ward.create({ data: { organizationId: orgId, name: 'General', kind: 'general' } });
  for (const [key, ward, status] of [['icuA', icu, 'admitted'], ['icuB', icu, 'admitted'], ['general', general, 'admitted'], ['discharged', icu, 'discharged']] as const) {
    const patient = await prisma.patient.create({ data: { id: `P-OBS-${stamp}-${key}`, organizationId: orgId, name: key, init: 'O', age: 60, sex: 'F', blood: 'O+', phone: `0131${stamp.slice(-6)}${++seq}` } });
    const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: `${key}-bed`, status: status === 'admitted' ? 'occupied' : 'free' } });
    adm[key] = (await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, bedId: bed.id, wardId: ward.id, status, ...(status === 'discharged' && { dischargedAt: new Date() }) } })).id;
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: keyof typeof tokens, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const normal = { respiratoryRate: 16, spo2: 98, onOxygen: false, systolicBp: 120, heartRate: 70, consciousness: 'A', temperature: 37 };

describe('observation charts', () => {
  it('scores an observation set as it is recorded', async () => {
    const sick = await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, respiratoryRate: 26, spo2: 90, onOxygen: true, heartRate: 120 });
    expect(sick.statusCode, sick.body).toBe(201);
    // 3 (RR) + 3 (SpO2) + 2 (oxygen) + 2 (HR) = 10.
    expect(sick.json()).toMatchObject({ news2: 10, redFlag: true, risk: 'high', scale: 1, recordedByName: 'nurse' });
    expect((await call('POST', `/admissions/${adm.icuB}/observations`, 'nurse', { ...normal, consciousness: 'V' })).json()).toMatchObject({ news2: 3, risk: 'low-medium' });
    expect((await call('POST', `/admissions/${adm.general}/observations`, 'nurse', normal)).json()).toMatchObject({ news2: 0, risk: 'low' });
  });

  it('records only on a current admission, and refuses nonsense', async () => {
    expect((await call('POST', `/admissions/${adm.discharged}/observations`, 'nurse', normal)).statusCode).toBe(409);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, spo2: 140 })).statusCode).toBe(400);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, consciousness: 'X' })).statusCode).toBe(400);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'patient', normal)).statusCode).toBe(403);
  });

  it('ranks critical care by the latest score, and leaves general wards off unless asked', async () => {
    const board = (await call('GET', '/observations/board', 'nurse')).json().patients as Array<{ admissionId: string; latest: { news2: number } | null }>;
    expect(board.map((p) => p.admissionId)).toEqual([adm.icuA, adm.icuB]);
    const all = (await call('GET', '/observations/board?all=1', 'nurse')).json().patients as Array<{ admissionId: string }>;
    expect(all.map((p) => p.admissionId)).toEqual([adm.icuA, adm.icuB, adm.general]);

    // A newer set replaces the older one on the board.
    await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', normal);
    const again = (await call('GET', '/observations/board', 'nurse')).json().patients as Array<{ admissionId: string; latest: { news2: number } }>;
    expect(again.map((p) => [p.admissionId, p.latest.news2])).toEqual([
      [adm.icuB, 3],
      [adm.icuA, 0],
    ]);
    const chart = (await call('GET', `/admissions/${adm.icuA}/observations`, 'nurse')).json();
    expect(chart.observations.map((o: { news2: number }) => o.news2)).toEqual([0, 10]);
  });
});
