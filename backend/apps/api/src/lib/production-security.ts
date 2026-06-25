import { loadEnv } from '@connected-care/backend-shared';

const WEAK_JWT_MARKERS = ['dev-jwt', 'change-me', 'change_me', 'use-long-random', 'default'];

export function assessProductionSecurity() {
  const env = loadEnv();
  const isProd = env.NODE_ENV === 'production';
  const jwtStrong =
    env.JWT_SECRET.length >= 32 && !WEAK_JWT_MARKERS.some((m) => env.JWT_SECRET.toLowerCase().includes(m));
  const demoOtpDisabled = !env.DEMO_OTP || env.DEMO_OTP === 'false' || env.DEMO_OTP === '0';
  const corsConfigured = Boolean(env.CORS_ORIGIN && env.CORS_ORIGIN.length > 0);
  const publicUrlHttps = env.PUBLIC_WEB_URL.startsWith('https://');
  const ipAllowlistConfigured = Boolean(env.BACKEND_IP_ALLOWLIST?.trim());
  const platformOrgConfigured = Boolean(env.PLATFORM_ORG_SLUG?.trim());
  const sslCommerzLive = env.SSLCOMMERZ_SANDBOX === 'false';

  return {
    production: isProd,
    jwtStrong,
    demoOtpDisabled,
    corsConfigured,
    publicUrlHttps,
    ipAllowlistConfigured,
    platformOrgConfigured,
    sslCommerzLive,
    productionReady:
      jwtStrong &&
      demoOtpDisabled &&
      corsConfigured &&
      platformOrgConfigured &&
      (!isProd || publicUrlHttps),
  };
}

export function logProductionWarnings() {
  const s = assessProductionSecurity();
  if (s.production && !s.jwtStrong) {
    console.warn('[Security] JWT_SECRET is weak — set a 32+ character random secret before production launch');
  }
  if (s.production && !s.demoOtpDisabled) {
    console.warn('[Security] DEMO_OTP is enabled — remove or set DEMO_OTP=false in production');
  }
  if (s.production && !s.publicUrlHttps) {
    console.warn('[Security] PUBLIC_WEB_URL should use HTTPS in production');
  }
  if (s.production && !s.platformOrgConfigured) {
    console.warn('[Security] PLATFORM_ORG_SLUG must be set — platform admin routes depend on it');
  }
  if (s.production && !s.ipAllowlistConfigured) {
    console.warn('[Security] BACKEND_IP_ALLOWLIST is empty — /platform and /integrations accept any IP with a valid admin JWT');
  }
  if (s.production && !s.sslCommerzLive) {
    console.warn('[Security] SSLCOMMERZ_SANDBOX is not false — subscription payments may use sandbox mode');
  }
}
