import type { Prisma } from '@connected-care/db';
import { prisma } from '@connected-care/db';
import { loadEnv } from '@connected-care/backend-shared';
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

/**
 * Whether this deployment may mark a payment paid without a gateway. Demo
 * checkout exists so a development machine can walk the billing flow; in
 * production it handed any clinic a paid month, including one the operator had
 * suspended for not paying, so there it needs ALLOW_DEMO_PAYMENTS=true.
 */
export function demoPaymentsAllowed() {
  const env = loadEnv();
  if (env.ALLOW_DEMO_PAYMENTS) return env.ALLOW_DEMO_PAYMENTS === 'true';
  return env.NODE_ENV !== 'production';
}

/**
 * True when what SSLCommerz says it validated is this payment. A val_id is
 * accepted from the caller, so a VALID status alone proves only that some
 * transaction was paid: an old val_id, or one for a cheaper plan, came back
 * VALID for any tranId it was presented with.
 */
export function sslCommerzPaymentMatches(
  validated: Record<string, unknown> | null,
  payment: { tranId: string; amountBdt: number },
) {
  if (!validated) return false;
  if (validated.status !== 'VALID' && validated.status !== 'VALIDATED') return false;
  if (validated.tran_id !== payment.tranId) return false;
  // currency_type/currency_amount are what the customer was charged in;
  // amount is the settlement, which differs only for a foreign card.
  const currency = validated.currency_type ?? validated.currency;
  const amount = Number(validated.currency_amount ?? validated.amount);
  return currency === 'BDT' && Math.round(amount * 100) === payment.amountBdt * 100;
}

/**
 * Marks the payment paid if nothing has yet, and says whether this call did.
 * Two confirmations of one payment -- a retried IPN racing the browser's
 * return -- must not both activate, notify and audit.
 */
export async function markPaymentSuccess(
  paymentId: string,
  extra?: { valId?: string; gatewayPayload?: Prisma.InputJsonValue },
) {
  const claimed = await prisma.payment.updateMany({
    where: { id: paymentId, status: { not: 'success' } },
    data: {
      status: 'success',
      paidAt: new Date(),
      valId: extra?.valId,
      gatewayPayload: extra?.gatewayPayload,
    },
  });
  if (claimed.count === 0) return false;
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  void dispatchWebhook(payment.organizationId, 'payment.success', {
    paymentId: payment.id,
    tranId: payment.tranId,
    amountBdt: payment.amountBdt,
    gateway: payment.gateway,
  });
  return true;
}

export async function confirmBillingPayment(opts: {
  tranId: string;
  orgId: string;
  gateway?: string;
  paymentRefId?: string;
  transactionId?: string;
  valId?: string;
  /** From the demo checkout page: refuse a payment that was started live. */
  demoOnly?: boolean;
}) {
  const payment = await prisma.payment.findFirst({
    where: { tranId: opts.tranId, organizationId: opts.orgId },
  });
  if (!payment) throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
  if (payment.status === 'success') return { ok: true, alreadyConfirmed: true, payment };

  const payload = (payment.gatewayPayload ?? {}) as Record<string, unknown>;
  // Only the server decides a payment is a demo, when /billing/pay found no
  // gateway to send it to. The client used to be able to say so itself, with
  // demoMode on /billing/confirm or by calling /billing/demo-complete, and
  // either one marked a live payment paid.
  const initDemo = payload.initDemoMode === true;

  if (initDemo) {
    if (!demoPaymentsAllowed()) {
      throw Object.assign(new Error('Demo payments are disabled on this deployment'), { statusCode: 403 });
    }
    const claimed = await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, confirmedVia: 'demo' } as Prisma.InputJsonValue,
    });
    if (claimed) await activateSubscription(payment);
    return { ok: true, demo: true, payment };
  }
  if (opts.demoOnly) {
    throw Object.assign(new Error('This payment was not started in demo mode'), { statusCode: 400 });
  }

  const gateway = opts.gateway ?? payment.gateway;

  if (gateway === 'sslcommerz' && opts.valId) {
    const validated = await validateSslCommerzPayment(opts.valId);
    if (!sslCommerzPaymentMatches(validated, payment)) {
      throw Object.assign(new Error('SSL Commerz verification failed'), { statusCode: 400 });
    }
    const claimed = await markPaymentSuccess(payment.id, {
      valId: opts.valId,
      gatewayPayload: { ...payload, validated } as Prisma.InputJsonValue,
    });
    if (claimed) await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'sslcommerz', payment };
  }

  if (gateway === 'nagad') {
    const verified = await verifyNagadPayment({
      orderId: opts.tranId,
      paymentRefId: opts.paymentRefId,
    });
    if (!verified.success) throw Object.assign(new Error(verified.message ?? 'Nagad verification failed'), { statusCode: 400 });
    const claimed = await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, nagad: verified.payload } as Prisma.InputJsonValue,
    });
    if (claimed) await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'nagad', payment };
  }

  if (gateway === 'rocket') {
    const verified = await verifyRocketPayment({
      orderId: opts.tranId,
      transactionId: opts.transactionId,
    });
    if (!verified.success) throw Object.assign(new Error(verified.message ?? 'Rocket verification failed'), { statusCode: 400 });
    const claimed = await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, rocket: verified.payload } as Prisma.InputJsonValue,
    });
    if (claimed) await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'rocket', payment };
  }

  if (gateway === 'bkash' && opts.transactionId) {
    const verified = await verifyBkashPayment(opts.transactionId);
    if (!verified.success) {
      throw Object.assign(new Error(verified.message ?? 'bKash verification failed'), { statusCode: 400 });
    }
    // The paymentID comes from the caller, so a completed bKash payment proves
    // this one was paid only if bKash says it was for this invoice and amount.
    const executed = (verified.payload ?? {}) as { merchantInvoiceNumber?: unknown; amount?: unknown };
    if (
      executed.merchantInvoiceNumber !== payment.tranId ||
      Math.round(Number(executed.amount) * 100) !== payment.amountBdt * 100
    ) {
      throw Object.assign(new Error('bKash payment does not match this invoice'), { statusCode: 400 });
    }
    const claimed = await markPaymentSuccess(payment.id, {
      gatewayPayload: { ...payload, bkash: verified.payload, bkashTrxId: verified.trxId } as Prisma.InputJsonValue,
    });
    if (claimed) await activateSubscription(payment);
    return { ok: true, verified: true, gateway: 'bkash', payment };
  }

  throw Object.assign(new Error('Could not verify payment — missing gateway reference'), { statusCode: 400 });
}
