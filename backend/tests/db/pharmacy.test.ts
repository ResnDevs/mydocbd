import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { pharmacyRoutes } from '../../apps/api/src/routes/pharmacy.js';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Dispensing says what was handed over and takes exactly that off the shelf,
 * or takes nothing; what was handed over is what can come back.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const tokens = {} as Record<'admin' | 'pharmacist', string>;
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
      await pharmacyRoutes(api);
      await inventoryRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `pharm-${stamp}`, name: 'Pharmacy Clinic', timezone: 'Asia/Dhaka' } })).id;
  // The clinic administrator dispenses and moves stock. The pharmacist here
  // holds the Pharmacist preset on an identity with no stock authority of its
  // own: may hand medicine over, may not write stock levels.
  const admin = await prisma.user.create({ data: { organizationId: orgId, phone: `0161${stamp.slice(-7)}`, role: 'admin' as never, name: 'Pharm Admin' } });
  tokens.admin = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  const pharmacist = await prisma.user.create({ data: { organizationId: orgId, phone: `0162${stamp.slice(-7)}`, role: 'lab_tech' as never, name: 'Pharm Pharmacist' } });
  const preset = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'pharmacist' } });
  await prisma.userAccessRole.create({ data: { userId: pharmacist.id, roleId: preset.id } });
  tokens.pharmacist = app.jwt.sign({ sub: pharmacist.id, orgId, role: 'lab_tech' as never, name: pharmacist.name });
  patientId = (await prisma.patient.create({ data: { id: `P-PH-${stamp}`, organizationId: orgId, name: 'Pharm Patient', init: 'PP', age: 33, sex: 'F', blood: 'O+', phone: `0163${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown, who: keyof typeof tokens = 'admin') => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[who]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const newOrder = async (medicine = 'Anything') => {
  const rx = await prisma.prescription.create({ data: { patientId, doctorId: 'x', status: 'issued' as never, lines: { create: [{ name: medicine, dose: '1', timing: '1+0+1', duration: '5 days' }] } } });
  return (await prisma.pharmacyOrder.create({ data: { organizationId: orgId, patientId, prescriptionId: rx.id } })).id;
};
/** An item with batches: [batchNo, quantity, days until expiry (negative: expired)]. */
const stocked = async (batches: Array<[string, number, number]>, extra: Record<string, unknown> = {}) => {
  const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Tab ${stamp}-${++seq}`, quantity: 0, ...extra } });
  for (const [batchNo, quantity, days] of batches) {
    const res = await call('POST', `/inventory/${item.id}/batches`, { batchNo, quantity, expiresAt: new Date(Date.now() + days * DAY).toISOString() });
    if (res.statusCode !== 201) {
      // An expired delivery is not something the API takes in; plant it.
      const b = await prisma.stockBatch.create({ data: { organizationId: orgId, itemId: item.id, batchNo, quantity, receivedQty: quantity, expiresAt: new Date(Date.now() + days * DAY) } });
      await prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: { increment: quantity } } });
      await prisma.stockMovement.create({ data: { organizationId: orgId, itemId: item.id, batchId: b.id, delta: quantity, balanceAfter: (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantity, reason: 'receive' } });
    }
  }
  return item.id;
};
const onHand = async (itemId: string) => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity;
const batchQty = async (itemId: string, batchNo: string) => (await prisma.stockBatch.findUniqueOrThrow({ where: { itemId_batchNo: { itemId, batchNo } } })).quantity;
const ledgerAgrees = async (itemId: string) => {
  const last = await prisma.stockMovement.findFirst({ where: { itemId }, orderBy: { seq: 'desc' } });
  expect(last?.balanceAfter, 'the ledger disagrees with the count').toBe(await onHand(itemId));
};
type Dispensed = Array<{ id: string; itemId: string; batchNo: string | null; quantity: number; returnedQty: number }>;
const dispense = (orderId: string, lines: Array<{ itemId: string; quantity: number }>, who: keyof typeof tokens = 'admin') => call('POST', `/pharmacy/orders/${orderId}/dispense`, { lines }, who);
const giveBack = (orderId: string, lines: Array<{ dispenseLineId: string; quantity: number }>, reason = 'Course changed', who: keyof typeof tokens = 'admin') =>
  call('POST', `/pharmacy/orders/${orderId}/returns`, { reason, lines }, who);

describe('dispensing', () => {
  it('takes what was handed over, soonest expiry first, and records it by item and batch', async () => {
    const itemId = await stocked([['LATE', 20, 300], ['SOON', 6, 30]]);
    const orderId = await newOrder();
    const res = await dispense(orderId, [{ itemId, quantity: 10 }]);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().status).toBe('dispensed');
    expect((res.json().dispensed as Dispensed).map((d) => [d.batchNo, d.quantity])).toEqual([['SOON', 6], ['LATE', 4]]);

    expect(await onHand(itemId)).toBe(16);
    expect(await batchQty(itemId, 'SOON')).toBe(0);
    expect(await batchQty(itemId, 'LATE')).toBe(16);
    await ledgerAgrees(itemId);
    const moves = await prisma.stockMovement.findMany({ where: { itemId, reason: 'dispense' } });
    expect(moves.every((m) => m.refType === 'pharmacyOrder' && m.refId === orderId)).toBe(true);
    expect(moves.reduce((s, m) => s + m.delta, 0)).toBe(-10);
    // The list shows what was given.
    const listed = (await call('GET', '/pharmacy/orders?status=dispensed')).json().items.find((o: { id: string }) => o.id === orderId);
    expect(listed.dispensed).toHaveLength(2);
  });

  it('refuses the whole dispense when one item is short, and leaves the order open', async () => {
    const [enough, short] = [await stocked([['A', 50, 100]]), await stocked([['B', 3, 100]])];
    const orderId = await newOrder();
    const res = await dispense(orderId, [{ itemId: enough, quantity: 5 }, { itemId: short, quantity: 4 }]);
    expect(res.statusCode).toBe(409);
    expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('pending');
    expect(await onHand(enough)).toBe(50);
    expect(await onHand(short)).toBe(3);
    expect(await prisma.pharmacyDispenseLine.count({ where: { orderId } })).toBe(0);
    expect(await prisma.stockMovement.count({ where: { refId: orderId } })).toBe(0);
    // With what the shelf has, it goes through.
    expect((await dispense(orderId, [{ itemId: enough, quantity: 5 }, { itemId: short, quantity: 3 }])).statusCode).toBe(200);
  });

  it('never hands over an expired batch, even to fill the quantity', async () => {
    const itemId = await stocked([['GOOD', 2, 60], ['DEAD', 10, -1]]);
    const orderId = await newOrder();
    expect((await dispense(orderId, [{ itemId, quantity: 3 }])).statusCode).toBe(409);
    expect(await batchQty(itemId, 'DEAD')).toBe(10);
    expect((await dispense(orderId, [{ itemId, quantity: 2 }])).statusCode).toBe(200);
  });

  it('happens once: a dispensed or cancelled order takes no second dispense', async () => {
    const itemId = await stocked([['A', 10, 100]]);
    const orderId = await newOrder();
    expect((await dispense(orderId, [{ itemId, quantity: 2 }])).statusCode).toBe(200);
    expect((await dispense(orderId, [{ itemId, quantity: 2 }])).statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(8);
    const cancelled = await newOrder();
    await call('PATCH', `/pharmacy/orders/${cancelled}`, { status: 'cancelled' });
    expect((await dispense(cancelled, [{ itemId, quantity: 1 }])).statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(8);
  });

  it('by someone who may not write stock moves no stock, and says so if they try', async () => {
    const itemId = await stocked([['A', 10, 100]]);
    const orderId = await newOrder();
    expect((await dispense(orderId, [{ itemId, quantity: 2 }], 'pharmacist')).statusCode).toBe(403);
    expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('pending');
    // Handing over without touching the shelf is theirs to do.
    const res = await dispense(orderId, [], 'pharmacist');
    expect(res.statusCode, res.body).toBe(200);
    expect(await onHand(itemId)).toBe(10);
    expect(await prisma.pharmacyDispenseLine.count({ where: { orderId } })).toBe(0);
  });

  it("takes only this clinic's stock, and merges an item named twice", async () => {
    const other = await prisma.organization.create({ data: { slug: `pharm-other-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirs = await prisma.inventoryItem.create({ data: { organizationId: other.id, name: 'Their tablet', quantity: 9 } });
      const orderId = await newOrder();
      expect((await dispense(orderId, [{ itemId: theirs.id, quantity: 1 }])).statusCode).toBe(404);
      expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: theirs.id } })).quantity).toBe(9);
      expect((await prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('pending');

      const itemId = await stocked([['A', 10, 100]]);
      const res = await dispense(orderId, [{ itemId, quantity: 2 }, { itemId, quantity: 3 }]);
      expect((res.json().dispensed as Dispensed).map((d) => d.quantity)).toEqual([5]);
      expect(await onHand(itemId)).toBe(5);
    } finally {
      await deleteOrganization(other.id);
    }
  });

  it('suggests the stock item for each prescribed medicine, by name or generic', async () => {
    const name = `Suggestive ${stamp}`;
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name, quantity: 7, unit: 'tab' } });
    const orderId = await newOrder(name.toUpperCase());
    const listed = (await call('GET', '/pharmacy/orders')).json().items.find((o: { id: string }) => o.id === orderId);
    expect(listed.suggested).toEqual([{ medicine: name.toUpperCase(), itemId: item.id, item: name, onHand: 7, unit: 'tab' }]);
  });

  it('the older one-unit deduction still works and records what it took', async () => {
    const name = `Legacy ${stamp}`;
    const item = await prisma.inventoryItem.create({ data: { organizationId: orgId, name, quantity: 4 } });
    const orderId = await newOrder(name);
    expect((await call('PATCH', `/pharmacy/orders/${orderId}`, { status: 'dispensed', deductInventory: true })).statusCode).toBe(200);
    expect(await onHand(item.id)).toBe(3);
    expect(await prisma.pharmacyDispenseLine.findMany({ where: { orderId } })).toMatchObject([{ itemId: item.id, quantity: 1, batchId: null }]);
  });
});

describe('medicine brought back', () => {
  const dispensedOrder = async (batches: Array<[string, number, number]>, quantity: number, extra: Record<string, unknown> = {}) => {
    const itemId = await stocked(batches, extra);
    const orderId = await newOrder();
    const res = await dispense(orderId, [{ itemId, quantity }]);
    expect(res.statusCode, res.body).toBe(200);
    return { itemId, orderId, lines: res.json().dispensed as Dispensed };
  };

  it('goes back into the batch it left from, on the ledger, against the line it was dispensed on', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['LATE', 20, 300], ['SOON', 6, 30]], 10);
    const soon = lines.find((l) => l.batchNo === 'SOON')!;
    const res = await giveBack(orderId, [{ dispenseLineId: soon.id, quantity: 4 }], 'Stopped by the doctor');
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().units).toBe(4);

    expect(await onHand(itemId)).toBe(20);
    expect(await batchQty(itemId, 'SOON')).toBe(4);
    expect(await batchQty(itemId, 'LATE')).toBe(16);
    await ledgerAgrees(itemId);
    expect(await prisma.stockMovement.findFirstOrThrow({ where: { itemId, reason: 'patient_return' } })).toMatchObject({ delta: 4, refType: 'pharmacyReturn', refId: res.json().returnId, note: 'Stopped by the doctor' });
    expect((await prisma.pharmacyDispenseLine.findUniqueOrThrow({ where: { id: soon.id } })).returnedQty).toBe(4);
    expect(await prisma.pharmacyReturn.findUniqueOrThrow({ where: { id: res.json().returnId }, include: { lines: true } })).toMatchObject({ orderId, reason: 'Stopped by the doctor', lines: [{ dispenseLineId: soon.id, quantity: 4 }] });
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'pharmacy.returned', target: orderId } })).toBe(1);
  });

  it('is never more than was handed over, counting what already came back', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['A', 10, 100]], 5);
    const line = lines[0]!;
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 6 }])).statusCode).toBe(409);
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 3 }])).statusCode).toBe(201);
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 3 }])).statusCode).toBe(409);
    // The same line named twice in one return is one quantity.
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 1 }, { dispenseLineId: line.id, quantity: 2 }])).statusCode).toBe(409);
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 2 }])).statusCode).toBe(201);
    expect(await onHand(itemId)).toBe(10);
    expect((await prisma.pharmacyDispenseLine.findUniqueOrThrow({ where: { id: line.id } })).returnedQty).toBe(5);
    await ledgerAgrees(itemId);
  });

  it('needs a reason, the stock authority, a dispensed order, and a line of that order', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['A', 10, 100]], 5);
    const line = lines[0]!;
    expect((await call('POST', `/pharmacy/orders/${orderId}/returns`, { lines: [{ dispenseLineId: line.id, quantity: 1 }] })).statusCode).toBe(400);
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 1 }], '  ')).statusCode).toBe(400);
    expect((await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 1 }], 'No authority', 'pharmacist')).statusCode).toBe(403);
    // A line dispensed on another order is not this order's to return.
    const other = await dispensedOrder([['B', 10, 100]], 2);
    expect((await giveBack(orderId, [{ dispenseLineId: other.lines[0]!.id, quantity: 1 }])).statusCode).toBe(400);
    expect((await giveBack(await newOrder(), [{ dispenseLineId: line.id, quantity: 1 }])).statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(5);
    expect(await onHand(other.itemId)).toBe(8);
    expect(await prisma.pharmacyReturn.count({ where: { orderId } })).toBe(0);
  });

  it('is not put back into a batch that has expired since', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['A', 10, 100]], 4);
    await prisma.stockBatch.updateMany({ where: { itemId, batchNo: 'A' }, data: { expiresAt: new Date(Date.now() - DAY) } });
    expect((await giveBack(orderId, [{ dispenseLineId: lines[0]!.id, quantity: 2 }])).statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(6);
    expect(await batchQty(itemId, 'A')).toBe(6);
    expect((await prisma.pharmacyDispenseLine.findUniqueOrThrow({ where: { id: lines[0]!.id } })).returnedQty).toBe(0);
  });

  it('is not taken back into stock for a controlled drug', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['A', 10, 100]], 4, { controlled: true, controlledSince: new Date(Date.now() - DAY) });
    const res = await giveBack(orderId, [{ dispenseLineId: lines[0]!.id, quantity: 1 }]);
    expect(res.statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(6);
    expect(await prisma.stockMovement.count({ where: { itemId, reason: 'patient_return' } })).toBe(0);
  });

  it('two returns of the last of a line at once: one goes back', async () => {
    const { itemId, orderId, lines } = await dispensedOrder([['A', 10, 100]], 3);
    const line = lines[0]!;
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // A return in progress: the order held, all three units already marked returned.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "PharmacyOrder" WHERE "id" = ${orderId} FOR UPDATE`;
      await tx.pharmacyDispenseLine.update({ where: { id: line.id }, data: { returnedQty: 3 } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await giveBack(orderId, [{ dispenseLineId: line.id, quantity: 3 }]);
    await other;

    expect(res.statusCode).toBe(409);
    expect(await onHand(itemId)).toBe(7);
    expect(await prisma.stockMovement.count({ where: { itemId, reason: 'patient_return' } })).toBe(0);
  });
});
