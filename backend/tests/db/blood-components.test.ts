import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { bloodBankRoutes } from '../../apps/api/src/routes/blood-bank.js';
import { bloodColdChainRoutes } from '../../apps/api/src/routes/blood-cold-chain.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Phase 7 of the blood bank: group rules with notes for platelets, whole blood
 * and cryoprecipitate; components prepared from whole blood; fridges whose
 * out-of-range readings hold the units inside; the haemovigilance report.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const who = ['officer', 'tech', 'transfusion', 'reviewer', 'doctor'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
const patients = {} as Record<'aPos' | 'aNegWoman' | 'aNegMan', string>;
const stamp = `${Date.now()}`;
let seq = 0;
const DAY = 86_400_000;
const CLEAN = { hiv: 'negative', hbsag: 'negative', hcv: 'negative', syphilis: 'negative', malaria: 'negative' };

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
      await bloodBankRoutes(api);
      await bloodColdChainRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `bc-${stamp}`, name: 'Blood Components Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<Who, [string, string[]]> = {
    officer: ['assistant', ['blood_bank_officer']],
    tech: ['lab_tech', ['blood_bank_technician']],
    transfusion: ['doctor', ['transfusion_officer']],
    reviewer: ['assistant', ['quality_manager']],
    doctor: ['doctor', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `015${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } })).id } });
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
    users[key] = u.id;
  }
  for (const [key, blood, sex, age] of [['aPos', 'A+', 'M', 60], ['aNegWoman', 'A-', 'F', 30], ['aNegMan', 'A-', 'M', 30]] as const) {
    patients[key] = (await prisma.patient.create({ data: { id: `P-BC-${stamp}-${key}`, organizationId: orgId, name: `Patient ${key}`, init: 'BC', age, sex, blood, phone: `0135${stamp.slice(-6)}${++seq}` } })).id;
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: Who, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
/** An available, screened unit. */
const unit = async (bloodGroup: string, component: string, extra: Record<string, unknown> = {}) =>
  (
    await prisma.bloodUnit.create({
      data: { organizationId: orgId, unitNo: `BC-${stamp}-${++seq}`, bloodGroup, component, volumeMl: 450, collectedAt: new Date(Date.now() - DAY), expiresAt: new Date(Date.now() + 20 * DAY), status: 'available', screening: CLEAN, screenedAt: new Date(), screenedByName: 'tech', receivedById: 'x', ...extra },
    })
  ).id;
const match = (id: string, patientId: string, extra: Record<string, unknown> = {}) => call('POST', `/blood/units/${id}/crossmatch`, 'tech', { patientId, result: 'compatible', method: 'antiglobulin', antibodyScreen: 'negative', ...extra });
const fridge = async (kind: string) => (await call('POST', '/blood/fridges', 'officer', { name: `${kind} ${++seq}`, kind })).json().id as string;

describe('group rules for every component', () => {
  it('match ABO-identical platelets plainly and refuse platelets whose plasma is against the patient', async () => {
    expect((await match(await unit('A+', 'platelets'), patients.aPos)).statusCode).toBe(201);
    const o = await match(await unit('O+', 'platelets'), patients.aPos);
    expect(o.statusCode).toBe(409);
    expect(o.json().error).toContain('not plasma-compatible');
  });

  it('take a plasma-compatible platelet of another group only when its note is accepted, and keep the note', async () => {
    const id = await unit('AB+', 'platelets');
    const without = await match(id, patients.aPos);
    expect(without.statusCode).toBe(409);
    expect(without.json().error).toContain('Accept the note');
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id } })).status).toBe('available');
    expect((await match(id, patients.aPos, { acceptNote: true })).statusCode).toBe(201);
    const kept = await prisma.bloodCrossmatch.findFirstOrThrow({ where: { unitId: id } });
    expect(kept.groupNote).toContain('ABO non-identical platelets');
    expect((await call('GET', `/blood/units/${id}`, 'tech')).json().crossmatches[0].groupNote).toContain('non-identical');
  });

  it('name anti-D for Rh-positive platelets to an Rh-negative woman of child-bearing age', async () => {
    const woman = await match(await unit('A+', 'platelets'), patients.aNegWoman);
    expect(woman.json().error).toContain('give anti-D');
    const man = await match(await unit('A+', 'platelets'), patients.aNegMan);
    expect(man.json().error).toContain('consider anti-D');
  });

  it('note whole blood of another group, and treat cryoprecipitate as plasma', async () => {
    expect((await match(await unit('O+', 'whole_blood'), patients.aPos)).json().error).toContain('ABO-identical is preferred');
    expect((await match(await unit('A+', 'whole_blood'), patients.aPos)).statusCode).toBe(201);
    expect((await match(await unit('O+', 'cryoprecipitate'), patients.aPos)).statusCode).toBe(409);
    expect((await match(await unit('AB-', 'cryoprecipitate'), patients.aPos)).statusCode).toBe(201);
  });
});

describe('components prepared from whole blood', () => {
  const split = (id: string, components: unknown[], as: Who = 'officer') => call('POST', `/blood/units/${id}/split`, as, { components });
  const parts = () => [
    { component: 'packed_red_cells', unitNo: `RC-${stamp}-${++seq}`, volumeMl: 250 },
    { component: 'platelets', unitNo: `PL-${stamp}-${++seq}`, volumeMl: 50 },
    { component: 'plasma', unitNo: `FP-${stamp}-${++seq}`, volumeMl: 120 },
  ];

  it('inherit the group, donor, collection and screening, with their own shelf lives, and close the parent', async () => {
    const donor = await prisma.bloodDonor.create({ data: { organizationId: orgId, name: 'Donor Rumi', mobile: `0134${stamp.slice(-7)}`, bloodGroup: 'B+' } });
    const id = await unit('B+', 'whole_blood', { donorId: donor.id, donorName: donor.name });
    const res = await split(id, parts());
    expect(res.statusCode, res.body).toBe(201);
    const made = res.json().components as Array<{ id: string; component: string; bloodGroup: string; status: string; parentUnitId: string; expiresAt: string; collectedAt: string }>;
    expect(made.map((c) => c.component).sort()).toEqual(['packed_red_cells', 'plasma', 'platelets']);
    const parent = await prisma.bloodUnit.findUniqueOrThrow({ where: { id } });
    expect(parent.status).toBe('processed');
    for (const c of made) {
      const row = await prisma.bloodUnit.findUniqueOrThrow({ where: { id: c.id } });
      expect(row).toMatchObject({ bloodGroup: 'B+', status: 'available', parentUnitId: id, donorId: donor.id, donorName: 'Donor Rumi' });
      expect(row.collectedAt.getTime()).toBe(parent.collectedAt.getTime());
      expect(row.screening).toEqual(CLEAN);
    }
    const days = (c: (typeof made)[number]) => Math.round((new Date(c.expiresAt).getTime() - parent.collectedAt.getTime()) / DAY);
    expect(Object.fromEntries(made.map((c) => [c.component, days(c)]))).toEqual({ packed_red_cells: 42, platelets: 5, plasma: 365 });
    expect((await split(id, parts())).statusCode).toBe(409);
  });

  it('are refused for anything but unsplit, unexpired whole blood, beyond its volume, or past their own shelf life', async () => {
    const cells = await split(await unit('O+', 'packed_red_cells'), parts());
    expect(cells.statusCode).toBe(409);
    expect(cells.json().error).toContain('Only whole blood');
    const expired = await split(await unit('O+', 'whole_blood', { expiresAt: new Date(Date.now() - 60_000) }), parts());
    expect(expired.statusCode).toBe(409);
    expect(expired.json().error).toContain('expired');
    expect((await split(await unit('O+', 'whole_blood', { status: 'issued' }), parts())).statusCode).toBe(409);
    const id = await unit('O+', 'whole_blood');
    expect((await split(id, [{ component: 'plasma', unitNo: `X-${++seq}`, volumeMl: 300 }, { component: 'platelets', unitNo: `Y-${++seq}`, volumeMl: 200 }])).statusCode).toBe(400);
    expect((await split(id, [{ component: 'plasma', unitNo: `X-${++seq}`, volumeMl: 100 }, { component: 'plasma', unitNo: `Y-${++seq}`, volumeMl: 100 }])).statusCode).toBe(400);
    expect((await split(id, parts(), 'tech')).statusCode).toBe(403);
    const old = await unit('O+', 'whole_blood', { collectedAt: new Date(Date.now() - 6 * DAY) });
    const late = await split(old, parts());
    expect(late.statusCode).toBe(400);
    expect(late.json().error).toContain('platelets');
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id: old } })).status).toBe('available');
    // A unit number already in use refuses the whole split.
    const taken = (await prisma.bloodUnit.findUniqueOrThrow({ where: { id: await unit('O+', 'plasma') } })).unitNo;
    expect((await split(id, [{ component: 'plasma', unitNo: taken, volumeMl: 100 }])).statusCode).toBe(409);
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id } })).status).toBe('available');
  });

  it('are refused while the whole-blood unit is on a cold-chain hold', async () => {
    const red = await fridge('red_cells');
    const id = await unit('O+', 'whole_blood', { fridgeId: red });
    await call('POST', `/blood/fridges/${red}/readings`, 'tech', { celsius: 9, note: 'Alarm' });
    const res = await split(id, parts());
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toContain('on hold');
    expect(await prisma.bloodUnit.count({ where: { parentUnitId: id } })).toBe(0);
  });

  it('keep a quarantined parent’s components in quarantine', async () => {
    const id = await unit('A+', 'whole_blood', { status: 'quarantine', screening: null, screenedAt: null, screenedByName: null });
    const res = await split(id, [{ component: 'packed_red_cells', unitNo: `Q-${stamp}-${++seq}`, volumeMl: 250 }]);
    expect(res.json().components[0].status).toBe('quarantine');
  });
});

describe('the cold chain', () => {
  const read = (fridgeId: string, celsius: number, extra: Record<string, unknown> = {}, as: Who = 'tech') => call('POST', `/blood/fridges/${fridgeId}/readings`, as, { celsius, ...extra });

  it('stores a unit only in a fridge of its kind', async () => {
    const red = await fridge('red_cells');
    const plt = await fridge('platelets');
    const cells = await unit('O-', 'packed_red_cells');
    expect((await call('POST', `/blood/units/${cells}/store`, 'officer', { fridgeId: plt })).statusCode).toBe(409);
    expect((await call('POST', `/blood/units/${cells}/store`, 'officer', { fridgeId: red })).json().fridge.id).toBe(red);
    expect((await call('POST', `/blood/units/${await unit('O-', 'plasma', { status: 'issued' })}/store`, 'officer', { fridgeId: await fridge('plasma') })).statusCode).toBe(409);
    expect((await call('POST', `/blood/units/${cells}/store`, 'tech', { fridgeId: red })).statusCode).toBe(403);
    const spare = await fridge('red_cells');
    await call('PATCH', `/blood/fridges/${spare}`, 'officer', { active: false });
    const closed = await call('POST', `/blood/units/${cells}/store`, 'officer', { fridgeId: spare });
    expect(closed.statusCode).toBe(409);
    expect(closed.json().error).toContain('out of use');
  });

  it('holds every unit not yet issued when a reading is out of range, and tells the officers', async () => {
    const red = await fridge('red_cells');
    const [cells, reserved, issued] = [await unit('A+', 'packed_red_cells', { fridgeId: red }), await unit('A+', 'packed_red_cells', { fridgeId: red }), await unit('A+', 'packed_red_cells', { fridgeId: red, status: 'issued' })];
    await match(reserved, patients.aPos);

    const fine = await read(red, 4.2);
    expect(fine.json()).toMatchObject({ inRange: true, held: 0 });
    expect((await read(red, 8.5)).statusCode).toBe(400); // out of range needs what was done
    const hot = await read(red, 8.5, { note: 'Door left open; closed and moved to spare' });
    expect(hot.json()).toMatchObject({ inRange: false, held: 2 });
    expect(await prisma.bloodColdChainHold.count({ where: { unitId: issued } })).toBe(0);
    const told = await prisma.notification.findMany({ where: { meta: hot.json().id } });
    expect(told.map((n) => n.userId)).toContain(users.officer);
    expect(told.map((n) => n.userId)).not.toContain(users.tech);

    // Held: neither matched nor released.
    const m = await match(cells, patients.aPos);
    expect(m.statusCode).toBe(409);
    expect(m.json().error).toContain('on hold');
    const rel = await call('POST', `/blood/units/${reserved}/release`, 'transfusion', { patientId: patients.aPos });
    expect(rel.statusCode).toBe(409);
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id: reserved } })).status).toBe('reserved');
    expect((await call('GET', `/blood/units/${cells}`, 'tech')).json().onHold).toBe(true);

    const holds = (await call('GET', '/blood/holds', 'officer')).json().holds as Array<{ id: string; unit: { id: string } }>;
    const of = (u: string) => holds.find((h) => h.unit.id === u)!.id;
    expect((await call('POST', `/blood/holds/${of(cells)}/decide`, 'tech', { decision: 'keep', note: 'Within 30 minutes' })).statusCode).toBe(403);
    expect((await call('POST', `/blood/holds/${of(cells)}/decide`, 'officer', { decision: 'keep', note: 'Out of range under 30 minutes' })).json().onHold).toBe(false);
    expect((await call('POST', `/blood/holds/${of(cells)}/decide`, 'officer', { decision: 'keep', note: 'Again' })).statusCode).toBe(409);
    expect((await match(cells, patients.aPos)).statusCode).toBe(201);

    const gone = await call('POST', `/blood/holds/${of(reserved)}/decide`, 'officer', { decision: 'discard', note: 'Too long out of range' });
    expect(gone.json()).toMatchObject({ status: 'discarded', onHold: false });
    expect(gone.json().discardReason).toContain('Cold chain');
  });

  it('decides every open hold on a unit at once, and lists fridges with their last reading and what is overdue', async () => {
    const red = await fridge('red_cells');
    const cells = await unit('B+', 'packed_red_cells', { fridgeId: red });
    await read(red, 9, { note: 'Alarm' });
    await read(red, 10, { note: 'Still warm' });
    expect(await prisma.bloodColdChainHold.count({ where: { unitId: cells, decidedAt: null } })).toBe(2);
    const hold = await prisma.bloodColdChainHold.findFirstOrThrow({ where: { unitId: cells } });
    await call('POST', `/blood/holds/${hold.id}/decide`, 'officer', { decision: 'keep', note: 'Engineer confirmed probe fault' });
    expect(await prisma.bloodColdChainHold.count({ where: { unitId: cells, decidedAt: null } })).toBe(0);

    const empty = await fridge('platelets');
    const list = (await call('GET', '/blood/fridges', 'tech')).json().fridges as Array<{ id: string; readingDue: boolean; lastReading: { celsius: number } | null; units: number }>;
    expect(list.find((f) => f.id === red)).toMatchObject({ readingDue: false, lastReading: { celsius: 10 }, units: 1 });
    expect(list.find((f) => f.id === empty)).toMatchObject({ readingDue: true, lastReading: null });
    expect((await call('GET', `/blood/fridges/${red}/readings`, 'tech')).json().readings).toHaveLength(2);
    expect((await call('PATCH', `/blood/fridges/${red}`, 'officer', { active: false })).statusCode).toBe(409);
    expect((await call('PATCH', `/blood/fridges/${empty}`, 'officer', { active: false })).json().active).toBe(false);
    expect((await read(empty, 22)).statusCode).toBe(409);
  });

  it('refuses a reading from the future, a fridge named twice, and readings from someone without the bench', async () => {
    const plasma = await fridge('plasma');
    expect((await read(plasma, -30, { readAt: new Date(Date.now() + 3_600_000).toISOString() })).statusCode).toBe(400);
    expect((await read(plasma, -30, {}, 'doctor')).statusCode).toBe(403);
    expect((await read(plasma, -30)).json().inRange).toBe(true);
    expect((await read(plasma, -18, { note: 'Defrost cycle' })).json().inRange).toBe(false);
    const name = (await prisma.bloodFridge.findUniqueOrThrow({ where: { id: plasma } })).name;
    expect((await call('POST', '/blood/fridges', 'officer', { name, kind: 'plasma' })).statusCode).toBe(409);
  });
});

describe('the haemovigilance report', () => {
  it('counts reactions by type and component against the transfusions, names no patient, and gives a CSV', async () => {
    const tx = async (component: string, reaction: string) => {
      const id = await unit('O-', component, { status: 'issued' });
      const issue = await prisma.bloodIssue.create({ data: { organizationId: orgId, unitId: id, patientId: patients.aPos, crossmatchId: 'x', issuedById: 'x', issuedByName: 'x' } });
      const t = await prisma.bloodTransfusion.create({ data: { organizationId: orgId, issueId: issue.id, checkedByName: 'a', secondCheckerName: 'b', startedAt: new Date(Date.now() - 2 * DAY), recordedByName: 'a', reaction, reactionNotes: reaction === 'none' ? null : 'Fever' } });
      if (reaction !== 'none') await prisma.incident.create({ data: { organizationId: orgId, kind: 'transfusion', occurredAt: t.startedAt, location: 'Ward', narrative: 'Reaction to a unit', patientId: patients.aPos, transfusionId: t.id, reportedById: 'x', reportedByName: 'x' } });
    };
    await tx('packed_red_cells', 'none');
    await tx('packed_red_cells', 'none');
    await tx('packed_red_cells', 'febrile');
    await tx('platelets', 'allergic');

    const res = await call('GET', '/blood/haemovigilance', 'officer');
    expect(res.statusCode, res.body).toBe(200);
    const r = res.json();
    expect(r).toMatchObject({ transfusions: 4, reactions: 2, ratePer100: 50 });
    expect(r.byReaction).toEqual(expect.arrayContaining([{ key: 'febrile', count: 1 }, { key: 'allergic', count: 1 }]));
    expect(r.byComponent).toEqual(expect.arrayContaining([{ key: 'packed_red_cells', count: 1 }, { key: 'platelets', count: 1 }]));
    expect(r.rows.every((row: { incident: number | null; review: string }) => row.incident !== null && row.review === 'open')).toBe(true);
    expect(res.body).not.toContain('Patient aPos');

    const csv = await call('GET', '/blood/haemovigilance?format=csv', 'reviewer');
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\r\n').filter(Boolean)).toHaveLength(3);
    expect((await call('GET', '/blood/haemovigilance', 'tech')).statusCode).toBe(403);
    const before = await call('GET', '/blood/haemovigilance?from=2020-01-01&to=2020-01-31', 'officer');
    expect(before.json()).toMatchObject({ transfusions: 0, reactions: 0, ratePer100: null });
    expect((await call('GET', '/blood/haemovigilance?from=2026-02-01&to=2026-01-01', 'officer')).statusCode).toBe(400);
  });
});
