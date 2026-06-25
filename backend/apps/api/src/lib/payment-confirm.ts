import type { Prisma } from '@connected-care/db';
import { prisma } from '@connected-care/db';
import { validateSslCommerzPayment } from '../services/sslcommerz.js';
import { verifyNagadPayment } from '../services/nagad.js';
import { verifyBkashPayment } from '../services/bkash.js';
import { verifyRocketPayment } from '../services/rocket.js';
import { dispatchWebhook } from '../services/webhooks.js';

export async function activateSubscription(payment: { organizationId: string; planId: string | null }) {
  if (!payment.planId) return;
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

export async function markPaymentSuccess(
  paymentId: string,
  extra?: { valId?: string; gatewayPayload?: Prisma.InputJsonValue },
) {
  const payment = await prisma.payment.update({
    where: { id: paymentId },
    data: {
      status: 'success',
      paidAt: new Date(),
      valId: extra?.valId,
      gatewayPayload: extra?.gatewayPayload,
    },
  });
  void dispatchWebhook(payment.organizationId, 'payment.success', {
    paymentId: payment.id,
    tranId: payment.tranId,
    amountBdt: payment.amountBdt,
    gateway: payment.gateway,
  });
}

export async function confirmBillingPayment(opts: {
  tranId: string;
  orgId: string;
  gateway?: string;
  paymentRefId?: string;
  transactionId?: string;
  valId?: string;
  forceDemo?: boolean;
}) {
  const payment = await prisma.payment.findFirst({
    where: { tranId: opts.tranId, organizationId: opts.orgId },
  });
  if (!payment) throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
  if (payment.status === 'success') return { ok: true, alreadyConfirmed: true, payment };

  const payload = (payment.gatewayPayload ?? {}) as Record<string, unknown>;
  const initDemo = payload.initDemoMode === true;

  if (opts.forceDemo || initDemo) {
    await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, confirmedVia: 'demo' } as Prisma.InputJsonValue,
    });
    await activateSubscription(payment);
    return { ok: true, demo: true, payment };
  }

  const gateway = opts.gateway ?? payment.gateway;

  if (gateway === 'sslcommerz' && opts.valId) {
    const validated = await validateSslCommerzPayment(opts.valId);
    const success = (validated as { status?: string })?.status === 'VALID';
    if (!success) throw Object.assign(new Error('SSL Commerz verification failed'), { statusCode: 400 });
    await markPaymentSuccess(payment.id, {
      valId: opts.valId,
      gatewayPayload: { ...payload, validated } as Prisma.InputJsonValue,
    });
    await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'sslcommerz', payment };
  }

  if (gateway === 'nagad') {
    const verified = await verifyNagadPayment({
      orderId: opts.tranId,
      paymentRefId: opts.paymentRefId,
    });
    if (!verified.success) throw Object.assign(new Error(verified.message ?? 'Nagad verification failed'), { statusCode: 400 });
    await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, nagad: verified.payload } as Prisma.InputJsonValue,
    });
    await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'nagad', payment };
  }

  if (gateway === 'rocket') {
    const verified = await verifyRocketPayment({
      orderId: opts.tranId,
      transactionId: opts.transactionId,
    });
    if (!verified.success) throw Object.assign(new Error(verified.message ?? 'Rocket verification failed'), { statusCode: 400 });
    await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, rocket: verified.payload } as Prisma.InputJsonValue,
    });
    await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'rocket', payment };
  }

  if (gateway === 'bkash' && opts.transactionId) {
    const verified = await verifyBkashPayment(opts.transactionId);
    if (!verified.success) {
      throw Object.assign(new Error(verified.message ?? 'bKash verification failed'), { statusCode: 400 });
    }
    await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, bkash: verified.payload, bkashTrxId: verified.trxId } as Prisma.InputJsonValue,
    });
    await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'bkash', payment };
  }

  throw Object.assign(new Error('Could not verify payment — missing gateway reference'), { statusCode: 400 });
}
