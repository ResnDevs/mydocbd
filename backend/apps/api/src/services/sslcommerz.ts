import { loadEnv } from '@connected-care/backend-shared';
import { getIntegrationSettings, getPlatformOrgId } from './integrations.js';

async function resolveCredentials() {
  const env = loadEnv();
  const platformId = await getPlatformOrgId();
  if (platformId) {
    const settings = await getIntegrationSettings(platformId);
    if (settings.payment.configured) {
      return {
        storeId: settings.payment.storeId,
        storePass: settings.payment.storePassword,
        sandbox: settings.payment.sandbox,
      };
    }
  }
  return {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePass: env.SSLCOMMERZ_STORE_PASSWORD,
    sandbox: env.SSLCOMMERZ_SANDBOX !== 'false',
  };
}

interface InitPaymentInput {
  tranId: string;
  amountBdt: number;
  productName: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
}

export async function sslCommerzConfigured() {
  const creds = await resolveCredentials();
  return Boolean(creds.storeId && creds.storePass);
}

export async function initSslCommerzPayment(input: InitPaymentInput) {
  const creds = await resolveCredentials();
  const storeId = creds.storeId;
  const storePass = creds.storePass;
  if (!storeId || !storePass) {
    throw Object.assign(new Error('SSL Commerz is not configured. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD.'), {
      statusCode: 503,
    });
  }

  const sandbox = creds.sandbox;
  const base = sandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';

  const body = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePass,
    total_amount: String(input.amountBdt),
    currency: 'BDT',
    tran_id: input.tranId,
    success_url: input.successUrl,
    fail_url: input.failUrl,
    cancel_url: input.cancelUrl,
    ipn_url: input.ipnUrl,
    product_name: input.productName,
    product_category: 'Healthcare SaaS',
    product_profile: 'general',
    cus_name: input.customerName,
    cus_phone: input.customerPhone,
    cus_email: input.customerEmail ?? 'billing@connectedcare.health',
    shipping_method: 'NO',
  });

  const res = await fetch(`${base}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = (await res.json()) as {
    status?: string;
    GatewayPageURL?: string;
    failedreason?: string;
    sessionkey?: string;
  };

  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw Object.assign(new Error(data.failedreason ?? 'Payment gateway error'), { statusCode: 502 });
  }

  return { gatewayUrl: data.GatewayPageURL, sessionKey: data.sessionkey };
}

export async function validateSslCommerzPayment(valId: string) {
  const creds = await resolveCredentials();
  const storeId = creds.storeId;
  const storePass = creds.storePass;
  if (!storeId || !storePass) return null;

  const sandbox = creds.sandbox;
  const base = sandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';
  const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${storeId}&store_passwd=${storePass}&v=1&format=json`;
  const res = await fetch(url);
  return res.json() as Promise<Record<string, unknown>>;
}
