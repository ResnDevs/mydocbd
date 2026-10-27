import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { keysMatch, setupRoutes } from '../../apps/api/src/routes/setup.js';

/**
 * These routes carry no session and write to the database, so the key is the
 * whole of their authorization. Production ran with SETUP_SEED_KEY unset, and
 * the code then fell back to "allow it when the database looks empty" --
 * `/setup/ensure-drugs` checked nothing at all. None of the paths asserted here
 * reaches the database: every one is a refusal, which is the point.
 */
const ROUTES = ['/setup/seed', '/setup/seed-drugs', '/setup/ensure-drugs'] as const;

const build = async () => {
  const app = Fastify({ logger: false });
  await setupRoutes(app);
  await app.ready();
  return app;
};

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = {
    NODE_ENV: process.env.NODE_ENV,
    SETUP_SEED_KEY: process.env.SETUP_SEED_KEY,
    JWT_SECRET: process.env.JWT_SECRET,
  };
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('setup routes in production without a key', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    delete process.env.SETUP_SEED_KEY;
    // loadEnv refuses a weak secret in production, and these routes call it.
    process.env.JWT_SECRET = 'x'.repeat(48);
  });

  for (const url of ROUTES) {
    it(`refuses POST ${url}`, async () => {
      const app = await build();
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('SETUP_DISABLED');
      await app.close();
    });
  }
});

describe('setup routes with a key configured', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.SETUP_SEED_KEY = 'a-real-setup-key-value';
    process.env.JWT_SECRET = 'x'.repeat(48);
  });

  for (const url of ROUTES) {
    it(`refuses POST ${url} without the header`, async () => {
      const app = await build();
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('FORBIDDEN');
      await app.close();
    });

    it(`refuses POST ${url} with the wrong key`, async () => {
      const app = await build();
      const res = await app.inject({
        method: 'POST',
        url,
        headers: { 'x-setup-seed-key': 'a-real-setup-key-valuf' },
        payload: {},
      });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('FORBIDDEN');
      await app.close();
    });
  }

  it('refuses a key sent as a repeated header rather than a string', async () => {
    // Fastify hands a repeated header through as string[]. Before the type
    // check, `key !== expected` on an array was false-y in the right direction
    // by luck rather than by design.
    const app = await build();
    const res = await app.inject({
      method: 'POST',
      url: '/setup/seed',
      headers: { 'x-setup-seed-key': ['a-real-setup-key-value', 'a-real-setup-key-value'] },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});

describe('keysMatch', () => {
  it('accepts an exact match and nothing else', () => {
    expect(keysMatch('abc', 'abc')).toBe(true);
    expect(keysMatch('abc', 'abd')).toBe(false);
    expect(keysMatch('abc', 'abcd')).toBe(false);
    expect(keysMatch('', '')).toBe(true);
    expect(keysMatch('abc', '')).toBe(false);
  });

  it('compares keys of different lengths without throwing', () => {
    // timingSafeEqual throws on unequal lengths, which is why the comparison is
    // over two SHA-256 digests rather than the raw strings.
    expect(() => keysMatch('short', 'a-much-longer-key-value')).not.toThrow();
    expect(keysMatch('short', 'a-much-longer-key-value')).toBe(false);
  });

  it('is case and whitespace sensitive', () => {
    expect(keysMatch('Key', 'key')).toBe(false);
    expect(keysMatch('key ', 'key')).toBe(false);
  });
});
