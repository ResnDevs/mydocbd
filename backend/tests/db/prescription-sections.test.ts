import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { prescriptionRoutes } from '../../apps/api/src/routes/prescriptions.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * The prescription's sections beside the diagnosis and the medicines: chief
 * complaints, examination, history, investigations and follow-up. They are
 * saved with a draft, kept when it is issued, shown on the patient's link,
 * recorded in the patient's history, carried by a correction unless it
 * corrects them, left behind by a refill, and refused when they are not what
 * a prescription can say.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId = '';
let patientId = '';
let doctorToken = '';
const stamp = `${Date.now()}`;

const SECTIONS = {
  chiefComplaints: ['Fever for 3 days', 'Dry cough'],
  examination: { bp: '130/85', pulse: 96, tempF: 101.2, spo2: 97, weightKg: 64.5, notes: 'Throat congested. Chest: clear.' },
  history: 'Known asthmatic since childhood. No drug allergy.',
  investigations: ['CBC', 'Chest X-ray P/A view'],
  followUpDays: 7,
  followUpNote: 'with the reports',
};

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if ((err as { issues?: unknown[] }).issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: err.message });
  });
  await app.register(async (api) => prescriptionRoutes(api), { prefix: '/api/v1' });
  await app.ready();
  orgId = (await prisma.organization.create({ data: { slug: `rxsec-${stamp}`, name: 'Sections Clinic', timezone: 'Asia/Dhaka' } })).id;
  const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0185${stamp.slice(-7)}`, role: 'doctor' as never, name: 'Dr Sections' } });
  doctorToken = app.jwt.sign({ sub: doctorUser.id, orgId, role: 'doctor' as never, name: doctorUser.name });
  await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'Medicine', init: 'DS', grad: 'none' } });
  patientId = (await prisma.patient.create({ data: { id: `P-RXSEC-${stamp}`, organizationId: orgId, name: 'Sections Patient', init: 'SP', age: 29, sex: 'F', blood: 'A+', phone: `0186${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${doctorToken}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const line = { name: 'Napa', generic: 'Paracetamol', dose: '1+1+1', timing: 'After meal', duration: '5 days' };

describe('the sections of a prescription', () => {
  it('are saved with a draft, changed by a later save, and kept when it is issued', async () => {
    const draft = await call('POST', '/prescriptions', { patientId, dx: 'Viral fever', lines: [line], ...SECTIONS });
    expect(draft.statusCode, draft.body).toBe(201);
    expect(draft.json()).toMatchObject(SECTIONS);

    // A save that leaves a section out leaves it as it was.
    const edit = await call('PUT', `/prescriptions/${draft.json().id}`, { investigations: ['CBC', 'Dengue NS1'] });
    expect(edit.statusCode, edit.body).toBe(200);
    expect(edit.json().investigations).toEqual(['CBC', 'Dengue NS1']);
    expect(edit.json().chiefComplaints).toEqual(SECTIONS.chiefComplaints);

    const issued = await call('POST', `/prescriptions/${draft.json().id}/issue`, { followUpDays: 5 });
    expect(issued.statusCode, issued.body).toBe(200);
    const row = await prisma.prescription.findUniqueOrThrow({ where: { id: draft.json().id } });
    expect(row).toMatchObject({ status: 'issued', followUpDays: 5, followUpNote: 'with the reports', history: SECTIONS.history });
    expect(row.examination).toEqual(SECTIONS.examination);

    // The patient's link shows them, and the history records them.
    const pub = await app.inject({ method: 'GET', url: `/api/v1/rx/${issued.json().shareToken}` });
    expect(pub.statusCode).toBe(200);
    expect(pub.json()).toMatchObject({ chiefComplaints: SECTIONS.chiefComplaints, investigations: ['CBC', 'Dengue NS1'], followUpDays: 5 });
    const event = await prisma.historyEvent.findFirstOrThrow({ where: { patientId, type: 'Prescription' }, orderBy: { createdAt: 'desc' } });
    expect(event.payload).toMatchObject({ chiefComplaints: SECTIONS.chiefComplaints, investigations: ['CBC', 'Dengue NS1'], followUpDays: 5 });
  });

  it('are carried by a correction unless it corrects them', async () => {
    const draft = await call('POST', '/prescriptions', { patientId, dx: 'Viral fever', lines: [line], ...SECTIONS });
    await call('POST', `/prescriptions/${draft.json().id}/issue`, {});
    const fixed = await call('POST', `/prescriptions/${draft.json().id}/amend`, { reason: 'Wrong dose', lines: [{ ...line, dose: '1+0+1' }], investigations: ['CBC'] });
    expect(fixed.statusCode, fixed.body).toBe(201);
    const correction = await prisma.prescription.findFirstOrThrow({ where: { amendsId: draft.json().id } });
    expect(correction.investigations).toEqual(['CBC']);
    expect(correction.chiefComplaints).toEqual(SECTIONS.chiefComplaints);
    expect(correction.examination).toEqual(SECTIONS.examination);
    expect(correction.followUpDays).toBe(7);
  });

  it('refuses what a prescription cannot say', async () => {
    const bad: Array<[string, Record<string, unknown>]> = [
      ['blood pressure that is not a reading', { examination: { bp: 'high' } }],
      ['a pulse no one has', { examination: { pulse: 900 } }],
      ['a temperature in Celsius where Fahrenheit is asked', { examination: { tempF: 38.5 } }],
      ['an examination field that does not exist', { examination: { mood: 'happy' } }],
      ['a follow-up of no days', { followUpDays: 0 }],
      ['a follow-up years away', { followUpDays: 900 }],
      ['an empty complaint', { chiefComplaints: [''] }],
      ['forty-one investigations', { investigations: Array.from({ length: 41 }, (_, i) => `Test ${i}`) }],
    ];
    for (const [why, body] of bad) {
      const res = await call('POST', '/prescriptions', { patientId, lines: [line], ...body });
      expect(res.statusCode, why).toBe(400);
    }
  });

  it('are held to the follow-up range by the database too', async () => {
    const rx = await prisma.prescription.findFirstOrThrow({ where: { patient: { organizationId: orgId } } });
    await expect(prisma.prescription.update({ where: { id: rx.id }, data: { followUpDays: 0 } })).rejects.toThrow(/Prescription_followUpDays_range/);
  });
});
