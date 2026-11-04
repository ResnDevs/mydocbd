import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { bloodBankRoutes } from '../../apps/api/src/routes/blood-bank.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * A unit from collection to transfusion as the people who handle it: the
 * officer receives it, the technician screens and crossmatches it, and a
 * transfusion officer who did not crossmatch it releases it.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let otherOrgId: string;
let otherUnit: string;
const who = ['officer', 'tech', 'transfusion', 'both', 'doctor'] as const;
const tokens = {} as Record<(typeof who)[number], string>;
const patients = {} as Record<'aPos' | 'oNeg' | 'ungrouped', string>;
let donorId: string;
const stamp = `${Date.now()}`;
let seq = 0;
const DAY = 86_400_000;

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
  await app.register(async (api) => bloodBankRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `bb-${stamp}`, name: 'Blood Bank Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<(typeof who)[number], [string, string[]]> = {
    officer: ['assistant', ['blood_bank_officer']],
    tech: ['lab_tech', ['blood_bank_technician']],
    transfusion: ['doctor', ['transfusion_officer']],
    // Crossmatches and may release: the two-person rule is what stops them.
    both: ['doctor', ['blood_bank_officer', 'transfusion_officer']],
    doctor: ['doctor', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `018${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  for (const [key, blood] of [['aPos', 'A+'], ['oNeg', 'O-'], ['ungrouped', 'Unknown']] as const) {
    patients[key] = (
      await prisma.patient.create({ data: { id: `P-BB-${stamp}-${key}`, organizationId: orgId, name: key, init: 'BB', age: 40, sex: 'F', blood, phone: `0137${stamp.slice(-6)}${++seq}` } })
    ).id;
  }
  donorId = (await prisma.bloodDonor.create({ data: { organizationId: orgId, name: 'Donor Dipu', mobile: `0136${stamp.slice(-7)}`, bloodGroup: 'A+' } })).id;

  // Another clinic's B+ unit, already past its expiry: neither this clinic's stock nor its sweep may touch it.
  otherOrgId = (await prisma.organization.create({ data: { slug: `bb-other-${stamp}`, name: 'Other Blood Bank', timezone: 'Asia/Dhaka' } })).id;
  otherUnit = (
    await prisma.bloodUnit.create({
      data: { organizationId: otherOrgId, unitNo: `O-${stamp}`, bloodGroup: 'B+', component: 'packed_red_cells', volumeMl: 300, collectedAt: new Date(Date.now() - 50 * DAY), expiresAt: new Date(Date.now() + DAY), status: 'available', receivedById: 'x' },
    })
  ).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  if (otherOrgId) await deleteOrganization(otherOrgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: (typeof who)[number], payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const negative = { hiv: 'negative', hbsag: 'negative', hcv: 'negative', syphilis: 'negative', malaria: 'negative' };
const receive = async (bloodGroup: string, component = 'packed_red_cells', extra: Record<string, unknown> = {}) => {
  const res = await call('POST', '/blood/units', 'officer', { unitNo: `U-${stamp}-${++seq}`, bloodGroup, component, volumeMl: 350, collectedAt: new Date(Date.now() - DAY).toISOString(), ...extra });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
};
const screened = async (bloodGroup: string, component?: string) => {
  const id = await receive(bloodGroup, component);
  expect((await call('POST', `/blood/units/${id}/screen`, 'tech', negative)).statusCode).toBe(200);
  return id;
};
const crossmatch = (id: string, patientId: string, result: string, as: (typeof who)[number] = 'tech') => call('POST', `/blood/units/${id}/crossmatch`, as, { patientId, result });

describe('the blood bank', () => {
  it('receives a unit into quarantine, with its shelf life, and credits the donor', async () => {
    const res = await call('POST', '/blood/units', 'officer', { unitNo: `U-${stamp}-donor`, donorId, bloodGroup: 'A+', component: 'platelets', volumeMl: 50, collectedAt: new Date().toISOString() });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ status: 'quarantine', donorName: 'Donor Dipu' });
    expect(new Date(res.json().expiresAt).getTime() - new Date(res.json().collectedAt).getTime()).toBe(5 * DAY);
    expect((await prisma.bloodDonor.findUniqueOrThrow({ where: { id: donorId } })).donationCount).toBe(1);

    expect((await call('POST', '/blood/units', 'officer', { unitNo: `U-${stamp}-donor`, bloodGroup: 'A+', component: 'plasma', volumeMl: 200, collectedAt: new Date().toISOString() })).statusCode).toBe(409);
    const stale = { unitNo: `U-${stamp}-stale`, bloodGroup: 'A+', component: 'whole_blood', volumeMl: 450, collectedAt: new Date(Date.now() - 40 * DAY).toISOString() };
    expect((await call('POST', '/blood/units', 'officer', stale)).statusCode).toBe(400);
    expect((await call('POST', '/blood/units', 'tech', { ...stale, unitNo: 'tech', collectedAt: new Date().toISOString() })).statusCode).toBe(403);
  });

  it('releases nothing from quarantine, and discards a unit reactive on any test', async () => {
    const id = await receive('A+');
    expect((await crossmatch(id, patients.aPos, 'compatible')).statusCode).toBe(409);
    expect((await call('POST', `/blood/units/${id}/screen`, 'tech', { ...negative, malaria: undefined })).statusCode).toBe(400);
    const res = await call('POST', `/blood/units/${id}/screen`, 'tech', { ...negative, hbsag: 'reactive' });
    expect(res.json()).toMatchObject({ status: 'discarded', discardReason: 'Reactive on screening: hbsag' });
    expect((await call('POST', `/blood/units/${id}/screen`, 'tech', negative)).statusCode).toBe(409);
    expect((await crossmatch(id, patients.aPos, 'compatible')).statusCode).toBe(409);
  });

  it('refuses a "compatible" crossmatch the groups forbid, and reserves a unit for one patient only', async () => {
    const id = await screened('A+');
    expect((await crossmatch(id, patients.oNeg, 'compatible')).statusCode).toBe(409);
    expect((await crossmatch(id, patients.ungrouped, 'compatible')).statusCode).toBe(409);
    // Incompatible is always a recordable result, and leaves the unit in stock.
    expect((await crossmatch(id, patients.oNeg, 'incompatible')).json()).toMatchObject({ unitStatus: 'available' });

    // Two A-compatible patients at once: one reservation.
    const aPos2 = (await prisma.patient.create({ data: { id: `P-BB-${stamp}-a2`, organizationId: orgId, name: 'a2', init: 'A', age: 30, sex: 'M', blood: 'A+', phone: `0135${stamp.slice(-7)}` } })).id;
    const both = await Promise.all([crossmatch(id, patients.aPos, 'compatible'), crossmatch(id, aPos2, 'compatible')]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id } })).status).toBe('reserved');

    // O- cells go to anyone; AB plasma goes to anyone.
    expect((await crossmatch(await screened('O-'), patients.oNeg, 'compatible')).statusCode).toBe(201);
    expect((await crossmatch(await screened('AB+', 'plasma'), patients.oNeg, 'compatible')).statusCode).toBe(201);
  });

  it('is released by a transfusion officer who did not crossmatch it, to that patient, once', async () => {
    const id = await screened('O+');
    expect((await crossmatch(id, patients.aPos, 'compatible')).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${id}/release`, 'doctor', { patientId: patients.aPos })).statusCode).toBe(403);
    expect((await call('POST', `/blood/units/${id}/release`, 'transfusion', { patientId: patients.oNeg })).statusCode).toBe(409);

    const released = await Promise.all([
      call('POST', `/blood/units/${id}/release`, 'transfusion', { patientId: patients.aPos }),
      call('POST', `/blood/units/${id}/release`, 'transfusion', { patientId: patients.aPos }),
    ]);
    expect(released.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await prisma.bloodIssue.count({ where: { unitId: id } })).toBe(1);
    expect((await call('GET', `/blood/units/${id}`, 'officer')).json().issue).toMatchObject({ patient: { id: patients.aPos }, issuedByName: 'transfusion' });

    // Whoever crossmatched a unit does not also release it.
    const own = await screened('O+');
    expect((await crossmatch(own, patients.aPos, 'compatible', 'both')).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${own}/release`, 'both', { patientId: patients.aPos })).statusCode).toBe(403);
    expect((await call('POST', `/blood/units/${own}/release`, 'transfusion', { patientId: patients.aPos })).statusCode).toBe(201);

    // A compatible crossmatch on record is not enough: the unit goes to whoever it is reserved for now.
    const moved = await screened('O-');
    expect((await crossmatch(moved, patients.aPos, 'compatible')).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${moved}/unreserve`, 'officer')).statusCode).toBe(200);
    expect((await crossmatch(moved, patients.oNeg, 'compatible')).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${moved}/release`, 'transfusion', { patientId: patients.aPos })).statusCode).toBe(409);
    expect((await call('POST', `/blood/units/${moved}/release`, 'transfusion', { patientId: patients.oNeg })).statusCode).toBe(201);
  });

  it('never releases an expired unit, and sweeps expired stock', async () => {
    const id = await screened('O+');
    expect((await crossmatch(id, patients.aPos, 'compatible')).statusCode).toBe(201);
    await prisma.bloodUnit.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('POST', `/blood/units/${id}/release`, 'transfusion', { patientId: patients.aPos })).statusCode).toBe(409);
    await prisma.bloodUnit.update({ where: { id: otherUnit }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('POST', '/blood/units/expire', 'officer')).json().expired).toBeGreaterThanOrEqual(1);
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id } })).status).toBe('expired');
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id: otherUnit } })).status).toBe('available');
    await prisma.bloodUnit.update({ where: { id: otherUnit }, data: { expiresAt: new Date(Date.now() + DAY) } });
  });

  it('returns an unused reservation to stock, discards with a reason, and counts what can be issued', async () => {
    const id = await screened('B+');
    expect((await crossmatch(id, patients.aPos, 'compatible')).statusCode).toBe(409);
    const kept = await screened('O-');
    expect((await crossmatch(kept, patients.aPos, 'compatible')).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${kept}/unreserve`, 'officer')).json()).toMatchObject({ status: 'available', reservedFor: null });
    expect((await call('POST', `/blood/units/${id}/discard`, 'officer', { reason: 'Bag leaking' })).json()).toMatchObject({ status: 'discarded', discardReason: 'Bag leaking' });
    expect((await call('POST', `/blood/units/${id}/discard`, 'officer', { reason: 'Again' })).statusCode).toBe(409);
    expect((await call('POST', `/blood/units/${id}/unreserve`, 'officer')).statusCode).toBe(409);

    const stock = (await call('GET', '/blood/stock', 'tech')).json().stock as Array<{ bloodGroup: string; component: string; units: number }>;
    expect(stock.find((s) => s.bloodGroup === 'O-' && s.component === 'packed_red_cells')?.units).toBeGreaterThanOrEqual(1);
    expect(stock.find((s) => s.bloodGroup === 'B+')).toBeUndefined();
  });
});

describe('serology and the transfusion itself', () => {
  it('never passes a positive antibody screen as compatible on immediate spin', async () => {
    const id = await screened('O-');
    const match = (body: Record<string, unknown>) => call('POST', `/blood/units/${id}/crossmatch`, 'tech', { patientId: patients.aPos, result: 'compatible', ...body });
    expect((await match({ antibodyScreen: 'positive' })).statusCode).toBe(409);
    expect((await match({ antibodyScreen: 'positive', method: 'antiglobulin' })).statusCode).toBe(201);
    const detail = (await call('GET', `/blood/units/${id}`, 'officer')).json();
    expect(detail.crossmatches[0]).toMatchObject({ method: 'antiglobulin', antibodyScreen: 'positive' });
  });

  it('records the transfusion with a two-person bedside check, once, and a reaction found later', async () => {
    const id = await screened('O+');
    const notIssued = await call('POST', `/blood/units/${id}/transfusion`, 'transfusion', { secondCheckerName: 'Nurse Nila', startedAt: new Date().toISOString() });
    expect(notIssued.statusCode).toBe(409);
    await crossmatch(id, patients.aPos, 'compatible');
    await call('POST', `/blood/units/${id}/release`, 'transfusion', { patientId: patients.aPos });

    const start = { secondCheckerName: 'Nurse Nila', startedAt: new Date().toISOString() };
    expect((await call('POST', `/blood/units/${id}/transfusion`, 'transfusion', { ...start, secondCheckerName: 'transfusion' })).statusCode).toBe(400);
    expect((await call('POST', `/blood/units/${id}/transfusion`, 'transfusion', { ...start, reaction: 'allergic' })).statusCode).toBe(400);
    expect((await call('POST', `/blood/units/${id}/transfusion`, 'tech', start)).statusCode).toBe(403);
    expect((await call('POST', `/blood/units/${id}/transfusion`, 'transfusion', start)).statusCode).toBe(201);
    expect((await call('POST', `/blood/units/${id}/transfusion`, 'transfusion', start)).statusCode).toBe(409);

    const end = new Date(Date.now() + 3_600_000).toISOString();
    expect((await call('PATCH', `/blood/units/${id}/transfusion`, 'officer', { completedAt: end })).statusCode).toBe(200);
    expect((await call('PATCH', `/blood/units/${id}/transfusion`, 'officer', { completedAt: end })).statusCode).toBe(409);
    expect((await call('PATCH', `/blood/units/${id}/transfusion`, 'officer', { reaction: 'febrile' })).statusCode).toBe(400);
    expect((await call('PATCH', `/blood/units/${id}/transfusion`, 'officer', { reaction: 'febrile', reactionNotes: 'Temperature 38.4 at 40 minutes' })).statusCode).toBe(200);
    expect((await call('GET', `/blood/units/${id}`, 'officer')).json().issue.transfusion).toMatchObject({
      checkedByName: 'transfusion',
      secondCheckerName: 'Nurse Nila',
      reaction: 'febrile',
      completedAt: end,
    });
  });
});

