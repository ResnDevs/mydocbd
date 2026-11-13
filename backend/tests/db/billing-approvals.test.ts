import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { cmsRoutes } from '../../apps/api/src/routes/cms.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * A clinic's billing policy: a credit note above a threshold waits for someone
 * other than whoever asked for it, and a discount above a share of the bill is
 * given only by someone who may approve one. Both are off until set.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let patientId: string;
const who = ['biller', 'otherBiller', 'approver', 'desk', 'cfo', 'admin'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const ids = {} as Record<Who, string>;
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
      await cmsRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `billpol-${stamp}`, name: 'Policy Clinic', timezone: 'Asia/Dhaka' } })).id;
  // Billing officers credit and void; the approver also refunds; the desk
  // bills and takes money; the CFO approves discounts; the administrator sets policy.
  const roles: Record<Who, [string, string[]]> = {
    biller: ['assistant', ['billing_officer']],
    otherBiller: ['assistant', ['billing_officer']],
    approver: ['assistant', ['billing_officer', 'refund_approver']],
    desk: ['assistant', ['cashier']],
    cfo: ['assistant', ['cashier', 'cfo']],
    admin: ['admin', []],
  };
  let n = 0;
  for (const key of who) {
    const [role, presets] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `011${n++}${stamp.slice(-7)}`, role: role as never, name: `Bill ${key}` } });
    for (const slug of presets) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: u.name });
    ids[key] = u.id;
  }
  patientId = (await prisma.patient.create({ data: { id: `P-BP-${stamp}`, organizationId: orgId, name: 'Policy Patient', init: 'PP', age: 40, sex: 'F', blood: 'A+', phone: `0118${stamp.slice(-7)}` } })).id;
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
const policy = async (billing: Record<string, unknown> | undefined) => {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
  const settings = { ...((org.settings ?? {}) as Record<string, unknown>) };
  if (billing === undefined) delete settings.billing;
  else settings.billing = billing;
  await prisma.organization.update({ where: { id: orgId }, data: { settings: settings as never } });
};
const invoice = async (total: number, paid = 0) => {
  const inv = await prisma.invoice.create({ data: { organizationId: orgId, patientId, number: `INV-BP-${stamp}-${++seq}`, status: paid >= total ? 'paid' : paid > 0 ? 'partly_paid' : 'issued', subtotalBdt: total, totalBdt: total, paidBdt: paid } });
  if (paid > 0) await prisma.invoicePayment.create({ data: { invoiceId: inv.id, amountBdt: paid, method: 'cash' } });
  return inv.id;
};
const row = (id: string) => prisma.invoice.findUniqueOrThrow({ where: { id }, include: { creditNotes: true, payments: true } });
const credit = (id: string, body: Record<string, unknown>, as: Who = 'biller') => call('POST', `/invoices/${id}/credit-notes`, as, body);
const decide = (id: string, noteId: string, step: 'approve' | 'reject', as: Who, body: Record<string, unknown> = {}) => call('POST', `/invoices/${id}/credit-notes/${noteId}/${step}`, as, body);

describe('credit notes above the approval threshold', () => {
  it('are recorded as pending and change nothing on the bill until someone else approves', async () => {
    await policy({ creditApprovalAboveBdt: 500 });
    const id = await invoice(2000);
    const res = await credit(id, { amountBdt: 800, reason: 'Procedure not done' });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ pending: true, refundedBdt: 0, creditNote: { status: 'pending' } });
    expect(res.json().invoice).toMatchObject({ totalBdt: 2000, creditedBdt: 0 });
    const noteId = res.json().creditNote.id as string;

    // Not by whoever asked.
    expect((await decide(id, noteId, 'approve', 'biller')).statusCode).toBe(403);
    expect((await row(id)).totalBdt).toBe(2000);

    const ok = await decide(id, noteId, 'approve', 'otherBiller');
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().invoice).toMatchObject({ totalBdt: 1200, creditedBdt: 800 });
    expect((await row(id)).creditNotes[0]).toMatchObject({ status: 'approved', decidedById: ids.otherBiller, issuedById: ids.biller });
    // Once.
    expect((await decide(id, noteId, 'approve', 'approver')).statusCode).toBe(409);
    expect((await decide(id, noteId, 'reject', 'approver', { note: 'Too late' })).statusCode).toBe(409);
    expect((await row(id)).totalBdt).toBe(1200);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, target: id, action: { in: ['billing.credit_note_requested', 'billing.credit_note_approved'] } } })).toBe(2);
  });

  it('at or under the threshold go straight onto the bill, as before', async () => {
    await policy({ creditApprovalAboveBdt: 500 });
    const id = await invoice(2000);
    const res = await credit(id, { amountBdt: 500, reason: 'Agreed at the desk' });
    expect(res.json()).toMatchObject({ pending: false, creditNote: { status: 'approved' } });
    expect((await row(id)).totalBdt).toBe(1500);
    expect((await row(id)).creditNotes[0]).toMatchObject({ decidedById: ids.biller });
  });

  it('when rejected, say why and leave the bill as it was', async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const id = await invoice(1000);
    const noteId = (await credit(id, { amountBdt: 400, reason: 'Patient complained' })).json().creditNote.id as string;
    expect((await decide(id, noteId, 'reject', 'otherBiller', { note: ' ' })).statusCode).toBe(400);
    expect((await decide(id, noteId, 'reject', 'biller', { note: 'My own' })).statusCode).toBe(403);
    expect((await decide(id, noteId, 'reject', 'otherBiller', { note: 'Service was given in full' })).statusCode).toBe(200);
    expect(await row(id)).toMatchObject({ totalBdt: 1000, creditedBdt: 0 });
    expect((await row(id)).creditNotes[0]).toMatchObject({ status: 'rejected', decisionNote: 'Service was given in full', decidedById: ids.otherBiller });
    expect((await decide(id, noteId, 'approve', 'approver')).statusCode).toBe(409);
  });

  it('refund what the bill is overpaid by at approval, judged against the invoice as it then stands', async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const id = await invoice(1000, 600);
    const noteId = (await credit(id, { amountBdt: 700, reason: 'Second scan not done', refundMethod: 'bkash' })).json().creditNote.id as string;
    // A payment taken while the credit waits: now 900 of 1000 paid.
    await prisma.invoicePayment.create({ data: { invoiceId: id, amountBdt: 300, method: 'cash' } });
    await prisma.invoice.update({ where: { id }, data: { paidBdt: 900, status: 'partly_paid' } });

    // A biller without the refund permission cannot approve a credit that returns money.
    expect((await decide(id, noteId, 'approve', 'otherBiller')).statusCode).toBe(403);
    const ok = await decide(id, noteId, 'approve', 'approver');
    expect(ok.statusCode, ok.body).toBe(200);
    // 1000 - 700 = 300 owed, 900 paid: 600 back, by the method asked for.
    expect(ok.json().refundedBdt).toBe(600);
    const after = await row(id);
    expect(after).toMatchObject({ totalBdt: 300, paidBdt: 300, status: 'paid' });
    const refund = after.payments.find((p) => p.amountBdt < 0)!;
    expect(refund).toMatchObject({ amountBdt: -600, method: 'bkash', receivedById: ids.approver });
    expect(after.creditNotes[0]).toMatchObject({ refundPaymentId: refund.id, refundMethod: 'bkash' });
  });

  it('are refused at approval if the bill no longer has room for them', async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const id = await invoice(1000);
    const noteId = (await credit(id, { amountBdt: 800, reason: 'Waiting' })).json().creditNote.id as string;
    // A smaller credit, under the threshold, goes on meanwhile.
    expect((await credit(id, { amountBdt: 100, reason: 'Small one' })).json().pending).toBe(false);
    await prisma.invoice.update({ where: { id }, data: { totalBdt: 100, creditedBdt: 900 } }); // as though more had been credited
    expect((await decide(id, noteId, 'approve', 'otherBiller')).statusCode).toBe(409);
    expect((await row(id)).creditNotes.find((c) => c.id === noteId)!.status).toBe('pending');
  });

  it('wait one at a time on an invoice', async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const id = await invoice(2000);
    expect((await credit(id, { amountBdt: 900, reason: 'First' })).statusCode).toBe(201);
    expect((await credit(id, { amountBdt: 900, reason: 'Second' })).statusCode).toBe(409);
    expect(await prisma.creditNote.count({ where: { invoiceId: id } })).toBe(1);
  });

  it('two approvals at once apply the credit once', async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const id = await invoice(2000);
    const noteId = (await credit(id, { amountBdt: 500, reason: 'Raced' })).json().creditNote.id as string;
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // An approval in progress: the invoice held, the credit applied and claimed.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
      await tx.invoice.update({ where: { id }, data: { totalBdt: 1500, creditedBdt: 500 } });
      await tx.creditNote.update({ where: { id: noteId }, data: { status: 'approved', decidedById: 'held', decidedByName: 'Held', decidedAt: new Date() } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await decide(id, noteId, 'approve', 'otherBiller');
    await other;
    expect(res.statusCode).toBe(409);
    expect(await row(id)).toMatchObject({ totalBdt: 1500, creditedBdt: 500 });
  });

  it("are decided only under their own invoice: another bill's note named under this one is not found", async () => {
    await policy({ creditApprovalAboveBdt: 100 });
    const [a, b] = [await invoice(1000), await invoice(5000)];
    const noteOnB = (await credit(b, { amountBdt: 3000, reason: 'Belongs to B' })).json().creditNote.id as string;
    for (const step of ['approve', 'reject'] as const) {
      expect((await decide(a, noteOnB, step, 'otherBiller', { note: 'Wrong bill' })).statusCode, step).toBe(404);
    }
    expect(await row(a)).toMatchObject({ totalBdt: 1000, creditedBdt: 0 });
    expect((await row(b)).creditNotes[0]!.status).toBe('pending');
  });

  it('do not exist without a policy: every credit goes straight on', async () => {
    await policy(undefined);
    const id = await invoice(100_000);
    expect((await credit(id, { amountBdt: 90_000, reason: 'No threshold set' })).json().pending).toBe(false);
    expect((await row(id)).totalBdt).toBe(10_000);
  });
});

describe('discounts above the limit', () => {
  const bill = (discountBdt: number, as: Who) => call('POST', '/invoices', as, { patientId, discountBdt, lines: [{ description: 'Consultation', qty: 1, unitPriceBdt: 1000 }] });

  it('are given only by someone who may approve discounts, and are logged', async () => {
    await policy({ discountLimitPercent: 10 });
    expect((await bill(100, 'desk')).statusCode).toBe(200); // exactly 10%: within the limit
    const refused = await bill(101, 'desk');
    expect(refused.statusCode).toBe(403);
    expect(refused.body).toContain('10%');
    const given = await bill(300, 'cfo');
    expect(given.statusCode, given.body).toBe(200);
    expect(given.json()).toMatchObject({ discountBdt: 300, totalBdt: 700 });
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'billing.discount_over_limit', target: given.json().id } })).toBe(1);
  });

  it('are not limited when no limit is set, and a 0% limit allows no discount without approval', async () => {
    await policy(undefined);
    expect((await bill(900, 'desk')).statusCode).toBe(200);
    await policy({ discountLimitPercent: 0 });
    expect((await bill(1, 'desk')).statusCode).toBe(403);
    expect((await bill(0, 'desk')).statusCode).toBe(200);
  });

  it('are measured after clamping: a discount larger than the bill is the whole bill', async () => {
    await policy({ discountLimitPercent: 100 });
    const res = await bill(5000, 'desk');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ discountBdt: 1000, totalBdt: 0 });
  });
});

describe('the billing policy itself', () => {
  it('is set through the settings, checked on the way in, by whoever administers the clinic', async () => {
    await policy(undefined);
    const put = (billing: unknown, as: Who = 'admin') => call('PUT', '/admin/settings', as, { settings: { billing } });
    for (const bad of [{ creditApprovalAboveBdt: -1 }, { discountLimitPercent: 101 }, { discountLimitPercent: 5.5 }, { creditApprovalAboveBdt: '500' }, { surprise: true }]) {
      expect((await put(bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await put({ creditApprovalAboveBdt: 5000 }, 'biller')).statusCode).toBe(403);
    const ok = await put({ creditApprovalAboveBdt: 5000, discountLimitPercent: 15 });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().settings.billing).toEqual({ creditApprovalAboveBdt: 5000, discountLimitPercent: 15 });
    expect((await call('GET', '/admin/settings', 'admin')).json().settings.billing).toEqual({ creditApprovalAboveBdt: 5000, discountLimitPercent: 15 });
  });
});
