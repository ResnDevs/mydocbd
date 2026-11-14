import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { prescriptionRoutes } from '../../apps/api/src/routes/prescriptions.js';
import { pharmacyRoutes } from '../../apps/api/src/routes/pharmacy.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';
import { senders } from '../../apps/api/src/services/outbox.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * An issued prescription is never edited. A mistake on one is put right by a
 * correction: a new prescription, issued by the same doctor, that names the
 * one it replaces and says why. The original stays on the record marked
 * amended, and drops out of everything that lists what a patient is taking.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
let doctorId: string;
let doctorToken: string;
let otherDoctorToken: string;
let adminToken: string;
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
  await app.register(
    async (api) => {
      await prescriptionRoutes(api);
      await pharmacyRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `amend-${stamp}`, name: 'Amend Clinic', timezone: 'Asia/Dhaka' } })).id;
  const admin = await prisma.user.create({ data: { organizationId: orgId, phone: `0181${stamp.slice(-7)}`, role: 'admin' as never, name: 'Amend Admin' } });
  adminToken = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0182${stamp.slice(-7)}`, role: 'doctor' as never, name: 'Dr Amend' } });
  doctorToken = app.jwt.sign({ sub: doctorUser.id, orgId, role: 'doctor' as never, name: doctorUser.name });
  doctorId = (await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'DA', grad: 'none' } })).id;
  const other = await prisma.user.create({ data: { organizationId: orgId, phone: `0183${stamp.slice(-7)}`, role: 'doctor' as never, name: 'Dr Other' } });
  otherDoctorToken = app.jwt.sign({ sub: other.id, orgId, role: 'doctor' as never, name: other.name });
  await prisma.doctorProfile.create({ data: { userId: other.id, spec: 'GP', init: 'DO', grad: 'none' } });
  patientId = (await prisma.patient.create({ data: { id: `P-AMEND-${stamp}`, organizationId: orgId, name: 'Amend Patient', init: 'AP', age: 51, sex: 'M', blood: 'B+', phone: `0184${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown, token = doctorToken) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const line = (name: string, dose = '1+0+1') => ({ name, dose, timing: 'After meal', duration: '5 days' });

/** A prescription issued through the API, so it has a link, a history event and doses like any other. */
async function issued(names: string[]) {
  const draft = await call('POST', '/prescriptions', { patientId, dx: 'Fever', lines: names.map((n) => line(n)) });
  expect(draft.statusCode, draft.body).toBe(201);
  const res = await call('POST', `/prescriptions/${draft.json().id}/issue`, {});
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { id: string; shareToken: string };
}
const amend = (id: string, body: Record<string, unknown>, token = doctorToken) => call('POST', `/prescriptions/${id}/amend`, body, token);
const row = (id: string) => prisma.prescription.findUniqueOrThrow({ where: { id }, include: { lines: true } });

describe('the prescription SMS', () => {
  it('is queued when the gateway fails, and the prescription says it was not sent', async () => {
    const real = senders.sms;
    senders.sms = async () => {
      throw new Error('gateway down');
    };
    try {
      const draft = await call('POST', '/prescriptions', { patientId, dx: 'Cough', lines: [line('Honey')] });
      const res = await call('POST', `/prescriptions/${draft.json().id}/issue`, {});
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json().sms.sent).toBe(false);
      const id = draft.json().id as string;
      expect((await prisma.prescription.findUniqueOrThrow({ where: { id } })).smsSentAt).toBeNull();
      expect(await prisma.notificationOutbox.findUniqueOrThrow({ where: { eventKey: `rx-sms:${id}` } })).toMatchObject({ status: 'pending', lastError: 'gateway down', channel: 'sms' });
    } finally {
      senders.sms = real;
    }
  });
});

describe('correcting an issued prescription', () => {
  it('issues a correction that names the original, and marks the original amended without changing it', async () => {
    const original = await issued([`Wrong Drug ${++seq}`]);
    const res = await amend(original.id, { reason: 'Wrong strength', dx: 'Fever, corrected', lines: [line(`Right Drug ${seq}`, '0+0+1')] });
    expect(res.statusCode, res.body).toBe(201);
    const correction = res.json() as { id: string; shareToken: string; amendsId: string; status: string };

    expect(correction).toMatchObject({ status: 'issued', amendsId: original.id });
    expect(correction.shareToken).not.toBe(original.shareToken);
    const before = await row(original.id);
    expect(before).toMatchObject({ status: 'amended', dx: 'Fever', shareToken: original.shareToken });
    expect(before.lines.map((l) => l.name)).toEqual([`Wrong Drug ${seq}`]);
    const after = await row(correction.id);
    expect(after).toMatchObject({ status: 'issued', amendsId: original.id, amendReason: 'Wrong strength', doctorId, patientId, dx: 'Fever, corrected' });
    expect(after.issuedAt).not.toBeNull();
    expect(after.lines.map((l) => [l.name, l.dose])).toEqual([[`Right Drug ${seq}`, '0+0+1']]);

    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'prescription.amended', target: original.id } })).toBe(1);
  });

  it('sends the old link to the correction, and says it replaces an earlier one', async () => {
    const original = await issued([`Linked Wrong ${++seq}`]);
    const correction = (await amend(original.id, { reason: 'Wrong medicine', lines: [line(`Linked Right ${seq}`)] })).json() as { id: string; shareToken: string };

    const old = await app.inject({ method: 'GET', url: `/api/v1/rx/${original.shareToken}` });
    expect(old.statusCode, old.body).toBe(200);
    expect(old.json()).toMatchObject({ id: correction.id, replaces: { id: original.id, reason: 'Wrong medicine' } });
    expect(old.body).toContain(`Linked Right ${seq}`);
    expect(old.body).not.toContain(`Linked Wrong ${seq}`);
    expect((await app.inject({ method: 'GET', url: `/api/v1/rx/${correction.shareToken}` })).json().id).toBe(correction.id);

    // Staff reading the original are told what replaced it; it is still the original they read.
    const read = (await call('GET', `/prescriptions/${original.id}`)).json();
    expect(read).toMatchObject({ id: original.id, status: 'amended', amendedBy: { id: correction.id } });
    expect((await call('GET', `/prescriptions/${correction.id}`)).json()).toMatchObject({ amends: { id: original.id }, amendReason: 'Wrong medicine' });
  });

  it('needs a reason and at least one medicine', async () => {
    const original = await issued([`Reasonless ${++seq}`]);
    expect((await amend(original.id, { lines: [line('X')] })).statusCode).toBe(400);
    expect((await amend(original.id, { reason: '  ', lines: [line('X')] })).statusCode).toBe(400);
    expect((await amend(original.id, { reason: 'No lines', lines: [] })).statusCode).toBe(400);
    expect((await row(original.id)).status).toBe('issued');
    expect(await prisma.prescription.count({ where: { amendsId: original.id } })).toBe(0);
  });

  it('corrects only what is issued: not a draft, not a voided one, and not one already corrected', async () => {
    const draft = await call('POST', '/prescriptions', { patientId, lines: [line('Draft only')] });
    expect((await amend(draft.json().id, { reason: 'Not issued', lines: [line('X')] })).statusCode).toBe(409);

    const voided = await issued([`To void ${++seq}`]);
    expect((await call('POST', `/prescriptions/${voided.id}/void`)).statusCode).toBe(200);
    expect((await amend(voided.id, { reason: 'Voided', lines: [line('X')] })).statusCode).toBe(409);

    const original = await issued([`Once ${++seq}`]);
    const first = await amend(original.id, { reason: 'First correction', lines: [line('First')] });
    expect(first.statusCode).toBe(201);
    expect((await amend(original.id, { reason: 'Second correction', lines: [line('Second')] })).statusCode).toBe(409);
    expect(await prisma.prescription.count({ where: { amendsId: original.id } })).toBe(1);
    // A correction that is itself wrong is corrected in turn.
    const again = await amend(first.json().id, { reason: 'Still wrong', lines: [line('Third')] });
    expect(again.statusCode, again.body).toBe(201);
    expect((await row(first.json().id)).status).toBe('amended');
  });

  it('is the issuing doctor’s alone', async () => {
    const original = await issued([`Mine ${++seq}`]);
    expect((await amend(original.id, { reason: 'Not mine', lines: [line('X')] }, otherDoctorToken)).statusCode).toBe(404);
    expect((await amend(original.id, { reason: 'Not a doctor', lines: [line('X')] }, adminToken)).statusCode).toBe(403);
    expect((await row(original.id)).status).toBe('issued');
  });

  it('cannot be undone by voiding the original: the correction is what stands, and what is voided', async () => {
    const original = await issued([`Stands ${++seq}`]);
    const correction = (await amend(original.id, { reason: 'Corrected', lines: [line('Stands right')] })).json() as { id: string };
    expect((await call('POST', `/prescriptions/${original.id}/void`)).statusCode).toBe(409);
    expect((await row(original.id)).status).toBe('amended');
    expect((await call('POST', `/prescriptions/${correction.id}/void`)).statusCode).toBe(200);
    expect((await row(correction.id)).status).toBe('voided');
    // With the correction withdrawn nothing stands: the link first sent opens no prescription at all.
    expect((await app.inject({ method: 'GET', url: `/api/v1/rx/${original.shareToken}` })).statusCode).toBe(404);
  });

  it('moves a pharmacy order not yet dispensed to the correction, and leaves a dispensed one where it is', async () => {
    const waiting = await issued([`Waiting ${++seq}`]);
    // Issuing a prescription puts it on the pharmacy's list.
    const order = await prisma.pharmacyOrder.findUniqueOrThrow({ where: { prescriptionId: waiting.id } });
    const c1 = (await amend(waiting.id, { reason: 'Before dispensing', lines: [line('Waiting right')] })).json() as { id: string };
    expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: order.id } })).prescriptionId).toBe(c1.id);
    expect(await prisma.pharmacyOrder.count({ where: { prescriptionId: waiting.id } })).toBe(0);

    const handedOver = await issued([`Handed ${++seq}`]);
    const done = await prisma.pharmacyOrder.update({ where: { prescriptionId: handedOver.id }, data: { status: 'dispensed' } });
    const c2 = (await amend(handedOver.id, { reason: 'After dispensing', lines: [line('Handed right')] })).json() as { id: string };
    expect(await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: done.id } })).toMatchObject({ prescriptionId: handedOver.id, status: 'dispensed' });
    expect(await prisma.pharmacyOrder.findUniqueOrThrow({ where: { prescriptionId: c2.id } })).toMatchObject({ status: 'pending', organizationId: orgId });
  });

  it("takes the dropped medicine's doses still to come off the patient's reminders, and adds the new one's", async () => {
    // A patient with a login is the one who has reminders.
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `0185${stamp.slice(-7)}`, role: 'patient' as never, name: 'Amend Portal' } });
    await prisma.patientProfile.create({ data: { userId: user.id, patientId } });
    const [dropped, kept, added] = [`Dropped ${++seq}`, `Kept ${seq}`, `Added ${seq}`];
    const original = await issued([dropped, kept]);
    const doses = () => prisma.medicineDose.findMany({ where: { patientId, name: { in: [dropped, kept, added] } } });
    expect((await doses()).map((d) => d.name).sort()).toEqual([dropped, kept].sort());
    // One dose of the dropped medicine was already taken: that happened, and stays.
    await prisma.medicineDose.create({ data: { patientId, name: dropped, timeOfDay: 'morning', whenText: 'After meal', takenAt: new Date() } });

    expect((await amend(original.id, { reason: 'Swap one', lines: [line(kept), line(added)] })).statusCode).toBe(201);
    const after = await doses();
    expect(after.filter((d) => d.name === dropped).every((d) => d.takenAt !== null)).toBe(true);
    expect(after.filter((d) => d.name === dropped)).toHaveLength(1);
    expect(after.filter((d) => d.name === kept)).toHaveLength(1);
    expect(after.filter((d) => d.name === added)).toHaveLength(1);
  });

  it('two corrections arriving together: one is issued', async () => {
    const original = await issued([`Raced ${++seq}`]);
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // What a correction does first, held open: the original leaves 'issued'.
    const other = prisma.$transaction(async (tx) => {
      await tx.prescription.update({ where: { id: original.id }, data: { status: 'amended' as never } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await amend(original.id, { reason: 'Arrived second', lines: [line('Second')] });
    await other;

    expect(res.statusCode).toBe(409);
    expect(await prisma.prescription.count({ where: { amendsId: original.id } })).toBe(0);
  });
});
