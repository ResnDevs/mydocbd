#!/usr/bin/env node
/**
 * Start the API for CI — runs tsx directly (no wrapper process that can exit early).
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
    'postgresql://connectedcare:connectedcare@127.0.0.1:5432/connectedcare',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  JWT_SECRET: process.env.JWT_SECRET ?? 'ci-jwt-secret-for-github-actions-min-32-chars',
  DEMO_OTP: process.env.DEMO_OTP ?? '123456',
  NODE_ENV: process.env.NODE_ENV ?? 'test',
  PUBLIC_WEB_URL: process.env.PUBLIC_WEB_URL ?? 'http://127.0.0.1:5173',
  PORT: process.env.PORT ?? '3000',
  PLATFORM_ORG_SLUG: process.env.PLATFORM_ORG_SLUG ?? 'connected-care-platform',
};

const tsxCli = path.join(root, 'node_modules/tsx/dist/cli.mjs');
const child = spawn(process.execPath, [tsxCli, entry], {
  cwd: root,
  env,
  stdio: 'inherit',
  detached: true,
});

child.unref();
process.stdout.write(String(child.pid ?? ''));
