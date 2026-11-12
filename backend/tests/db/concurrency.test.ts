import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { pharmacyRoutes } from '../../apps/api/src/routes/pharmacy.js';
import { appointmentRoutes } from '../../apps/api/src/routes/appointments.js';
import { availabilityRoutes } from '../../apps/api/src/routes/availability.js';
import { prescriptionRoutes } from '../../apps/api/src/routes/prescriptions.js';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { lockAppointmentTime } from '../../apps/api/src/lib/availability.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Every case fires the same request several times at once. Each of these
 * handlers read a value, decided, and then wrote, so requests that arrived
 * together all decided on the same stale read: an invoice paid twice over, a
 * voided invoice that took money, two patients in one appointment slot, stock
 * movements that overwrote each other, an order dispensed -- and deducted --
 * twice. Sequential tests pass against all of them.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
let doctorId: string;
let chamberId: string;
let adminToken: string;
let doctorToken: string;
const patientTokens: string[] = [];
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
      await billingRoutes(api);
      await inventoryRoutes(api);
      await pharmacyRoutes(api);
      await appointmentRoutes(api);
      await availabilityRoutes(api);
      await prescriptionRoutes(api);
      await labRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `race-${stamp}`, name: 'Race Clinic', timezone: 'Asia/Dhaka' } })).id;
  const admin = await prisma.user.create({ data: { organizationId: orgId, phone: `0178${stamp.slice(-7)}`, role: 'admin' as never, name: 'Race Admin' } });
  adminToken = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0179${stamp.slice(-7)}`, role: 'doctor' as never, name: 'Race Doctor' } });
  doctorToken = app.jwt.sign({ sub: doctorUser.id, orgId, role: 'doctor' as never, name: doctorUser.name });
  doctorId = (await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'RD', grad: 'none' } })).id;
  chamberId = (await prisma.chamber.create({ data: { organizationId: orgId, doctorId, name: 'Race Room', city: 'Dhaka', address: 'Road', schedule: 'Daily' } })).id;
  patientId = (await prisma.patient.create({ data: { id: `P-RACE-${stamp}`, organizationId: orgId, name: 'Race Patient', init: 'RP', age: 40, sex: 'M', blood: 'O+', phone: `0170${stamp.slice(-7)}` } })).id;
  for (let i = 0; i < 5; i++) {
    const user = await prisma.user.create({ data: { organizationId: orgId, phone: `0175${stamp.slice(-6)}${i}`, role: 'patient' as never, name: `Racer ${i}` } });
    const own = await prisma.patient.create({ data: { id: `P-RACER-${stamp}-${i}`, organizationId: orgId, name: `Racer ${i}`, init: 'RR', age: 30, sex: 'F', blood: 'A+', phone: `0174${stamp.slice(-6)}${i}` } });
    await prisma.patientProfile.create({ data: { userId: user.id, patientId: own.id } });
    patientTokens.push(app.jwt.sign({ sub: user.id, orgId, role: 'patient' as never, name: user.name }));
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown, token = adminToken) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const ok = (r: { statusCode: number }) => r.statusCode < 300;
const invoice = async (totalBdt: number) =>
  prisma.invoice.create({ data: { organizationId: orgId, patientId, number: `INV-RACE-${stamp}-${++seq}`, totalBdt, subtotalBdt: totalBdt, status: 'issued' } });

describe('requests that arrive together', () => {
  it('ten full payments against one invoice: one is taken', async () => {
    const inv = await invoice(500);
    const results = await Promise.all(Array.from({ length: 10 }, () => call('POST', `/invoices/${inv.id}/payments`, { amountBdt: 500 })));

    expect(results.filter(ok)).toHaveLength(1);
    const after = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id }, include: { payments: true } });
    expect(after.payments).toHaveLength(1);
    expect(after.paidBdt).toBe(500);
  });

  it('a void and a payment: never both', async () => {
    for (let round = 0; round < 8; round++) {
      const inv = await invoice(300);
      const [voided, paid] = await Promise.all([
        call('POST', `/invoices/${inv.id}/void`, { reason: 'race check' }),
        call('POST', `/invoices/${inv.id}/payments`, { amountBdt: 300 }),
      ]);
      expect(ok(voided) && ok(paid), `round ${round}: voided and paid`).toBe(false);
      const after = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id }, include: { payments: true } });
      expect(Boolean(after.voidedAt) && after.payments.length > 0, `round ${round}: a void invoice holds money`).toBe(false);
    }
  });

  it('twenty stock movements: every one counts', async () => {
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Race Gauze ${stamp}`, quantity: 100 } });
    const results = await Promise.all(Array.from({ length: 20 }, () => call('PATCH', `/inventory/${item.id}`, { delta: -1 })));

    expect(results.every(ok), results.map((r) => r.statusCode).join(',')).toBe(true);
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(80);
  });

  // Two tests, because each failure hides the other: five concurrent
  // deductions that each write 10 - 1 leave 9 -- the right answer for a
  // re-dispense, reached through a lost update.
  const dispensable = async (name: string) => {
    const rx = await prisma.prescription.create({
      data: { patientId, doctorId, status: 'issued' as never, lines: { create: [{ name, dose: '1', timing: '1+0+0', duration: '1 day' }] } },
    });
    return prisma.pharmacyOrder.create({ data: { organizationId: orgId, patientId, prescriptionId: rx.id } });
  };
  const dispense = (orderId: string) => call('PATCH', `/pharmacy/orders/${orderId}`, { status: 'dispensed', deductInventory: true });

  it('two orders for one medicine dispensed at once: both deduct', async () => {
    const name = `Race Tablet ${stamp}`;
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name, quantity: 10 } });
    const [a, b] = await Promise.all([dispensable(name), dispensable(name)]);
    const results = await Promise.all([dispense(a.id), dispense(b.id)]);

    expect(results.every(ok), results.map((r) => r.statusCode).join(',')).toBe(true);
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(8);
  });

  it('an order dispensed again deducts nothing more', async () => {
    const name = `Race Syrup ${stamp}`;
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name, quantity: 10 } });
    const order = await dispensable(name);
    await dispense(order.id);
    await Promise.all(Array.from({ length: 4 }, () => dispense(order.id)));

    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(9);
  });

  // "Dispensed before" was judged by the status alone, so an order moved back
  // to pending and dispensed again took the medicine off the shelf twice.
  it('a dispensed order is final: it cannot be reopened and dispensed a second time', async () => {
    const name = `Race Capsule ${stamp}`;
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name, quantity: 10 } });
    const order = await dispensable(name);
    expect((await dispense(order.id)).statusCode).toBe(200);

    expect((await call('PATCH', `/pharmacy/orders/${order.id}`, { status: 'pending' })).statusCode).toBe(409);
    expect((await call('PATCH', `/pharmacy/orders/${order.id}`, { status: 'cancelled' })).statusCode).toBe(409);
    await dispense(order.id);

    expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('dispensed');
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(9);
  });

  it('a cancelled order is final too', async () => {
    const order = await dispensable(`Race Drops ${stamp}`);
    expect((await call('PATCH', `/pharmacy/orders/${order.id}`, { status: 'cancelled' })).statusCode).toBe(200);
    expect((await dispense(order.id)).statusCode).toBe(409);
    expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('cancelled');
  });

  const draftRx = (status: 'draft' | 'voided' = 'draft') =>
    prisma.prescription.create({
      data: { patientId, doctorId, status: status as never, lines: { create: [{ name: 'Race Rx', dose: '1', timing: '1+0+0', duration: '1 day' }] } },
    });

  // Issue refused only a prescription that was already issued, so a voided
  // one -- withdrawn because it was wrong -- could be sent to the patient.
  it('a voided prescription cannot be issued', async () => {
    const rx = await draftRx('voided');
    const res = await call('POST', `/prescriptions/${rx.id}/issue`, {}, doctorToken);

    expect(res.statusCode).toBe(409);
    const after = await prisma.prescription.findUniqueOrThrow({ where: { id: rx.id } });
    expect(after.status).toBe('voided');
    expect(after.shareToken).toBeNull();
  });

  it('a prescription issued twice: the second is refused and the link the patient was sent stands', async () => {
    const rx = await draftRx();
    const first = await call('POST', `/prescriptions/${rx.id}/issue`, {}, doctorToken);
    expect(first.statusCode, first.body).toBe(200);
    const second = await call('POST', `/prescriptions/${rx.id}/issue`, {}, doctorToken);

    expect(second.statusCode).toBe(409);
    expect((await prisma.prescription.findUniqueOrThrow({ where: { id: rx.id } })).shareToken).toBe(first.json().shareToken);
  });

  it('five patients booking one time: one of them gets it', async () => {
    // 06:00 UTC is noon in Dhaka, on a 20-minute boundary from midnight.
    const startsAt = new Date(Date.now() + 4 * 86_400_000);
    startsAt.setUTCHours(6, 0, 0, 0);
    await prisma.doctorAvailability.create({
      data: { organizationId: orgId, doctorId, chamberId, weekday: startsAt.getUTCDay(), startTime: '00:00', endTime: '23:59' },
    });
    const results = await Promise.all(
      patientTokens.map((token) => call('POST', '/me/appointments/book-time', { doctorId, chamberId, startsAt: startsAt.toISOString() }, token)),
    );

    expect(results.filter(ok), results.map((r) => `${r.statusCode}`).join(',')).toHaveLength(1);
    expect(await prisma.appointment.count({ where: { doctorId, chamberId, slotAt: startsAt, status: { not: 'cancelled' } } })).toBe(1);
  });

  it('two requests approved into one open slot: one appointment', async () => {
    const startsAt = new Date(Date.now() + 5 * 86_400_000);
    startsAt.setUTCHours(7, 0, 0, 0);
    await prisma.appointmentSlot.create({ data: { organizationId: orgId, doctorId, chamberId, startsAt, endsAt: new Date(startsAt.getTime() + 900_000) } });
    const requests = await Promise.all(
      [0, 1].map(async (i) =>
        prisma.appointmentRequest.create({
          data: { patientId: (await prisma.patient.findUniqueOrThrow({ where: { id: `P-RACER-${stamp}-${i}` } })).id, doctorId, chamberId, preferredSlot: startsAt },
        }),
      ),
    );
    await Promise.all(requests.map((r) => call('POST', `/appointments/requests/${r.id}/approve`)));

    expect(await prisma.appointment.count({ where: { doctorId, chamberId, slotAt: startsAt, status: { not: 'cancelled' } } })).toBe(1);
  });

  it('one request approved twice at once: one appointment', async () => {
    const preferredSlot = new Date(Date.now() + 6 * 86_400_000);
    preferredSlot.setUTCHours(8, 0, 0, 0);
    const request = await prisma.appointmentRequest.create({ data: { patientId, doctorId, chamberId, preferredSlot } });
    await Promise.all([0, 1, 2].map(() => call('POST', `/appointments/requests/${request.id}/approve`)));

    expect(await prisma.appointment.count({ where: { patientId, slotAt: preferredSlot } })).toBe(1);
  });

  it('an approval refused because the slot is taken leaves the request pending', async () => {
    const startsAt = new Date(Date.now() + 7 * 86_400_000);
    startsAt.setUTCHours(9, 0, 0, 0);
    await prisma.appointmentSlot.create({ data: { organizationId: orgId, doctorId, chamberId, startsAt, endsAt: new Date(startsAt.getTime() + 900_000), booked: true } });
    const request = await prisma.appointmentRequest.create({ data: { patientId, doctorId, chamberId, preferredSlot: startsAt } });

    const res = await call('POST', `/appointments/requests/${request.id}/approve`);

    expect(res.statusCode).toBe(409);
    expect((await prisma.appointmentRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe('pending');
    expect(await prisma.appointment.count({ where: { patientId, slotAt: startsAt } })).toBe(0);
  });
});

describe('a request arriving while another transaction holds the record', () => {
  // Requests fired together only race when their timing happens to overlap,
  // and inside one transaction the window is a few milliseconds. These cases
  // hold the lock the handler takes, make the competing change, and keep the
  // transaction open while the request arrives. A handler that takes the lock
  // waits and then sees the change; one that does not reads around it -- every
  // time, not when the timing happens to be unlucky.
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const holding = (work: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<unknown>) =>
    prisma.$transaction(async (tx) => {
      await work(tx);
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });

  it('a payment waits for one already being taken, then refuses to overpay', async () => {
    const inv = await invoice(500);
    const other = holding(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${inv.id} FOR UPDATE`;
      await tx.invoicePayment.create({ data: { invoiceId: inv.id, amountBdt: 500 } });
      await tx.invoice.update({ where: { id: inv.id }, data: { paidBdt: 500, status: 'paid' } });
    });
    await pause(150);
    const res = await call('POST', `/invoices/${inv.id}/payments`, { amountBdt: 500 });
    await other;

    expect(res.statusCode).toBe(400);
    expect(await prisma.invoicePayment.count({ where: { invoiceId: inv.id } })).toBe(1);
  });

  it('a stock movement waits for one in progress, and both count', async () => {
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Held Gauze ${stamp}`, quantity: 100 } });
    const other = holding(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "InventoryItem" WHERE "id" = ${item.id} FOR UPDATE`;
      await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: 99 } });
    });
    await pause(150);
    const res = await call('PATCH', `/inventory/${item.id}`, { delta: -1 });
    await other;

    expect(res.statusCode).toBe(200);
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity).toBe(98);
  });

  it('a booking waits for one in progress at the same time, then finds it taken', async () => {
    const startsAt = new Date(Date.now() + 8 * 86_400_000);
    startsAt.setUTCHours(6, 20, 0, 0);
    await prisma.doctorAvailability.create({
      data: { organizationId: orgId, doctorId, chamberId, weekday: startsAt.getUTCDay(), startTime: '00:00', endTime: '23:59' },
    });
    const other = holding(async (tx) => {
      await lockAppointmentTime(tx, doctorId, chamberId, startsAt);
      await tx.appointmentSlot.create({ data: { organizationId: orgId, doctorId, chamberId, startsAt, endsAt: new Date(startsAt.getTime() + 1_200_000), booked: true } });
    });
    await pause(150);
    const res = await call('POST', '/me/appointments/book-time', { doctorId, chamberId, startsAt: startsAt.toISOString() }, patientTokens[0]);
    await other;

    expect(res.statusCode).toBe(409);
    expect(await prisma.appointment.count({ where: { doctorId, chamberId, slotAt: startsAt } })).toBe(0);
  });

  it('an approval waits for a booking in progress at that time, then finds it taken', async () => {
    const startsAt = new Date(Date.now() + 9 * 86_400_000);
    startsAt.setUTCHours(6, 40, 0, 0);
    const request = await prisma.appointmentRequest.create({ data: { patientId, doctorId, chamberId, preferredSlot: startsAt } });
    // What booking a time does, under the same lock: a booked slot appears.
    const other = holding(async (tx) => {
      await lockAppointmentTime(tx, doctorId, chamberId, startsAt);
      await tx.appointmentSlot.create({ data: { organizationId: orgId, doctorId, chamberId, startsAt, endsAt: new Date(startsAt.getTime() + 1_200_000), booked: true } });
    });
    await pause(150);
    const res = await call('POST', `/appointments/requests/${request.id}/approve`);
    await other;

    expect(res.statusCode).toBe(409);
    expect((await prisma.appointmentRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe('pending');
  });

  it('an issue waits for one in progress, then is refused: the first link is not replaced', async () => {
    const rx = await prisma.prescription.create({
      data: { patientId, doctorId, lines: { create: [{ name: 'Held Rx', dose: '1', timing: '1+0+0', duration: '1 day' }] } },
    });
    const other = holding(async (tx) => {
      await tx.prescription.update({ where: { id: rx.id }, data: { status: 'issued', shareToken: `held-${stamp}`, issuedAt: new Date() } });
    });
    await pause(150);
    const res = await call('POST', `/prescriptions/${rx.id}/issue`, {}, doctorToken);
    await other;

    expect(res.statusCode).toBe(409);
    expect((await prisma.prescription.findUniqueOrThrow({ where: { id: rx.id } })).shareToken).toBe(`held-${stamp}`);
    expect(await prisma.historyEvent.count({ where: { patientId, payload: { path: ['prescriptionId'], equals: rx.id } } })).toBe(0);
  });

  it('an edit arriving while the draft is being issued changes nothing: the issued lines stand', async () => {
    const rx = await prisma.prescription.create({
      data: { patientId, doctorId, dx: 'as issued', lines: { create: [{ name: 'Issued Line', dose: '1', timing: '1+0+0', duration: '1 day' }] } },
    });
    const other = holding(async (tx) => {
      await tx.prescription.update({ where: { id: rx.id }, data: { status: 'issued', shareToken: `edit-${stamp}`, issuedAt: new Date() } });
    });
    await pause(150);
    const res = await call('PUT', `/prescriptions/${rx.id}`, { dx: 'edited after', lines: [{ name: 'Swapped Line', dose: '2', timing: '0+0+1', duration: '9 days' }] }, doctorToken);
    await other;

    expect(res.statusCode).toBe(404);
    const after = await prisma.prescription.findUniqueOrThrow({ where: { id: rx.id }, include: { lines: true } });
    expect(after.dx).toBe('as issued');
    expect(after.lines.map((l) => l.name)).toEqual(['Issued Line']);
  });

  it('a verification waits for one in progress, then is refused: one verifier on the record', async () => {
    const order = await prisma.labOrder.create({
      data: { organizationId: orgId, patientId, orderedById: 'x', status: 'sample_collected', results: { create: [{ analyte: 'Hb', value: '13.1' }] } },
    });
    const first = new Date(Date.now() - 1000);
    const other = holding(async (tx) => {
      await tx.labOrder.update({ where: { id: order.id }, data: { status: 'completed', verifiedAt: first, verifiedById: 'first-verifier' } });
    });
    await pause(150);
    const res = await call('POST', `/lab/orders/${order.id}/verify`);
    await other;

    expect(res.statusCode).toBe(409);
    expect((await prisma.labOrder.findUniqueOrThrow({ where: { id: order.id } })).verifiedById).toBe('first-verifier');
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'lab.order_verified', target: order.id } })).toBe(0);
  });
});
