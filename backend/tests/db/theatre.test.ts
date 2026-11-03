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

    expect((await step(caseId, 'checklist/sign-in', signIn)).statusCode).toBe(200);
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
