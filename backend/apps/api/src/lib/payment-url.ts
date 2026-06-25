import { loadEnv } from '@connected-care/backend-shared';

type PaymentGateway = 'rocket' | 'nagad' | 'portwallet' | 'sslecommerce';

/** Root domains permitted per gateway — exact host or any subdomain of these is allowed. */
const GATEWAY_DOMAINS: Record<PaymentGateway, string[]> = {
  rocket: ['rocket.com.bd'],
  nagad: ['mynagad.com'],
  portwallet: ['portwallet.com'],
  sslecommerce: ['sslcommerz.com'],
};

function extraHosts(gateway: PaymentGateway, sandbox: boolean) {
  const env = loadEnv();
  if (gateway === 'rocket') {
    const base = sandbox ? env.ROCKET_API_BASE_SANDBOX : env.ROCKET_API_BASE_PRODUCTION;
    if (base?.trim()) {
      try {
        return [new URL(base).hostname];
      } catch {
        /* ignore */
      }
    }
  }
  return [];
}

function hostAllowed(hostname: string, domains: string[], extra: string[]) {
  if (extra.includes(hostname)) return true;
  return domains.some((d) => hostname === d || hostname.endsWith(`.${d}`));
}

/** Reject non-HTTPS or unexpected payment redirect hosts before sending users to MFS checkout. */
export function assertSafePaymentRedirectUrl(
  url: string,
  gateway: 'rocket' | 'nagad' | 'portwallet' | 'sslecommerce',
  sandbox: boolean,
) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${gateway} checkout URL is not a valid URL`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`${gateway} checkout URL must use HTTPS`);
  }
  if (!hostAllowed(parsed.hostname, GATEWAY_DOMAINS[gateway], extraHosts(gateway, sandbox))) {
    throw new Error(`${gateway} checkout host not allowed: ${parsed.hostname}`);
  }
  return url;
}
