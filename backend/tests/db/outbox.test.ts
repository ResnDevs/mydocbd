import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { BACKOFF_MINUTES, deliver, drainOutbox, enqueue, flushOutbox, senders } from '../../apps/api/src/services/outbox.js';
import { notifyUser } from '../../apps/api/src/services/push.js';
import { calloutEscalation, runEscalationReminders } from '../../apps/api/src/services/escalations.js';
import { mergeEditableSettings } from '../../apps/api/src/lib/org-settings.js';
import { runAppointmentReminders, runMedicineReminders } from '../../apps/api/src/services/reminders.js';
import { outboxRoutes } from '../../apps/api/src/routes/outbox.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * The notification outbox: a message is queued once per event, tried at once,
 * retried with backoff and parked after the fifth failure, and sent once
 * however many drains run; notifyUser's push goes through it; a high
 * escalation is texted where the clinic asks, ward and bed only.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let otherOrgId: string;
const who = ['it', 'doctor', 'mo', 'mo2'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
const stamp = `${Date.now()}`;
let seq = 0;
const key = (what: string) => `test-${what}:${stamp}:${++seq}`;

/** What each channel was asked to send, and a switch to make it fail. */
const sent: Array<{ channel: string; recipient: string; body: string }> = [];
let failing: string | null = null;
let delayMs = 0;
/** Per-call behaviour, consumed in order before the switches above apply. */
const plan: Array<{ delayMs: number; fail?: string }> = [];
const original = { ...senders };

beforeAll(async () => {
  await seedRbac(prisma);
  for (const channel of ['push', 'sms', 'email'] as const) {
    senders[channel] = async (recipient, _subject, body) => {
      const step = plan.shift();
      if (step) {
        await new Promise((r) => setTimeout(r, step.delayMs));
        if (step.fail) throw new Error(step.fail);
        sent.push({ channel, recipient, body });
        return 'sent';
      }
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (failing) throw new Error(failing);
      sent.push({ channel, recipient, body });
      return 'sent';
    };
  }
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if ((err as { issues?: unknown }).issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: err.message });
  });
  await app.register(async (api) => outboxRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `ob-${stamp}`, name: 'Outbox Clinic', timezone: 'Asia/Dhaka' } })).id;
  otherOrgId = (await prisma.organization.create({ data: { slug: `ob-other-${stamp}`, name: 'Other Outbox Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<Who, [string, string[]]> = { it: ['assistant', ['it_support']], doctor: ['doctor', []], mo: ['doctor', []], mo2: ['doctor', []] };
  for (const k of who) {
    const [role, presets] = roles[k];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0144${stamp.slice(-6)}${++seq}`, role: role as never, name: k } });
    for (const slug of presets) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } })).id } });
    tokens[k] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: k });
    users[k] = u.id;
  }
});

afterEach(() => {
  failing = null;
  delayMs = 0;
});

afterAll(async () => {
  Object.assign(senders, original);
  await app?.close();
  for (const id of [orgId, otherOrgId]) if (id) await deleteOrganization(id);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: Who, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const row = (eventKey: string) => prisma.notificationOutbox.findUniqueOrThrow({ where: { eventKey } });
const sms = (eventKey: string, recipient = '01700000001') => ({ organizationId: orgId, eventKey, channel: 'sms' as const, recipient, body: `Hello ${eventKey}` });
/**
 * Make a pending row due, as if its wait had passed: at the epoch, so it is
 * first in line for a drain however many rows earlier runs left due.
 */
const due = (eventKey: string) => prisma.notificationOutbox.update({ where: { eventKey }, data: { nextAttemptAt: new Date(0) } });

describe('the outbox', () => {
  it('queues an event once, sends it at once, and records when', async () => {
    const k = key('once');
    await enqueue(prisma, sms(k));
    await enqueue(prisma, { ...sms(k), body: 'A second copy' });
    expect(await prisma.notificationOutbox.count({ where: { eventKey: k } })).toBe(1);
    expect(await flushOutbox([k])).toEqual({ [k]: 'sent' });
    expect(await row(k)).toMatchObject({ status: 'sent', attempts: 1, outcome: 'sent', lastError: null });
    expect((await row(k)).sentAt).not.toBeNull();
    expect(sent.filter((s) => s.body === `Hello ${k}`)).toHaveLength(1);
    // Sent is final: flushing again sends nothing.
    expect(await flushOutbox([k])).toEqual({ [k]: 'pending' });
    expect(sent.filter((s) => s.body === `Hello ${k}`)).toHaveLength(1);
  });

  it('sends a just-queued message even when its time reads a moment in the future', async () => {
    // The column keeps milliseconds and rounds; a row written a moment ago
    // can read as due a fraction of a millisecond from now.
    const k = key('rounding');
    await enqueue(prisma, sms(k));
    await prisma.notificationOutbox.update({ where: { eventKey: k }, data: { nextAttemptAt: new Date(Date.now() + 60_000) } });
    expect(await flushOutbox([k])).toEqual({ [k]: 'sent' });
  });

  it('waits 1, 5, 30 minutes and 2 hours after each failure, then parks it with the last error', async () => {
    const k = key('backoff');
    failing = 'gateway 503';
    const before = Date.now();
    expect(await deliver(sms(k))).toEqual({ [k]: 'pending' });
    for (let attempt = 1; attempt <= 4; attempt++) {
      const r = await row(k);
      expect(r).toMatchObject({ status: 'pending', attempts: attempt, lastError: 'gateway 503' });
      const waited = (r.nextAttemptAt.getTime() - before) / 60_000;
      expect(waited).toBeGreaterThanOrEqual(BACKOFF_MINUTES[attempt - 1]! - 0.1);
      expect(waited).toBeLessThan(BACKOFF_MINUTES[attempt - 1]! + 1);
      // Not due yet: a drain leaves it alone.
      await drainOutbox();
      expect((await row(k)).attempts).toBe(attempt);
      await due(k);
      await drainOutbox();
    }
    expect(await row(k)).toMatchObject({ status: 'parked', attempts: 5, lastError: 'gateway 503' });
    await due(k);
    await drainOutbox();
    expect((await row(k)).attempts).toBe(5);
  });

  it('is retried by a later drain once the provider answers', async () => {
    const k = key('recovers');
    failing = 'timeout';
    await deliver(sms(k));
    failing = null;
    await due(k);
    const r = await drainOutbox();
    expect(r.sent).toBeGreaterThanOrEqual(1);
    expect(await row(k)).toMatchObject({ status: 'sent', attempts: 2, lastError: null });
  });

  it('sends each message once when two drains run together', async () => {
    const keys = [key('race'), key('race'), key('race')];
    await enqueue(prisma, keys.map((k) => sms(k)));
    delayMs = 150;
    await Promise.all([drainOutbox(), drainOutbox(), flushOutbox(keys)]);
    for (const k of keys) {
      expect(sent.filter((s) => s.body === `Hello ${k}`), k).toHaveLength(1);
      expect(await row(k)).toMatchObject({ status: 'sent', attempts: 1 });
    }
  });

  it('never lets a slow, stale attempt overwrite the one that came after it', async () => {
    // Attempt 1 hangs past its lease and then fails; attempt 2, claimed after
    // the lease ran out, succeeds first. The late failure must not undo it.
    const k = key('stale');
    await enqueue(prisma, sms(k));
    plan.push({ delayMs: 400, fail: 'late timeout' }, { delayMs: 0 });
    const first = flushOutbox([k]);
    await new Promise((r) => setTimeout(r, 100));
    await due(k); // the lease has run out
    expect(await flushOutbox([k])).toEqual({ [k]: 'sent' });
    await first;
    expect(await row(k)).toMatchObject({ status: 'sent', attempts: 2, lastError: null });
  });

  it('sends an appointment reminder once, even when the job runs again before it records the reminder', async () => {
    const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0145${stamp.slice(-6)}${++seq}`, role: 'doctor' as never, name: 'Reminder Doc' } });
    const doctor = await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'RD', grad: 'none' } });
    const chamber = await prisma.chamber.create({ data: { organizationId: orgId, doctorId: doctor.id, name: 'Reminder Room', city: 'Dhaka', address: 'Road', schedule: 'Daily' } });
    const patient = await prisma.patient.create({ data: { id: `P-OBR-${stamp}`, organizationId: orgId, name: 'Reminded', init: 'RM', age: 40, sex: 'M', blood: 'A+', phone: `0146${stamp.slice(-7)}` } });
    const appt = await prisma.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, chamberId: chamber.id, slotAt: new Date(Date.now() + 24 * 3_600_000), status: 'confirmed' as never } });
    await runAppointmentReminders();
    // The run that sent it died before recording it: the job runs again.
    await prisma.appointment.update({ where: { id: appt.id }, data: { meta: null } });
    await runAppointmentReminders();
    expect(await prisma.notificationOutbox.count({ where: { eventKey: `appt-reminder:${appt.id}` } })).toBe(1);
    expect(sent.filter((m) => m.recipient === patient.phone)).toHaveLength(1);
  });

  it('sends a medicine reminder once a day per dose, however often the job runs', async () => {
    // No portal account, so no in-app reminder to check against: the event key is all that stops a second text.
    const hour = new Date().getHours();
    const slot = hour >= 6 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'noon' : 'night';
    const patient = await prisma.patient.create({ data: { id: `P-OBM-${stamp}`, organizationId: orgId, name: 'Dosed', init: 'DS', age: 40, sex: 'F', blood: 'A+', phone: `0147${stamp.slice(-7)}` } });
    const dose = await prisma.medicineDose.create({ data: { patientId: patient.id, name: 'Metformin', timeOfDay: slot, whenText: '1+0+1' } });
    await runMedicineReminders();
    await runMedicineReminders();
    expect(await prisma.notificationOutbox.count({ where: { eventKey: { startsWith: `medicine:${dose.id}:` } } })).toBe(1);
    expect(sent.filter((m) => m.recipient === patient.phone)).toHaveLength(1);
  });

  it("queues notifyUser's push for the user's own clinic, after writing the in-app row", async () => {
    await notifyUser(users.doctor, 'lab', 'Result ready', 'Haemoglobin');
    const n = await prisma.notification.findFirstOrThrow({ where: { userId: users.doctor, text: 'Result ready' } });
    const r = await row(`push:notification:${n.id}`);
    expect(r).toMatchObject({ organizationId: orgId, channel: 'push', recipient: users.doctor, subject: 'Result ready', body: 'Haemoglobin', status: 'sent' });
    // The provider down: the in-app row is still written, and the push waits.
    failing = 'fcm down';
    await notifyUser(users.doctor, 'lab', 'Second result', 'Sodium');
    const second = await prisma.notification.findFirstOrThrow({ where: { userId: users.doctor, text: 'Second result' } });
    expect(await row(`push:notification:${second.id}`)).toMatchObject({ status: 'pending', lastError: 'fcm down' });
  });
});

describe('the escalation call-out', () => {
  const callout = (alertId: string, risk = 'high', repeat = 0) =>
    calloutEscalation({ organizationId: orgId, alertId, repeat, risk, news2: 9, ward: 'ICU', bed: 'B4', userIds: [users.mo, users.mo2] });
  const texts = (alertId: string) => prisma.notificationOutbox.findMany({ where: { eventKey: { startsWith: `escalation:${alertId}:` } } });
  const setCallout = (on: boolean) => prisma.organization.update({ where: { id: orgId }, data: { settings: { critical: { smsCallout: on } } } });

  it('texts each person told about a high escalation where the clinic asks, ward and bed only, once per repeat', async () => {
    await setCallout(false);
    expect(await callout(`off-${stamp}`)).toBe(0);
    expect(await texts(`off-${stamp}`)).toHaveLength(0);

    await setCallout(true);
    expect(await callout(`medium-${stamp}`, 'medium')).toBe(0);
    const id = `on-${stamp}`;
    expect(await callout(id)).toBe(2);
    expect(await callout(id)).toBe(2);
    const rows = await texts(id);
    expect(rows).toHaveLength(2);
    const phones = (await prisma.user.findMany({ where: { id: { in: [users.mo, users.mo2] } } })).map((u) => u.phone).sort();
    expect(rows.map((r) => r.recipient).sort()).toEqual(phones);
    expect(rows[0]!.body).toContain('ICU, bed B4');
    expect(rows.every((r) => r.status === 'sent')).toBe(true);
    await callout(id, 'high', 1);
    expect((await texts(id)).filter((r) => r.body.includes('REPEAT 1'))).toHaveLength(2);
  });

  it('is texted again with each repeat of an unanswered high escalation, and never names the patient', async () => {
    await setCallout(true);
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: `OB ward ${stamp}`, kind: 'icu' } });
    const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: 'C2', status: 'occupied' } });
    const patient = await prisma.patient.create({ data: { id: `P-OB-${stamp}`, organizationId: orgId, name: 'Rahima Unique Name', init: 'RU', age: 70, sex: 'F', blood: 'O+', phone: `0133${stamp.slice(-7)}` } });
    const adm = await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, wardId: ward.id, bedId: bed.id } });
    const obs = await prisma.observation.create({
      data: { organizationId: orgId, admissionId: adm.id, patientId: patient.id, respiratoryRate: 26, spo2: 90, onOxygen: true, systolicBp: 88, heartRate: 128, consciousness: 'A', temperature: 39, news2: 9, redFlag: true, recordedById: users.mo, recordedByName: 'mo' },
    });
    const alert = await prisma.escalationAlert.create({ data: { organizationId: orgId, admissionId: adm.id, observationId: obs.id, news2: 9, risk: 'high', notifiedUserIds: [users.mo], createdAt: new Date(Date.now() - 20 * 60_000) } });
    await runEscalationReminders(new Date());
    await runEscalationReminders(new Date());
    const rows = await texts(alert.id);
    expect(rows.map((r) => r.eventKey)).toEqual([`escalation:${alert.id}:1:${users.mo}`]);
    expect(rows[0]!.body).toContain(`${ward.name}, bed C2`);
    expect(rows[0]!.body).not.toContain('Rahima');
  });

  it('is switched only with true or false', () => {
    expect(() => mergeEditableSettings({}, { critical: { smsCallout: 'yes' } })).toThrow();
    expect(() => mergeEditableSettings({}, { critical: { smsCallout: true, phone: '017' } })).toThrow();
    expect(mergeEditableSettings({}, { critical: { smsCallout: true } })).toEqual({ critical: { smsCallout: true } });
  });
});

describe('what the clinic can see', () => {
  it("lists only its own messages, recipients masked, and retries a parked one", async () => {
    const mine = key('mine');
    const theirs = key('theirs');
    failing = 'gateway refused';
    await deliver(sms(mine, '01711112222'));
    await deliver({ ...sms(theirs, '01799998888'), organizationId: otherOrgId });
    await prisma.notificationOutbox.update({ where: { eventKey: mine }, data: { status: 'parked', attempts: 5 } });

    const res = await call('GET', '/notifications/outbox?status=parked', 'it');
    expect(res.statusCode, res.body).toBe(200);
    const listed = res.json().messages as Array<{ id: string; recipient: string; kind: string; lastError: string }>;
    expect(listed.map((m) => m.kind)).toContain('test-mine');
    expect(res.body).not.toContain('01711112222');
    expect(res.body).toContain('•••2222');
    expect(res.body).not.toContain('9888');
    expect(res.json().counts.parked).toBeGreaterThanOrEqual(1);
    expect((await call('GET', '/notifications/outbox', 'doctor')).statusCode).toBe(403);

    const id = (await row(mine)).id;
    const pendingId = (await row(theirs)).id;
    expect((await call('POST', `/notifications/outbox/${pendingId}/retry`, 'it')).statusCode).toBe(404);
    failing = null;
    expect((await call('POST', `/notifications/outbox/${id}/retry`, 'it')).json()).toEqual({ status: 'sent' });
    expect(await row(mine)).toMatchObject({ status: 'sent', attempts: 1 });
    expect((await call('POST', `/notifications/outbox/${id}/retry`, 'it')).statusCode).toBe(409);
  });
});
