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
import { confirmBillingPayment } from '../lib/payment-confirm.js';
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

    if (body.gateway === 'bkash') {
      const result = await initBkashPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'bkash' };
    }
    if (body.gateway === 'nagad') {
      const result = await initNagadPayment({ tranId, amountBdt: plan.priceBdt });
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'nagad' };
    }
    if (body.gateway === 'rocket') {
      const result = await initRocketPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'rocket' };
    }
    if (body.gateway === 'portwallet') {
      const result = await initPortwalletPayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'portwallet' };
    }
    if (body.gateway === 'sslecommerce') {
      const result = await initSslEcommercePayment({ tranId, amountBdt: plan.priceBdt, customerPhone: user.phone });
      await prisma.payment.update({ where: { id: payment.id }, data: { gatewayPayload: { initDemoMode: result.demoMode } } });
      return { paymentId: payment.id, tranId, gatewayUrl: result.checkoutUrl, demoMode: result.demoMode, gateway: 'sslecommerce' };
    }

    if (!(await sslCommerzConfigured())) {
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

  app.post('/billing/ipn', async (request, reply) => {
    const body = request.body as Record<string, string>;
    const tranId = body.tran_id;
    const valId = body.val_id;
    const status = body.status;

    if (!tranId) return reply.send('INVALID');

    const payment = await prisma.payment.findUnique({ where: { tranId } });
    if (!payment) return reply.send('INVALID');

    let validated: Record<string, unknown> | null = null;
    if (valId) validated = await validateSslCommerzPayment(valId);

    const success = status === 'VALID' || status === 'VALIDATED' || (validated as { status?: string })?.status === 'VALID';

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: success ? 'success' : 'failed',
        valId,
        gatewayPayload: { ...body, validated } as Prisma.InputJsonValue,
        paidAt: success ? new Date() : undefined,
      },
    });

    if (success && payment.planId) {
      const renews = new Date();
      renews.setMonth(renews.getMonth() + 1);
      await prisma.organizationSubscription.upsert({
        where: { organizationId: payment.organizationId },
        create: {
          organizationId: payment.organizationId,
          planId: payment.planId,
          status: 'active',
          renewsAt: renews,
        },
        update: { planId: payment.planId, status: 'active', renewsAt: renews },
      });
    }

    return reply.send('SUCCESS');
  });

  app.post('/billing/confirm', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const body = z
      .object({
        tranId: z.string().min(3),
        gateway: z.enum(['sslcommerz', 'bkash', 'nagad', 'rocket']).optional(),
        paymentRefId: z.string().optional(),
        transactionId: z.string().optional(),
        valId: z.string().optional(),
        demoMode: z.boolean().optional(),
      })
      .parse(request.body);

    const result = await confirmBillingPayment({
      tranId: body.tranId,
      orgId: request.user.orgId,
      gateway: body.gateway,
      paymentRefId: body.paymentRefId,
      transactionId: body.transactionId,
      valId: body.valId,
      forceDemo: body.demoMode,
    });
    return result;
  });

  app.post('/billing/demo-complete', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const { tranId } = demoCompleteSchema.parse(request.body);
    return confirmBillingPayment({
      tranId,
      orgId: request.user.orgId,
      forceDemo: true,
    });
  });
}
