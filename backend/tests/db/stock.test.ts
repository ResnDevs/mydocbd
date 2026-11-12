import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { pharmacyRoutes } from '../../apps/api/src/routes/pharmacy.js';
import { takeStock } from '../../apps/api/src/lib/stock.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Batches, first-expiry-first-out dispensing, expiry write-off and the stock
 * ledger. Stock had a single count per item, so nothing knew what expired when,
 * dispensing could hand out expired medicine, and a count that disagreed with
 * the shelf had no history to explain it.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let token: string;
let patientId: string;
let doctorId: string;
const stamp = `${Date.now()}`;
const day = 86_400_000;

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
      await inventoryRoutes(api);
      await pharmacyRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();
  orgId = (await prisma.organization.create({ data: { slug: `stock-${stamp}`, name: 'Stock Clinic', timezone: 'Asia/Dhaka' } })).id;
  const admin = await prisma.user.create({ data: { organizationId: orgId, phone: `0163${stamp.slice(-7)}`, role: 'admin' as never, name: 'Storekeeper' } });
  token = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0162${stamp.slice(-7)}`, role: 'doctor' as never, name: 'Doc' } });
  doctorId = (await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'D', grad: 'none' } })).id;
  patientId = (await prisma.patient.create({ data: { id: `P-STOCK-${stamp}`, organizationId: orgId, name: 'Stock Patient', init: 'SP', age: 40, sex: 'F', blood: 'A+', phone: `0161${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const newItem = async (name: string, quantity: number) => {
  const res = await call('POST', '/inventory', { name: `${name} ${stamp}`, quantity });
  expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json().id as string;
};
const receive = (itemId: string, batchNo: string, quantity: number, inDays: number | null) =>
  call('POST', `/inventory/${itemId}/batches`, { batchNo, quantity, expiresAt: inDays === null ? null : new Date(Date.now() + inDays * day).toISOString() });
const batchesOf = async (itemId: string) => {
  const res = await call('GET', `/inventory/${itemId}/batches`);
  return res.json() as { batches: Array<{ batchNo: string; quantity: number; expired: boolean }>; unbatched: number };
};
const qty = async (itemId: string) => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity;
/** The ledger agrees with the shelf: its deltas add up to the count, and its last balance is the count. */
const ledgerAgrees = async (itemId: string) => {
  const moves = await prisma.stockMovement.findMany({ where: { itemId }, orderBy: { seq: 'asc' } });
  const q = await qty(itemId);
  expect(moves.reduce((s, m) => s + m.delta, 0), 'deltas add up to the count').toBe(q);
  expect(moves.at(-1)?.balanceAfter, 'the last balance is the count').toBe(q);
};

describe('stock batches and the ledger', () => {
  it('dispenses the batch that expires first, never an expired one, then unbatched stock', async () => {
    const item = await newItem('Amoxicillin', 3); // three counted before batches
    for (const [no, n, days] of [['LATE', 5, 60], ['SOON', 5, 10], ['GONE', 4, -1]] as const) {
      expect((await receive(item, no, n, days)).statusCode).toBe(201);
    }
    expect(await qty(item)).toBe(17);

    let r = await takeStock(orgId, item, 6, 'dispense', {});
    expect(r).toMatchObject({ taken: 6, shortfall: 0 });
    let b = await batchesOf(item);
    expect(Object.fromEntries(b.batches.map((x) => [x.batchNo, x.quantity]))).toEqual({ GONE: 4, SOON: 0, LATE: 4 });
    expect(b.unbatched).toBe(3);

    r = await takeStock(orgId, item, 10, 'dispense', {});
    // Four from LATE, three unbatched; the expired four are not handed out.
    expect(r).toMatchObject({ taken: 7, shortfall: 3 });
    b = await batchesOf(item);
    expect(b.batches.find((x) => x.batchNo === 'GONE')).toMatchObject({ quantity: 4, expired: true });
    expect(b.unbatched).toBe(0);
    await ledgerAgrees(item);
  });

  it('lists what is expiring and writes off what has expired', async () => {
    const item = await newItem('Ceftriaxone', 0);
    await receive(item, 'OLD', 6, -2);
    await receive(item, 'NEAR', 2, 5);
    await receive(item, 'FAR', 9, 300);

    const expiring = (await call('GET', '/inventory/expiring?days=30')).json().batches as Array<{ itemId: string; batchNo: string; expired: boolean }>;
    const mine = expiring.filter((x) => x.itemId === item).map((x) => [x.batchNo, x.expired]);
    expect(mine).toEqual([['OLD', true], ['NEAR', false]]);

    const off = await call('POST', '/inventory/expired/write-off');
    expect(off.json().units).toBeGreaterThanOrEqual(6);
    expect(await qty(item)).toBe(11);
    expect((await prisma.stockMovement.findFirstOrThrow({ where: { itemId: item, reason: 'expire' } })).delta).toBe(-6);
    await ledgerAgrees(item);
  });

  it('adds to a batch received again with the same expiry, and refuses a different one', async () => {
    const item = await newItem('Insulin', 0);
    expect((await receive(item, 'B1', 4, 90)).statusCode).toBe(201);
    const again = await call('POST', `/inventory/${item}/batches`, {
      batchNo: 'B1',
      quantity: 2,
      expiresAt: (await prisma.stockBatch.findFirstOrThrow({ where: { itemId: item } })).expiresAt!.toISOString(),
    });
    expect(again.statusCode).toBe(201);
    expect((await batchesOf(item)).batches[0]).toMatchObject({ batchNo: 'B1', quantity: 6 });
    expect((await receive(item, 'B1', 1, 200)).statusCode).toBe(409);
    expect(await qty(item)).toBe(6);
  });

  it('a count or a loss is an adjustment on the ledger, taken from unbatched stock first', async () => {
    const item = await newItem('Gauze', 2);
    await receive(item, 'G1', 5, 120);
    expect((await call('PATCH', `/inventory/${item}`, { delta: -3 })).statusCode).toBe(200);
    const b = await batchesOf(item);
    expect(b.unbatched).toBe(0);
    expect(b.batches[0]!.quantity).toBe(4);

    expect((await call('PATCH', `/inventory/${item}`, { quantity: 10 })).statusCode).toBe(200);
    expect(await qty(item)).toBe(10);
    const last = await prisma.stockMovement.findFirstOrThrow({ where: { itemId: item }, orderBy: { seq: 'desc' } });
    expect(last).toMatchObject({ reason: 'adjust', delta: 6, balanceAfter: 10 });
    await ledgerAgrees(item);
  });

  it('a pharmacy dispense takes the soonest batch and is traceable to the order', async () => {
    const name = `Metformin ${stamp}`;
    const item = await newItem('Metformin', 0);
    await receive(item, 'M-LATE', 5, 200);
    await receive(item, 'M-SOON', 5, 20);
    const rx = await prisma.prescription.create({
      data: { patientId, doctorId, status: 'issued' as never, lines: { create: [{ name, dose: '1', timing: '1+0+1', duration: '30 days' }] } },
    });
    const order = await prisma.pharmacyOrder.create({ data: { organizationId: orgId, patientId, prescriptionId: rx.id } });

    const res = await call('PATCH', `/pharmacy/orders/${order.id}`, { status: 'dispensed', deductInventory: true });
    expect(res.statusCode, res.body).toBe(200);

    const b = await batchesOf(item);
    expect(Object.fromEntries(b.batches.map((x) => [x.batchNo, x.quantity]))).toEqual({ 'M-SOON': 4, 'M-LATE': 5 });
    const move = await prisma.stockMovement.findFirstOrThrow({ where: { itemId: item, reason: 'dispense' } });
    expect(move).toMatchObject({ refType: 'pharmacyOrder', refId: order.id, delta: -1 });
    await ledgerAgrees(item);
  });
});

describe('physical stock counts', () => {
  const people = {} as Record<'counter' | 'manager' | 'other', string>;
  const as = (who: keyof typeof people, method: string, url: string, payload?: unknown) =>
    app.inject({ method: method as never, url: `/api/v1${url}`, headers: { authorization: `Bearer ${people[who]}` }, ...(payload !== undefined && { payload: payload as never }) });
  const qty = async (id: string) => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).quantity;

  beforeAll(async () => {
    const make = async (key: keyof typeof people, slugs: string[]) => {
      const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0159${stamp.slice(-6)}${Object.keys(people).length}`, role: 'assistant' as never, name: key } });
      for (const slug of slugs) {
        const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
        await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
      }
      people[key] = app.jwt.sign({ sub: u.id, orgId, role: 'assistant' as never, name: key });
    };
    await make('counter', ['stock_controller']);
    await make('manager', ['inventory_manager']);
    await make('other', []);
  });

  it('changes nothing until someone other than the counter approves, then moves each difference through the ledger', async () => {
    const [short, over, right] = [await newItem('Counted short', 10), await newItem('Counted over', 5), await newItem('Counted right', 7)];
    expect((await as('other', 'POST', '/inventory/counts', { lines: [{ itemId: short, countedQty: 8 }] })).statusCode).toBe(403);
    expect((await as('counter', 'POST', '/inventory/counts', { lines: [{ itemId: short, countedQty: 8 }, { itemId: short, countedQty: 9 }] })).statusCode).toBe(400);
    expect((await as('counter', 'POST', '/inventory/counts', { lines: [{ itemId: 'not-an-item', countedQty: 1 }] })).statusCode).toBe(400);
    const made = await as('counter', 'POST', '/inventory/counts', { note: 'Month end', lines: [{ itemId: short, countedQty: 8 }, { itemId: over, countedQty: 6 }, { itemId: right, countedQty: 7 }] });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    expect(made.json().lines.map((l: { variance: number }) => l.variance)).toEqual([-2, 1, 0]);
    expect([await qty(short), await qty(over)]).toEqual([10, 5]);

    // The counter holds no approval; the manager who approves must not be the counter.
    expect((await as('counter', 'POST', `/inventory/counts/${id}/approve`)).statusCode).toBe(403);
    const mine = (await as('manager', 'POST', '/inventory/counts', { lines: [{ itemId: right, countedQty: 6 }] })).json().id;
    expect((await as('manager', 'POST', `/inventory/counts/${mine}/approve`)).statusCode).toBe(403);
    expect(await qty(right)).toBe(7);

    const both = await Promise.all([0, 1].map(() => as('manager', 'POST', `/inventory/counts/${id}/approve`)));
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect([await qty(short), await qty(over), await qty(right)]).toEqual([8, 6, 7]);
    const moves = await prisma.stockMovement.findMany({ where: { refType: 'stockCount', refId: id } });
    expect(moves.map((m) => m.delta).sort()).toEqual([-2, 1]);
    expect((await as('manager', 'POST', `/inventory/counts/${id}/reject`, { note: 'Too late' })).statusCode).toBe(409);
  });

  it('applies the difference found, not the number counted, when stock moved in between; and refuses what the shelf cannot give', async () => {
    const item = await newItem('Moved since', 10);
    const id = (await as('counter', 'POST', '/inventory/counts', { lines: [{ itemId: item, countedQty: 9 }] })).json().id;
    await receive(item, 'LATE', 20, 90);
    expect((await as('manager', 'POST', `/inventory/counts/${id}/approve`)).statusCode).toBe(200);
    expect(await qty(item)).toBe(29);

    const gone = await newItem('Dispensed since', 5);
    const big = (await as('counter', 'POST', '/inventory/counts', { lines: [{ itemId: gone, countedQty: 0 }] })).json().id;
    await call('PATCH', `/inventory/${gone}`, { quantity: 2 });
    const refused = await as('manager', 'POST', `/inventory/counts/${big}/approve`);
    expect(refused.statusCode).toBe(409);
    // Refused whole: the count is still waiting and the shelf untouched.
    expect((await prisma.stockCount.findUniqueOrThrow({ where: { id: big } })).status).toBe('submitted');
    expect(await qty(gone)).toBe(2);
    expect((await as('manager', 'POST', `/inventory/counts/${big}/reject`, { note: 'Recount: stock was issued meanwhile' })).json()).toMatchObject({ status: 'rejected' });
  });
});
