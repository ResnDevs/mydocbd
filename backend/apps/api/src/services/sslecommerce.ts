import { loadEnv } from '@connected-care/backend-shared';
import { assertSafePaymentRedirectUrl } from '../lib/payment-url.js';
import { getAltPaymentCredentials } from './integrations.js';

/**
 * SSL Ecommerce — SSLCOMMERZ standard Ecommerce (hosted checkout) gateway,
 * configured per-platform from the Backend console (store id + store password),
 * separate from the env-based `sslcommerz` integration. appKey = store_id,
 * appSecret = store_passwd.
 */
export async function sslEcommerceConfigured() {
  const creds = await getAltPaymentCredentials('sslecommerce');
  return Boolean(creds?.enabled && creds.appKey && creds.appSecret);
}

function sslEcommerceBase(sandbox: boolean, override?: string) {
  if (override?.trim()) return override.replace(/\/$/, '');
  return sandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';
}

async function createSslEcommerceSession(opts: {
  storeId: string;
  storePasswd: string;
  tranId: string;
  amountBdt: number;
  customerPhone: string;
  callbackUrl: string;
  sandbox: boolean;
  apiBaseUrl?: string;
}) {
  const base = sslEcommerceBase(opts.sandbox, opts.apiBaseUrl);
  const form = new URLSearchParams({
    store_id: opts.storeId,
    store_passwd: opts.storePasswd,
    total_amount: opts.amountBdt.toFixed(2),
    currency: 'BDT',
    tran_id: opts.tranId,
    success_url: opts.callbackUrl,
    fail_url: opts.callbackUrl,
    cancel_url: opts.callbackUrl,
    ipn_url: opts.callbackUrl,
    cus_name: 'Connected Care customer',
    cus_phone: opts.customerPhone.replace(/\D/g, '').slice(-11) || '01700000000',
    cus_email: 'billing@connectedcare.health',
    shipping_method: 'NO',
    product_name: 'Connected Care subscription',
    product_category: 'service',
    product_profile: 'non-physical-goods',
  });
  const res = await fetch(`${base}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`SSL Ecommerce session failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { status?: string; GatewayPageURL?: string; failedreason?: string };
  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw new Error(`SSL Ecommerce session rejected: ${data.failedreason ?? data.status ?? 'unknown'}`);
  }
  return assertSafePaymentRedirectUrl(data.GatewayPageURL, 'sslecommerce', opts.sandbox);
}

/** SSL Ecommerce — live session when credentials exist; demo page otherwise. */
export async function initSslEcommercePayment(params: { tranId: string; amountBdt: number; customerPhone: string }) {
  const env = loadEnv();
  const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');
  const creds = await getAltPaymentCredentials('sslecommerce');

  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return {
      checkoutUrl: `${web}/billing/sslecommerce-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
    };
  }

  try {
    const callbackUrl = `${web}/app/billing?gateway=sslecommerce&tran_id=${encodeURIComponent(params.tranId)}`;
    const checkoutUrl = await createSslEcommerceSession({
      storeId: creds.appKey,
      storePasswd: creds.appSecret,
      tranId: params.tranId,
      amountBdt: params.amountBdt,
      customerPhone: params.customerPhone,
      callbackUrl,
      sandbox: creds.sandbox ?? true,
      apiBaseUrl: creds.apiBaseUrl,
    });
    return { checkoutUrl, demoMode: false, gateway: 'sslecommerce' as const };
  } catch (err) {
    console.error('[SSL Ecommerce] live checkout failed, using demo', err);
    return {
      checkoutUrl: `${web}/billing/sslecommerce-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
      fallback: true,
    };
  }
}

/** Validate an SSL Ecommerce payment via the merchant validation API (val_id from callback). */
export async function verifySslEcommercePayment(valId: string) {
  const creds = await getAltPaymentCredentials('sslecommerce');
  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return { success: false, message: 'SSL Ecommerce not configured' };
  }
  try {
    const base = sslEcommerceBase(creds.sandbox ?? true, creds.apiBaseUrl);
    const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(creds.appKey)}&store_passwd=${encodeURIComponent(creds.appSecret)}&format=json`;
    const res = await fetch(url);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { success: false, message: `SSL Ecommerce validate HTTP ${res.status}: ${text}` };
    }
    const data = (await res.json()) as { status?: string };
    const ok = data.status === 'VALID' || data.status === 'VALIDATED';
    return { success: ok, payload: data, message: ok ? undefined : `SSL Ecommerce status: ${data.status ?? 'unknown'}` };
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : 'SSL Ecommerce validate failed' };
  }
}
