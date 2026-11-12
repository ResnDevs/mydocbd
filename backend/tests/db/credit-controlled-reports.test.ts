import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { cashierRoutes } from '../../apps/api/src/routes/cashier.js';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { procurementRoutes } from '../../apps/api/src/routes/procurement.js';
import { theatreRoutes } from '../../apps/api/src/routes/theatre.js';
import { receiveStock } from '../../apps/api/src/lib/stock.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Credit notes that lower a bill and refund what it no longer covers; a
 * controlled drug whose count only moves by the rules, with its register;
 * and the supplier performance and theatre utilisation reports.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const who = ['biller', 'refunder', 'cashier', 'stores', 'counter', 'theatre', 'patient'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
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
      await billingRoutes(api);
      await cashierRoutes(api);
      await inventoryRoutes(api);
      await procurementRoutes(api);
      await theatreRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `cc-${stamp}`, name: 'Credit Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<Who, [string, string[]]> = {
    biller: ['assistant', ['billing_officer']],
    refunder: ['assistant', ['billing_officer', 'refund_approver', 'cashier']],
    cashier: ['assistant', ['cashier']],
    stores: ['assistant', ['inventory_manager']],
    counter: ['assistant', ['stock_controller']],
    theatre: ['assistant', ['ot_manager']],
    patient: ['patient', []],
  };
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `016${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    users[key] = u.id;
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  patientId = (await prisma.patient.create({ data: { id: `P-CN${stamp.slice(-6)}`, organizationId: orgId, name: 'Credited', init: 'CR', age: 30, sex: 'F', blood: 'A+', phone: `0155${stamp.slice(-7)}` } })).id;
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: Who, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const invoice = async (total: number, status = 'issued') =>
  (await prisma.invoice.create({ data: { organizationId: orgId, patientId, number: `INV-CC-${stamp}-${++seq}`, status, subtotalBdt: total, totalBdt: total, issuedAt: status === 'draft' ? null : new Date() } })).id;
const pay = (id: string, amountBdt: number) => call('POST', `/invoices/${id}/payments`, 'cashier', { amountBdt, method: 'cash' });
const credit = (id: string, body: Record<string, unknown>, as: Who = 'biller') => call('POST', `/invoices/${id}/credit-notes`, as, body);

describe('credit notes', () => {
  it('take part of an unpaid bill off, numbered, and leave the rest due', async () => {
    const id = await invoice(1000);
    expect((await credit(id, { amountBdt: 200, reason: 'Duplicate test charge' }, 'cashier')).statusCode).toBe(403);
    const res = await credit(id, { amountBdt: 200, reason: 'Duplicate test charge' });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().refundedBdt).toBe(0);
    expect(res.json().invoice).toMatchObject({ totalBdt: 800, creditedBdt: 200, dueBdt: 800, status: 'issued' });
    expect(res.json().creditNote.number).toMatch(/^CN-INV-CC-.*-1$/);
    expect((await credit(id, { amountBdt: 801, reason: 'Too much' })).statusCode).toBe(400);
    expect((await credit(id, { amountBdt: 800, reason: 'Whole bill' })).json().invoice).toMatchObject({ totalBdt: 0, creditedBdt: 1000, status: 'paid' });
    expect((await credit(id, { amountBdt: 1, reason: 'Nothing left' })).statusCode).toBe(400);
  });

  it('refund what a paid bill no longer covers, only with the refund permission and a method', async () => {
    const id = await invoice(1000);
    await call('POST', '/cashier/shifts', 'refunder', { openingFloatBdt: 2000 });
    expect((await pay(id, 1000)).statusCode).toBe(200);
    // 300 off a bill paid in full returns 300.
    expect((await credit(id, { amountBdt: 300, reason: 'Discount agreed late', refundMethod: 'cash' })).statusCode).toBe(403);
    expect((await credit(id, { amountBdt: 300, reason: 'Discount agreed late' }, 'refunder')).statusCode).toBe(400);
    expect(await prisma.creditNote.count({ where: { invoiceId: id } })).toBe(0);

    const res = await credit(id, { amountBdt: 300, reason: 'Discount agreed late', refundMethod: 'cash' }, 'refunder');
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().refundedBdt).toBe(300);
    expect(res.json().invoice).toMatchObject({ totalBdt: 700, paidBdt: 700, dueBdt: 0, status: 'paid' });
    const refund = await prisma.invoicePayment.findFirstOrThrow({ where: { invoiceId: id, amountBdt: -300 } });
    expect((await prisma.creditNote.findFirstOrThrow({ where: { invoiceId: id } })).refundPaymentId).toBe(refund.id);
    // The refund came out of the refunder's open drawer.
    const shift = (await call('GET', '/cashier/shifts/current', 'refunder')).json().shift;
    expect(refund.shiftId).toBe(shift.id);
    expect(shift.takings.cashBdt).toBe(-300);
  });

  it('on a partly paid bill refund only the part paid beyond the new total', async () => {
    const id = await invoice(1000);
    await pay(id, 600);
    const res = await credit(id, { amountBdt: 700, reason: 'Procedure not done', refundMethod: 'bkash' }, 'refunder');
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().refundedBdt).toBe(300);
    expect(res.json().invoice).toMatchObject({ totalBdt: 300, paidBdt: 300, status: 'paid' });
  });

  it('are refused on a void invoice or a draft, and two at once never over-credit', async () => {
    const draft = await invoice(500, 'draft');
    expect((await credit(draft, { amountBdt: 100, reason: 'draft' })).statusCode).toBe(409);
    const voided = await invoice(500);
    await prisma.invoice.update({ where: { id: voided }, data: { status: 'void', voidedAt: new Date() } });
    expect((await credit(voided, { amountBdt: 100, reason: 'void' })).statusCode).toBe(409);

    const id = await invoice(1000);
    const codes = (await Promise.all([1, 2, 3].map(() => credit(id, { amountBdt: 400, reason: 'race' })))).map((r) => r.statusCode).sort();
    expect(codes).toEqual([201, 201, 400]);
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id } });
    expect(inv).toMatchObject({ totalBdt: 200, creditedBdt: 800 });
    const numbers = (await prisma.creditNote.findMany({ where: { invoiceId: id } })).map((c) => c.number).sort();
    expect(new Set(numbers).size).toBe(2);
  });

  it('decide under the invoice lock: a credit waiting on a held invoice sees the bill as it is after', async () => {
    const id = await invoice(1000);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    // Stand in for another credit: hold the invoice and take 900 off it.
    const other = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
        locked();
        await gate;
        await tx.invoice.update({ where: { id }, data: { totalBdt: 100, creditedBdt: 900 } });
      },
      { timeout: 20_000 },
    );
    await isLocked;
    const pending = credit(id, { amountBdt: 400, reason: 'second credit' });
    await new Promise((r) => setTimeout(r, 300));
    release();
    await other;
    expect((await pending).statusCode).toBe(400);
    expect(await prisma.invoice.findUniqueOrThrow({ where: { id } })).toMatchObject({ totalBdt: 100, creditedBdt: 900 });
  });

  it('let a paid invoice be put right where voiding is refused', async () => {
    const id = await invoice(400);
    await pay(id, 400);
    const v = await call('POST', `/invoices/${id}/void`, 'biller', { reason: 'wrong patient' });
    expect(v.statusCode).toBe(409);
    expect(v.body).toContain('Credit it in full');
  });
});

describe('controlled drugs', () => {
  let itemId: string;

  it('are marked by the stores administrator, and logged', async () => {
    itemId = (await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Pethidine 50mg ${stamp}`, unit: 'amp' } })).id;
    await receiveStock(orgId, itemId, { batchNo: 'PX1', quantity: 20, expiresAt: new Date(Date.now() - DAY) }, { actorId: users.stores });
    expect((await call('PUT', `/inventory/${itemId}/controlled`, 'patient', { controlled: true })).statusCode).toBe(403);
    const res = await call('PUT', `/inventory/${itemId}/controlled`, 'stores', { controlled: true });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().controlled).toBe(true);
    // Marking it again changes nothing and logs nothing.
    await call('PUT', `/inventory/${itemId}/controlled`, 'stores', { controlled: true });
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'inventory.controlled_on', target: itemId } })).toBe(1);
  });

  it('are not adjusted by one person, nor swept out when expired', async () => {
    expect((await call('PATCH', `/inventory/${itemId}`, 'stores', { delta: -2 })).statusCode).toBe(409);
    expect((await call('PATCH', `/inventory/${itemId}`, 'stores', { quantity: 5 })).statusCode).toBe(409);
    // Renaming is still allowed.
    expect((await call('PATCH', `/inventory/${itemId}`, 'stores', { reorderAt: 4 })).statusCode).toBe(200);
    await call('POST', '/inventory/expired/write-off', 'stores');
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity).toBe(20);
  });

  it('move through a count someone else approves, and the register shows every movement with its balance', async () => {
    const counted = await call('POST', '/inventory/counts', 'counter', { note: 'Expired ampoules removed', lines: [{ itemId, countedQty: 0 }] });
    expect(counted.statusCode, counted.body).toBe(201);
    expect((await call('POST', `/inventory/counts/${counted.json().id}/approve`, 'stores')).statusCode).toBe(200);
    expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).quantity).toBe(0);

    const reg = await call('GET', `/inventory/controlled/register?itemId=${itemId}`, 'stores');
    expect(reg.statusCode, reg.body).toBe(200);
    const entries = reg.json().register[0].entries as Array<{ reason: string; delta: number; balanceAfter: number; refType: string | null; by: string | null }>;
    // The receipt came before the item was marked; the register starts at the mark.
    expect(entries).toEqual([expect.objectContaining({ reason: 'adjust', delta: -20, balanceAfter: 0, refType: 'stockCount', by: 'stores' })]);
    expect((await call('GET', '/inventory/controlled/register', 'patient')).statusCode).toBe(403);
  });
});

describe('supplier performance', () => {
  it('reports ordered, received and returned value, fill rate, on-time delivery and lead time', async () => {
    const supplier = await prisma.supplier.create({ data: { organizationId: orgId, name: `Perf Supplier ${stamp}` } });
    const issued = new Date(Date.now() - 20 * DAY);
    const order = async (total: number, received: number, returned: number, expectedIn: number, deliveredIn: number | null) => {
      const po = await prisma.purchaseOrder.create({
        data: { organizationId: orgId, supplierId: supplier.id, status: 'received', totalBdt: total, receivedBdt: received, returnedBdt: returned, issuedAt: issued, expectedAt: new Date(issued.getTime() + expectedIn * DAY), createdById: 'x', createdByName: 'x' },
      });
      if (deliveredIn !== null) await prisma.goodsReceipt.create({ data: { organizationId: orgId, orderId: po.id, valueBdt: received, receivedById: 'x', receivedByName: 'x', receivedAt: new Date(issued.getTime() + deliveredIn * DAY) } });
    };
    await order(1000, 1000, 100, 5, 4); // on time, 4 days
    await order(1000, 600, 0, 5, 8); // late, 8 days
    await order(500, 0, 0, 5, null); // not yet delivered
    // A cancelled order is not counted at all.
    await prisma.purchaseOrder.create({ data: { organizationId: orgId, supplierId: supplier.id, status: 'cancelled', totalBdt: 9000, issuedAt: issued, createdById: 'x', createdByName: 'x' } });
    const res = await call('GET', '/procurement/suppliers/performance', 'stores');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().suppliers.find((s: { supplierId: string }) => s.supplierId === supplier.id)).toMatchObject({
      orders: 3,
      orderedBdt: 2500,
      receivedBdt: 1600,
      returnedBdt: 100,
      fillRatePct: 64,
      returnRatePct: 6.3,
      onTimePct: 50,
      delivered: 2,
      averageLeadDays: 6,
    });
    expect((await call('GET', '/procurement/suppliers/performance', 'patient')).statusCode).toBe(403);
  });
});

describe('theatre utilisation', () => {
  it('reports booked and used minutes, completed and cancelled cases, late starts and overruns', async () => {
    const theatre = await prisma.theatre.create({ data: { organizationId: orgId, name: `OT-U ${stamp}` } });
    const base = new Date(Date.now() - 5 * DAY);
    const at = (h: number) => new Date(base.getTime() + h * 3_600_000);
    const mk = (data: Record<string, unknown>) =>
      prisma.surgeryCase.create({ data: { organizationId: orgId, theatreId: theatre.id, patientId, procedure: 'p', surgeonName: 's', bookedById: 'x', ...data } as never });
    await mk({ scheduledStart: at(0), scheduledEnd: at(2), status: 'completed', startedAt: at(0.5), endedAt: at(2.5) }); // 30 late, 120 used, overran
    await mk({ scheduledStart: at(3), scheduledEnd: at(4), status: 'completed', startedAt: at(3), endedAt: at(3.5) }); // on time, 30 used
    await mk({ scheduledStart: at(5), scheduledEnd: at(6), status: 'cancelled', cancelReason: 'unfit' });
    const res = await call('GET', '/theatre/utilisation', 'theatre');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().theatres.find((t: { theatreId: string }) => t.theatreId === theatre.id)).toMatchObject({
      bookedMinutes: 180,
      usedMinutes: 150,
      usedOfBookedPct: 83.3,
      completed: 2,
      cancelled: 1,
      averageLateStartMinutes: 15,
      overran: 1,
    });
    expect((await call('GET', '/theatre/utilisation', 'patient')).statusCode).toBe(403);
  });
});
