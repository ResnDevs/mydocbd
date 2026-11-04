import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { procurementRoutes } from '../../apps/api/src/routes/procurement.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Procurement as the people who do it: a purchase officer raises and receives,
 * a manager approves and keeps suppliers, an accountant pays. Stock, order and
 * ledger move together or not at all.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let itemId: string;
const who = ['purchase', 'manager', 'accountant', 'assistant'] as const;
const tokens = {} as Record<(typeof who)[number], string>;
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
  await app.register(async (api) => procurementRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `proc-${stamp}`, name: 'Procurement Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<(typeof who)[number], [string, string[]]> = {
    purchase: ['assistant', ['purchase_officer']],
    manager: ['admin', ['procurement_manager']],
    accountant: ['admin', ['accountant']],
    assistant: ['assistant', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0129${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  itemId = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: 'Paracetamol 500mg', quantity: 0 } })).id;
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
const stock = async () => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity;
const requisition = async (as: (typeof who)[number] = 'purchase', quantity = 100) => {
  const res = await call('POST', '/procurement/requisitions', as, { lines: [{ itemId, quantity }] });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
};
const receive = (orderId: string, orderLineId: string, quantity: number, batchNo = `B-${++seq}`) =>
  call('POST', `/procurement/orders/${orderId}/receipts`, 'purchase', { lines: [{ orderLineId, quantity, batchNo }] });

describe('procurement', () => {
  let supplierId: string;
  let reqId: string;
  let orderId: string;
  let lineId: string;

  it('keeps suppliers with the supplier administrators', async () => {
    const res = await call('POST', '/procurement/suppliers', 'manager', { name: `Square Pharma ${stamp}`, phone: '01700000000' });
    expect(res.statusCode, res.body).toBe(201);
    supplierId = res.json().id;
    expect((await call('POST', '/procurement/suppliers', 'manager', { name: `Square Pharma ${stamp}` })).statusCode).toBe(409);
    expect((await call('POST', '/procurement/suppliers', 'purchase', { name: 'Not mine to add' })).statusCode).toBe(403);
  });

  it('approves a requisition only by someone other than whoever raised it, once', async () => {
    reqId = await requisition();
    expect((await call('POST', `/procurement/requisitions/${reqId}/approve`, 'purchase')).statusCode).toBe(403);
    const own = await requisition('manager');
    expect((await call('POST', `/procurement/requisitions/${own}/approve`, 'manager')).statusCode).toBe(403);
    expect((await call('POST', `/procurement/requisitions/${reqId}/approve`, 'manager')).json().status).toBe('approved');
    expect((await call('POST', `/procurement/requisitions/${reqId}/reject`, 'manager')).statusCode).toBe(409);
    expect((await call('POST', '/procurement/requisitions', 'purchase', { lines: [{ itemId: 'not-an-item', quantity: 1 }] })).statusCode).toBe(400);
  });

  it('orders an approved requisition once, and receives nothing against a draft', async () => {
    const pending = await requisition();
    const fromPending = await call('POST', '/procurement/orders', 'purchase', { supplierId, requisitionId: pending, lines: [{ itemId, quantity: 100, unitCostBdt: 5 }] });
    expect(fromPending.statusCode).toBe(409);

    const res = await call('POST', '/procurement/orders', 'purchase', { supplierId, requisitionId: reqId, lines: [{ itemId, quantity: 100, unitCostBdt: 5 }] });
    expect(res.statusCode, res.body).toBe(201);
    orderId = res.json().id;
    lineId = res.json().lines[0].id;
    expect(res.json()).toMatchObject({ status: 'draft', totalBdt: 500 });
    expect((await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id: reqId } })).status).toBe('ordered');
    expect((await call('POST', '/procurement/orders', 'purchase', { supplierId, requisitionId: reqId, lines: [{ itemId, quantity: 1, unitCostBdt: 1 }] })).statusCode).toBe(409);

    expect((await receive(orderId, lineId, 10)).statusCode).toBe(409);
    expect((await call('POST', `/procurement/orders/${orderId}/issue`, 'purchase')).json().status).toBe('issued');
  });

  it('receives into stock and the ledger together, never more than ordered', async () => {
    const first = await receive(orderId, lineId, 60);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json()).toMatchObject({ valueBdt: 300, order: { status: 'partially_received', receivedBdt: 300 } });
    expect(await stock()).toBe(60);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { organizationId: orgId, source: 'goodsReceipt' }, include: { lines: { include: { account: true } } } });
    expect(entry.lines.map((l) => [l.account.code, l.debitBdt, l.creditBdt]).sort()).toEqual([
      ['1200', 300, 0],
      ['2000', 0, 300],
    ]);
    expect((await prisma.stockMovement.findFirstOrThrow({ where: { itemId, reason: 'receive' } })).refId).toBe(orderId);

    expect((await receive(orderId, lineId, 50)).statusCode).toBe(409);
    expect(await stock()).toBe(60);
  });

  it('makes a receipt wait for one in progress on the same order, then refuses what is no longer outstanding', async () => {
    // Hold the order's row lock while its line is filled. A receipt that reads
    // the line without the lock sees the old count and over-receives.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const filling = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "PurchaseOrder" WHERE "id" = ${orderId} FOR UPDATE`;
      await tx.purchaseOrderLine.update({ where: { id: lineId }, data: { receivedQty: 100 } });
      locked();
      await held;
    });
    await lockTaken;
    const pending = receive(orderId, lineId, 30);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await filling;
    expect((await pending).statusCode).toBe(409);
    expect(await stock()).toBe(60);
    // Put the line back as it really is.
    await prisma.purchaseOrderLine.update({ where: { id: lineId }, data: { receivedQty: 60 } });
  });

  it('refuses a receipt into closed books and leaves the stock untouched', async () => {
    const today = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())}T00:00:00.000Z`);
    await prisma.ledgerPeriod.create({ data: { organizationId: orgId, closedThrough: today, closedById: 'x' } });
    expect((await receive(orderId, lineId, 10)).statusCode).toBe(409);
    expect(await stock()).toBe(60);
    expect((await prisma.purchaseOrderLine.findUniqueOrThrow({ where: { id: lineId } })).receivedQty).toBe(60);
    await prisma.ledgerPeriod.delete({ where: { organizationId: orgId } });

    const rest = await receive(orderId, lineId, 40);
    expect(rest.json().order).toMatchObject({ status: 'received', receivedBdt: 500 });
    expect(await stock()).toBe(100);
  });

  it('pays a supplier no more than has been received, and clears the payable', async () => {
    expect((await call('POST', `/procurement/orders/${orderId}/payments`, 'purchase', { amountBdt: 100, method: 'cash' })).statusCode).toBe(403);
    expect((await call('POST', `/procurement/orders/${orderId}/payments`, 'accountant', { amountBdt: 501, method: 'bank' })).statusCode).toBe(409);
    const paid = await call('POST', `/procurement/orders/${orderId}/payments`, 'accountant', { amountBdt: 300, method: 'bank', reference: 'CHQ-1' });
    expect(paid.statusCode, paid.body).toBe(201);
    expect(paid.json()).toMatchObject({ paidBdt: 300, outstandingBdt: 200 });
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { organizationId: orgId, source: 'supplierPayment' }, include: { lines: { include: { account: true } } } });
    expect(entry.lines.map((l) => [l.account.code, l.debitBdt, l.creditBdt]).sort()).toEqual([
      ['1010', 0, 300],
      ['2000', 300, 0],
    ]);
    const payables = (await call('GET', '/procurement/payables', 'accountant')).json();
    expect(payables.totalOutstandingBdt).toBe(200);
    expect(payables.suppliers[0]).toMatchObject({ supplier: { id: supplierId }, outstandingBdt: 200 });
  });

  it('cancels only an order with nothing received, freeing its requisition', async () => {
    expect((await call('POST', `/procurement/orders/${orderId}/cancel`, 'purchase')).statusCode).toBe(409);
    const r = await requisition('purchase', 5);
    await call('POST', `/procurement/requisitions/${r}/approve`, 'manager');
    const draft = (await call('POST', '/procurement/orders', 'purchase', { supplierId, requisitionId: r, lines: [{ itemId, quantity: 5, unitCostBdt: 5 }] })).json().id;
    expect((await call('POST', `/procurement/orders/${draft}/cancel`, 'purchase')).json()).toMatchObject({ status: 'cancelled', requisitionId: null });
    expect((await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id: r } })).status).toBe('approved');
    expect((await call('POST', '/procurement/orders', 'purchase', { supplierId, requisitionId: r, lines: [{ itemId, quantity: 5, unitCostBdt: 5 }] })).statusCode).toBe(201);
    expect((await call('GET', '/procurement/orders', 'assistant')).statusCode).toBe(403);
  });
});
