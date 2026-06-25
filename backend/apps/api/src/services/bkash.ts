import { loadEnv } from '@connected-care/backend-shared';
import { getAltPaymentCredentials, getIntegrationSettings, getPlatformOrgId } from './integrations.js';

export async function bkashConfigured() {
  const platformId = await getPlatformOrgId();
  if (!platformId) return false;
  const s = await getIntegrationSettings(platformId);
  return s.bkash.enabled && s.bkash.configured;
}

async function bkashBase(sandbox: boolean) {
  return sandbox
    ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout'
    : 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout';
}

async function grantBkashToken(appKey: string, appSecret: string, sandbox: boolean) {
  const base = await bkashBase(sandbox);
  const res = await fetch(`${base}/token/grant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      username: appKey,
      password: appSecret,
    },
    body: JSON.stringify({ app_key: appKey, app_secret: appSecret }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`bKash grant failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) throw new Error('bKash grant missing id_token');
  return data.id_token;
}

async function createBkashCheckout(opts: {
  idToken: string;
  appKey: string;
  amountBdt: number;
  tranId: string;
  callbackUrl: string;
  sandbox: boolean;
}) {
  const base = await bkashBase(opts.sandbox);
  const res = await fetch(`${base}/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: opts.idToken,
      'X-APP-Key': opts.appKey,
    },
    body: JSON.stringify({
      mode: '0011',
      payerReference: ' ',
      callbackURL: opts.callbackUrl,
      amount: opts.amountBdt.toFixed(2),
      currency: 'BDT',
      merchantInvoiceNumber: opts.tranId,
      intent: 'sale',
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`bKash create failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { bkashURL?: string };
  if (!data.bkashURL) throw new Error('bKash create missing bkashURL');
  return data.bkashURL;
}

/** bKash Checkout — live API when credentials exist; demo page otherwise. */
export async function initBkashPayment(params: {
  tranId: string;
  amountBdt: number;
  customerPhone: string;
}) {
  const env = loadEnv();
  const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');
  const creds = await getAltPaymentCredentials('bkash');

  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return {
      checkoutUrl: `${web}/billing/bkash-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
    };
  }

  try {
    const idToken = await grantBkashToken(creds.appKey, creds.appSecret, creds.sandbox);
    const callbackUrl = `${web}/app/billing?gateway=bkash&tran_id=${encodeURIComponent(params.tranId)}`;
    const checkoutUrl = await createBkashCheckout({
      idToken,
      appKey: creds.appKey,
      amountBdt: params.amountBdt,
      tranId: params.tranId,
      callbackUrl,
      sandbox: creds.sandbox,
    });
    return { checkoutUrl, demoMode: false, gateway: 'bkash' as const };
  } catch (err) {
    console.error('[bKash] live checkout failed, using demo', err);
    return {
      checkoutUrl: `${web}/billing/bkash-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
      fallback: true,
    };
  }
}

/** Execute and verify a bKash payment after customer returns from checkout (paymentID from callback). */
export async function verifyBkashPayment(paymentId: string) {
  const creds = await getAltPaymentCredentials('bkash');
  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return { success: false, message: 'bKash not configured' };
  }
  const idToken = await grantBkashToken(creds.appKey, creds.appSecret, creds.sandbox);
  const base = await bkashBase(creds.sandbox);
  const executeRes = await fetch(`${base}/execute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: idToken,
      'X-APP-Key': creds.appKey,
    },
    body: JSON.stringify({ paymentID: paymentId }),
  });
  if (!executeRes.ok) {
    const text = await executeRes.text().catch(() => '');
    return { success: false, message: `bKash execute failed: ${executeRes.status} ${text}` };
  }
  const executed = (await executeRes.json()) as { transactionStatus?: string; trxID?: string };
  if (executed.transactionStatus !== 'Completed') {
    return { success: false, message: `bKash status: ${executed.transactionStatus ?? 'unknown'}`, payload: executed };
  }
  return { success: true, trxId: executed.trxID, payload: executed };
}
