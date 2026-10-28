import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { paymentRoutes } from '../../apps/api/src/routes/payments.js';
import { integrationRoutes } from '../../apps/api/src/routes/integrations.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * A subscription is what decides whether a suspended clinic can prescribe
 * again, so a payment must be marked paid only on what a gateway says about
 * this payment. Before these tests three routes took the client's word:
 * /billing/ipn believed the `status` in an unauthenticated body, and
 * /billing/confirm (demoMode: true) and /billing/demo-complete marked any
 * payment paid, live or not, on any deployment.
 *
 * SSLCommerz is stood in for by a stubbed fetch that answers the validation
 * API from VALIDATIONS, keyed by val_id.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let planId: string;
let token: string;
let operatorToken: string;
const stamp = `${Date.now()}`;
const PRICE = 1500;

const VALIDATIONS = new Map<string, Record<string, unknown>>();
const realFetch = globalThis.fetch;
const ENV_KEYS = ['SSLCOMMERZ_STORE_ID', 'SSLCOMMERZ_STORE_PASSWORD', 'ALLOW_DEMO_PAYMENTS'] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

beforeAll(async () => {
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error' });
  });
  await app.register(
    async (api) => {
      await paymentRoutes(api);
      await integrationRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `pay-${stamp}`, name: 'Billing Clinic', timezone: 'Asia/Dhaka' } })).id;
  planId = (await prisma.subscriptionPlan.create({ data: { name: `Pay Test ${stamp}`, priceBdt: PRICE } })).id;
  const admin = await prisma.user.create({
    data: { organizationId: orgId, phone: `0191${stamp.slice(-7)}`, role: 'admin' as never, name: 'Billing Admin' },
  });
  token = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
  const operator = await prisma.user.create({
    data: { organizationId: orgId, phone: `0192${stamp.slice(-7)}`, role: 'backend_admin' as never, name: 'Payments Operator' },
  });
  operatorToken = app.jwt.sign({ sub: operator.id, orgId, role: 'backend_admin' as never, name: operator.name });

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/validationserverAPI.php')) {
      const found = VALIDATIONS.get(url.searchParams.get('val_id') ?? '');
      return new Response(JSON.stringify(found ?? { status: 'INVALID_TRANSACTION' }));
    }
    return realFetch(input, init);
  });
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await app?.close();
  if (orgId) await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
  if (planId) await prisma.subscriptionPlan.delete({ where: { id: planId } }).catch(() => undefined);
  await prisma.$disconnect();
});

const configureSslCommerz = () => {
  process.env.SSLCOMMERZ_STORE_ID = 'teststore';
  process.env.SSLCOMMERZ_STORE_PASSWORD = 'teststore@ssl';
};

const call = (method: string, url: string, payload?: unknown) => {
  const opts: InjectOptions = {
    method: method as InjectOptions['method'],
    url: `/api/v1${url}`,
    headers: { authorization: `Bearer ${token}` },
  };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

const ipn = (payload: Record<string, string>) =>
  app.inject({ method: 'POST', url: '/api/v1/billing/ipn', payload });

let seq = 0;
/** A pending payment as /billing/pay leaves it, started live or as a demo. */
const pendingPayment = async (opts: { demo?: boolean; gateway?: string } = {}) =>
  prisma.payment.create({
    data: {
      organizationId: orgId,
      planId,
      tranId: `CC-T-${stamp}-${++seq}`,
      amountBdt: PRICE,
      status: 'pending',
      gateway: opts.gateway ?? 'sslcommerz',
      gatewayPayload: opts.demo ? { initDemoMode: true } : {},
    },
  });

/** A clinic the operator suspended for not paying. */
const suspend = () =>
  prisma.organizationSubscription.upsert({
    where: { organizationId: orgId },
    create: { organizationId: orgId, planId, status: 'past_due', renewsAt: null },
    update: { status: 'past_due', renewsAt: null },
  });

const statusOf = async (id: string) => (await prisma.payment.findUniqueOrThrow({ where: { id } })).status;
const subscription = () => prisma.organizationSubscription.findUnique({ where: { organizationId: orgId } });

const validFor = (tranId: string, extra: Record<string, unknown> = {}) => ({
  status: 'VALID',
  tran_id: tranId,
  amount: `${PRICE}.00`,
  currency: 'BDT',
  currency_type: 'BDT',
  currency_amount: `${PRICE}.00`,
  ...extra,
});

describe('the SSLCommerz IPN', () => {
  it('ignores a status the caller claims', async () => {
    await suspend();
    const payment = await pendingPayment();

    const res = await ipn({ tran_id: payment.tranId, status: 'VALID' });

    expect(res.body).toBe('INVALID');
    expect(await statusOf(payment.id)).toBe('pending');
    expect((await subscription())?.status).toBe('past_due');
  });

  it('refuses a val_id that SSLCommerz validated for another transaction', async () => {
    configureSslCommerz();
    await suspend();
    const paid = await pendingPayment();
    const target = await pendingPayment();
    VALIDATIONS.set(`val-other-${stamp}`, validFor(paid.tranId));

    const res = await ipn({ tran_id: target.tranId, val_id: `val-other-${stamp}`, status: 'VALID' });

    expect(res.body).toBe('INVALID');
    expect(await statusOf(target.id)).toBe('pending');
    expect((await subscription())?.status).toBe('past_due');
  });

  it('refuses a validation for less than the invoice', async () => {
    configureSslCommerz();
    const payment = await pendingPayment();
    VALIDATIONS.set(`val-cheap-${stamp}`, validFor(payment.tranId, { amount: '10.00', currency_amount: '10.00' }));

    const res = await ipn({ tran_id: payment.tranId, val_id: `val-cheap-${stamp}` });

    expect(res.body).toBe('INVALID');
    expect(await statusOf(payment.id)).toBe('pending');
  });

  it('accepts the form-encoded notification SSLCommerz actually sends', async () => {
    configureSslCommerz();
    await suspend();
    const payment = await pendingPayment();
    VALIDATIONS.set(`val-good-${stamp}`, validFor(payment.tranId));

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/billing/ipn',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({ tran_id: payment.tranId, val_id: `val-good-${stamp}`, status: 'VALID' }).toString(),
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('SUCCESS');
    expect(await statusOf(payment.id)).toBe('success');
    expect((await subscription())?.status).toBe('active');
  });

  it('does not restart the month when a notification is replayed', async () => {
    configureSslCommerz();
    const payment = await pendingPayment();
    VALIDATIONS.set(`val-replay-${stamp}`, validFor(payment.tranId));
    expect((await ipn({ tran_id: payment.tranId, val_id: `val-replay-${stamp}` })).body).toBe('SUCCESS');
    const earlier = new Date(Date.now() + 5 * 86_400_000);
    await prisma.organizationSubscription.update({ where: { organizationId: orgId }, data: { renewsAt: earlier } });

    expect((await ipn({ tran_id: payment.tranId, val_id: `val-replay-${stamp}` })).body).toBe('SUCCESS');

    expect((await subscription())?.renewsAt?.toISOString()).toBe(earlier.toISOString());
  });
});

describe('client-side confirmation', () => {
  it('a demoMode flag does not mark a live payment paid', async () => {
    await suspend();
    const payment = await pendingPayment();

    const res = await call('POST', '/billing/confirm', { tranId: payment.tranId, demoMode: true });

    expect(res.statusCode).toBe(400);
    expect(await statusOf(payment.id)).toBe('pending');
    expect((await subscription())?.status).toBe('past_due');
  });

  it('demo-complete does not mark a live payment paid', async () => {
    await suspend();
    const payment = await pendingPayment();

    const res = await call('POST', '/billing/demo-complete', { tranId: payment.tranId });

    expect(res.statusCode).toBe(400);
    expect(await statusOf(payment.id)).toBe('pending');
    expect((await subscription())?.status).toBe('past_due');
  });

  it('a val_id from another payment does not confirm this one', async () => {
    configureSslCommerz();
    const paid = await pendingPayment();
    const target = await pendingPayment();
    VALIDATIONS.set(`val-reuse-${stamp}`, validFor(paid.tranId));

    const res = await call('POST', '/billing/confirm', { tranId: target.tranId, gateway: 'sslcommerz', valId: `val-reuse-${stamp}` });

    expect(res.statusCode).toBe(400);
    expect(await statusOf(target.id)).toBe('pending');
  });

  it('a val_id validated for this payment confirms it', async () => {
    configureSslCommerz();
    const payment = await pendingPayment();
    VALIDATIONS.set(`val-own-${stamp}`, validFor(payment.tranId, { status: 'VALIDATED' }));

    const res = await call('POST', '/billing/confirm', { tranId: payment.tranId, gateway: 'sslcommerz', valId: `val-own-${stamp}` });

    expect(res.statusCode).toBe(200);
    expect(await statusOf(payment.id)).toBe('success');
  });
});

describe("the operator's manual verification", () => {
  const verify = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/api/v1/billing/verify', headers: { authorization: `Bearer ${operatorToken}` }, payload: payload as never });

  it('a val_id from another payment does not mark this one paid', async () => {
    configureSslCommerz();
    const paid = await pendingPayment();
    const target = await pendingPayment();
    VALIDATIONS.set(`val-op-other-${stamp}`, validFor(paid.tranId));

    const res = await verify({ tranId: target.tranId, valId: `val-op-other-${stamp}` });

    expect(res.statusCode).toBe(200);
    expect(res.json().verified).toBe(false);
    expect(await statusOf(target.id)).toBe('pending');
  });

  it("this payment's own val_id marks it paid", async () => {
    configureSslCommerz();
    const payment = await pendingPayment();
    VALIDATIONS.set(`val-op-own-${stamp}`, validFor(payment.tranId));

    const res = await verify({ tranId: payment.tranId, valId: `val-op-own-${stamp}` });

    expect(res.json().verified).toBe(true);
    expect(await statusOf(payment.id)).toBe('success');
  });
});

describe('demo payments', () => {
  it('complete a demo checkout where demo payments are allowed', async () => {
    process.env.ALLOW_DEMO_PAYMENTS = 'true';
    await suspend();
    const payment = await pendingPayment({ demo: true });

    const res = await call('POST', '/billing/demo-complete', { tranId: payment.tranId });

    expect(res.statusCode).toBe(200);
    expect(await statusOf(payment.id)).toBe('success');
    expect((await subscription())?.status).toBe('active');
  });

  it('are refused where they are not, even for a payment started as a demo', async () => {
    process.env.ALLOW_DEMO_PAYMENTS = 'false';
    await suspend();
    const payment = await pendingPayment({ demo: true });

    const viaDemo = await call('POST', '/billing/demo-complete', { tranId: payment.tranId });
    const viaConfirm = await call('POST', '/billing/confirm', { tranId: payment.tranId });

    expect(viaDemo.statusCode).toBe(403);
    expect(viaConfirm.statusCode).toBe(403);
    expect(await statusOf(payment.id)).toBe('pending');
    expect((await subscription())?.status).toBe('past_due');
  });

  it('checkout with no gateway is refused where they are not allowed', async () => {
    process.env.ALLOW_DEMO_PAYMENTS = 'false';
    delete process.env.SSLCOMMERZ_STORE_ID;
    delete process.env.SSLCOMMERZ_STORE_PASSWORD;

    const res = await call('POST', '/billing/pay', { planId, gateway: 'sslcommerz' });

    expect(res.statusCode).toBe(503);
    const recorded = await prisma.payment.findFirstOrThrow({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' } });
    expect(recorded.status).toBe('failed');
    expect((recorded.gatewayPayload as Record<string, unknown>)?.initDemoMode).not.toBe(true);
  });
});
