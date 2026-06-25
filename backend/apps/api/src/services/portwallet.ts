import { loadEnv } from '@connected-care/backend-shared';
import { assertSafePaymentRedirectUrl } from '../lib/payment-url.js';
import { getAltPaymentCredentials } from './integrations.js';

export async function portwalletConfigured() {
  const creds = await getAltPaymentCredentials('portwallet');
  return Boolean(creds?.enabled && creds.appKey && creds.appSecret);
}

function portwalletApiBase(sandbox: boolean, override?: string) {
  if (override?.trim()) return override.replace(/\/$/, '');
  // PortWallet (ShurjoPay/IPN aggregator) payment API. Override via the Backend
  // console "API base URL" field if the merchant account uses a different host.
  return sandbox
    ? 'https://sandbox.portwallet.com/payment/v2'
    : 'https://api.portwallet.com/payment/v2';
}

async function createPortwalletInvoice(opts: {
  appKey: string;
  appSecret: string;
  tranId: string;
  amountBdt: number;
  customerPhone: string;
  callbackUrl: string;
  sandbox: boolean;
  apiBaseUrl?: string;
}) {
  const base = portwalletApiBase(opts.sandbox, opts.apiBaseUrl);
  const res = await fetch(`${base}/invoice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-app-key': opts.appKey,
      'x-app-secret': opts.appSecret,
    },
    body: JSON.stringify({
      order: {
        amount: opts.amountBdt.toFixed(2),
        currency: 'BDT',
        order_id: opts.tranId,
      },
      config: {
        redirect_url: opts.callbackUrl,
        return_type: 'GET',
      },
      product: { name: 'Connected Care subscription', profile: 'general' },
      billing: { customer: { phone: opts.customerPhone.replace(/\D/g, '').slice(-11) } },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PortWallet invoice failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as {
    result?: { payment_url?: string };
    payment_url?: string;
    redirect_url?: string;
  };
  const checkoutUrl = data.result?.payment_url ?? data.payment_url ?? data.redirect_url;
  if (!checkoutUrl) throw new Error('PortWallet invoice missing payment URL');
  return assertSafePaymentRedirectUrl(checkoutUrl, 'portwallet', opts.sandbox);
}

/** PortWallet — live API when credentials exist; demo page otherwise. */
export async function initPortwalletPayment(params: { tranId: string; amountBdt: number; customerPhone: string }) {
  const env = loadEnv();
  const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');
  const creds = await getAltPaymentCredentials('portwallet');

  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return {
      checkoutUrl: `${web}/billing/portwallet-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
    };
  }

  try {
    const callbackUrl = `${web}/app/billing?gateway=portwallet&tran_id=${encodeURIComponent(params.tranId)}`;
    const checkoutUrl = await createPortwalletInvoice({
      appKey: creds.appKey,
      appSecret: creds.appSecret,
      tranId: params.tranId,
      amountBdt: params.amountBdt,
      customerPhone: params.customerPhone,
      callbackUrl,
      sandbox: creds.sandbox ?? true,
      apiBaseUrl: creds.apiBaseUrl,
    });
    return { checkoutUrl, demoMode: false, gateway: 'portwallet' as const };
  } catch (err) {
    console.error('[PortWallet] live checkout failed, using demo', err);
    return {
      checkoutUrl: `${web}/billing/portwallet-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
      fallback: true,
    };
  }
}

/** Verify a PortWallet invoice after the customer returns. */
export async function verifyPortwalletPayment(opts: { invoiceId: string }) {
  const creds = await getAltPaymentCredentials('portwallet');
  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return { success: false, message: 'PortWallet not configured' };
  }
  try {
    const base = portwalletApiBase(creds.sandbox ?? true, creds.apiBaseUrl);
    const res = await fetch(`${base}/invoice/${encodeURIComponent(opts.invoiceId)}`, {
      headers: { 'x-app-key': creds.appKey, 'x-app-secret': creds.appSecret },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { success: false, message: `PortWallet verify HTTP ${res.status}: ${text}` };
    }
    const data = (await res.json()) as { result?: { status?: string }; status?: string };
    const status = data.result?.status ?? data.status;
    const ok = status === 'PAID' || status === 'paid' || status === 'success';
    return { success: ok, payload: data, message: ok ? undefined : `PortWallet status: ${status ?? 'unknown'}` };
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : 'PortWallet verify failed' };
  }
}
