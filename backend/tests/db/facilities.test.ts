import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { equipmentRoutes } from '../../apps/api/src/routes/equipment.js';
import { workOrderRoutes } from '../../apps/api/src/routes/work-orders.js';
import { incidentRoutes } from '../../apps/api/src/routes/incidents.js';
import { bloodBankRoutes } from '../../apps/api/src/routes/blood-bank.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Spare parts drawn for repairs, maintenance contracts, facility work orders,
 * and incidents, with the one a transfusion reaction raises by itself.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const who = ['engineer', 'engineer2', 'ward', 'reporter', 'reviewer', 'transfuser', 'governor'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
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
  await app.register(
    async (api) => {
      await equipmentRoutes(api);
      await workOrderRoutes(api);
      await incidentRoutes(api);
      await bloodBankRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `fac-${stamp}`, name: 'Facilities Clinic', timezone: 'Asia/Dhaka' } })).id;
  // Engineers maintain; the ward (the admin identity) can see equipment and
  // report faults; the maintenance officer reports incidents and the quality
  // manager reviews them; a transfusion officer records transfusions.
  const roles: Record<Who, [string, string[]]> = {
    engineer: ['assistant', ['biomedical_engineer']],
    engineer2: ['assistant', ['biomedical_engineer']],
    ward: ['admin', []],
    reporter: ['assistant', ['maintenance_officer']],
    reviewer: ['assistant', ['quality_manager']],
    transfuser: ['assistant', ['transfusion_officer']],
    // Holds both incident permissions, so only the reporter rule can stop them reviewing their own.
    governor: ['admin', ['infection_control_officer']],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `013${stamp.slice(-6)}${++seq}`, role: role as never, name: `Fac ${key}` } });
    for (const slug of presets) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } })).id } });
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: u.name });
    users[key] = u.id;
  }
  patientId = (await prisma.patient.create({ data: { id: `P-FAC-${stamp}`, organizationId: orgId, name: 'Facilities Patient', init: 'FP', age: 50, sex: 'M', blood: 'O+', phone: `0139${stamp.slice(-7)}` } })).id;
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
const equipment = async (extra: Record<string, unknown> = {}) => (await prisma.equipment.create({ data: { organizationId: orgId, name: `Pump ${++seq}`, status: 'under_maintenance', ...extra } })).id;
/** A stock item with one batch at a known cost. */
const part = async (quantity: number, unitCostBdt = 50, extra: Record<string, unknown> = {}) => {
  const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Fuse ${++seq}`, quantity, ...extra } });
  const b = await prisma.stockBatch.create({ data: { organizationId: orgId, itemId: item.id, batchNo: `F-${seq}`, quantity, receivedQty: quantity, unitCostBdt } });
  await prisma.stockMovement.create({ data: { organizationId: orgId, itemId: item.id, batchId: b.id, delta: quantity, balanceAfter: quantity, reason: 'receive' } });
  return item.id;
};
const onHand = async (id: string) => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).quantity;
const service = (id: string, body: Record<string, unknown>, as: Who = 'engineer') => call('POST', `/equipment/${id}/service`, as, { kind: 'repair', performedBy: 'Engineer', ...body });

describe('spare parts', () => {
  it('are taken from stock with the repair, on the ledger, and their cost goes on the job', async () => {
    const [pump, fuse, seal] = [await equipment(), await part(10, 50), await part(4, 300)];
    const res = await service(pump, { costBdt: 1000, parts: [{ itemId: fuse, quantity: 2 }, { itemId: seal, quantity: 1 }, { itemId: fuse, quantity: 1 }] });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ partsCostBdt: 450, costBdt: 1450, equipment: { status: 'in_service' } });
    expect(await onHand(fuse)).toBe(7);
    expect(await onHand(seal)).toBe(3);
    const moves = await prisma.stockMovement.findMany({ where: { refType: 'equipmentService', refId: res.json().id } });
    expect(moves.reduce((t, m) => t + m.delta, 0)).toBe(-4);
    const detail = (await call('GET', `/equipment/${pump}`, 'ward')).json();
    expect(detail.records[0].parts).toEqual(expect.arrayContaining([expect.objectContaining({ quantity: 3, costBdt: 150 }), expect.objectContaining({ quantity: 1, costBdt: 300 })]));
  });

  it('short of any part, record nothing at all', async () => {
    const [pump, fuse, seal] = [await equipment(), await part(10), await part(1)];
    expect((await service(pump, { parts: [{ itemId: fuse, quantity: 2 }, { itemId: seal, quantity: 2 }] })).statusCode).toBe(409);
    expect(await onHand(fuse)).toBe(10);
    expect(await prisma.equipmentServiceRecord.count({ where: { equipmentId: pump } })).toBe(0);
    expect((await prisma.equipment.findUniqueOrThrow({ where: { id: pump } })).status).toBe('under_maintenance');
  });

  it('are never a controlled drug, nor another clinic’s stock', async () => {
    const pump = await equipment();
    const morphine = await part(5, 10, { controlled: true, controlledSince: new Date(Date.now() - DAY) });
    expect((await service(pump, { parts: [{ itemId: morphine, quantity: 1 }] })).statusCode).toBe(409);
    expect(await onHand(morphine)).toBe(5);
    const other = await prisma.organization.create({ data: { slug: `fac-other-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirs = await prisma.inventoryItem.create({ data: { organizationId: other.id, name: 'Their fuse', quantity: 9 } });
      expect((await service(pump, { parts: [{ itemId: theirs.id, quantity: 1 }] })).statusCode).toBe(404);
      expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: theirs.id } })).quantity).toBe(9);
    } finally {
      await deleteOrganization(other.id);
    }
  });

  it('are offered to the engineer from what is on the shelf, never a controlled drug', async () => {
    const fuse = await part(4);
    const empty = await part(0);
    const morphine = await part(5, 10, { controlled: true, controlledSince: new Date(Date.now() - DAY) });
    const res = await call('GET', '/equipment/parts', 'engineer');
    expect(res.statusCode, res.body).toBe(200);
    const ids = res.json().items.map((i: { id: string }) => i.id);
    expect(ids).toContain(fuse);
    expect(ids).not.toContain(empty);
    expect(ids).not.toContain(morphine);
    expect((await call('GET', '/equipment/parts', 'ward')).statusCode).toBe(403);
  });
});

describe('maintenance contracts', () => {
  const contract = (id: string, body: Record<string, unknown>, as: Who = 'engineer') => call('POST', `/equipment/${id}/contracts`, as, { kind: 'amc', vendor: 'MedServ Ltd', startsOn: '2030-01-01', endsOn: '2030-12-31', costBdt: 50_000, ...body });

  it('never overlap on one item, and ending one early frees the rest of its term', async () => {
    const pump = await equipment({ status: 'in_service' });
    const first = await contract(pump, {});
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json()).toMatchObject({ kind: 'amc', state: 'upcoming' });
    expect((await contract(pump, { startsOn: '2030-12-31', endsOn: '2031-06-30' })).statusCode).toBe(409);
    expect((await contract(pump, { startsOn: '2031-01-01', endsOn: '2031-12-31' })).statusCode).toBe(201);

    expect((await call('POST', `/equipment/contracts/${first.json().id}/end`, 'engineer', { endedOn: '2031-02-01', reason: 'Vendor closed' })).statusCode).toBe(400);
    const ended = await call('POST', `/equipment/contracts/${first.json().id}/end`, 'engineer', { endedOn: '2030-06-30', reason: 'Vendor closed' });
    expect(ended.json()).toMatchObject({ endedOn: '2030-06-30', endReason: 'Vendor closed' });
    expect((await call('POST', `/equipment/contracts/${first.json().id}/end`, 'engineer', { endedOn: '2030-06-30', reason: 'Again' })).statusCode).toBe(409);
    expect((await contract(pump, { vendor: 'New Vendor', startsOn: '2030-07-01', endsOn: '2030-12-31' })).statusCode).toBe(201);
  });

  it('are kept by engineers, seen by those who can see equipment, and shown as running, expiring or ended', async () => {
    const pump = await equipment({ status: 'in_service' });
    const today = new Date().toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
    const past = new Date(Date.now() - 400 * DAY).toISOString().slice(0, 10);
    expect((await contract(pump, {}, 'ward')).statusCode).toBe(403);
    await contract(pump, { kind: 'cmc', startsOn: today, endsOn: soon, coversParts: true });
    await contract(pump, { kind: 'calibration', startsOn: past, endsOn: new Date(Date.now() - 300 * DAY).toISOString().slice(0, 10) });
    const list = (await call('GET', '/equipment/contracts', 'ward')).json().contracts.filter((c: { equipmentId: string }) => c.equipmentId === pump);
    expect(list.map((c: { kind: string; state: string }) => [c.kind, c.state]).sort()).toEqual([['calibration', 'ended'], ['cmc', 'expiring']]);
    expect((await contract(await equipment({ status: 'retired' }), {})).statusCode).toBe(409);
    expect((await contract(pump, { startsOn: '2030-02-01', endsOn: '2030-01-01' })).statusCode).toBe(400);
  });
});

describe('facility work orders', () => {
  const report = (body: Record<string, unknown> = {}, as: Who = 'ward') => call('POST', '/work-orders', as, { title: 'Leaking tap', location: 'Ward 3 sluice', description: 'Hot tap drips constantly', ...body });
  const step = (id: string, action: string, as: Who, body: Record<string, unknown> = {}) => call('POST', `/work-orders/${id}/${action}`, as, body);

  it('go from report to closed, closed by someone other than whoever did the work', async () => {
    const res = await report({ priority: 'urgent' });
    expect(res.statusCode, res.body).toBe(201);
    const id = res.json().id as string;
    expect((await step(id, 'assign', 'ward', { to: 'Rafiq' })).statusCode).toBe(403);
    expect((await step(id, 'assign', 'engineer', { to: 'Rafiq' })).json()).toMatchObject({ status: 'assigned', assignedToName: 'Rafiq' });
    expect((await step(id, 'start', 'engineer')).json().status).toBe('in_progress');
    expect((await step(id, 'cancel', 'engineer')).statusCode).toBe(409);
    expect((await step(id, 'done', 'engineer', { note: ' ' })).statusCode).toBe(400);
    expect((await step(id, 'done', 'engineer', { note: 'Washer replaced' })).json()).toMatchObject({ status: 'done', doneByName: 'Fac engineer' });
    expect((await step(id, 'close', 'engineer')).statusCode).toBe(403);
    expect((await step(id, 'close', 'ward')).json()).toMatchObject({ status: 'closed', closedByName: 'Fac ward' });
    expect((await step(id, 'close', 'engineer2')).statusCode).toBe(409);
  });

  it('go back to work when the check finds it not fixed', async () => {
    const id = (await report()).json().id as string;
    await step(id, 'start', 'engineer');
    await step(id, 'done', 'engineer', { note: 'Tightened' });
    // Done is checked, not restarted: only reopening sends it back.
    expect((await step(id, 'start', 'engineer')).statusCode).toBe(409);
    const back = await step(id, 'reopen', 'ward', { note: 'Still dripping' });
    expect(back.json()).toMatchObject({ status: 'in_progress', doneByName: null });
    expect(await prisma.workOrder.findUniqueOrThrow({ where: { id }, select: { doneById: true, doneAt: true, doneNote: true } })).toEqual({ doneById: null, doneAt: null, doneNote: null });
    expect(back.json().description).toContain('Reopened: Still dripping');
    // The engineer who did it the first time may now close it once someone else marks it done.
    await step(id, 'done', 'engineer2', { note: 'Valve replaced' });
    expect((await step(id, 'close', 'engineer')).json().status).toBe('closed');
  });

  it('are cancelled only before work starts, list urgent first, and name only this clinic’s equipment', async () => {
    const low = (await report({ title: 'Squeaky door', priority: 'low' })).json().id as string;
    const urgent = (await report({ title: 'No oxygen at bed 4', priority: 'urgent' })).json().id as string;
    const open = (await call('GET', '/work-orders', 'ward')).json().workOrders.map((w: { id: string }) => w.id);
    expect(open.indexOf(urgent)).toBeLessThan(open.indexOf(low));
    // Nobody marks done what nobody was assigned to or started.
    expect((await step(low, 'done', 'engineer', { note: 'Oiled' })).statusCode).toBe(409);
    expect((await step(low, 'cancel', 'engineer')).json().status).toBe('cancelled');
    expect((await call('GET', '/work-orders', 'ward')).json().workOrders.some((w: { id: string }) => w.id === low)).toBe(false);
    const other = await prisma.organization.create({ data: { slug: `fac-wo-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirs = await prisma.equipment.create({ data: { organizationId: other.id, name: 'Their pump' } });
      expect((await report({ equipmentId: theirs.id })).statusCode).toBe(404);
    } finally {
      await deleteOrganization(other.id);
    }
    expect((await report({ equipmentId: await equipment() })).statusCode).toBe(201);
  });
});

describe('incidents', () => {
  const report = (body: Record<string, unknown> = {}, as: Who = 'reporter') =>
    call('POST', '/incidents', as, { kind: 'fall', occurredAt: new Date(Date.now() - 3_600_000).toISOString(), location: 'Ward 2', narrative: 'Patient slipped getting out of bed at night', ...body });

  it('are reported, seen by the reporter and the reviewers, and reviewed once by someone else', async () => {
    const res = await report({ patientId });
    expect(res.statusCode, res.body).toBe(201);
    const id = res.json().id as string;
    expect(res.json()).toMatchObject({ status: 'open', patient: { id: patientId } });
    expect((await call('GET', '/incidents', 'reporter')).json().incidents.map((i: { id: string }) => i.id)).toContain(id);
    expect((await call('GET', '/incidents', 'reviewer')).json()).toMatchObject({ reviewer: true });

    const review = { harm: 'minor', findings: 'Bed rail was down; night light out', actions: 'Rails checked each round; lights replaced' };
    expect((await call('POST', `/incidents/${id}/review`, 'reporter', review)).statusCode).toBe(403);
    expect((await call('POST', `/incidents/${id}/review`, 'reviewer', { ...review, findings: 'short' })).statusCode).toBe(400);
    expect((await call('POST', `/incidents/${id}/review`, 'reviewer', review)).json()).toMatchObject({ status: 'reviewed', harm: 'minor', reviewedByName: 'Fac reviewer' });
    expect((await call('POST', `/incidents/${id}/review`, 'reviewer', review)).statusCode).toBe(409);
  });

  it('are never reviewed by whoever reported them, even holding the review permission', async () => {
    const id = (await report({}, 'governor')).json().id as string;
    const review = { harm: 'none', findings: 'Nobody hurt; floor dried at once', actions: 'Wet-floor signs kept by the sluice' };
    const own = await call('POST', `/incidents/${id}/review`, 'governor', review);
    expect(own.statusCode).toBe(403);
    expect(own.json().error).toContain('someone else');
    expect((await call('POST', `/incidents/${id}/review`, 'reviewer', review)).json().status).toBe('reviewed');
  });

  it("a reporter sees only their own, and nobody without the permission sees any", async () => {
    await prisma.incident.create({ data: { organizationId: orgId, kind: 'security', occurredAt: new Date(), location: 'Gate', narrative: 'Someone else reported this one', reportedById: users.reviewer, reportedByName: 'x' } });
    const mine = (await call('GET', '/incidents', 'reporter')).json();
    expect(mine.reviewer).toBe(false);
    expect(mine.incidents.every((i: { reportedByName: string }) => i.reportedByName === 'Fac reporter')).toBe(true);
    expect((await call('GET', '/incidents', 'ward')).statusCode).toBe(403);
    expect((await report({}, 'ward')).statusCode).toBe(403);
  });

  it('are refused for the future, or naming another clinic’s patient or equipment', async () => {
    expect((await report({ occurredAt: new Date(Date.now() + DAY).toISOString() })).statusCode).toBe(400);
    expect((await report({ narrative: 'Too short' })).statusCode).toBe(400);
    const other = await prisma.organization.create({ data: { slug: `fac-inc-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirPatient = await prisma.patient.create({ data: { id: `P-FACO-${stamp}`, organizationId: other.id, name: 'Theirs', init: 'T', age: 1, sex: 'F', blood: 'A+', phone: '1' } });
      const theirPump = await prisma.equipment.create({ data: { organizationId: other.id, name: 'Their pump' } });
      expect((await report({ patientId: theirPatient.id })).statusCode).toBe(404);
      expect((await report({ kind: 'equipment', equipmentId: theirPump.id })).statusCode).toBe(404);
    } finally {
      await deleteOrganization(other.id);
    }
  });

  it('are raised by a transfusion reaction, once, whether recorded with the transfusion or found later', async () => {
    const issued = async () => {
      const unit = await prisma.bloodUnit.create({ data: { organizationId: orgId, unitNo: `U-${stamp}-${++seq}`, bloodGroup: 'O+', component: 'packed_red_cells', volumeMl: 300, collectedAt: new Date(), expiresAt: new Date(Date.now() + 30 * DAY), status: 'issued', receivedById: 'x', reservedForPatientId: patientId } });
      await prisma.bloodIssue.create({ data: { organizationId: orgId, unitId: unit.id, patientId, crossmatchId: 'x', issuedById: 'x', issuedByName: 'x' } });
      return unit;
    };
    const transfuse = (unitId: string, body: Record<string, unknown>) => call('POST', `/blood/units/${unitId}/transfusion`, 'transfuser', { secondCheckerName: 'Second Nurse', startedAt: new Date(Date.now() - 3_600_000).toISOString(), ...body });
    const incidentsFor = (unitNo: string) => prisma.incident.findMany({ where: { organizationId: orgId, kind: 'transfusion', narrative: { contains: unitNo } } });

    const quiet = await issued();
    expect((await transfuse(quiet.id, {})).statusCode).toBe(201);
    expect(await incidentsFor(quiet.unitNo)).toHaveLength(0);

    const febrile = await issued();
    expect((await transfuse(febrile.id, { reaction: 'febrile', reactionNotes: 'Temperature 38.9 at 40 minutes' })).statusCode).toBe(201);
    const [raised] = await incidentsFor(febrile.unitNo);
    expect(raised).toMatchObject({ patientId, status: 'open', reportedById: users.transfuser });
    expect(raised!.narrative).toContain('febrile');

    // Found later: the patch raises it, and a second patch does not raise another.
    const late = await issued();
    await transfuse(late.id, {});
    expect((await call('PATCH', `/blood/units/${late.id}/transfusion`, 'transfuser', { reaction: 'allergic', reactionNotes: 'Urticaria after two hours' })).statusCode).toBe(200);
    expect((await call('PATCH', `/blood/units/${late.id}/transfusion`, 'transfuser', { reactionNotes: 'Settled with antihistamine' })).statusCode).toBe(200);
    expect(await incidentsFor(late.unitNo)).toHaveLength(1);
  });
});
