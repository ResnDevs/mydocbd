import crypto from 'crypto';
import { loadEnv } from '@connected-care/backend-shared';
import { assertSafePaymentRedirectUrl } from '../lib/payment-url.js';
import { getAltPaymentCredentials } from './integrations.js';

function isPlaceholderNagadKey(key: string) {
  return key.includes('8k8k8k') || key.length < 200;
}

/** Resolve Nagad PG public key from env or Backend Console integration config. */
async function resolveNagadPgPublic(sandbox: boolean): Promise<string> {
  const env = loadEnv();
  const creds = await getAltPaymentCredentials('nagad');
  const fromEnv = sandbox ? env.NAGAD_PG_PUBLIC_KEY_SANDBOX : env.NAGAD_PG_PUBLIC_KEY_PRODUCTION;
  const fromConfig = creds?.pgPublicKey;
  const key = (fromConfig || fromEnv || '').trim();
  if (!key || isPlaceholderNagadKey(key)) {
    throw new Error(
      'Nagad PG public key not configured. Set NAGAD_PG_PUBLIC_KEY_SANDBOX / NAGAD_PG_PUBLIC_KEY_PRODUCTION in .env or pgPublicKey in Backend Console → Payments → Nagad.',
    );
  }
  return key.includes('BEGIN PUBLIC KEY') ? key : `-----BEGIN PUBLIC KEY-----\n${key}\n-----END PUBLIC KEY-----`;
}

export async function nagadConfigured() {
  const creds = await getAltPaymentCredentials('nagad');
  return Boolean(creds?.enabled && creds.appKey && creds.appSecret);
}

function nagadApiBase(sandbox: boolean) {
  return sandbox
    ? 'https://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs'
    : 'https://api.mynagad.com/remote-payment-gateway-1.0/api/dfs';
}

function formatNagadDateTime(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function randomChallenge(len = 40) {
  return crypto.randomBytes(len).toString('hex').slice(0, len);
}

function encryptSensitiveData(payload: object, publicKey: string) {
  const sessionKey = crypto.randomBytes(16);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-128-cbc', sessionKey, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const keyCipher = crypto.publicEncrypt({ key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING }, sessionKey);
  return Buffer.concat([keyCipher, iv, encrypted]).toString('base64');
}

function signPayload(payload: object, privateKey: string) {
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(JSON.stringify(payload));
  return signer.sign(privateKey, 'base64');
}

async function initializeNagadCheckout(opts: {
  merchantId: string;
  privateKey: string;
  orderId: string;
  amountBdt: number;
  callbackUrl: string;
  sandbox: boolean;
}) {
  const dateTime = formatNagadDateTime();
  const challenge = randomChallenge();
  const sensitive = {
    merchantId: opts.merchantId,
    datetime: dateTime,
    orderId: opts.orderId,
    challenge,
    currencyCode: '050',
    amount: opts.amountBdt.toFixed(2),
    merchantCallbackURL: opts.callbackUrl,
  };
  const pgPublic = await resolveNagadPgPublic(opts.sandbox);
  const body = {
    dateTime,
    sensitiveData: encryptSensitiveData(sensitive, pgPublic),
    signature: signPayload(sensitive, opts.privateKey),
  };
  const base = nagadApiBase(opts.sandbox);
  const res = await fetch(`${base}/check-out/initialize/${opts.merchantId}/${opts.orderId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-KM-Api-Version': 'v-0.2.0',
      'X-KM-Client-Type': 'PC_WEB',
      'X-KM-IP-Address': '127.0.0.1',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Nagad initialize failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { callBackUrl?: string; callbackUrl?: string };
  const checkoutUrl = data.callBackUrl ?? data.callbackUrl;
  if (!checkoutUrl) throw new Error('Nagad initialize missing callBackUrl');
  return assertSafePaymentRedirectUrl(checkoutUrl, 'nagad', opts.sandbox);
}

/** Nagad Checkout — live API when credentials exist; demo page otherwise. */
export async function initNagadPayment(params: { tranId: string; amountBdt: number }) {
  const env = loadEnv();
  const web = env.PUBLIC_WEB_URL.replace(/\/$/, '');
  const creds = await getAltPaymentCredentials('nagad');

  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return {
      checkoutUrl: `${web}/billing/nagad-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
    };
  }

  try {
    const privateKey = creds.appSecret.includes('BEGIN')
      ? creds.appSecret
      : `-----BEGIN RSA PRIVATE KEY-----\n${creds.appSecret}\n-----END RSA PRIVATE KEY-----`;
    const callbackUrl = `${web}/app/billing?gateway=nagad&tran_id=${encodeURIComponent(params.tranId)}`;
    const checkoutUrl = await initializeNagadCheckout({
      merchantId: creds.appKey,
      privateKey,
      orderId: params.tranId,
      amountBdt: params.amountBdt,
      callbackUrl,
      sandbox: creds.sandbox ?? true,
    });
    return { checkoutUrl, demoMode: false, gateway: 'nagad' as const };
  } catch (err) {
    console.error('[Nagad] live checkout failed, using demo', err);
    return {
      checkoutUrl: `${web}/billing/nagad-demo?tran_id=${encodeURIComponent(params.tranId)}`,
      demoMode: true,
      fallback: true,
    };
  }
}

/** Verify Nagad payment after customer returns from checkout. */
export async function verifyNagadPayment(opts: { orderId: string; paymentRefId?: string }) {
  const creds = await getAltPaymentCredentials('nagad');
  if (!creds?.enabled || !creds.appKey || !creds.appSecret) {
    return { success: false, message: 'Nagad not configured' };
  }

  if (!opts.paymentRefId) {
    return { success: false, message: 'Missing Nagad payment reference' };
  }

  try {
    const privateKey = creds.appSecret.includes('BEGIN')
      ? creds.appSecret
      : `-----BEGIN RSA PRIVATE KEY-----\n${creds.appSecret}\n-----END RSA PRIVATE KEY-----`;
    const dateTime = formatNagadDateTime();
    const sensitive = {
      merchantId: creds.appKey,
      orderId: opts.orderId,
      paymentRefId: opts.paymentRefId,
    };
    const pgPublic = await resolveNagadPgPublic(creds.sandbox ?? true);
    const body = {
      dateTime,
      sensitiveData: encryptSensitiveData(sensitive, pgPublic),
      signature: signPayload(sensitive, privateKey),
    };
    const base = nagadApiBase(creds.sandbox ?? true);
    const res = await fetch(`${base}/verify/payment/${creds.appKey}/${opts.orderId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-KM-Api-Version': 'v-0.2.0',
        'X-KM-Client-Type': 'PC_WEB',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { success: false, message: `Nagad verify HTTP ${res.status}: ${text}` };
    }
    const data = (await res.json()) as { status?: string; statusCode?: string; message?: string };
    const ok = data.status === 'Success' || data.statusCode === '000' || data.statusCode === '0000';
    return { success: ok, payload: data, message: ok ? undefined : data.message ?? 'Nagad status not success' };
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : 'Nagad verify failed' };
  }
}
