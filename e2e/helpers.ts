import fs from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const API_ROOT = `${(process.env.API_BASE ?? 'http://127.0.0.1:3000').replace(/\/$/, '')}/api/v1`;

const STATE_FILE = path.resolve(process.cwd(), 'e2e/.seed-state.json');
const TOKEN_FILE = path.resolve(process.cwd(), 'e2e/.tokens.json');

export interface SeedState {
  orgId: string;
  orgSlug: string;
  password: string;
  users: Record<
    'admin' | 'approver' | 'doctor' | 'desk' | 'labTech' | 'pathologist',
    { id: string; phone: string; role: string; name: string; doctorProfileId?: string }
  >;
  fixtures: {
    chamberId: string;
    patientId: string;
    icuWardId: string;
    icuBed1Id: string;
    icuBed2Id: string;
    theatreId: string;
    labTestId: string;
    stockItemId: string;
    supplierId: string;
    serviceItemId: string;
    employeeId: string;
  };
}

export interface CachedSession {
  accessToken: string;
  user: {
    id: string;
    name: string;
    role: string;
    phone: string;
    orgId?: string;
    orgSlug?: string;
    organizationName?: string;
  };
}

export function readSeedState(): SeedState {
  if (!fs.existsSync(STATE_FILE)) {
    throw new Error(`Missing ${STATE_FILE}. Run "DATABASE_URL=... npm run e2e:seed" first.`);
  }
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as SeedState;
}

function readTokenCache(): Record<string, CachedSession> {
  if (!fs.existsSync(TOKEN_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')) as Record<string, CachedSession>;
  } catch {
    return {};
  }
}

/**
 * Signs in as one of the seeded E2E accounts, caching the session token on disk
 * and backing off if the 5-logins/min auth rate limit is hit.
 */
export async function loginAs(
  request: APIRequestContext,
  key: keyof SeedState['users'],
): Promise<CachedSession> {
  const state = readSeedState();
  const cache = readTokenCache();
  const cacheKey = `${state.orgId}:${key}`;
  if (cache[cacheKey]?.accessToken) return cache[cacheKey]!;

  const acct = state.users[key];
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await request.post(`${API_ROOT}/auth/login`, {
      data: {
        contact: acct.phone,
        password: state.password,
        role: acct.role,
        orgSlug: state.orgSlug,
      },
    });
    if (res.status() === 429) {
      await new Promise((r) => setTimeout(r, 15_000));
      continue;
    }
    const body = await res.json();
    const token = body.accessToken ?? body.token;
    if (!res.ok() || !token) {
      throw new Error(`E2E login failed for ${key}: ${res.status()} ${JSON.stringify(body)}`);
    }
    const session: CachedSession = {
      accessToken: token,
      user: body.user ?? { id: acct.id, name: acct.name, role: acct.role, phone: acct.phone, orgId: state.orgId, orgSlug: state.orgSlug },
    };
    const next = { ...readTokenCache(), [cacheKey]: session };
    fs.writeFileSync(TOKEN_FILE, JSON.stringify(next, null, 2));
    return session;
  }
  throw new Error(`E2E login rate-limited repeatedly for ${key}`);
}

/** Injects the cached session into browser localStorage before navigation. */
export async function injectSession(page: Page, session: CachedSession) {
  await page.addInitScript((s: CachedSession) => {
    localStorage.setItem('cc_session', JSON.stringify(s));
    localStorage.setItem('cc_token', s.accessToken);
  }, session);
}

/** Sends an authenticated JSON request to the API and asserts success. */
export async function apiJson<T = Record<string, unknown>>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  urlPath: string,
  token: string,
  data?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const res = await request.fetch(`${API_ROOT}/${urlPath.replace(/^\//, '')}`, {
    method,
    headers,
    ...(data !== undefined ? { data } : {}),
  });
  const text = await res.text();
  if (!res.ok()) {
    throw new Error(`${method} ${urlPath} failed (${res.status()}): ${text.slice(0, 400)}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

/** Attaches an uncaught pageerror collector and returns an assertion helper. */
export function trackPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return () => expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
}
