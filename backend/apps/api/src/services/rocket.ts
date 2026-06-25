import { loadEnv } from '@connected-care/backend-shared';
import { assertSafePaymentRedirectUrl } from '../lib/payment-url.js';
import { getAltPaymentCredentials } from './integrations.js';

export async function rocketConfigured() {
  const creds = await getAltPaymentCredentials('rocket');
  return Boolean(creds?.enabled && creds.appKey && creds.appSecret);
}

function rocketApiBase(sandbox: boolean) {
  const env = loadEnv();
  const custom = sandbox ? env.ROCKET_API_BASE_SANDBOX : env.ROCKET_API_BASE_PRODUCTION;
  if (custom?.trim()) return custom.replace(/\/$/, '');
  // DBBL Rocket merchant API — override via ROCKET_API_BASE_* until official docs confirm URLs
  return sandbox ? 'https://sandbox.rocket.com.bd' : 'https://rocket.com.bd';
}

async function createRocketCheckout(opts: {
  merchantId: string;
  merchantPass: string;
  tranId: string;
  amountBdt: number;
  customerPhone: string;
  callbackUrl: string;
  sandbox: boolean;
  apiBaseUrl?: string;
}) {
  const base = opts.apiBaseUrl?.replace(/\/$/, '') || rocketApiBase(opts.sandbox);
  const res = await fetch(`${base}/merchant/payment/init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      merchant_id: opts.merchantId,
      merchant_pass: opts.merchantPass,
      order_id: opts.tranId,
      amount: opts.amountBdt.toFixed(2),
      currency: 'BDT',
      customer_mobile: opts.customerPhone.replace(/\D/g, '').slice(-11),
      success_url: opts.callbackUrl,
      fail_url: opts.callbackUrl,
      cancel_url: opts.callbackUrl,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Rocket init failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { payment_url?: string; redirectUrl?: string; url?: string };
  const checkoutUrl = data.payment_url ?? data.redirectUrl ?? data.url;
  if (!checkoutUrl) throw new Error('Rocket init missing payment URL');
  return assertSafePaymentRedirectUrl(checkoutUrl, 'rocket', opts.sandbox);
}

/** DBBL Rocket — live API when credentials exist; demo page otherwise. */
export async function initRocketPayment(params: { tranId: string; amountBdt: number; customerPhone: string }) {
  const env = loadEnv();
  const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');
  const creds = await getAltPaymentCredentials('rocket');

  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return {
      checkoutUrl: `${web}/billing/rocket-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
    };
  }

  try {
    const callbackUrl = `${web}/app/billing?gateway=rocket&tran_id=${encodeURIComponent(params.tranId)}`;
    const checkoutUrl = await createRocketCheckout({
      merchantId: creds.appKey,
      merchantPass: creds.appSecret,
      tranId: params.tranId,
      amountBdt: params.amountBdt,
      customerPhone: params.customerPhone,
      callbackUrl,
      sandbox: creds.sandbox ?? true,
      apiBaseUrl: creds.apiBaseUrl,
    });
    return { checkoutUrl, demoMode: false, gateway: 'rocket' as const };
  } catch (err) {
    console.error('[Rocket] live checkout failed, using demo', err);
    return {
      checkoutUrl: `${web}/billing/rocket-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
      fallback: true,
    };
  }
}

/** Verify Rocket payment status after redirect. */
export async function verifyRocketPayment(opts: { orderId: string; transactionId?: string }) {
  const creds = await getAltPaymentCredentials('rocket');
  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return { success: false, message: 'Rocket not configured' };
  }

  try {
    const base = rocketApiBase(creds.sandbox);
    const res = await fetch(`${base}/merchant/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: creds.appKey,
        merchant_pass: creds.appSecret,
        order_id: opts.orderId,
        transaction_id: opts.transactionId,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { success: false, message: `Rocket verify HTTP ${res.status}: ${text}` };
    }
    const data = (await res.json()) as { status?: string; result?: string; message?: string };
    const ok =
      data.status === 'success' ||
      data.status === 'Success' ||
      data.result === 'success' ||
      data.result === 'Success';
    return { success: ok, payload: data, message: ok ? undefined : data.message ?? 'Rocket status not success' };
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : 'Rocket verify failed' };
  }
}
