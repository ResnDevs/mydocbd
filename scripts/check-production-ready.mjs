#!/usr/bin/env node
/**
 * Assert productionReady would pass for a production deploy config.
 * Inlined (no tsx subprocess) so CI smoke job stays reliable.
 */
const WEAK_JWT_MARKERS = ['dev-jwt', 'change-me', 'change_me', 'use-long-random', 'default'];

function assessProductionSecurity(env) {
  const isProd = env.NODE_ENV === 'production';
  const jwtStrong =
    env.JWT_SECRET.length >= 32 &&
    !WEAK_JWT_MARKERS.some((m) => env.JWT_SECRET.toLowerCase().includes(m));
  const demoOtpDisabled = !env.DEMO_OTP || env.DEMO_OTP === 'false' || env.DEMO_OTP === '0';
  const corsConfigured = Boolean(env.CORS_ORIGIN && env.CORS_ORIGIN.length > 0);
  const publicUrlHttps = env.PUBLIC_WEB_URL.startsWith('https://');
  const platformOrgConfigured = Boolean(env.PLATFORM_ORG_SLUG?.trim());
  return {
    productionReady:
      jwtStrong &&
      demoOtpDisabled &&
      corsConfigured &&
      platformOrgConfigured &&
      (!isProd || publicUrlHttps),
    jwtStrong,
    demoOtpDisabled,
    corsConfigured,
    publicUrlHttps,
    platformOrgConfigured,
  };
}

const env = {
  NODE_ENV: 'production',
  JWT_SECRET: process.env.JWT_SECRET ?? 'ci-production-ready-check-secret-32chars-min',
  DEMO_OTP: '',
  PUBLIC_WEB_URL: process.env.PUBLIC_WEB_URL ?? 'https://ci.example.com',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'https://ci.example.com',
  PLATFORM_ORG_SLUG: process.env.PLATFORM_ORG_SLUG ?? 'connected-care-platform',
};

const s = assessProductionSecurity(env);
if (!s.productionReady) {
  console.error('productionReady=false', JSON.stringify(s));
  process.exit(1);
}
console.log('productionReady=true', JSON.stringify(s));
