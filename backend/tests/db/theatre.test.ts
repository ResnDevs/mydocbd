import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { theatreRoutes } from '../../apps/api/src/routes/theatre.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * The operating theatre: bookings that do not overlap, and a case that cannot
 * start, finish or skip a step of the surgical safety checklist.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
let theatreId: string;
const who = ['manager', 'nurse', 'surgeon', 'doctor'] as const;
const tokens = {} as Record<(typeof who)[number], string>;
const stamp = `${Date.now()}`;
let seq = 0;
const HOUR = 3_600_000;
// A day well clear of now, so nothing here collides with another run.
const base = new Date(Date.UTC(2031, 0, 1 + (Number(stamp.slice(-3)) % 300), 4));
const at = (h: number) => new Date(base.getTime() + h * HOUR).toISOString();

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
  await app.register(async (api) => theatreRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `ot-${stamp}`, name: 'Theatre Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<(typeof who)[number], [string, string[]]> = {
    manager: ['assistant', ['ot_manager']],
    nurse: ['assistant', ['ot_nurse']],
    surgeon: ['doctor', ['surgeon']],
    doctor: ['doctor', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `019${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  patientId = (await prisma.patient.create({ data: { id: `P-OT-${stamp}`, organizationId: orgId, name: 'Operated', init: 'OP', age: 55, sex: 'M', blood: 'B+', phone: `0134${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: (typeof who)[number], payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const book = (from: number, to: number, as: (typeof who)[number] = 'surgeon') =>
  call('POST', '/theatre/cases', as, { theatreId, patientId, procedure: 'Laparoscopic cholecystectomy', surgeonName: 'Dr Surgeon', scheduledStart: at(from), scheduledEnd: at(to) });
const yes = (items: string[], na: string[] = []) => Object.fromEntries([...items.map((k) => [k, 'yes']), ...na.map((k) => [k, 'na'])]);
const signIn = yes(['identityConfirmed', 'consentSigned', 'anaesthesiaCheckComplete', 'pulseOximeterOn', 'allergiesChecked', 'airwayRiskAssessed', 'bloodLossRiskAssessed'], ['siteMarked']);
const timeOut = yes(['teamIntroduced', 'patientSiteProcedureConfirmed', 'antibioticProphylaxisGiven', 'criticalEventsReviewed'], ['imagingDisplayed']);
const signOut = yes(['procedureRecorded', 'countsCorrect', 'equipmentProblemsAddressed', 'recoveryConcernsReviewed'], ['specimensLabelled']);
const step = (id: string, path: string, body?: unknown) => call('POST', `/theatre/cases/${id}/${path}`, 'nurse', body ?? {});
const preOp = { asaGrade: 2, mallampati: 2, fastingSince: new Date(Date.now() - 8 * HOUR).toISOString(), allergies: 'Penicillin', anticoagulants: false, consentConfirmed: true };
/** Sign in, after the pre-operative assessment it now requires. */
const assessAndSignIn = async (id: string) => {
  expect((await call('PUT', `/theatre/cases/${id}/pre-op`, 'nurse', preOp)).statusCode).toBe(200);
  return step(id, 'checklist/sign-in', signIn);
};

describe('the operating theatre', () => {
  let caseId: string;
  let adjacent: string;

  it('has theatres kept by the theatre manager', async () => {
    const res = await call('POST', '/theatres', 'manager', { name: `OT-1 ${stamp}` });
    expect(res.statusCode, res.body).toBe(201);
    theatreId = res.json().id;
    expect((await call('POST', '/theatres', 'manager', { name: `OT-1 ${stamp}` })).statusCode).toBe(409);
    expect((await call('POST', '/theatres', 'nurse', { name: 'OT-9' })).statusCode).toBe(403);
  });

  it('books a theatre without overlaps, even when two bookings arrive together', async () => {
    const first = await book(0, 2);
    expect(first.statusCode, first.body).toBe(201);
    caseId = first.json().id;
    expect((await book(1, 3)).statusCode).toBe(409);
    const next = await book(2, 3);
    expect(next.statusCode).toBe(201);
    adjacent = next.json().id;
    expect((await book(5, 4)).statusCode).toBe(400);
    expect((await book(6, 7, 'doctor')).statusCode).toBe(403);

    const both = await Promise.all([book(8, 10), book(9, 11)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });

  it('makes a booking wait for one in progress on the same theatre, then refuses the clash', async () => {
    // Hold the theatre's lock while another booking for 16:00-18:00 is being
    // written. A booking that checks for clashes without the lock cannot see the
    // uncommitted row and takes the slot too.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const booking = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`theatre:${theatreId}`}))`;
      await tx.surgeryCase.create({
        data: { organizationId: orgId, theatreId, patientId, procedure: 'Held booking', surgeonName: 'Dr Other', scheduledStart: new Date(at(16)), scheduledEnd: new Date(at(18)), bookedById: 'x' },
      });
      locked();
      await held;
    });
    await lockTaken;
    const pending = book(17, 19);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await booking;
    expect((await pending).statusCode).toBe(409);
  });

  it('runs the checklist in order, and stops on any item not put right', async () => {
    expect((await step(caseId, 'start')).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/time-out', timeOut)).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/sign-in', { ...signIn, consentSigned: 'no' })).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/sign-in', { ...signIn, identityConfirmed: 'na' })).statusCode).toBe(409);
    expect((await prisma.surgeryCase.findUniqueOrThrow({ where: { id: caseId } })).signInAt).toBeNull();

    // Not before the anaesthetist's pre-operative assessment, with consent confirmed.
    expect((await step(caseId, 'checklist/sign-in', signIn)).statusCode).toBe(409);
    expect((await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'nurse', { ...preOp, consentConfirmed: false })).statusCode).toBe(200);
    expect((await step(caseId, 'checklist/sign-in', signIn)).statusCode).toBe(409);
    expect((await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'nurse', { ...preOp, mallampati: 5 })).statusCode).toBe(400);
    expect((await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'nurse', { ...preOp, fastingSince: new Date(Date.now() + 2 * HOUR).toISOString() })).statusCode).toBe(400);
    expect((await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'doctor', preOp)).statusCode).toBe(403);
    const assessed = await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'nurse', preOp);
    expect(assessed.json().preOp).toMatchObject({ asaGrade: 2, mallampati: 2, consentConfirmed: true, assessedByName: 'nurse' });
    expect(assessed.json().preOp.fastingHours).toBeGreaterThanOrEqual(7);

    expect((await step(caseId, 'checklist/sign-in', signIn)).statusCode).toBe(200);
    // What sign in was recorded against is fixed.
    expect((await call('PUT', `/theatre/cases/${caseId}/pre-op`, 'nurse', { ...preOp, asaGrade: 3 })).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/sign-in', signIn)).statusCode).toBe(409);
    // Once the checklist has begun, the booking is fixed.
    expect((await call('PATCH', `/theatre/cases/${caseId}`, 'surgeon', { scheduledStart: at(12), scheduledEnd: at(13) })).statusCode).toBe(409);
    expect((await step(caseId, 'start')).statusCode).toBe(409);

    expect((await step(caseId, 'checklist/time-out', timeOut)).statusCode).toBe(200);
    expect((await step(caseId, 'start')).json().status).toBe('in_progress');
    expect((await step(caseId, 'complete')).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/sign-out', { ...signOut, countsCorrect: 'no' })).statusCode).toBe(409);
    expect((await step(caseId, 'checklist/sign-out', signOut)).statusCode).toBe(200);
    const done = await step(caseId, 'complete');
    expect(done.json()).toMatchObject({ status: 'completed', signInByName: 'nurse', timeOutByName: 'nurse', signOutByName: 'nurse' });
    expect(Object.keys(done.json().checklist).sort()).toEqual(['signIn', 'signOut', 'timeOut']);
    expect((await call('POST', `/theatre/cases/${caseId}/cancel`, 'surgeon', { reason: 'Too late' })).statusCode).toBe(409);
    // The checklist belongs to the theatre team: the OT nurse and surgeon presets hold it, a doctor without one does not.
    expect((await call('POST', `/theatre/cases/${adjacent}/checklist/sign-in`, 'doctor', signIn)).statusCode).toBe(403);
  });

  it('moves a booking only into a free slot, and a cancelled case frees its slot', async () => {
    expect((await call('PATCH', `/theatre/cases/${adjacent}`, 'surgeon', { scheduledStart: at(8.5), scheduledEnd: at(9.5) })).statusCode).toBe(409);
    expect((await call('PATCH', `/theatre/cases/${adjacent}`, 'surgeon', { scheduledStart: at(14), scheduledEnd: at(15) })).statusCode).toBe(200);
    expect((await call('POST', `/theatre/cases/${adjacent}/cancel`, 'manager', { reason: 'Patient unfit' })).json().status).toBe('cancelled');
    expect((await book(14, 15)).statusCode).toBe(201);

    const day = (await call('GET', `/theatre/cases?from=${at(-1)}&to=${at(24)}`, 'nurse')).json().cases as Array<{ id: string; status: string }>;
    expect(day.find((c) => c.id === adjacent)?.status).toBe('cancelled');
  });
});

describe('the anaesthetic and theatre stock', () => {
  it('records the anaesthetic from sign in to completion, with readings while it runs', async () => {
    const res = await book(30, 31);
    expect(res.statusCode, res.body).toBe(201);
    const id = res.json().id as string;
    const record = { technique: 'general', asaGrade: 2, airway: 'Grade 1 view, size 7.5 tube', agents: 'Propofol, sevoflurane, fentanyl', fluidsMl: 1000, bloodLossMl: 150 };
    expect((await call('PUT', `/theatre/cases/${id}/anaesthesia`, 'nurse', record)).statusCode).toBe(409);
    await assessAndSignIn(id);
    expect((await call('PUT', `/theatre/cases/${id}/anaesthesia`, 'nurse', { ...record, asaGrade: 7 })).statusCode).toBe(400);
    expect((await call('PUT', `/theatre/cases/${id}/anaesthesia`, 'nurse', record)).json().anaesthesia).toMatchObject({ technique: 'general', asaGrade: 2, recordedByName: 'nurse' });
    const reading = { heartRate: 78, systolicBp: 118, diastolicBp: 72, spo2: 99, etco2: 35 };
    expect((await call('POST', `/theatre/cases/${id}/anaesthesia/readings`, 'nurse', reading)).statusCode).toBe(409);

    await step(id, 'checklist/time-out', timeOut);
    await step(id, 'start');
    expect((await call('POST', `/theatre/cases/${id}/anaesthesia/readings`, 'nurse', reading)).statusCode).toBe(201);
    expect((await call('POST', `/theatre/cases/${id}/anaesthesia/readings`, 'nurse', { ...reading, heartRate: 92 })).json().anaesthesia.readings.map((r: { heartRate: number }) => r.heartRate)).toEqual([78, 92]);
    expect((await call('POST', `/theatre/cases/${id}/anaesthesia/readings`, 'doctor', reading)).statusCode).toBe(403);

    // Theatre stock: taken from the shelf, and refused whole when the shelf is short.
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: 'Suture 2-0', quantity: 5 } });
    await prisma.stockMovement.create({ data: { organizationId: orgId, itemId: item.id, delta: 5, balanceAfter: 5, reason: 'opening' } });
    expect((await call('POST', `/theatre/cases/${id}/consumables`, 'nurse', { itemId: item.id, quantity: 3 })).json().consumables).toEqual([
      expect.objectContaining({ itemName: 'Suture 2-0', quantity: 3 }),
    ]);
    expect((await call('POST', `/theatre/cases/${id}/consumables`, 'nurse', { itemId: item.id, quantity: 5 })).statusCode).toBe(409);
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(2);
    expect(await prisma.surgeryConsumable.count({ where: { caseId: id } })).toBe(1);
    expect((await prisma.stockMovement.findFirstOrThrow({ where: { itemId: item.id, reason: 'dispense' } })).refId).toBe(id);

    await step(id, 'checklist/sign-out', signOut);
    await step(id, 'complete');
    expect((await call('PUT', `/theatre/cases/${id}/anaesthesia`, 'nurse', record)).statusCode).toBe(409);
    expect((await call('POST', `/theatre/cases/${id}/consumables`, 'nurse', { itemId: item.id, quantity: 1 })).statusCode).toBe(409);
  });
});

describe('the implant register', () => {
  it('records implants while the operation runs, refuses expired ones, and finds patients by lot', async () => {
    const id = (await book(40, 41)).json().id as string;
    const implant = { name: 'Cemented hip stem', manufacturer: 'OrthoCo', lotNumber: `LOT-${stamp}`, serialNumber: 'SN-1', expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), site: 'Left hip' };
    expect((await call('POST', `/theatre/cases/${id}/implants`, 'nurse', implant)).statusCode).toBe(409);
    await assessAndSignIn(id);
    await step(id, 'checklist/time-out', timeOut);
    await step(id, 'start');
    expect((await call('POST', `/theatre/cases/${id}/implants`, 'nurse', { ...implant, expiresAt: new Date(Date.now() - 86_400_000).toISOString() })).statusCode).toBe(409);
    expect((await call('POST', `/theatre/cases/${id}/implants`, 'doctor', implant)).statusCode).toBe(403);
    const placed = await call('POST', `/theatre/cases/${id}/implants`, 'nurse', implant);
    expect(placed.statusCode, placed.body).toBe(201);
    expect(placed.json().implants).toEqual([expect.objectContaining({ lotNumber: implant.lotNumber, site: 'Left hip' })]);
    // A second component of another lot: the recall by lot must not name it.
    expect((await call('POST', `/theatre/cases/${id}/implants`, 'nurse', { ...implant, name: 'Acetabular cup', lotNumber: `CUP-${stamp}` })).statusCode).toBe(201);

    const recall = (await call('GET', `/theatre/implants?lot=${implant.lotNumber.toLowerCase()}`, 'manager')).json().implants as Array<{ patient: { id: string }; case: { id: string } }>;
    expect(recall).toEqual([expect.objectContaining({ patient: expect.objectContaining({ id: patientId }), case: expect.objectContaining({ id }) })]);
    expect((await call('GET', '/theatre/implants?manufacturer=orthoco', 'manager')).json().implants).toHaveLength(2);
    expect((await call('GET', '/theatre/implants', 'manager')).statusCode).toBe(400);

    await step(id, 'checklist/sign-out', signOut);
    await step(id, 'complete');
    expect((await call('POST', `/theatre/cases/${id}/implants`, 'nurse', implant)).statusCode).toBe(409);
  });
});


describe('the recovery room', () => {
  const full = { activity: 2, respiration: 2, circulation: 2, consciousness: 2, saturation: 2 };
  const operated = async (slot: number) => {
    const id = (await book(slot, slot + 1)).json().id as string;
    await assessAndSignIn(id);
    await step(id, 'checklist/time-out', timeOut);
    await step(id, 'start');
    await step(id, 'checklist/sign-out', signOut);
    await step(id, 'complete');
    return id;
  };

  it('receives a patient once from a completed operation, scores them, and lets them go to a ward only at 9 or more', async () => {
    const running = (await book(60, 61)).json().id as string;
    expect((await call('POST', `/theatre/cases/${running}/recovery`, 'nurse', { handedOverByName: 'Dr Anaes', handoverNote: 'Spinal, stable' })).statusCode).toBe(409);

    const id = await operated(62);
    expect((await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', full)).statusCode).toBe(409);
    expect((await call('POST', `/theatre/cases/${id}/recovery`, 'doctor', { handedOverByName: 'Dr Anaes', handoverNote: 'Spinal, stable' })).statusCode).toBe(403);
    const arrived = await call('POST', `/theatre/cases/${id}/recovery`, 'nurse', { handedOverByName: 'Dr Anaes', handoverNote: 'Spinal, stable, 500 ml in' });
    expect(arrived.statusCode, arrived.body).toBe(201);
    expect(arrived.json().recovery).toMatchObject({ handedOverByName: 'Dr Anaes', latestTotal: null });
    expect((await call('POST', `/theatre/cases/${id}/recovery`, 'nurse', { handedOverByName: 'Again', handoverNote: 'Twice' })).statusCode).toBe(409);

    // Unscored, and then on 8: not to a ward.
    expect((await call('POST', `/theatre/cases/${id}/recovery/discharge`, 'nurse', { destination: 'ward' })).statusCode).toBe(409);
    expect((await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', { ...full, activity: 3 })).statusCode).toBe(400);
    expect((await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', { ...full, consciousness: 1, saturation: 1, painScore: 4 })).json().recovery).toMatchObject({ latestTotal: 8 });
    const early = await call('POST', `/theatre/cases/${id}/recovery/discharge`, 'nurse', { destination: 'ward' });
    expect(early.statusCode).toBe(409);
    expect(early.json().error).toContain('latest Modified Aldrete is 8');

    expect((await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', { ...full, saturation: 1 })).json().recovery).toMatchObject({ latestTotal: 9 });
    const out = await call('POST', `/theatre/cases/${id}/recovery/discharge`, 'nurse', { destination: 'ward', note: 'To surgical ward' });
    expect(out.statusCode, out.body).toBe(200);
    expect(out.json().recovery).toMatchObject({ destination: 'ward', dischargedByName: 'nurse' });
    expect((await call('POST', `/theatre/cases/${id}/recovery/discharge`, 'nurse', { destination: 'home' })).statusCode).toBe(409);
    expect((await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', full)).statusCode).toBe(409);
  });

  it('sends a patient to critical care at any score, and discharges once when two try together', async () => {
    const id = await operated(64);
    await call('POST', `/theatre/cases/${id}/recovery`, 'nurse', { handedOverByName: 'Dr Anaes', handoverNote: 'Unstable' });
    await call('POST', `/theatre/cases/${id}/recovery/scores`, 'nurse', { activity: 0, respiration: 1, circulation: 1, consciousness: 0, saturation: 1 });
    const both = await Promise.all([0, 1].map(() => call('POST', `/theatre/cases/${id}/recovery/discharge`, 'nurse', { destination: 'icu' })));
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  });
});

describe('one surgeon, one theatre at a time', () => {
  it('refuses the same surgeon in another theatre over the same time, however the name is typed', async () => {
    const other = (await call('POST', '/theatres', 'manager', { name: `OT-B ${stamp}` })).json().id as string;
    const slot = (from: number, to: number) => ({ scheduledStart: at(from), scheduledEnd: at(to) });
    const inOther = (surgeonName: string, from: number, to: number) => call('POST', '/theatre/cases', 'surgeon', { theatreId: other, patientId, procedure: 'Second list', surgeonName, ...slot(from, to) });
    const first = await call('POST', '/theatre/cases', 'surgeon', { theatreId: other, patientId, procedure: 'First list', surgeonName: 'Dr Busy Surgeon', ...slot(200, 202) });
    expect(first.statusCode, first.body).toBe(201);
    const mine = (await book(201, 203)).json();
    // book() uses the suite's own surgeon; move that booking onto the busy one.
    const clash = await call('PATCH', `/theatre/cases/${mine.id}`, 'surgeon', { surgeonName: '  dr  busy SURGEON ' });
    expect(clash.statusCode).toBe(409);
    expect(clash.json().error).toContain('already booked for First list');
    expect((await call('PATCH', `/theatre/cases/${mine.id}`, 'surgeon', { surgeonName: 'Dr Busy Surgeon', ...slot(202, 204) })).statusCode).toBe(200);
    expect((await inOther('Dr Free Surgeon', 204, 205)).statusCode).toBe(201);
    // A cancelled case frees the surgeon.
    await call('POST', `/theatre/cases/${first.json().id}/cancel`, 'manager', { reason: 'Postponed' });
    expect((await inOther('Dr Busy Surgeon', 200, 201)).statusCode).toBe(201);
  });
});

