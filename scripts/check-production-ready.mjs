#!/usr/bin/env node
/**
 * Assert productionReady would pass for a production deploy config.
 * CI uses this with synthetic prod env vars (not NODE_ENV=test).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = {
  ...process.env,
  NODE_ENV: 'production',
  JWT_SECRET: process.env.JWT_SECRET ?? 'ci-production-ready-check-secret-32chars-min',
  DEMO_OTP: '',
  PUBLIC_WEB_URL: process.env.PUBLIC_WEB_URL ?? 'https://ci.example.com',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'https://ci.example.com',
  PLATFORM_ORG_SLUG: process.env.PLATFORM_ORG_SLUG ?? 'connected-care-platform',
};

const snippet = `
import { assessProductionSecurity } from './backend/apps/api/src/lib/production-security.ts';
const s = assessProductionSecurity();
if (!s.productionReady) {
  console.error('productionReady=false', JSON.stringify(s));
  process.exit(1);
}
console.log('productionReady=true', JSON.stringify(s));
`;

const res = spawnSync('npx', ['tsx', '-e', snippet], { cwd: root, env, stdio: 'inherit' });
process.exit(res.status ?? 1);
