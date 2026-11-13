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

describe('returns to the supplier', () => {
  let orderId: string;
  let lineId: string;
  let batches: string[];

  beforeAll(async () => {
    // The order above: 100 received in two batches, 300 of 500 paid.
    const o = await prisma.purchaseOrder.findFirstOrThrow({ where: { organizationId: orgId, status: 'received' }, include: { lines: true, receipts: { include: { lines: true }, orderBy: { receivedAt: 'asc' } } } });
    orderId = o.id;
    lineId = o.lines[0]!.id;
    batches = o.receipts.flatMap((r) => r.lines.map((l) => l.batchNo));
    expect(o).toMatchObject({ receivedBdt: 500, paidBdt: 300 });
    // A second order (free samples, so the payables are untouched) puts 50 more
    // into the first batch and 10 into a batch the first order never delivered:
    // the shelf then holds more than the first order may send back.
    const second = (await call('POST', '/procurement/orders', 'purchase', { supplierId: o.supplierId, lines: [{ itemId, quantity: 60, unitCostBdt: 0 }] })).json();
    await call('POST', `/procurement/orders/${second.id}/issue`, 'purchase');
    expect((await receive(second.id, second.lines[0].id, 50, batches[0]!)).statusCode).toBe(201);
    expect((await receive(second.id, second.lines[0].id, 10, `OTHER-${stamp}`)).statusCode).toBe(201);
    expect(await stock()).toBe(160);
  });
  const ret = (lines: Array<{ quantity: number; batchNo: string }>, as: (typeof who)[number] = 'purchase') =>
    call('POST', `/procurement/orders/${orderId}/returns`, as, { reason: 'Damaged in transit', lines: lines.map((l) => ({ orderLineId: lineId, ...l })) });

  it('sends back a named batch that this order delivered, off the shelf and the payable together', async () => {
    expect((await ret([{ quantity: 1, batchNo: batches[0]! }], 'assistant')).statusCode).toBe(403);
    // On the shelf, but delivered by the other order.
    expect((await ret([{ quantity: 1, batchNo: `OTHER-${stamp}` }])).statusCode).toBe(409);
    // The second batch holds 40: the line could take back 41, the batch cannot.
    expect((await ret([{ quantity: 41, batchNo: batches[1]! }])).statusCode).toBe(409);
    // The first batch holds 110: the batch could give 101, the line received only 100.
    expect((await ret([{ quantity: 101, batchNo: batches[0]! }])).statusCode).toBe(409);
    expect(await stock()).toBe(160);

    const done = await ret([{ quantity: 10, batchNo: batches[0]! }]);
    expect(done.statusCode, done.body).toBe(201);
    expect(done.json()).toMatchObject({ valueBdt: 50, order: { returnedBdt: 50, outstandingBdt: 150, lines: [expect.objectContaining({ returnedQty: 10 })] } });
    expect(await stock()).toBe(150);
    expect((await prisma.stockBatch.findFirstOrThrow({ where: { itemId, batchNo: batches[0]! } })).quantity).toBe(100);
    expect((await prisma.stockMovement.findFirstOrThrow({ where: { itemId, reason: 'return' } })).delta).toBe(-10);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { organizationId: orgId, source: 'purchaseReturn' }, include: { lines: { include: { account: true } } } });
    expect(entry.lines.map((l) => [l.account.code, l.debitBdt, l.creditBdt]).sort()).toEqual([
      ['1200', 0, 50],
      ['2000', 50, 0],
    ]);
    expect((await call('GET', '/procurement/payables', 'accountant')).json().totalOutstandingBdt).toBe(150);
  });

  it('turns a return after payment into a credit the supplier holds, and pays nothing more', async () => {
    expect((await call('POST', `/procurement/orders/${orderId}/payments`, 'accountant', { amountBdt: 150, method: 'bank' })).statusCode).toBe(201);
    const credit = await ret([{ quantity: 20, batchNo: batches[1]! }]);
    expect(credit.json().order).toMatchObject({ returnedBdt: 150, paidBdt: 450, outstandingBdt: -100 });
    expect((await call('POST', `/procurement/orders/${orderId}/payments`, 'accountant', { amountBdt: 1, method: 'cash' })).statusCode).toBe(409);
    expect((await call('GET', '/procurement/payables', 'accountant')).json().totalOutstandingBdt).toBe(-100);
  });
});

describe('quotations', () => {
  let a: string;
  let b: string;
  let c: string;
  let otherItem: string;
  const supplier = async (name: string) => (await call('POST', '/procurement/suppliers', 'manager', { name: `${name} ${stamp}` })).json().id as string;
  const approved = async (quantity = 10) => {
    const r = await requisition('purchase', quantity);
    await call('POST', `/procurement/requisitions/${r}/approve`, 'manager');
    return r;
  };
  const quote = (r: string, supplierId: string, unitCostBdt: number, extra: Record<string, unknown> = {}) =>
    call('POST', `/procurement/requisitions/${r}/quotations`, 'purchase', { supplierId, lines: [{ itemId, quantity: 10, unitCostBdt }], ...extra });

  beforeAll(async () => {
    [a, b, c] = [await supplier('Alpha'), await supplier('Beta'), await supplier('Gamma')];
    otherItem = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: 'Not requisitioned', quantity: 0 } })).id;
  });

  it('takes one quote per supplier for an approved requisition, and compares them cheapest first', async () => {
    const pending = await requisition('purchase', 10);
    expect((await quote(pending, a, 6)).statusCode).toBe(409);
    const r = await approved();
    expect((await quote(r, a, 6)).statusCode).toBe(201);
    expect((await quote(r, b, 5)).statusCode).toBe(201);
    expect((await quote(r, a, 4)).statusCode).toBe(409);
    expect((await call('POST', `/procurement/requisitions/${r}/quotations`, 'purchase', { supplierId: c, lines: [{ itemId: otherItem, quantity: 1, unitCostBdt: 1 }] })).statusCode).toBe(400);
    expect((await call('POST', `/procurement/requisitions/${r}/quotations`, 'assistant', { supplierId: c, lines: [{ itemId, quantity: 1, unitCostBdt: 1 }] })).statusCode).toBe(403);
    const list = (await call('GET', `/procurement/requisitions/${r}/quotations`, 'purchase')).json().quotations;
    expect(list.map((q: { supplier: { id: string }; totalBdt: number }) => [q.supplier.id, q.totalBdt])).toEqual([
      [b, 50],
      [a, 60],
    ]);

    // Accepting the cheaper one makes the order and declines the other.
    const bQuote = list[0].id as string;
    const accepted = await call('POST', `/procurement/quotations/${bQuote}/accept`, 'purchase');
    expect(accepted.statusCode, accepted.body).toBe(201);
    expect(accepted.json()).toMatchObject({ status: 'draft', totalBdt: 50, supplier: { id: b }, requisitionId: r });
    expect((await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id: r } })).status).toBe('ordered');
    const after = (await call('GET', `/procurement/requisitions/${r}/quotations`, 'purchase')).json().quotations;
    expect(after.map((q: { status: string }) => q.status)).toEqual(['accepted', 'declined']);
    expect((await call('POST', `/procurement/quotations/${list[1].id}/accept`, 'purchase')).statusCode).toBe(409);

    // Cancelling that order reopens the choice.
    expect((await call('POST', `/procurement/orders/${accepted.json().id}/cancel`, 'purchase')).statusCode).toBe(200);
    expect((await call('POST', `/procurement/quotations/${list[1].id}/accept`, 'purchase')).json()).toMatchObject({ supplier: { id: a }, totalBdt: 60 });
  });

  it('refuses a lapsed quote, and makes only one order when two are accepted at once', async () => {
    const r = await approved();
    const lapsed = (await quote(r, c, 1, { validUntil: new Date(Date.now() - 60_000).toISOString() })).json().id;
    expect((await call('POST', `/procurement/quotations/${lapsed}/accept`, 'purchase')).statusCode).toBe(409);
    const [qa, qb] = [(await quote(r, a, 6)).json().id, (await quote(r, b, 5)).json().id];
    const both = await Promise.all([call('POST', `/procurement/quotations/${qa}/accept`, 'purchase'), call('POST', `/procurement/quotations/${qb}/accept`, 'purchase')]);
    expect(both.map((x) => x.statusCode).sort()).toEqual([201, 409]);
    expect(await prisma.purchaseOrder.count({ where: { requisitionId: r } })).toBe(1);
    expect(await prisma.supplierQuotation.count({ where: { requisitionId: r, status: 'accepted' } })).toBe(1);
  });
});

describe('supplier contracts', () => {
  let supplierId: string;
  let contractId: string;
  const today = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())}T00:00:00Z`);
  const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  const order = (unitCostBdt: number) => call('POST', '/procurement/orders', 'purchase', { supplierId, lines: [{ itemId, quantity: 10, unitCostBdt }] });

  beforeAll(async () => {
    supplierId = (await call('POST', '/procurement/suppliers', 'manager', { name: `Contracted ${stamp}` })).json().id;
  });

  it('agrees a price with the supplier administrators, never two running at once', async () => {
    const terms = { supplierId, itemId, unitCostBdt: 4, validFrom: day(-10), validTo: day(80), reference: 'CT-2026-01' };
    expect((await call('POST', '/procurement/contracts', 'purchase', terms)).statusCode).toBe(403);
    expect((await call('POST', '/procurement/contracts', 'manager', { ...terms, validTo: day(-20) })).statusCode).toBe(400);
    const made = await call('POST', '/procurement/contracts', 'manager', terms);
    expect(made.statusCode, made.body).toBe(201);
    contractId = made.json().id;
    expect((await call('POST', '/procurement/contracts', 'manager', { ...terms, validFrom: day(50), validTo: day(120) })).statusCode).toBe(409);
    // Two at once for the same item and supplier: one wins.
    const later = { ...terms, validFrom: day(200), validTo: day(260) };
    const both = await Promise.all([0, 1].map(() => call('POST', '/procurement/contracts', 'manager', later)));
    expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect((await call('GET', `/procurement/contracts?supplierId=${supplierId}`, 'purchase')).json().contracts).toHaveLength(2);
  });

  it('makes a new contract wait for one being agreed for the same supplier and item, then refuses the overlap', async () => {
    // Hold the contract lock while another contract is written: without the
    // lock the request reads before that commits, sees no clash, and overlaps.
    const other = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Held ${stamp}`, quantity: 0 } })).id;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const writing = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contract:${supplierId}:${other}`}))`;
      await tx.supplierContract.create({ data: { organizationId: orgId, supplierId, itemId: other, unitCostBdt: 1, validFrom: new Date(`${day(0)}T00:00:00Z`), validTo: new Date(`${day(30)}T00:00:00Z`), createdById: 'x', createdByName: 'x' } });
      locked();
      await held;
    }, { timeout: 20_000 });
    await lockTaken;
    const pending = call('POST', '/procurement/contracts', 'manager', { supplierId, itemId: other, unitCostBdt: 2, validFrom: day(10), validTo: day(40) });
    await new Promise((r) => setTimeout(r, 300));
    release();
    await writing;
    expect((await pending).statusCode).toBe(409);
    expect(await prisma.supplierContract.count({ where: { supplierId, itemId: other } })).toBe(1);
  });

  it('refuses an order, drafted or from a quote, above the contract price while it runs', async () => {
    const above = await order(5);
    expect(above.statusCode).toBe(409);
    expect(above.json().error).toContain('contract price for Paracetamol 500mg is 4 (CT-2026-01)');
    expect((await order(4)).statusCode).toBe(201);
    expect((await order(3)).statusCode).toBe(201);

    const r = await requisition('purchase', 10);
    await call('POST', `/procurement/requisitions/${r}/approve`, 'manager');
    const q = (await call('POST', `/procurement/requisitions/${r}/quotations`, 'purchase', { supplierId, lines: [{ itemId, quantity: 10, unitCostBdt: 6 }] })).json().id;
    expect((await call('POST', `/procurement/quotations/${q}/accept`, 'purchase')).statusCode).toBe(409);
    expect((await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id: r } })).status).toBe('approved');
  });

  it('holds orders to nothing once the contract has ended', async () => {
    expect((await call('POST', `/procurement/contracts/${contractId}/end`, 'manager')).json()).toMatchObject({ active: false });
    expect((await call('POST', `/procurement/contracts/${contractId}/end`, 'manager')).statusCode).toBe(409);
    expect((await order(5)).statusCode).toBe(201);
  });
});

describe('tenders', () => {
  let a: string;
  let b: string;
  const quote = (r: string, supplierId: string, unitCostBdt: number, as: (typeof who)[number] = 'purchase') =>
    call('POST', `/procurement/requisitions/${r}/quotations`, as, { supplierId, lines: [{ itemId: (tenderItem), quantity: 10, unitCostBdt }] });
  let tenderItem: string;
  const approved = async () => {
    const res = await call('POST', '/procurement/requisitions', 'purchase', { lines: [{ itemId: tenderItem, quantity: 10 }] });
    await call('POST', `/procurement/requisitions/${res.json().id}/approve`, 'manager');
    return res.json().id as string;
  };
  const close = (r: string) => prisma.purchaseRequisition.update({ where: { id: r }, data: { quotesDueAt: new Date(Date.now() - 1000) } });

  beforeAll(async () => {
    tenderItem = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Tendered ${stamp}`, quantity: 0 } })).id;
    a = (await call('POST', '/procurement/suppliers', 'manager', { name: `Tender A ${stamp}` })).json().id;
    b = (await call('POST', '/procurement/suppliers', 'manager', { name: `Tender B ${stamp}` })).json().id;
  });

  it('seals quotes until the tender closes, and takes none after', async () => {
    const r = await approved();
    const due = new Date(Date.now() + 3_600_000).toISOString();
    expect((await call('POST', `/procurement/requisitions/${r}/tender`, 'purchase', { quotesDueAt: new Date(Date.now() - 1000).toISOString() })).statusCode).toBe(400);
    expect((await call('POST', `/procurement/requisitions/${r}/tender`, 'assistant', { quotesDueAt: due })).statusCode).toBe(403);
    expect((await call('POST', `/procurement/requisitions/${r}/tender`, 'purchase', { quotesDueAt: due })).json()).toMatchObject({ quotesDueAt: due });
    expect((await call('POST', `/procurement/requisitions/${r}/tender`, 'purchase', { quotesDueAt: due })).statusCode).toBe(409);
    const qa = (await quote(r, a, 6)).json().id as string;
    await quote(r, b, 5);

    const sealed = await call('GET', `/procurement/requisitions/${r}/quotations`, 'manager');
    expect(sealed.json().sealedUntil).toBe(due);
    expect(sealed.json().quotations).toHaveLength(2);
    // Who quoted, never what.
    expect(sealed.body).not.toContain('totalBdt');
    expect(sealed.body).not.toContain('unitCostBdt');
    expect((await call('POST', `/procurement/quotations/${qa}/accept`, 'manager')).statusCode).toBe(409);

    await close(r);
    // A supplier who has not quoted: refused because the tender is closed, not as a second quote.
    const late = (await call('POST', '/procurement/suppliers', 'manager', { name: `Tender late ${stamp}` })).json().id;
    expect((await quote(r, late, 1)).statusCode).toBe(409);
    expect(await prisma.supplierQuotation.count({ where: { requisitionId: r } })).toBe(2);
    const open = (await call('GET', `/procurement/requisitions/${r}/quotations`, 'manager')).json();
    expect(open.sealedUntil).toBeNull();
    expect(open.quotations.map((q: { totalBdt: number }) => q.totalBdt)).toEqual([50, 60]);
  });

  it('is awarded by someone other than whoever recorded the quote, with a reason when it is not the cheapest', async () => {
    const r = await approved();
    await call('POST', `/procurement/requisitions/${r}/tender`, 'purchase', { quotesDueAt: new Date(Date.now() + 3_600_000).toISOString() });
    const dear = (await quote(r, a, 6)).json().id as string;
    await quote(r, b, 5);
    await close(r);
    expect((await call('POST', `/procurement/quotations/${dear}/accept`, 'purchase')).statusCode).toBe(403);
    expect((await call('POST', `/procurement/quotations/${dear}/accept`, 'manager')).statusCode).toBe(400);
    const won = await call('POST', `/procurement/quotations/${dear}/accept`, 'manager', { reason: 'Supplier B cannot deliver within the month' });
    expect(won.statusCode, won.body).toBe(201);
    expect(await prisma.supplierQuotation.findUniqueOrThrow({ where: { id: dear } })).toMatchObject({ status: 'accepted', acceptedByName: 'manager', awardReason: 'Supplier B cannot deliver within the month' });
  });

  it('cannot be sealed once quotes have been taken openly', async () => {
    const r = await approved();
    await quote(r, a, 6);
    expect((await call('POST', `/procurement/requisitions/${r}/tender`, 'purchase', { quotesDueAt: new Date(Date.now() + 3_600_000).toISOString() })).statusCode).toBe(409);
  });
});

describe('goods-in inspection', () => {
  // Its own supplier and item, so no contract or tender from the cases above applies.
  let supplierId: string;
  let itemId: string;
  const stock = async () => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity;
  beforeAll(async () => {
    supplierId = (await prisma.supplier.create({ data: { organizationId: orgId, name: `Inspection supplier ${stamp}` } })).id;
    itemId = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Inspected gloves ${stamp}`, quantity: 0 } })).id;
  });
  // A fresh order of 100 at ৳7, issued and ready to receive.
  const issued = async () => {
    const made = await call('POST', '/procurement/orders', 'purchase', { supplierId, lines: [{ itemId, quantity: 100, unitCostBdt: 7 }] });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    expect((await call('POST', `/procurement/orders/${id}/issue`, 'purchase')).statusCode).toBe(200);
    return { id, lineId: made.json().lines[0].id as string };
  };
  const receiveLines = (orderId: string, lines: unknown[]) => call('POST', `/procurement/orders/${orderId}/receipts`, 'purchase', { lines });

  it('puts on the shelf and the books only what was accepted, and records what was refused against the line', async () => {
    const { id, lineId: line } = await issued();
    const before = await stock();
    const res = await receiveLines(id, [{ orderLineId: line, quantity: 60, batchNo: `INSP-${++seq}`, rejectedQty: 15, rejectReason: 'Cartons crushed' }]);
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().valueBdt).toBe(420);
    expect(await stock()).toBe(before + 60);
    const order = res.json().order;
    expect(order).toMatchObject({ status: 'partially_received', receivedBdt: 420, outstandingBdt: 420 });
    // Refused goods are still to be delivered: 40 remain, not 25.
    expect(order.lines[0]).toMatchObject({ receivedQty: 60, rejectedQty: 15, remaining: 40 });
    expect(order.receipts[0].lines[0]).toMatchObject({ quantity: 60, rejectedQty: 15, rejectReason: 'Cartons crushed' });
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { source: 'goodsReceipt', sourceRef: res.json().receiptId }, include: { lines: true } });
    expect(entry.lines.reduce((s, l) => s + l.debitBdt, 0)).toBe(420);
  });

  it('records a delivery refused whole: nothing on the shelf, nothing owed, the order where it was', async () => {
    const { id, lineId: line } = await issued();
    const before = await stock();
    const res = await receiveLines(id, [{ orderLineId: line, quantity: 0, batchNo: `INSP-${++seq}`, rejectedQty: 100, rejectReason: 'Wrong strength delivered' }]);
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().valueBdt).toBe(0);
    expect(await stock()).toBe(before);
    expect(res.json().order).toMatchObject({ status: 'issued', receivedBdt: 0 });
    expect(res.json().order.lines[0]).toMatchObject({ receivedQty: 0, rejectedQty: 100, remaining: 100 });
    expect(await prisma.journalEntry.count({ where: { source: 'goodsReceipt', sourceRef: res.json().receiptId } })).toBe(0);
    expect(await prisma.stockBatch.count({ where: { itemId, batchNo: `INSP-${seq}` } })).toBe(0);
    // An order nothing was received on can still be cancelled.
    expect((await call('POST', `/procurement/orders/${id}/cancel`, 'purchase')).statusCode).toBe(200);
  });

  it('needs a reason for a rejection and at least one unit on a line', async () => {
    const { id, lineId: line } = await issued();
    const batchNo = `INSP-${++seq}`;
    expect((await receiveLines(id, [{ orderLineId: line, quantity: 5, batchNo, rejectedQty: 2 }])).statusCode).toBe(400);
    expect((await receiveLines(id, [{ orderLineId: line, quantity: 5, batchNo, rejectedQty: 2, rejectReason: ' ' }])).statusCode).toBe(400);
    expect((await receiveLines(id, [{ orderLineId: line, quantity: 0, batchNo }])).statusCode).toBe(400);
    expect((await receiveLines(id, [{ orderLineId: line, quantity: 5, batchNo, rejectedQty: -1, rejectReason: 'Negative' }])).statusCode).toBe(400);
    // More accepted than is outstanding is still refused, whatever was rejected.
    expect((await receiveLines(id, [{ orderLineId: line, quantity: 101, batchNo, rejectedQty: 1, rejectReason: 'Over-delivered' }])).statusCode).toBe(409);
    expect((await prisma.purchaseOrderLine.findUniqueOrThrow({ where: { id: line } }))).toMatchObject({ receivedQty: 0, rejectedQty: 0 });
  });

  it("shows in the supplier's performance as the share of delivered units refused", async () => {
    const fresh = (await prisma.supplier.create({ data: { organizationId: orgId, name: `Graded supplier ${stamp}` } })).id;
    const made = await call('POST', '/procurement/orders', 'purchase', { supplierId: fresh, lines: [{ itemId, quantity: 100, unitCostBdt: 1 }] });
    const id = made.json().id as string;
    await call('POST', `/procurement/orders/${id}/issue`, 'purchase');
    await receiveLines(id, [{ orderLineId: made.json().lines[0].id, quantity: 75, batchNo: `INSP-${++seq}`, rejectedQty: 25, rejectReason: 'Short dated' }]);
    const row = (await call('GET', '/procurement/suppliers/performance', 'purchase')).json().suppliers.find((x: { supplierId: string }) => x.supplierId === fresh);
    expect(row).toMatchObject({ rejectedUnits: 25, rejectionRatePct: 25, fillRatePct: 75 });
  });
});
