#!/usr/bin/env node
/**
 * Start the API for CI smoke/e2e — env from the shell (GitHub Actions job env),
 * not dotenv files, so tsx always sees DATABASE_URL / JWT_SECRET / etc.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'backend/apps/api/src/index.ts');

const env = {
  ...process.env,
  DATABASE_URL:
    process.env.DATABASE_URL ??
    'postgresql://connectedcare:connectedcare@localhost:5432/connectedcare',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
  JWT_SECRET: process.env.JWT_SECRET ?? 'ci-jwt-secret-for-github-actions-min-32-chars',
  DEMO_OTP: process.env.DEMO_OTP ?? '123456',
  NODE_ENV: process.env.NODE_ENV ?? 'test',
  PUBLIC_WEB_URL: process.env.PUBLIC_WEB_URL ?? 'http://localhost:5173',
  PORT: process.env.PORT ?? '3000',
  PLATFORM_ORG_SLUG: process.env.PLATFORM_ORG_SLUG ?? 'connected-care-platform',
};

const child = spawn(process.execPath, ['--import', 'tsx', entry], {
  cwd: root,
  env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});

process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
