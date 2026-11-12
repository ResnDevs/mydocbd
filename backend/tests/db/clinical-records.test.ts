import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { clinicalNoteRoutes } from '../../apps/api/src/routes/clinical-notes.js';
import { cashierRoutes } from '../../apps/api/src/routes/cashier.js';
import { patientMergeRoutes } from '../../apps/api/src/routes/patient-merge.js';
import { imagingRoutes } from '../../apps/api/src/routes/imaging.js';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { runEscalationReminders, MAX_REMINDERS } from '../../apps/api/src/services/escalations.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Clinical notes that are signed once and corrected by amendment; radiology
 * report templates; cashier shifts that balance to the payments taken in
 * them; duplicate patients found and merged without losing a row; and an
 * unanswered escalation that keeps paging until someone answers it.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const who = ['mo', 'mo2', 'consultant', 'nurse', 'radiologist', 'cashier', 'cashier2', 'accountant', 'records', 'patient'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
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
      await clinicalNoteRoutes(api);
      await cashierRoutes(api);
      await patientMergeRoutes(api);
      await imagingRoutes(api);
      await billingRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `cr-${stamp}`, name: 'Records Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<Who, [string, string[]]> = {
    mo: ['doctor', ['medical_officer']],
    mo2: ['doctor', ['medical_officer']],
    consultant: ['doctor', ['consultant']],
    nurse: ['assistant', ['ward_nurse']],
    radiologist: ['doctor', ['radiologist']],
    cashier: ['assistant', ['cashier']],
    cashier2: ['assistant', ['cashier']],
    accountant: ['admin', ['accountant']],
    records: ['assistant', ['medical_records_officer']],
    // Every staff identity carries note:create; the patient identity holds nothing.
    patient: ['patient', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `017${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    users[key] = u.id;
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  patientId = await newPatient('Noted Patient', '01300000001');
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

async function newPatient(name: string, phone: string, extra: { age?: number; sex?: string } = {}) {
  return (
    await prisma.patient.create({
      data: { id: `P-CR${stamp.slice(-6)}${++seq}`, organizationId: orgId, name, init: 'NP', age: extra.age ?? 40, sex: extra.sex ?? 'F', blood: 'O+', phone },
    })
  ).id;
}

const call = (method: string, url: string, as: Who, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

describe('clinical notes', () => {
  let noteId: string;

  it('are drafts their author alone can see, edit and discard', async () => {
    const res = await call('POST', `/patients/${patientId}/notes`, 'mo', { kind: 'progress', body: 'Febrile overnight.' });
    expect(res.statusCode, res.body).toBe(201);
    noteId = res.json().id;
    expect(res.json()).toMatchObject({ status: 'draft', signedAt: null, authorName: 'mo' });

    expect((await call('GET', `/patients/${patientId}/notes`, 'mo2')).json().notes.map((n: { id: string }) => n.id)).not.toContain(noteId);
    expect((await call('PATCH', `/notes/${noteId}`, 'mo2', { body: 'Not mine to write' })).statusCode).toBe(404);
    expect((await call('POST', `/notes/${noteId}/sign`, 'mo2')).statusCode).toBe(404);
    expect((await call('DELETE', `/notes/${noteId}`, 'mo2')).statusCode).toBe(404);
    expect((await call('POST', `/patients/${patientId}/notes`, 'patient', { kind: 'progress', body: 'x' })).statusCode).toBe(403);

    expect((await call('PATCH', `/notes/${noteId}`, 'mo', { body: 'Febrile overnight, 38.6. Cultures sent.' })).json().body).toContain('Cultures');
    const scrap = (await call('POST', `/patients/${patientId}/notes`, 'mo', { kind: 'other', body: 'scrap' })).json().id;
    expect((await call('DELETE', `/notes/${scrap}`, 'mo')).statusCode).toBe(204);
  });

  it('are signed once, by their author, and never edited after', async () => {
    const signed = await call('POST', `/notes/${noteId}/sign`, 'mo');
    expect(signed.statusCode, signed.body).toBe(200);
    expect(signed.json().status).toBe('signed');
    expect(signed.json().signedAt).not.toBeNull();
    expect((await call('POST', `/notes/${noteId}/sign`, 'mo')).statusCode).toBe(409);
    expect((await call('PATCH', `/notes/${noteId}`, 'mo', { body: 'rewritten' })).statusCode).toBe(409);
    expect((await call('DELETE', `/notes/${noteId}`, 'mo')).statusCode).toBe(409);
    expect((await prisma.clinicalNote.findUniqueOrThrow({ where: { id: noteId } })).body).toContain('Cultures');
    // Now everyone with note:read sees it.
    expect((await call('GET', `/patients/${patientId}/notes`, 'mo2')).json().notes.map((n: { id: string }) => n.id)).toContain(noteId);
  });

  it('are corrected by a signed amendment that names the note and the reason, once', async () => {
    expect((await call('POST', `/notes/${noteId}/amend`, 'mo', { body: 'x', reason: 'typo' })).statusCode).toBe(403);
    const draft = (await call('POST', `/patients/${patientId}/notes`, 'mo', { kind: 'progress', body: 'unsigned' })).json().id;
    expect((await call('POST', `/notes/${draft}/amend`, 'consultant', { body: 'x', reason: 'not signed yet' })).statusCode).toBe(404);

    const amended = await call('POST', `/notes/${noteId}/amend`, 'consultant', { body: 'Febrile overnight, 38.6. Blood cultures sent.', reason: 'Specimen was blood' });
    expect(amended.statusCode, amended.body).toBe(201);
    expect(amended.json()).toMatchObject({ status: 'signed', amendsId: noteId, amendReason: 'Specimen was blood', authorName: 'consultant' });
    expect((await call('POST', `/notes/${noteId}/amend`, 'consultant', { body: 'again', reason: 'second try' })).statusCode).toBe(409);

    const list = (await call('GET', `/patients/${patientId}/notes`, 'mo2')).json().notes as { id: string; status: string; amendedById: string | null }[];
    expect(list.find((n) => n.id === noteId)).toMatchObject({ status: 'amended', amendedById: amended.json().id });
  });

  it('two amendments at once leave one', async () => {
    const id = (await call('POST', `/patients/${patientId}/notes`, 'mo', { kind: 'consult', body: 'Seen.' })).json().id;
    await call('POST', `/notes/${id}/sign`, 'mo');
    const codes = (await Promise.all([1, 2, 3].map((i) => call('POST', `/notes/${id}/amend`, 'consultant', { body: `Seen ${i}`, reason: 'race' })))).map((r) => r.statusCode).sort();
    expect(codes).toEqual([201, 409, 409]);
    expect(await prisma.clinicalNote.count({ where: { amendsId: id } })).toBe(1);
  });
});

describe('radiology report templates', () => {
  it('are kept by those who sign reports, unique per modality, and retired not deleted', async () => {
    const body = { modality: 'xray', name: `Normal chest ${stamp}`, findings: 'Lungs clear. Heart size normal.', impression: 'No acute abnormality.' };
    expect((await call('POST', '/imaging/templates', 'mo', body)).statusCode).toBe(403);
    const res = await call('POST', '/imaging/templates', 'radiologist', body);
    expect(res.statusCode, res.body).toBe(201);
    expect((await call('POST', '/imaging/templates', 'radiologist', body)).statusCode).toBe(409);
    expect((await call('POST', '/imaging/templates', 'radiologist', { ...body, modality: 'ultrasound' })).statusCode).toBe(201);

    const id = res.json().id;
    expect((await call('GET', '/imaging/templates?modality=xray', 'radiologist')).json().templates.map((t: { id: string }) => t.id)).toContain(id);
    expect((await call('PATCH', `/imaging/templates/${id}`, 'radiologist', { active: false })).json().active).toBe(false);
    expect((await call('GET', '/imaging/templates?modality=xray', 'radiologist')).json().templates.map((t: { id: string }) => t.id)).not.toContain(id);
    expect((await call('GET', '/imaging/templates?modality=xray&all=true', 'radiologist')).json().templates.map((t: { id: string }) => t.id)).toContain(id);
  });
});

describe('cashier shifts', () => {
  let shiftId: string;
  const invoice = async (total: number) =>
    (
      await prisma.invoice.create({
        data: { organizationId: orgId, patientId, number: `INV-CR-${stamp}-${++seq}`, status: 'issued', subtotalBdt: total, totalBdt: total, issuedAt: new Date() },
      })
    ).id;
  const pay = (id: string, amountBdt: number, method = 'cash', as: Who = 'cashier') => call('POST', `/invoices/${id}/payments`, as, { amountBdt, method });

  it('opens one at a time per cashier, with a float', async () => {
    const res = await call('POST', '/cashier/shifts', 'cashier', { openingFloatBdt: 2000 });
    expect(res.statusCode, res.body).toBe(201);
    shiftId = res.json().id;
    expect((await call('POST', '/cashier/shifts', 'cashier', { openingFloatBdt: 0 })).statusCode).toBe(409);
    expect((await call('POST', '/cashier/shifts', 'mo', { openingFloatBdt: 0 })).statusCode).toBe(403);
  });

  it('takes every payment its cashier receives, and nobody else’s', async () => {
    expect((await pay(await invoice(1500), 1500)).statusCode).toBe(200);
    expect((await pay(await invoice(800), 800, 'bkash')).statusCode).toBe(200);
    // Another cashier with no shift open: the payment stands, attached to nothing.
    expect((await pay(await invoice(300), 300, 'cash', 'cashier2')).statusCode).toBe(200);
    const current = (await call('GET', '/cashier/shifts/current', 'cashier')).json().shift;
    expect(current.takings).toEqual({ cashBdt: 1500, otherBdt: 800, count: 2 });
  });

  it('closes by its own cashier, recording the variance against the count', async () => {
    expect((await call('POST', `/cashier/shifts/${shiftId}/close`, 'cashier2', { countedCashBdt: 3500 })).statusCode).toBe(404);
    const closed = await call('POST', `/cashier/shifts/${shiftId}/close`, 'cashier', { countedCashBdt: 3450, note: 'Short 50, change error' });
    expect(closed.statusCode, closed.body).toBe(200);
    expect(closed.json()).toMatchObject({ expectedCashBdt: 3500, countedCashBdt: 3450, varianceBdt: -50 });
    expect((await call('POST', `/cashier/shifts/${shiftId}/close`, 'cashier', { countedCashBdt: 3450 })).statusCode).toBe(409);
    // A payment after the close does not land in the counted drawer.
    await pay(await invoice(100), 100);
    expect(await prisma.invoicePayment.count({ where: { shiftId } })).toBe(2);
    // And a new shift can open.
    expect((await call('POST', '/cashier/shifts', 'cashier', { openingFloatBdt: 500 })).statusCode).toBe(201);
  });

  it('a payment and a close at once: the payment is either counted or outside the shift', async () => {
    const open = (await call('GET', '/cashier/shifts/current', 'cashier')).json().shift.id as string;
    const inv = await invoice(700);
    const [, closed] = await Promise.all([pay(inv, 700), call('POST', `/cashier/shifts/${open}/close`, 'cashier', { countedCashBdt: 1200 })]);
    const attached = await prisma.invoicePayment.count({ where: { shiftId: open } });
    expect(closed.json().expectedCashBdt).toBe(500 + (attached ? 700 : 0));
  });

  it('a payment made while a close holds the shift waits, and lands outside the counted shift', async () => {
    const open = (await call('POST', '/cashier/shifts', 'cashier', { openingFloatBdt: 0 })).json().id as string;
    const inv = await invoice(400);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    // Stand in for a close: take the shift FOR UPDATE, then close it.
    const closing = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "CashierShift" WHERE id = ${open} FOR UPDATE`;
        locked();
        await gate;
        await tx.cashierShift.update({ where: { id: open }, data: { closedAt: new Date(), expectedCashBdt: 0, countedCashBdt: 0 } });
      },
      { timeout: 20_000 },
    );
    await isLocked;
    const paying = pay(inv, 400);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await closing;
    expect((await paying).statusCode).toBe(200);
    expect(await prisma.invoicePayment.count({ where: { shiftId: open } })).toBe(0);
  });

  it('are reconciled across cashiers by the accountant only', async () => {
    expect((await call('GET', '/cashier/shifts', 'cashier')).statusCode).toBe(403);
    const res = await call('GET', '/cashier/shifts', 'accountant');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().shifts.find((s: { id: string }) => s.id === shiftId)).toMatchObject({ varianceBdt: -50, cashierName: 'cashier' });
  });
});

describe('duplicate patients', () => {
  it('are found by name with the same phone, or the same sex and near age', async () => {
    const a = await newPatient(`Rahima Begum ${stamp}`, '01711111111', { age: 34 });
    const b = await newPatient(`rahima  begum ${stamp}`, '01711111111', { age: 60 });
    const c = await newPatient(`Rahima Begum ${stamp}`, '01822222222', { age: 35 });
    const d = await newPatient(`Rahima Begum ${stamp}`, '01933333333', { age: 34, sex: 'M' });
    const res = await call('GET', '/patients/duplicates', 'records');
    expect(res.statusCode, res.body).toBe(200);
    const pairs = (res.json().pairs as { a: { id: string }; b: { id: string } }[]).map((p) => [p.a.id, p.b.id].sort().join('+'));
    expect(pairs).toContain([a, b].sort().join('+'));
    expect(pairs).toContain([a, c].sort().join('+'));
    expect(pairs).not.toContain([a, d].sort().join('+'));
    expect((await call('GET', '/patients/duplicates', 'mo')).statusCode).toBe(403);
  });

  it('merge every row onto the surviving record, and keep the old id as an alias', async () => {
    const keep = await newPatient('Merged Into', '01600000001');
    const dup = await newPatient('Merged Into', '01600000001');
    await prisma.clinicalNote.create({ data: { organizationId: orgId, patientId: dup, kind: 'progress', body: 'on the duplicate', authorId: users.mo, authorName: 'mo' } });
    const inv = await prisma.invoice.create({ data: { organizationId: orgId, patientId: dup, number: `INV-M-${stamp}`, status: 'draft' } });
    const doctor = await prisma.doctorProfile.findFirst({ select: { id: true } });
    if (doctor) {
      await prisma.doctorReview.create({ data: { organizationId: orgId, doctorId: doctor.id, patientId: keep, rating: 5 } });
      await prisma.doctorReview.create({ data: { organizationId: orgId, doctorId: doctor.id, patientId: dup, rating: 2 } });
    }

    expect((await call('POST', `/patients/${dup}/merge`, 'mo', { intoId: keep, reason: 'same person' })).statusCode).toBe(403);
    expect((await call('POST', `/patients/${dup}/merge`, 'records', { intoId: dup, reason: 'same person' })).statusCode).toBe(400);
    const res = await call('POST', `/patients/${dup}/merge`, 'records', { intoId: keep, reason: 'Registered twice at the desk' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().moved).toMatchObject({ 'ClinicalNote.patientId': 1, 'Invoice.patientId': 1 });

    expect(await prisma.patient.findUnique({ where: { id: dup } })).toBeNull();
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).patientId).toBe(keep);
    expect(await prisma.clinicalNote.count({ where: { patientId: keep } })).toBe(1);
    if (doctor) expect(await prisma.doctorReview.count({ where: { patientId: keep, doctorId: doctor.id } })).toBe(1);
    expect((await call('GET', `/patients/resolve/${dup}`, 'records')).json()).toEqual({ id: keep, merged: true });
    expect((await call('POST', `/patients/${dup}/merge`, 'records', { intoId: keep, reason: 'again' })).statusCode).toBe(404);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'patient.merged', target: keep } })).toBe(1);
  });

  it('refuse two records that are each admitted', async () => {
    const one = await newPatient('Admitted Twice', '01500000001');
    const two = await newPatient('Admitted Twice', '01500000001');
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: `CR ward ${stamp}`, kind: 'general' } });
    for (const p of [one, two]) {
      const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: `B${++seq}`, status: 'occupied' } });
      await prisma.admission.create({ data: { organizationId: orgId, patientId: p, wardId: ward.id, bedId: bed.id } });
    }
    expect((await call('POST', `/patients/${two}/merge`, 'records', { intoId: one, reason: 'same person' })).statusCode).toBe(409);
    expect(await prisma.patient.count({ where: { id: { in: [one, two] } } })).toBe(2);
  });
});

describe('unanswered escalations', () => {
  it('page again after their interval, to the on-call too, until answered or the limit', async () => {
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: `Esc ward ${stamp}`, kind: 'general' } });
    const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: 'E1', status: 'occupied' } });
    const adm = await prisma.admission.create({ data: { organizationId: orgId, patientId: await newPatient('Escalated', '01400000001'), wardId: ward.id, bedId: bed.id } });
    const obs = await prisma.observation.create({
      data: { organizationId: orgId, admissionId: adm.id, patientId: adm.patientId, respiratoryRate: 26, spo2: 90, onOxygen: true, systolicBp: 88, heartRate: 128, consciousness: 'A', temperature: 39, news2: 9, redFlag: true, recordedById: users.nurse, recordedByName: 'nurse' },
    });
    const t0 = new Date(Date.now() - 20 * 60_000);
    const alert = await prisma.escalationAlert.create({ data: { organizationId: orgId, admissionId: adm.id, observationId: obs.id, news2: 9, risk: 'high', notifiedUserIds: [users.mo], createdAt: t0 } });
    await prisma.wardOnCall.create({ data: { organizationId: orgId, wardId: ward.id, userId: users.mo2, startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() + 3_600_000), createdById: users.nurse } });
    const paged = (u: string) => prisma.notification.count({ where: { userId: u, meta: { contains: alert.id } } });

    // Twenty minutes unanswered at high risk: one repeat, to both. Running again at once sends nothing more.
    const now = new Date();
    await runEscalationReminders(now);
    await runEscalationReminders(now);
    expect(await paged(users.mo)).toBe(1);
    expect(await paged(users.mo2)).toBe(1);
    expect((await prisma.escalationAlert.findUniqueOrThrow({ where: { id: alert.id } })).reminderCount).toBe(1);

    // Ten minutes later is inside the interval; sixteen is past it.
    await runEscalationReminders(new Date(now.getTime() + 10 * 60_000));
    expect(await paged(users.mo)).toBe(1);
    await runEscalationReminders(new Date(now.getTime() + 16 * 60_000));
    expect(await paged(users.mo)).toBe(2);

    // Two runs at the same moment send the repeat once.
    await Promise.all([runEscalationReminders(new Date(now.getTime() + 40 * 60_000)), runEscalationReminders(new Date(now.getTime() + 40 * 60_000))]);
    expect(await paged(users.mo)).toBe(3);

    // Answered: no more.
    await prisma.escalationAlert.update({ where: { id: alert.id }, data: { acknowledgedAt: new Date(), acknowledgedByName: 'mo', response: 'Reviewed' } });
    await runEscalationReminders(new Date(now.getTime() + 120 * 60_000));
    expect(await paged(users.mo)).toBe(3);

    // And an unanswered one stops at the limit.
    await prisma.escalationAlert.update({ where: { id: alert.id }, data: { acknowledgedAt: null, reminderCount: MAX_REMINDERS } });
    await runEscalationReminders(new Date(now.getTime() + 240 * 60_000));
    expect(await paged(users.mo)).toBe(3);
  });
});
