import type { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import { demoCompleteSchema, paymentInitSchema } from '@connected-care/backend-shared';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma, type Prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { paymentReceiptHtml } from '../lib/receipt-html.js';
import { initSslCommerzPayment, sslCommerzConfigured, validateSslCommerzPayment } from '../services/sslcommerz.js';
import { initBkashPayment, bkashConfigured } from '../services/bkash.js';
import { initNagadPayment, nagadConfigured } from '../services/nagad.js';
import { initRocketPayment, rocketConfigured } from '../services/rocket.js';
import { initPortwalletPayment, portwalletConfigured } from '../services/portwallet.js';
import { initSslEcommercePayment, sslEcommerceConfigured } from '../services/sslecommerce.js';
import { getOrgSubscriptionState } from '../lib/subscription.js';
import { getIntegrationSettings, getPlatformOrgId } from '../services/integrations.js';
import {
  activateSubscription,
  confirmBillingPayment,
  demoPaymentsAllowed,
  markPaymentSuccess,
  sslCommerzPaymentMatches,
} from '../lib/payment-confirm.js';
import { z } from 'zod';

export async function paymentRoutes(app: FastifyInstance) {
  app.get('/billing/plans', { preHandler: requireAuth }, async () => {
    const plans = await prisma.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceBdt: 'asc' } });
    return plans.map((p) => ({
      id: p.id,
      name: p.name,
      priceBdt: p.priceBdt,
      priceLabel: `৳${p.priceBdt.toLocaleString('en-BD')}/mo`,
      features: p.features,
    }));
  });

  app.get('/billing/subscription', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    // A doctor is billed on their own subscription (clinic sub can also cover them).
    if (request.user.role === 'doctor') {
      const { getDoctorEffectiveState } = await import('../lib/subscription.js');
      const eff = await getDoctorEffectiveState(request.user.sub, request.user.orgId);
      return {
        status: eff.status,
        active: eff.active,
        source: eff.source,
        note: eff.note,
        renewsAt: eff.renewsAt,
        plan: eff.planName ? { name: eff.planName } : null,
      };
    }
    const sub = await prisma.organizationSubscription.findUnique({
      where: { organizationId: request.user.orgId },
      include: { plan: true },
    });
    const state = await getOrgSubscriptionState(request.user.orgId);
    if (!sub) return { status: 'none', plan: null, active: state.active, note: state.note };
    return {
      status: sub.status,
      active: state.active,
      note: sub.note ?? null,
      renewsAt: sub.renewsAt?.toISOString() ?? null,
      plan: {
        id: sub.plan.id,
        name: sub.plan.name,
        priceBdt: sub.plan.priceBdt,
        features: sub.plan.features,
      },
    };
  });

  /** Lightweight subscription state for portal paywall gating (doctor + assistant + admin). */
  app.get('/subscription-status', { preHandler: requireRole('doctor', 'assistant', 'admin') }, async (request) => {
    if (request.user.role === 'doctor') {
      const { getDoctorEffectiveState } = await import('../lib/subscription.js');
      return getDoctorEffectiveState(request.user.sub, request.user.orgId);
    }
    return getOrgSubscriptionState(request.user.orgId);
  });

  app.get('/billing/payments/:id/receipt', { preHandler: requireRole('doctor', 'admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const payment = await prisma.payment.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { organization: true },
    });
    if (!payment) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });

    const plan = payment.planId
      ? await prisma.subscriptionPlan.findUnique({ where: { id: payment.planId } })
      : null;
    const paidAt = payment.paidAt ?? payment.createdAt;
    const html = paymentReceiptHtml({
      tranId: payment.tranId,
      orgName: payment.organization.name,
      planName: plan?.name ?? '—',
      status: payment.status,
      paidAt,
      amountBdt: payment.amountBdt,
      gateway: payment.gateway,
    });

    return reply.header('Content-Type', 'text/html; charset=utf-8').send(html);
  });

  app.get('/billing/payments', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const payments = await prisma.payment.findMany({
      where: { organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return payments.map((p) => ({
      id: p.id,
      tranId: p.tranId,
      amountBdt: p.amountBdt,
      status: p.status,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    }));
  });

  // Reads Organization.settings and the gateway's configured state, so it is
  // organisation settings rather than subscription identity -- the one route
  // in this file that is not about whose subscription applies.
  app.get('/billing/gateway', { preHandler: requirePermission('org:read') }, async (request) => {
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings as Record<string, unknown>) ?? {};
    return {
      provider: 'sslcommerz',
      configured: await sslCommerzConfigured(),
      sandbox: loadEnv().SSLCOMMERZ_SANDBOX !== 'false',
      storeId: loadEnv().SSLCOMMERZ_STORE_ID ? '••••' + loadEnv().SSLCOMMERZ_STORE_ID!.slice(-4) : null,
      orgPaysOnBehalf: settings.orgPaysOnBehalf ?? true,
    };
  });

  app.get('/billing/methods', { preHandler: requireRole('doctor', 'admin') }, async () => {
    const platformId = await getPlatformOrgId();
    const integrations = platformId ? await getIntegrationSettings(platformId) : null;
    return {
      methods: [
        { id: 'sslcommerz', label: 'SSL Commerz', configured: await sslCommerzConfigured(), enabled: true },
        { id: 'bkash', label: 'bKash', configured: await bkashConfigured(), enabled: integrations?.bkash.enabled ?? false },
        { id: 'nagad', label: 'Nagad', configured: await nagadConfigured(), enabled: integrations?.nagad.enabled ?? false },
        { id: 'rocket', label: 'Rocket', configured: await rocketConfigured(), enabled: integrations?.rocket?.enabled ?? false },
        { id: 'portwallet', label: 'PortWallet', configured: await portwalletConfigured(), enabled: integrations?.portwallet?.enabled ?? false },
        { id: 'sslecommerce', label: 'SSL Ecommerce', configured: await sslEcommerceConfigured(), enabled: integrations?.sslecommerce?.enabled ?? false },
      ],
    };
  });

  app.post('/billing/pay', { preHandler: requireRole('doctor', 'admin') }, async (request, reply) => {
    const body = paymentInitSchema.parse(request.body);
    const env = loadEnv();
    const plan = await prisma.subscriptionPlan.findFirst({ where: { id: body.planId, active: true } });
    if (!plan) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Plan not found' } });

    const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    const tranId = `CC-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const payment = await prisma.payment.create({
      data: {
        organizationId: request.user.orgId,
        planId: plan.id,
        tranId,
        amountBdt: plan.priceBdt,
        status: 'pending',
        gateway: body.gateway,
      },
    });

    const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');

    // No gateway took the payment. Outside production that is a demo checkout;
    // in production it is refused here rather than recorded as a payment the
    // clinic can then confirm for nothing.
    const refuseDemo = async () => {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: 'failed', gatewayPayload: { refused: 'no_gateway' } } });
      return reply.status(503).send({
        error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE', message: 'Online payment is not available. Contact the platform administrator.' },
      });
    };

    if (body.gateway === 'bkash') {
      const result = await initBkashPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      if (result.demoMode && !demoPaymentsAllowed()) return refuseDemo();
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'bkash' };
    }
    if (body.gateway === 'nagad') {
      const result = await initNagadPayment({ tranId, amountBdt: plan.priceBdt });
      if (result.demoMode && !demoPaymentsAllowed()) return refuseDemo();
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'nagad' };
    }
    if (body.gateway === 'rocket') {
      const result = await initRocketPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      if (result.demoMode && !demoPaymentsAllowed()) return refuseDemo();
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'rocket' };
    }
    if (body.gateway === 'portwallet') {
      const result = await initPortwalletPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      if (result.demoMode && !demoPaymentsAllowed()) return refuseDemo();
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'portwallet' };
    }
    if (body.gateway === 'sslecommerce') {
      const result = await initSslEcommercePayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      if (result.demoMode && !demoPaymentsAllowed()) return refuseDemo();
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'sslecommerce' };
    }

    if (!(await sslCommerzConfigured())) {
      if (!demoPaymentsAllowed()) return refuseDemo();
      // Consistent with bkash/nagad/rocket: fall back to demo mode (200) instead of
      // hard-failing, so the client can complete a demo payment. The notice tells the
      // operator how to enable live SSL Commerz.
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: true } } });
      return {
        paymentId: payment.id,
        tranId,
        demoMode: true,
        gateway: 'sslcommerz',
        notice: 'SSL Commerz credentials missing — demo payment recorded. Configure in Backend console → Payment gateway for live checkout.',
      };
    }

    const { gatewayUrl } = await initSslCommerzPayment({
      tranId,
      amountBdt: plan.priceBdt,
      productName: `Connected Care — ${plan.name}`,
      customerName: user.name,
      customerPhone: user.phone,
      customerEmail: user.email ?? undefined,
      successUrl: `${web}/billing/success?tran_id=${tranId}`,
      failUrl: `${web}/billing/fail?tran_id=${tranId}`,
      cancelUrl: `${web}/billing/cancel?tran_id=${tranId}`,
      ipnUrl: `${web.replace('5173', '3000')}/api/v1/billing/ipn`,
    });

    return { paymentId: payment.id, tranId, gatewayUrl, gateway: 'sslcommerz' };
  });

  // The scope's parameter is named app so the endpoint inventory, which reads
  // routes as `app.<verb>(`, still lists the IPN.
  await app.register(async (app) => {
    // SSLCommerz posts the IPN form-encoded, and nothing else in the API
    // parsed that, so the real notification was refused with a 415. The
    // parser is registered in this scope only: form bodies accepted everywhere
    // would let a cross-site form post reach any route without a preflight.
    app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
      done(null, Object.fromEntries(new URLSearchParams(body as string)));
    });

    app.post('/billing/ipn', async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const tranId = typeof body.tran_id === 'string' ? body.tran_id : '';
      const valId = typeof body.val_id === 'string' ? body.val_id : '';

      // Nothing in this body is believed: it arrives unauthenticated. Trusting
      // its `status` let anyone who knew a tran_id -- and a clinic knows its
      // own -- activate a month's subscription by posting {"status":"VALID"}.
      // The payment is decided only by asking SSLCommerz about val_id.
      if (!tranId || !valId) return reply.send('INVALID');
      const payment = await prisma.payment.findUnique({ where: { tranId } });
      if (!payment || payment.gateway !== 'sslcommerz') return reply.send('INVALID');
      // A replayed notification for a paid invoice used to restart the
      // subscription's month from the day it was replayed.
      if (payment.status === 'success') return reply.send('SUCCESS');

      const validated = await validateSslCommerzPayment(valId);
      if (!sslCommerzPaymentMatches(validated, payment)) return reply.send('INVALID');

      const previous = (payment.gatewayPayload ?? {}) as Record<string, unknown>;
      const claimed = await markPaymentSuccess(payment.id, {
        valId,
        gatewayPayload: { ...previous, ipn: body, validated } as Prisma.InputJsonValue,
      });
      if (claimed) await activateSubscription(payment);
      return reply.send('SUCCESS');
    });
  });

  app.post('/billing/confirm', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const body = z
      .object({
        tranId: z.string().min(3),
        gateway: z.enum(['sslcommerz', 'bkash', 'nagad', 'rocket']).optional(),
        paymentRefId: z.string().optional(),
        transactionId: z.string().optional(),
        valId: z.string().optional(),
      })
      .parse(request.body);
    // A demoMode flag in this body used to mark the payment paid. Whether a
    // payment is a demo is now the server's record of how it was started.

    const result = await confirmBillingPayment({
      tranId: body.tranId,
      orgId: request.user.orgId,
      gateway: body.gateway,
      paymentRefId: body.paymentRefId,
      transactionId: body.transactionId,
      valId: body.valId,
    });
    return result;
  });

  app.post('/billing/demo-complete', { preHandler: requireRole('doctor', 'admin') }, async (request, reply) => {
    // Refused before the lookup, so whether a deployment takes demo payments
    // can be confirmed without holding one of its transaction ids.
    if (!demoPaymentsAllowed()) {
      return reply.status(403).send({ error: { code: 'DEMO_PAYMENTS_DISABLED', message: 'Demo payments are disabled on this deployment' } });
    }
    const { tranId } = demoCompleteSchema.parse(request.body);
    return confirmBillingPayment({ tranId, orgId: request.user.orgId, demoOnly: true });
  });
}
