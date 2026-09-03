import { Redis } from 'ioredis';
import { prisma } from '@connected-care/db';
import { isEmailContact, loadEnv } from '@connected-care/backend-shared';

let client: Redis | null = null;

/** In-process fallback when Redis/DB are both unavailable (same lambda only). */
const memoryOtp = new Map<string, { code: string; expiresAt: number }>();

let authOtpTableReady = false;

/** Shared OTP storage key — must match between send and verify (auth + register). */
export function otpContactKey(contact: string): string {
  const normalized = isEmailContact(contact) ? contact.trim().toLowerCase() : contact.replace(/\s/g, '');
  return isEmailContact(contact) ? `email:${normalized}` : normalized;
}

/** Creates auth_otps on first use — no manual migrate needed on Vercel serverless. */
export async function ensureAuthOtpTable() {
  if (authOtpTableReady) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "auth_otps" (
        "contact" TEXT NOT NULL,
        "code" TEXT NOT NULL,
        "expires_at" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "auth_otps_pkey" PRIMARY KEY ("contact")
      );
    `);
    authOtpTableReady = true;
  } catch (e) {
    console.warn('[OTP] ensureAuthOtpTable failed:', e);
  }
}

export function getRedis(): Redis | null {
  const env = loadEnv();
  // localhost REDIS_URL is stripped in env transform; treat empty as disabled.
  if (!env.REDIS_URL?.trim()) return null;
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    client.on('error', () => {
      /* optional — avoid Unhandled error event spam when Redis is down */
    });
    client.connect().catch(() => {
      /* optional in prod without Redis */
    });
  }
  return client;
}

async function readOtpFromDb(contact: string): Promise<string | null> {
  try {
    const row = await prisma.authOtp.findUnique({ where: { contact } });
    if (!row) return null;
    if (row.expiresAt.getTime() <= Date.now()) {
      await prisma.authOtp.delete({ where: { contact } }).catch(() => {});
      return null;
    }
    return row.code;
  } catch {
    try {
      const rows = await prisma.$queryRaw<{ code: string; expires_at: Date }[]>`
        SELECT code, expires_at FROM "auth_otps" WHERE contact = ${contact} LIMIT 1
      `;
      const row = rows[0];
      if (!row) return null;
      if (row.expires_at.getTime() <= Date.now()) return null;
      return row.code;
    } catch {
      return null;
    }
  }
}

async function writeOtpToDb(contact: string, code: string, expiresAt: Date): Promise<boolean> {
  await ensureAuthOtpTable();
  try {
    await prisma.authOtp.upsert({
      where: { contact },
      create: { contact, code, expiresAt },
      update: { code, expiresAt },
    });
    return true;
  } catch {
    try {
      await prisma.$executeRaw`
        INSERT INTO "auth_otps" ("contact", "code", "expires_at")
        VALUES (${contact}, ${code}, ${expiresAt})
        ON CONFLICT ("contact") DO UPDATE SET "code" = ${code}, "expires_at" = ${expiresAt}
      `;
      return true;
    } catch (e) {
      console.warn('[OTP] persist failed for', contact, e);
      return false;
    }
  }
}

export async function setOtp(contact: string, code: string, ttlSec = 300) {
  const expiresAtMs = Date.now() + ttlSec * 1000;
  const expiresAt = new Date(expiresAtMs);
  memoryOtp.set(contact, { code, expiresAt: expiresAtMs });

  try {
    const redis = getRedis();
    if (redis) await redis.setex(`otp:${contact}`, ttlSec, code);
  } catch {
    /* Redis optional */
  }

  const persisted = await writeOtpToDb(contact, code, expiresAt);
  const env = loadEnv();
  if (env.NODE_ENV === 'production' && !persisted) {
    throw Object.assign(new Error('OTP service unavailable — try again'), { statusCode: 503 });
  }

  if (env.NODE_ENV === 'production') {
    const roundtrip = await readOtpFromDb(contact);
    if (roundtrip !== code) {
      throw Object.assign(new Error('OTP service unavailable — try again'), { statusCode: 503 });
    }
  }
}

export async function getOtp(contact: string): Promise<string | null> {
  const isProd = loadEnv().NODE_ENV === 'production';

  if (isProd) {
    const fromDb = await readOtpFromDb(contact);
    if (fromDb) return fromDb;
  }

  const mem = memoryOtp.get(contact);
  if (mem) {
    if (mem.expiresAt > Date.now()) return mem.code;
    memoryOtp.delete(contact);
  }

  try {
    const redis = getRedis();
    const redisVal = redis ? await redis.get(`otp:${contact}`) : null;
    if (redisVal) return redisVal;
  } catch {
    /* Redis optional */
  }

  if (!isProd) {
    return readOtpFromDb(contact);
  }

  return null;
}

export async function delOtp(contact: string) {
  memoryOtp.delete(contact);
  try {
    const redis = getRedis();
    if (redis) await redis.del(`otp:${contact}`);
  } catch {
    /* optional */
  }
  try {
    await prisma.authOtp.delete({ where: { contact } }).catch(() => {});
  } catch {
    /* optional */
  }
}

export async function setCache(key: string, value: string, ttlSec = 900) {
  try {
    const redis = getRedis();
    if (redis) await redis.setex(key, ttlSec, value);
  } catch {
    /* optional */
  }
}

export async function getCache(key: string): Promise<string | null> {
  try {
    const redis = getRedis();
    return redis ? await redis.get(key) : null;
  } catch {
    return null;
  }
}

export async function delCache(key: string) {
  try {
    const redis = getRedis();
    if (redis) await redis.del(key);
  } catch {
    /* optional */
  }
}

export async function publishQueueUpdate(chamberId: string, payload: unknown) {
  try {
    const redis = getRedis();
    if (redis) await redis.publish(`queue:${chamberId}`, JSON.stringify(payload));
  } catch {
    /* no-op */
  }
}
