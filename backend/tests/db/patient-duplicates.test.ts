import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { patientRoutes } from '../../apps/api/src/routes/patients.js';
import { patientMergeRoutes } from '../../apps/api/src/routes/patient-merge.js';
import { refreshNameKeys } from '../../apps/api/src/lib/patient-match.js';
import { nameKey } from '../../apps/api/src/lib/name-key.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Duplicate patients proposed by a similar name as well as the same one: the
 * pairs listed for whoever merges, the warning before a registration, and the
 * stored key kept current whoever wrote the row.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let otherOrgId: string;
const tokens = {} as Record<'desk' | 'doctor' | 'patient', string>;
const stamp = `${Date.now()}`;
let seq = 0;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if ((err as { issues?: unknown }).issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: err.message });
  });
  await app.register(
    async (api) => {
      await patientMergeRoutes(api);
      await patientRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();
  orgId = (await prisma.organization.create({ data: { slug: `pd-${stamp}`, name: 'Duplicates Clinic', timezone: 'Asia/Dhaka' } })).id;
  otherOrgId = (await prisma.organization.create({ data: { slug: `pd-other-${stamp}`, name: 'Other Duplicates Clinic', timezone: 'Asia/Dhaka' } })).id;
  for (const [key, role, preset] of [['desk', 'assistant', 'registration_officer'], ['doctor', 'doctor', null], ['patient', 'patient', null]] as const) {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0148${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } })).id } });
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
});

afterAll(async () => {
  await app?.close();
  for (const id of [orgId, otherOrgId]) if (id) await deleteOrganization(id);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: keyof typeof tokens, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
/** A patient written straight to the table, with no key: as a row from before the key existed. */
const bare = async (name: string, phone: string, extra: Record<string, unknown> = {}, org = orgId) =>
  (await prisma.patient.create({ data: { id: `P-PD-${stamp}-${++seq}`, organizationId: org, name, init: 'P', age: 40, sex: 'M', blood: 'O+', phone, ...extra } })).id;
const pairs = async () => {
  const res = await call('GET', '/patients/duplicates', 'desk');
  expect(res.statusCode, res.body).toBe(200);
  return new Map((res.json().pairs as Array<{ a: { id: string }; b: { id: string }; reason: string; similar: boolean }>).map((p) => [[p.a.id, p.b.id].sort().join('+'), p]));
};
const both = (a: string, b: string) => [a, b].sort().join('+');

describe('duplicates by a similar name', () => {
  it('pairs spellings of one name on the same phone or of the same sex and age, and says why', async () => {
    const md = await bare('Md. Abdur Rahman', '01711000001');
    const full = await bare('Mohammad Abdur Rahaman', '01711000001', { age: 70 });
    const aged = await bare('Muhammed Abdur Rohman', '01822000002', { age: 41 });
    const bangla = await bare('মোঃ আব্দুর রহমান', '01933000003', { age: 40 });
    const found = await pairs();
    expect(found.get(both(md, full))).toMatchObject({ reason: 'similar name, same phone and sex', similar: true });
    expect(found.get(both(md, aged))).toMatchObject({ reason: 'similar name, same sex and age', similar: true });
    expect(found.get(both(md, bangla))).toMatchObject({ reason: 'similar name, same sex and age' });
    // Thirty years apart on different phones: not proposed.
    expect(found.has(both(full, aged))).toBe(false);
  });

  it('leaves a family alone: a similar name on a shared phone with a different sex', async () => {
    const rahim = await bare('Rahim', '01744000004', { sex: 'M', age: 45 });
    const rahima = await bare('Rahima', '01744000004', { sex: 'F', age: 44 });
    const son = await bare('Rahim', '01744000004', { sex: 'M', age: 12 });
    const found = await pairs();
    expect(found.has(both(rahim, rahima))).toBe(false);
    // The same name on one phone is still shown: father and son are for a person to tell apart.
    expect(found.get(both(rahim, son))).toMatchObject({ reason: 'same name and phone', similar: false });
  });

  it('still pairs the exact name as before, and never across clinics', async () => {
    const a = await bare(`Exact Name ${stamp}`, '01755000005', { age: 30, sex: 'F' });
    const b = await bare(`exact  name ${stamp}`, '01766000006', { age: 31, sex: 'F' });
    // Another spelling of a name this clinic holds, on the same phone, in the other clinic.
    // Its id sorts after this clinic's, so the pair would be listed from this clinic's side.
    const far = await bare('Mohammad Abdur Rahman', '01711000001', { id: `P-PD-${stamp}-zz` }, otherOrgId);
    // Keyed, as it would be once its own clinic had looked: still not this clinic's to see.
    await refreshNameKeys(otherOrgId);
    const found = await pairs();
    expect(found.get(both(a, b))).toMatchObject({ reason: 'same name, sex and age', similar: false });
    expect([...found.keys()].some((k) => k.includes(far))).toBe(false);
    expect((await call('GET', '/patients/duplicates', 'doctor')).statusCode).toBe(403);
  });

  it('never pairs names that have no letters', async () => {
    const a = await bare('123', '01777000007');
    const b = await bare('...', '01777000007');
    expect((await pairs()).has(both(a, b))).toBe(false);
  });
});

describe('the stored key', () => {
  it('is set when a patient is registered or renamed through the API', async () => {
    const res = await call('POST', '/patients', 'desk', { name: 'Kamrul Hasan', age: 30, sex: 'M', blood: 'B+', phone: '01788000008' });
    expect(res.statusCode, res.body).toBe(201);
    const id = res.json().id as string;
    expect(await prisma.patient.findUniqueOrThrow({ where: { id } })).toMatchObject({ nameKey: nameKey('Kamrul Hasan'), nameKeyFor: 'Kamrul Hasan' });
    expect((await call('PATCH', `/patients/${id}`, 'desk', { name: 'Kamrul Islam' })).statusCode).toBe(200);
    expect(await prisma.patient.findUniqueOrThrow({ where: { id } })).toMatchObject({ nameKey: nameKey('Kamrul Islam'), nameKeyFor: 'Kamrul Islam' });
    // A change that is not the name leaves the key alone.
    await call('PATCH', `/patients/${id}`, 'desk', { age: 31 });
    expect((await prisma.patient.findUniqueOrThrow({ where: { id } })).nameKey).toBe(nameKey('Kamrul Islam'));
  });

  it('is filled where missing and corrected where the name has changed since, in this clinic only', async () => {
    const missing = await bare('Shahidul Alam', '01799000009');
    const stale = await bare('Nurul Amin', '01799000010', { nameKey: nameKey('Somebody Else'), nameKeyFor: 'Somebody Else' });
    const far = await bare('Shahidul Alam', '01799000011', {}, otherOrgId);
    const r = await refreshNameKeys(orgId);
    expect(r.more).toBe(false);
    expect(r.refreshed).toBeGreaterThanOrEqual(2);
    expect(await prisma.patient.findUniqueOrThrow({ where: { id: missing } })).toMatchObject({ nameKey: nameKey('Shahidul Alam'), nameKeyFor: 'Shahidul Alam' });
    expect(await prisma.patient.findUniqueOrThrow({ where: { id: stale } })).toMatchObject({ nameKey: nameKey('Nurul Amin'), nameKeyFor: 'Nurul Amin' });
    expect((await prisma.patient.findUniqueOrThrow({ where: { id: far } })).nameKey).toBeNull();
    expect((await refreshNameKeys(orgId)).refreshed).toBe(0);
  });

  it('is refreshed in bounded batches, and says when there is more to do', async () => {
    for (let i = 0; i < 3; i++) await bare(`Batch Patient ${i}`, `0170000002${i}`);
    const r = await refreshNameKeys(orgId, 1);
    expect(r.more).toBe(true);
    expect((await refreshNameKeys(orgId)).more).toBe(false);
  });
});

describe('before registering', () => {
  const similar = (q: Record<string, string | number>) => call('GET', `/patients/similar?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString()}`, 'desk');

  it('shows who this might already be, by a similar name with the phone or with sex and age', async () => {
    const existing = await bare('Mst. Salma Akter', '01712300001', { sex: 'F', age: 28 });
    const byPhone = (await similar({ name: 'Mosammat Salma Akhter', phone: '01712300001', sex: 'F', age: 50 })).json().matches as Array<{ id: string; reason: string }>;
    expect(byPhone.find((m) => m.id === existing)).toMatchObject({ reason: 'similar name, same phone and sex' });
    const byAge = (await similar({ name: 'মোসাঃ সালমা আক্তার', phone: '01899999999', sex: 'F', age: 29 })).json().matches as Array<{ id: string; reason: string }>;
    expect(byAge.find((m) => m.id === existing)).toMatchObject({ reason: 'similar name, same sex and age' });
    const exact = (await similar({ name: 'mst.  salma akter', phone: '01712300001' })).json().matches as Array<{ id: string; reason: string }>;
    expect(exact.find((m) => m.id === existing)).toMatchObject({ reason: 'same name and phone' });
    // Another sex, another age and phone, or a different name: nobody.
    expect(((await similar({ name: 'Mosammat Salma Akhter', phone: '01712300001', sex: 'M', age: 28 })).json().matches as Array<{ id: string }>).some((m) => m.id === existing)).toBe(false);
    expect(((await similar({ name: 'Mosammat Salma Akhter', phone: '01800000000', sex: 'F', age: 60 })).json().matches as Array<{ id: string }>).some((m) => m.id === existing)).toBe(false);
    // Within a year either way, and no further.
    expect(((await similar({ name: 'Mosammat Salma Akhter', phone: '01800000000', sex: 'F', age: 27 })).json().matches as Array<{ id: string }>).some((m) => m.id === existing)).toBe(true);
    expect(((await similar({ name: 'Mosammat Salma Akhter', phone: '01800000000', sex: 'F', age: 30 })).json().matches as Array<{ id: string }>).some((m) => m.id === existing)).toBe(false);
    expect(((await similar({ name: 'Salma Khatun', phone: '01712300001', sex: 'F', age: 28 })).json().matches as Array<{ id: string }>).some((m) => m.id === existing)).toBe(false);
  });

  it("finds a row whose key was never set, shows only this clinic's patients, and needs the permission", async () => {
    await bare('Tofazzal Hossain', '01712300002', {}, otherOrgId);
    const mine = await bare('Tofazzal Hossain', '01712300002');
    const res = await similar({ name: 'Tofajjal Hosen', phone: '01712300002', sex: 'M', age: 40 });
    expect((res.json().matches as Array<{ id: string }>).map((m) => m.id)).toEqual([mine]);
    expect((await call('GET', '/patients/similar?name=Tofazzal', 'patient')).statusCode).toBe(403);
    expect((await call('GET', '/patients/similar', 'desk')).statusCode).toBe(400);
  });

  it('tells whoever registers anyway which records it resembles, without counting itself', async () => {
    const first = await call('POST', '/patients', 'desk', { name: 'Anwar Hossain', age: 52, sex: 'M', blood: 'A+', phone: '01712300003' });
    expect(first.json().possibleDuplicates).toEqual([]);
    const second = await call('POST', '/patients', 'desk', { name: 'Md Anowar Hosen', age: 52, sex: 'M', blood: 'A+', phone: '01712300004' });
    // "Md" is part of the key: with and without it are different keys.
    expect(second.json().possibleDuplicates).toEqual([]);
    const third = await call('POST', '/patients', 'desk', { name: 'Anowar Hosen', age: 53, sex: 'M', blood: 'A+', phone: '01712300005' });
    expect(third.statusCode).toBe(201);
    expect((third.json().possibleDuplicates as Array<{ id: string; reason: string }>).map((m) => [m.id, m.reason])).toEqual([[first.json().id, 'similar name, same sex and age']]);
  });
});
