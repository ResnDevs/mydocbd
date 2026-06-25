import { Redis } from 'ioredis';
import { loadEnv } from '@connected-care/backend-shared';

let client: Redis | null = null;

export function getRedis(): Redis {
  if (!client) {
    const env = loadEnv();
    client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });
    client.connect().catch(() => {
      /* optional in dev without Redis */
    });
  }
  return client;
}

export async function setOtp(phone: string, code: string, ttlSec = 300) {
  try {
    await getRedis().setex(`otp:${phone}`, ttlSec, code);
  } catch {
    /* memory fallback handled in auth route */
  }
}

export async function getOtp(phone: string): Promise<string | null> {
  try {
    return await getRedis().get(`otp:${phone}`);
  } catch {
    return null;
  }
}

export async function setCache(key: string, value: string, ttlSec = 900) {
  try {
    await getRedis().setex(key, ttlSec, value);
  } catch {
    /* optional */
  }
}

export async function getCache(key: string): Promise<string | null> {
  try {
    return await getRedis().get(key);
  } catch {
    return null;
  }
}

export async function delCache(key: string) {
  try {
    await getRedis().del(key);
  } catch {
    /* optional */
  }
}

export async function publishQueueUpdate(chamberId: string, payload: unknown) {
  try {
    await getRedis().publish(`queue:${chamberId}`, JSON.stringify(payload));
  } catch {
    /* no-op */
  }
}
